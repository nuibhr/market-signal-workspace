import {randomUUID} from 'node:crypto';
import {storage} from '../../storage/database.mjs';
import {RequestError} from '../../security/request-guard.mjs';
import {isAdmin} from '../../membership/roles.mjs';
import {membershipFor} from '../../membership/rights.mjs';
import {canonicalTier,displayRights,projectEnvelope} from '../../market-data/contracts/v1/pipeline.mjs';
import {loadFullUniverseInputs} from '../../market-data/contracts/v1/universe-scanner.mjs';
import {cityDay} from './market-exercise.mjs';
import {marketBoardCalendar} from './market-board.mjs';

const cache=new Map();
const validMarket=market=>['thai','dr','us'].includes(market);
const readNote=(identity,market,day)=>storage.first(
  'SELECT first_symbol AS chosen,second_symbol AS compared,thesis,source_at AS asOf FROM quay_research_notes WHERE profile=? AND market=? AND day=?',
  identity.id,market,day);
function researchContext(identity,market,now){
  if(!validMarket(market))throw new RequestError('INVALID_MARKET',400);
  return {tier:canonicalTier(membershipFor(identity.member),market),day:cityDay(now)};
}
async function inputsFor(market,evidence,now){
  if(!Object.keys(evidence).some(p=>displayRights(evidence,market,p,now)==='CONFIRMED'))return [];
  const key=JSON.stringify(evidence),entry=cache.get(market);
  if(entry?.key===key&&entry.until>now)return entry.promise;
  const promise=loadFullUniverseInputs(market,{evidence,now,allowBackfill:false});
  cache.set(market,{key,promise,until:now+90000});
  try{return await promise;}catch(error){if(cache.get(market)?.promise===promise)cache.delete(market);throw error;}
}
export async function researchBoard(identity,market,now=Date.now(),load=inputsFor){
  const {tier,day}=researchContext(identity,market,now);
  if(tier==='GUEST')return {day,status:'LOCKED',rows:[],note:null};
  const note=await readNote(identity,market,day);
  let evidence={};try{evidence=JSON.parse(process.env.CANONICAL_DISPLAY_RIGHTS_JSON||'{}')||{};}catch{}
  const inputs=await load(market,evidence,now);
  const envelope=projectEnvelope(inputs,{market,tier,now,evidence,calendar:market==='thai'?marketBoardCalendar:undefined});
  const tasks=await storage.all(`SELECT r.id,r.title FROM quay_room_tasks t JOIN community_plaza_rooms r ON r.id=t.room
    WHERE t.day=? AND r.is_private=0 AND r.status<>'closed' AND r.tag=? ORDER BY r.updated_at DESC LIMIT 5`,day,market);
  const rows=[];
  for(const record of envelope.records){
    if(record.projection!=='FULL'||record.status.availability!=='AVAILABLE'||record.status.rights!=='CONFIRMED')continue;
    const {symbol}=record.instrument,{dataAsOf}=record.timestamps;
    const price=record.data.price??record.data.close??record.data.bars?.at(-1)?.close;
    if(!(price>0)||!dataAsOf||record.session.closed!==true||record.status.codes.includes('FUTURE_TIMESTAMP'))continue;
    rows.push({symbol,price,asOf:dataAsOf,source:record.source.providerId,mode:record.source.dataMode,freshness:record.status.freshness});
  }
  return {day,status:rows.length?'READY':'UNAVAILABLE',rows,note,tasks};
}
export async function saveResearch(identity,body,now=Date.now(),load=inputsFor){
  const {market}=body,{tier,day}=researchContext(identity,market,now);
  if(tier==='GUEST')throw new RequestError('MEMBERSHIP_REQUIRED',403);
  const thesis=typeof body.thesis==='string'?body.thesis.trim():'';
  if(thesis.length<12||thesis.length>500)throw new RequestError('INVALID_THESIS',400);
  const receipt=note=>{
    if(!note||note.chosen!==body.chosen||note.compared!==body.compared||note.thesis!==thesis||note.asOf!==body.asOf)throw new RequestError('BOARD_CHANGED',409);
    return {day,note};
  };
  const existing=await readNote(identity,market,day);
  if(existing)return receipt(existing);
  const board=await researchBoard(identity,market,now,load);
  const chosen=board.rows.find(r=>r.symbol===body.chosen),other=board.rows.find(r=>r.symbol===body.compared);
  if(!chosen||!other||chosen===other||body.asOf!==chosen.asOf||body.comparedAsOf!==other.asOf)throw new RequestError('BOARD_CHANGED',409);
  const inserted=await storage.run(`INSERT INTO quay_research_notes(profile,market,day,first_symbol,second_symbol,thesis,source_at,created)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(profile,market,day) DO NOTHING`,
    identity.id,market,day,chosen.symbol,other.symbol,thesis,chosen.asOf,now);
  let coinsEarned=0;
  const memberId=!identity.guest?identity.member?.id:null;
  if(inserted.changes>0&&memberId){
    try{
      const hasWallet=await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name='community_coin_wallets'");
      if(hasWallet){
        const nowIso=new Date(now).toISOString();
        await storage.run('INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,100,100,?)',memberId,nowIso);
        await storage.run('UPDATE community_coin_wallets SET balance=balance+15,lifetime_earned=lifetime_earned+15,updated_at=? WHERE member_id=?',nowIso,memberId);
        const wallet=await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',memberId);
        await storage.run('INSERT OR IGNORE INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at) VALUES(?,?,?,?,?,?,?,?)',
          'mres:'+randomUUID(),memberId,15,wallet?.balance??115,'quay_research',market+':'+day,'รางวัลเทียบหุ้น',nowIso);
        const hasRpg=await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name='quay_rpg_profiles'");
        if(hasRpg)await storage.run('UPDATE quay_rpg_profiles SET coins=?,revision=revision+1 WHERE profile=?',wallet?.balance??115,identity.id);
        coinsEarned=15;
      }
    }catch{}
  }
  return receipt(await readNote(identity,market,day));
}

export async function pinResearchRoom(identity,id,now=Date.now()){
  if(!isAdmin(identity.member))throw new RequestError('GM_OWNER_ONLY',403);
  if(typeof id!=='string'||!/^[a-f0-9-]{36}$/i.test(id))throw new RequestError('ROOM_NOT_FOUND',404);
  const pinned=await storage.run(`INSERT INTO quay_room_tasks(room,day) SELECT id,? FROM community_plaza_rooms
    WHERE id=? AND tag IN ('thai','us','dr') AND status<>'closed' AND is_private=0
    ON CONFLICT(room) DO UPDATE SET day=excluded.day`,cityDay(now),id);
  if(!pinned.changes)throw new RequestError('ROOM_NOT_FOUND',404);
  return {ok:true};
}
