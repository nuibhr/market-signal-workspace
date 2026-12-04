import {marketSummary} from './market-ledger.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {storage} from '../../storage/database.mjs';
import {RequestError} from '../../security/request-guard.mjs';
import {membershipFor} from '../../membership/rights.mjs';
import {canonicalTier,displayRights,projectEnvelope} from '../../market-data/contracts/v1/pipeline.mjs';
import {loadFullUniverseInputs} from '../../market-data/contracts/v1/universe-scanner.mjs';
import {cityDay,marketTaskFor,validateMarketPlan} from './market-exercise.mjs';
import {expectedThaiDailySession} from '../../market-data/thai-feed-meta.mjs';
import {candleClosedAt} from '../../market-data/delayed-candles.mjs';

const shared=globalThis[Symbol.for('nugaom.market-board.v1')]??={entry:null};
const round=evidence=>JSON.stringify(evidence);
const hash=value=>createHash('sha256').update(value).digest('hex').slice(0,28);
const fail=(code,status=409)=>{throw new RequestError(code,status);};
function evidence(){
  try{return JSON.parse(process.env.CANONICAL_DISPLAY_RIGHTS_JSON||'{}')||{};}catch{return {};}
}
export function marketBoardCalendar(market,now){
  const day=expectedThaiDailySession(now);
  return day?{verified:true,closeAt:new Date(candleClosedAt({time:day},'1d',market)).toISOString()}:null;
}
export async function sharedMarketInputs(rights,now){
  const key=round(rights);
  if(!Object.keys(rights).some(provider=>displayRights(rights,'thai',provider,now)==='CONFIRMED'))return [];
  if(!shared.entry||shared.entry.key!==key||shared.entry.until<=now||shared.entry.at>now){
    const task=loadFullUniverseInputs('thai',{now,evidence:rights,allowBackfill:false}).catch(error=>{
      if(shared.entry?.task===task)shared.entry=null;
      throw error;
    });
    shared.entry={key,task,at:now,until:now+90_000};
  }
  return shared.entry.task;
}
function comparables(envelope,now) {
  const sessions=new Map();
  for(const row of envelope.records){
    const asOf=row.timestamps.dataAsOf;
    if(row.projection!=='FULL'||row.status.availability!=='AVAILABLE'||row.status.rights!=='CONFIRMED'||
      row.session.closed!==true||row.source.dataMode!=='EOD'||!asOf||Date.parse(asOf)>now||now-Date.parse(asOf)>45*86400000)continue;
    const bars=row.data.bars||[];
    const last=bars.at(-1), previous=bars.at(-2);
    if(!last?.close||!previous?.close||bars.length<21||typeof last.volume!=='number')continue;
    const recent=bars.slice(-21,-1);
    if(recent.some(bar=>!Number.isFinite(bar.volume)))continue;
    const avg=recent.reduce((sum,bar)=>sum+bar.volume,0)/recent.length;
    const group=sessions.get(asOf)||[];
    group.push({symbol:row.instrument.symbol,price:last.close,changePct:(last.close/previous.close-1)*100,relativeVolume:avg>0?last.volume/avg:null,
      source:row.source.providerId,asOf});
    sessions.set(asOf,group);
  }
  return [...sessions].sort(([a],[b])=>Date.parse(b)-Date.parse(a)).find(([,rows])=>rows.length>=2)||null;
}
function tierFor(identity) { return canonicalTier(membershipFor(identity.member),'thai'); }
function boardEnvelope(row,rights,now,tier) {
  if(!row||row.tier!==tier)return null;
  const rows=JSON.parse(row.rows_json).filter(r=>displayRights(rights,'thai',r.source,now)==='CONFIRMED');
  if(rows.length<2)return null;
  return {id:row.id,mode:row.mode,rows,asOf:rows[0].asOf,day:row.day};
}

async function readJournal(identity) {
  const rows=await storage.all('SELECT day,plan_json,points,submitted FROM quay_market_journal WHERE profile=? ORDER BY day DESC LIMIT 7',identity.id);
  return rows.map(row=>({day:row.day,points:row.points,submitted:row.submitted,plan:JSON.parse(row.plan_json)}));
}
export async function marketBoard(identity,now=Date.now(),load=sharedMarketInputs) {
  const day=cityDay(now),task=marketTaskFor(day),tier=tierFor(identity);
  const [journal,progress]=await Promise.all([readJournal(identity),marketSummary(identity)]);
  const base={day,task,journal,progress};
  if(tier==='GUEST') return {...base,status:'LOCKED'};
  if(journal.some(entry=>entry.day===day))return {...base,status:'COMPLETE'};
  const rights=evidence();
  const inputs=await load(rights,now);
  const projected=projectEnvelope(inputs,{market:'thai',tier,now,calendar:marketBoardCalendar,evidence:rights});
  const group=comparables(projected,now);
  if(!group) return {...base,status:'UNAVAILABLE'};
  const [asOf,rows]=group;
  const mode=asOf===marketBoardCalendar('thai',now)?.closeAt?'latest':'archive';
  const id=hash(JSON.stringify([day,tier,rows,mode]));
  await storage.run('INSERT OR IGNORE INTO quay_market_boards(id,day,tier,rows_json,created,mode) VALUES(?,?,?,?,?,?)',id,day,tier,JSON.stringify(rows),now,mode);
  return {...base,status:'READY',board:{id,mode,rows,asOf,day}};
}
export async function submitMarketPlan(identity,body,now=Date.now()) {
  const tier=tierFor(identity);
  if(tier==='GUEST')fail('MARKET_ENTITLEMENT_REQUIRED',403);
  if(typeof body.board!=='string'||!/^[a-f0-9]{28}$/.test(body.board))fail('BOARD_CHANGED',400);
  const stored=await storage.first('SELECT * FROM quay_market_boards WHERE id=?',body.board);
  const board=boardEnvelope(stored,evidence(),now,tier);
  if(!board||board.day!==cityDay(now))fail('BOARD_CHANGED');
  const check=validateMarketPlan(body,board.rows);
  if(check.error)fail(check.error,422);
  const inserted=await storage.run(`INSERT OR IGNORE INTO quay_market_journal(profile,day,board_id,plan_json,points,submitted,source_at)
    SELECT ?,?,?,?,CASE WHEN EXISTS(SELECT 1 FROM quay_market_journal WHERE profile=? AND source_at=? AND points>0) THEN 0 ELSE 100 END,?,?`,
    identity.id,board.day,board.id,JSON.stringify(check.plan),identity.id,board.asOf,now,board.asOf);
  let coinsEarned=0;
  const memberId=!identity.guest?identity.member?.id:null;
  if(inserted.changes>0&&memberId){
    try{
      const hasWallet=await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name='community_coin_wallets'");
      if(hasWallet){
        const nowIso=new Date(now).toISOString();
        await storage.run('INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,100,100,?)',memberId,nowIso);
        await storage.run('UPDATE community_coin_wallets SET balance=balance+25,lifetime_earned=lifetime_earned+25,updated_at=? WHERE member_id=?',nowIso,memberId);
        const wallet=await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',memberId);
        await storage.run('INSERT OR IGNORE INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at) VALUES(?,?,?,?,?,?,?,?)',
          'mplan:'+randomUUID(),memberId,25,wallet?.balance??125,'quay_market_plan',board.day,'รางวัลส่งแผนหุ้นไทย',nowIso);
        const hasRpg=await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name='quay_rpg_profiles'");
        if(hasRpg)await storage.run('UPDATE quay_rpg_profiles SET coins=?,revision=revision+1 WHERE profile=?',wallet?.balance??125,identity.id);
        coinsEarned=25;
      }
    }catch{}
  }
  return {day:board.day,coinsEarned,progress:await marketSummary(identity),journal:await readJournal(identity)};
}
