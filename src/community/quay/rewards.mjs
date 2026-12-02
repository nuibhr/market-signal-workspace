import { randomInt, randomUUID } from 'node:crypto';
import { storage, operation } from '../../storage/database.mjs';
import { RequestError } from '../../security/request-guard.mjs';
import { boxPool, fieldRank, marketLessons, upgradeable } from './progress.mjs';
import { opaqueId } from './session.mjs';
import { marketSummary } from './market-ledger.mjs';
import { marketMilestone } from './market-exercise.mjs';
import { careerStamp } from './career-engine.mjs';

const fail=(error,status=409)=>{throw new RequestError(error,status);};
const validId=id=>typeof id==='string'&&/^[a-f0-9]{28}$/.test(id);
const dayKey=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'});
const bagSize=24;

export async function activityState(identity, now) {
  const date=dayKey.format(now);
  const [boxes,picks,equipped]=await Promise.all([
    storage.all('SELECT mission,kind,opened FROM quay_boxes WHERE profile=? ORDER BY opened',identity.id),
    storage.all('SELECT round,digit,closing_cents AS closingCents FROM quay_guesses WHERE profile=? AND day=?',identity.id,date),
    wornRelic(identity),
  ]);
  return {boxes,picks,predictionDay:date,equipped};
}
export async function wornRelic(identity) {
  return storage.first(`SELECT item.id,item.kind,item.item_level AS itemLevel
      FROM quay_profiles p JOIN quay_items item ON item.id=p.equipped AND item.owner=p.id WHERE p.id=?`,identity.id);
}
export async function characterProgress(identity) {
  const [row,relic,market,career]=await Promise.all([
    storage.first('SELECT count(*) AS n FROM quay_contracts WHERE profile=? AND completed IS NOT NULL',identity.id),
    wornRelic(identity),marketSummary(identity),storage.first('SELECT state_json FROM quay_careers WHERE profile=?',identity.id),
  ]);
  return {rank:fieldRank(row.n).id,relic:relic ? {kind:relic.kind,itemLevel:relic.itemLevel} : null,
    market:{...market,...marketMilestone(market.points)},career:careerStamp(career?JSON.parse(career.state_json):undefined)};
}

async function openBox(identity,mission,here,now) {
  if(typeof mission!=='string') fail('BAD_MISSION',400);
  const chance=randomInt(100);
  let limit=0;
  const prize=boxPool.find(item=>chance < (limit+=item.percent)).kind;
  const receipt=randomUUID();
  const [draw]=await storage.batch([
    operation(`INSERT OR IGNORE INTO quay_boxes(profile,mission,kind,opened,receipt)
      SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM quay_contracts WHERE profile=? AND mission=? AND completed IS NOT NULL)
      AND (SELECT count(*) FROM quay_items WHERE owner=? AND reserved IS NULL)<?`,
    identity.id,mission,prize,now,receipt,identity.id,mission,identity.id,bagSize),
    operation(`INSERT INTO quay_items(id,kind,room,x,y,owner)
      SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM quay_boxes WHERE receipt=?)`,
    opaqueId(identity.id,mission,'field-box'),prize,identity.room,here.x,here.y,identity.id,receipt),
  ]);
  if(!draw.changes && !await storage.first('SELECT 1 FROM quay_boxes WHERE profile=? AND mission=?',identity.id,mission)) fail('BOX_UNAVAILABLE');
}
async function upgradeRelic(identity,body) {
  if(!validId(body.item)||!Number.isInteger(body.version)) fail('BAD_ITEM',400);
  const [item,material]=await Promise.all([
    storage.first('SELECT kind,item_level FROM quay_items WHERE id=? AND owner=? AND version=? AND reserved IS NULL',body.item,identity.id,body.version),
    storage.first("SELECT id FROM quay_items WHERE owner=? AND reserved IS NULL AND kind='lens' ORDER BY id LIMIT 1",identity.id),
  ]);
  if(!item||!upgradeable(item.kind)||item.item_level>=2) fail('UPGRADE_UNAVAILABLE');
  if(!material) fail('NEED_MATERIAL');
  const receipt=randomUUID();
  const [updated]=await storage.batch([
    operation(`UPDATE quay_items SET item_level=item_level+1,version=version+1,upgrade_receipt=?
      WHERE id=? AND owner=? AND version=? AND item_level<2 AND EXISTS(SELECT 1 FROM quay_items WHERE id=? AND owner=? AND kind='lens')`,
    receipt,body.item,identity.id,body.version,material.id,identity.id),
    operation(`DELETE FROM quay_items WHERE id=? AND owner=?
      AND EXISTS(SELECT 1 FROM quay_items WHERE id=? AND owner=? AND upgrade_receipt=?)`,
    material.id,identity.id,body.item,identity.id,receipt),
  ]);
  if(!updated.changes) fail('UPGRADE_UNAVAILABLE');
}
async function equipRelic(identity,id) {
  if(id!==null&&!validId(id)) fail('BAD_ITEM',400);
  const result=await storage.run(`UPDATE quay_profiles SET equipped=? WHERE id=? AND (? IS NULL OR EXISTS(
    SELECT 1 FROM quay_items WHERE id=? AND owner=? AND reserved IS NULL AND kind IN ('compass','rosette')))`,id,identity.id,id,id,identity.id);
  if(!result.changes) fail('EQUIP_UNAVAILABLE');
}
async function makeGuess(identity,{round,digit},now) {
  const lesson=marketLessons.find(item=>item.id===round);
  if(!lesson||!Number.isInteger(digit)||digit<0||digit>9) fail('INVALID_PICK',400);
  const day=dayKey.format(now);
  const base=round==='morning'?139000:91000;
  // A simulator run generates a closing index once. The insert and the prediction history are permanent.
  const close=base+randomInt(2999);
  await storage.run('INSERT OR IGNORE INTO quay_guesses(profile,day,round,digit,closing_cents,created_at) VALUES(?,?,?,?,?,?)',
    identity.id,day,round,digit,close,now);
}
export async function rewardAction(identity,body,here,now) {
  if(body.type==='openBox') return openBox(identity,body.mission,here,now);
  if(body.type==='upgrade') return upgradeRelic(identity,body);
  if(body.type==='equip') return equipRelic(identity,body.item);
  if(body.type==='guess') return makeGuess(identity,body,now);
  fail('BAD_ACTION',400);
}
