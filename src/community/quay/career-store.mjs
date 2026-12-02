import {createHash,randomBytes} from 'node:crypto';
import {storage,operation} from '../../storage/database.mjs';
import {RequestError} from '../../security/request-guard.mjs';
import {marketSummary} from './market-ledger.mjs';
import {cityDay} from './market-exercise.mjs';
import {careerAction,initialCareer,publicCareer} from './career-engine.mjs';
import {deals} from './career-catalog.mjs';

const fail=(code,status=409)=>{throw new RequestError(code,status);};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const digest=value=>createHash('sha256').update(value).digest('hex');
const VOTE_STAKE=1000;

async function careerRow(id) {
  let row=await storage.first('SELECT revision,state_json FROM quay_careers WHERE profile=?',id);
  if(!row){
    await storage.run('INSERT OR IGNORE INTO quay_careers(profile,state_json) VALUES(?,?)',id,JSON.stringify(initialCareer()));
    row=await storage.first('SELECT revision,state_json FROM quay_careers WHERE profile=?',id);
  }
  return {revision:row.revision,state:JSON.parse(row.state_json)};
}
async function memberFund(profile) {
  return storage.first(`SELECT f.id,f.name,f.invite,f.founder FROM quay_fund_members m
    JOIN quay_funds f ON f.id=m.fund WHERE m.profile=?`,profile);
}
async function fundState(identity,day) {
  if(identity.guest)return null;
  const fund=await memberFund(identity.id);
  if(!fund)return null;
  const [members,tally,own,settled,capital]=await Promise.all([
    storage.first('SELECT COUNT(*) AS count FROM quay_fund_members WHERE fund=?',fund.id),
    storage.all('SELECT deal,SUM(stake) AS pledged,COUNT(*) AS votes FROM quay_fund_votes WHERE fund=? AND day=? GROUP BY deal',fund.id,day),
    storage.first('SELECT deal FROM quay_fund_votes WHERE fund=? AND day=? AND profile=?',fund.id,day,identity.id),
    storage.first('SELECT deal,pledged,settled FROM quay_fund_deals WHERE fund=? AND day=?',fund.id,day),
    storage.first(`SELECT COALESCE((SELECT SUM(stake) FROM quay_fund_votes WHERE fund=?),0)
      -COALESCE((SELECT SUM(pledged) FROM quay_fund_deals WHERE fund=?),0) AS balance`,fund.id,fund.id),
  ]);
  return {name:fund.name,invite:fund.invite,owner:fund.founder===identity.id,members:members.count,tally,own:own?.deal||null,settled:settled||null,balance:capital.balance};
}
export async function careerView(identity,now=Date.now()){
  const [row,market,fund]=await Promise.all([careerRow(identity.id),marketSummary(identity),fundState(identity,cityDay(now))]);
  return {career:publicCareer(row.state,now,market.points),fund,guest:identity.guest};
}
async function fundAction(identity,body,row,now){
  if(identity.guest)fail('FUND_LOGIN_REQUIRED',403);
  const profile=identity.id;
  const day=cityDay(now);
  if(body.type==='fundCreate'){
    const name=typeof body.name==='string'?body.name.trim().replace(/\s+/gu,' '):'';
    if(name.length<2||name.length>28||/[\u0000-\u001f\u007f]/u.test(name))fail('FUND_NAME_INVALID',422);
    if(!row.state.path)fail('CAREER_LOCKED');
    const fundId=digest(profile+':'+body.operation).slice(0,28);
    await storage.batch([
      operation(`INSERT OR IGNORE INTO quay_funds(id,invite,name,founder)
        SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM quay_fund_members WHERE profile=?)`,
        fundId,randomBytes(5).toString('hex').toUpperCase(),name,profile,profile),
      operation(`INSERT OR IGNORE INTO quay_fund_members(profile,fund,joined)
        SELECT ?,id,? FROM quay_funds WHERE id=? AND founder=?`,profile,now,fundId,profile),
    ]);
    const fund=await memberFund(profile);
    if(fund?.id!==fundId)fail('ALREADY_IN_FUND');
    return 'ตั้งกองทุนจำลองแล้ว ส่งรหัสเชิญให้เพื่อนได้';
  }
  if(body.type==='fundJoin'){
    const code=typeof body.invite==='string'?body.invite.trim().toUpperCase():'';
    if(!/^[0-9A-F]{10}$/.test(code))fail('FUND_CODE_INVALID',422);
    if(!row.state.path)fail('CAREER_LOCKED');
    const [joined]=await storage.batch([
      operation(`INSERT OR IGNORE INTO quay_fund_members(profile,fund,joined)
        SELECT ?,id,? FROM quay_funds WHERE invite=? AND (SELECT count(*) FROM quay_fund_members WHERE fund=quay_funds.id)<8`,profile,now,code),
    ]);
    if(!joined.changes&&(await memberFund(profile))?.invite!==code)fail('FUND_UNAVAILABLE');
    return 'เข้าร่วมกองทุนจำลองแล้ว';
  }
  const fund=await memberFund(profile);
  if(!fund)fail('FUND_REQUIRED');
  if(body.day!==day)fail('FUND_VOTE_CLOSED');
  const deal=deals.find(item=>item.id===body.deal);
  if(!deal)fail('UNKNOWN_DEAL',422);
  if(body.type==='fundVote'){
    const existing=await storage.first('SELECT operation,deal FROM quay_fund_votes WHERE fund=? AND day=? AND profile=?',fund.id,day,profile);
    if(existing?.operation===body.operation&&existing.deal===deal.id)return 'ลงคะแนนและสมทบเครดิตจำลองแล้ว';
    if(row.state.balance<VOTE_STAKE)fail('FUND_BALANCE_LOW');
    const voteId=body.operation;
    const writeId=randomBytes(16).toString('hex');
    const [voted]=await storage.batch([
      operation(`INSERT OR IGNORE INTO quay_fund_votes(fund,day,profile,deal,stake,operation,write_id)
        SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM quay_careers WHERE profile=? AND revision=?)
        AND NOT EXISTS(SELECT 1 FROM quay_fund_deals WHERE fund=? AND day=?)`,fund.id,day,profile,deal.id,VOTE_STAKE,voteId,writeId,profile,row.revision,fund.id,day),
      operation(`UPDATE quay_careers SET state_json=?,revision=revision+1
        WHERE profile=? AND revision=? AND EXISTS(SELECT 1 FROM quay_fund_votes WHERE fund=? AND day=? AND profile=? AND write_id=?)`,
        JSON.stringify({...row.state,balance:row.state.balance-VOTE_STAKE}),profile,row.revision,fund.id,day,profile,writeId),
    ]);
    if(!voted.changes){
      const retry=await storage.first('SELECT operation,deal FROM quay_fund_votes WHERE fund=? AND day=? AND profile=?',fund.id,day,profile);
      if(retry?.operation!==voteId||retry.deal!==deal.id)fail('FUND_VOTE_CLOSED');
    }
    return 'ลงคะแนนและสมทบเครดิตจำลองแล้ว';
  }
  if(body.type!=='fundSettle'||fund.founder!==profile)fail('FUND_OWNER_REQUIRED',403);
  const done=await storage.run(`INSERT OR IGNORE INTO quay_fund_deals(fund,day,deal,pledged,settled)
    SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM quay_fund_votes WHERE fund=? AND day=? AND deal=?)>=2
      AND COALESCE((SELECT SUM(stake) FROM quay_fund_votes WHERE fund=?),0)
        -COALESCE((SELECT SUM(pledged) FROM quay_fund_deals WHERE fund=?),0)>=?`,
    fund.id,day,deal.id,deal.cost,now,fund.id,day,deal.id,fund.id,fund.id,deal.cost);
  if(!done.changes&&(await storage.first('SELECT deal FROM quay_fund_deals WHERE fund=? AND day=?',fund.id,day))?.deal!==deal.id)fail('FUND_QUORUM_REQUIRED');
  return 'บันทึกดีลเข้าพอร์ตกองทุนจำลองแล้ว';
}
export async function applyCareerAction(identity,body,now=Date.now()){
  if(!uuid.test(body.operation||''))fail('INVALID_OPERATION',400);
  const row=await careerRow(identity.id);
  if(['fundCreate','fundJoin','fundVote','fundSettle'].includes(body.type)){
    const message=await fundAction(identity,body,row,now);
    return {...await careerView(identity,now),message};
  }
  const profile=identity.id;
  const prior=await storage.first('SELECT fingerprint,message FROM quay_career_operations WHERE profile=? AND operation=?',profile,body.operation);
  const fingerprint=digest(JSON.stringify(Object.keys(body).sort().map(key=>[key,body[key]])));
  if(prior){
    if(prior.fingerprint!==fingerprint)fail('INVALID_OPERATION',409);
    return {...await careerView(identity,now),message:prior.message};
  }
  const market=await marketSummary(identity);
  const update=careerAction(row.state,body,now,market.points);
  if(update.error)fail(update.error,422);
  const [saved]=await storage.batch([
    operation(`UPDATE quay_careers SET state_json=?,revision=revision+1,last_operation=?
      WHERE profile=? AND revision=? AND NOT EXISTS(SELECT 1 FROM quay_career_operations WHERE profile=? AND operation=?)`,
      JSON.stringify(update.state),body.operation,profile,row.revision,profile,body.operation),
    operation(`INSERT OR IGNORE INTO quay_career_operations(profile,operation,fingerprint,message,created)
      SELECT ?,?,?,?,? FROM quay_careers WHERE profile=? AND revision=? AND last_operation=?`,
      profile,body.operation,fingerprint,update.message,now,profile,row.revision+1,body.operation),
  ]);
  if(!saved.changes){
    const retry=await storage.first('SELECT fingerprint,message FROM quay_career_operations WHERE profile=? AND operation=?',profile,body.operation);
    if(retry?.fingerprint!==fingerprint)fail('CAREER_CHANGED');
  }
  return {...await careerView(identity,now),message:update.message};
}
