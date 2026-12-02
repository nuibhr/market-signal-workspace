import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {storage} from '../../storage/database.mjs';
import {sharedDatabase} from '../../storage/sqlite.mjs';
import {marketBoard,submitMarketPlan} from './market-board.mjs';
import {validateMarketPlan,marketMilestone,marketTaskFor} from './market-exercise.mjs';
import {candleClosedAt} from '../../market-data/delayed-candles.mjs';

const path=mkdtempSync(join(tmpdir(),'market-board-'));
process.env.STORAGE_PROVIDER='sqlite';process.env.DATABASE_PATH=join(path,'city.sqlite');
after(()=>{sharedDatabase().close();rmSync(path,{recursive:true,force:true});});
const now=Date.now(), last=new Date(now-2*86400000).toISOString().slice(0,10);
const asOf=new Date(candleClosedAt({time:last},'1d','thai')).toISOString();
const registry={yahoo:{markets:['thai'],status:'CONFIRMED',evidenceId:'test-fixture',verifiedAt:new Date(now-60*86400000).toISOString(),validUntil:new Date(now+10*86400000).toISOString()}};
const bars=Array.from({length:24},(_,i)=>({time:new Date(Date.parse(last)-(23-i)*86400000).toISOString().slice(0,10),open:25,high:26,low:24,close:25+i*.02,volume:1000+i}));
const input=(symbol,providerId='yahoo',stamp=asOf)=>({market:'thai',symbol,instrumentId:'THAI:'+symbol,providerId,providerState:'READY',dataMode:'EOD',
  dataKind:'DAILY_BAR',available:true,qualityVerified:true,closed:true,fallback:false,dataAsOf:stamp,data:{price:25,bars,timeframe:'1d'}});
const source=async()=>[input('PTT'),input('AOT'),input('CPALL'),input('KTB','settrade'),input('KBANK','yahoo',new Date(now+86400000).toISOString())];
const plan={pair:['PTT','AOT'],symbol:'AOT',capital:100000,riskPercent:1,entry:28,stop:27.6,target:29,reason:'เลือกเปรียบเทียบวอลุ่มและรอปิดเหนือแนวต้านเดิม'};
async function member(id,trial=true){
  const started=new Date(now-86400000).toISOString(),expires=new Date(now+86400000).toISOString();
  await storage.run('INSERT INTO members(id,line_id,display_name,created_at,updated_at,trial_ends_at) VALUES(?,?,?,?,?,?)',id,id,id,started,started,trial?expires:null);
  await storage.run('INSERT INTO quay_profiles(id,member_id,x,y,last_visit) VALUES(?,?,?,?,?)','m:'+id,id,0,0,now);
  return {id:'m:'+id,member:{id,trial_ends_at:trial?expires:null}};
}
test('uses the existing entitlement projection, closed aligned EOD data, and never returns restricted providers',async()=>{
  process.env.CANONICAL_DISPLAY_RIGHTS_JSON=JSON.stringify(registry);
  const a=await member('board-permitted'),guest=await member('board-unentitled',false);
  const deny=await marketBoard(guest,now,()=>{throw Error('guest must not load scan');});
  assert.equal(deny.status,'LOCKED');assert.ok(!('board' in deny));
  const feed=await marketBoard(a,now,source);
  assert.deepEqual(feed.board.rows.map(row=>row.symbol),['PTT','AOT','CPALL']);
  assert.ok(feed.board.rows.every(row=>row.asOf===asOf&&row.relativeVolume>1));
  assert.equal((await marketBoard(a,now,async()=>[input('PTT'),input('AOT','settrade')])).status,'UNAVAILABLE');
  process.env.CANONICAL_DISPLAY_RIGHTS_JSON='{}';
  await assert.rejects(submitMarketPlan(a,{...plan,board:feed.board.id},now),/BOARD_CHANGED/);
});
test('a player authors their own risk plan and earns at most one reward per source session',async()=>{
  process.env.CANONICAL_DISPLAY_RIGHTS_JSON=JSON.stringify(registry);
  const a=await member('board-award'),other=await member('board-other');
  const feed=await marketBoard(a,now,source);
  const entry={...plan,board:feed.board.id};
  await assert.rejects(submitMarketPlan(a,{...entry,pair:['PTT','PTT']},now),/CHOOSE_TWO/);
  await assert.rejects(submitMarketPlan(a,{...entry,stop:29},now),/INVALID_LEVELS/);
  const result=await Promise.all([submitMarketPlan(a,entry,now),submitMarketPlan(a,{...entry,entry:28.5},now)]);
  assert.equal(result[0].progress.points,100);
  assert.equal(result[0].journal.length,1);assert.deepEqual(result[0].journal,result[1].journal);
  assert.equal((await marketBoard(other,now,source)).journal.length,0);
  const tomorrow=now+86400000,next=await marketBoard(a,tomorrow,source);
  await assert.rejects(submitMarketPlan(a,entry,tomorrow),/BOARD_CHANGED/);
  const second=await submitMarketPlan(a,{...entry,board:next.board.id},tomorrow);
  assert.equal(second.progress.points,100);assert.equal(second.journal[0].points,0);
  assert.notEqual(marketTaskFor(feed.day).id,marketTaskFor(next.day).id);
  assert.equal(marketMilestone(500).form,1);assert.equal(marketMilestone(1500).form,2);
  assert.equal(validateMarketPlan({...entry,capital:500},feed.board.rows).error,'INSUFFICIENT_LOT');
});
