import assert from 'node:assert/strict';
import {test,after} from 'node:test';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {operation,storage} from '../../storage/database.mjs';
import {sharedDatabase} from '../../storage/sqlite.mjs';
import {CITY_SOCIAL_SCHEMA} from './schema.mjs';
import {tradeAtStall,stallDirectory} from './city-stalls.mjs';
import {pinResearchRoom,researchBoard,saveResearch} from './city-research.mjs';
import {publishBroadcast,recentGmBroadcasts} from '../broadcasts.mjs';
import {validateRadioClip} from '../radio-clip.mjs';
import {createRoRoom,listRoRooms} from '../ro-rooms.mjs';

const fixture=mkdtempSync(join(tmpdir(),'quay-social-'));
process.env.STORAGE_PROVIDER='sqlite';process.env.DATABASE_PATH=join(fixture,'city.sqlite');
after(()=>{sharedDatabase().close();rmSync(fixture,{recursive:true,force:true});});
async function player(){
  const id=randomUUID(),ts=new Date().toISOString(),member={id,line_id:id,display_name:id,trial_ends_at:new Date(Date.now()+86400000).toISOString()};
  await storage.run('INSERT INTO members(id,line_id,display_name,trial_ends_at,created_at,updated_at) VALUES(?,?,?,?,?,?)',id,id,id,member.trial_ends_at,ts,ts);
  await storage.run('INSERT INTO quay_profiles(id,member_id,x,y,last_visit) VALUES(?,?,0,0,?)','m:'+id,id,Date.now());
  return {id:'m:'+id,guest:false,room:'exchange',member};
}
const act=(who,body)=>tradeAtStall(who,{operationId:randomUUID(),...body});
async function item(owner,reserved=null){
  const id=randomUUID();
  await storage.run("INSERT INTO quay_items(id,kind,owner,room,x,y,reserved,item_level) VALUES(?,'compass',?,'exchange',0,0,?,1)",id,owner.id,reserved);
  return id;
}
test('migration parity and optional radio container validation',()=>{
  assert.equal(CITY_SOCIAL_SCHEMA.trim(),readFileSync('deploy/cloudflare/migrations/0039_city_social.sql','utf8').trim());
  assert.throws(()=>validateRadioClip({mime:'audio/webm',data:Buffer.from('not a media file').toString('base64')}),/INVALID_AUDIO/);
  assert.throws(()=>validateRadioClip({mime:'audio/ogg',data:'a'.repeat(360000)}),/INVALID_AUDIO/);
});
test('stall holds one item, transfers exactly once on concurrent purchases and preserves refinement',async()=>{
  const seller=await player(),a=await player(),b=await player(),id=await item(seller);
  const list={action:'list',operationId:randomUUID(),item:id,price:19,version:0};
  const original=await act(seller,list),row=original.rows.find(r=>r.own);
  assert.ok(row);assert.equal((await act(seller,list)).rows.filter(x=>x.own).length,1);
  const escrow=await storage.first('SELECT owner,reserved FROM quay_items WHERE id=?',id);
  assert.equal(escrow.owner,null);
  assert.equal(escrow.reserved,seller.id);
  const buy={action:'purchase',listing:row.id};
  const results=await Promise.allSettled([act(a,buy),act(b,buy)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const winner=results[0].status==='fulfilled'?a:b;await act(winner,buy);
  assert.equal((await stallDirectory(seller)).coins,119);assert.equal((await stallDirectory(winner)).coins,81);
  const owned=await storage.first('SELECT owner,reserved,item_level FROM quay_items WHERE id=?',id);
  assert.equal(owned.owner,winner.id);assert.equal(owned.reserved,null);assert.equal(owned.item_level,1);
});
test('seller can recover escrow, personal clues and equipped items cannot be sold',async()=>{
  const seller=await player(),id=await item(seller),clue=await item(seller,seller.id);
  const list=item=>act(seller,{action:'list',price:10,item,version:0});
  await assert.rejects(list(clue),/ITEM_UNAVAILABLE/);
  await storage.run('UPDATE quay_profiles SET equipped=? WHERE id=?',id,seller.id);
  await assert.rejects(list(id),/ITEM_UNAVAILABLE/);
  await storage.run('UPDATE quay_profiles SET equipped=NULL WHERE id=?',seller.id);
  const row=(await list(id)).rows.find(r=>r.own);
  await assert.rejects(act(seller,{action:'purchase',listing:row.id}),/TRADE_UNAVAILABLE/);
  await act(seller,{action:'cancel',listing:row.id});
  assert.equal((await storage.first('SELECT owner FROM quay_items WHERE id=?',id)).owner,seller.id);
  await assert.rejects(act({guest:true},{}),/LOGIN_REQUIRED/);
});
test('sellers can recover older listings after the public directory fills',async()=>{
  const seller=await player(),other=await player(),id=await item(seller);
  const listing=(await act(seller,{action:'list',item:id,price:10,version:0})).rows.find(row=>row.own);
  const newRows=Array.from({length:101},(_,n)=>{
    const key=randomUUID();
    return [
      operation("INSERT INTO quay_items(id,kind,room,x,y) VALUES(?,'lens',?,0,0)",key,'stall:'+key),
      operation("INSERT INTO quay_stalls(id,item,seller,alias,price,state,created) VALUES(?,?,?,'vendor',10,'open',?)",key,key,other.id,Date.now()+n+1),
    ];
  }).flat();
  await storage.batch(newRows);
  const lists=await stallDirectory(seller);
  assert.equal(lists.rows.length,101);
  assert.equal(lists.rows[0].id,listing.id);
  await storage.run('DELETE FROM members WHERE id=?',seller.member.id);
  assert.equal(await storage.first('SELECT id FROM quay_items WHERE id=?',id),null);
  await storage.batch([operation('DELETE FROM quay_items WHERE room IN (SELECT ?||id FROM quay_stalls WHERE seller=?)','stall:',other.id),
    operation('DELETE FROM members WHERE id=?',other.member.id)]);
});
test('research uses entitled closed values and retries a committed plan when the scanner changes',async t=>{
  const analyst=await player(),now=Date.now(),asOf=new Date(now-86400000).toISOString();
  t.mock.method(Date,'now',()=>now);
  const env=process.env.CANONICAL_DISPLAY_RIGHTS_JSON;
  t.after(()=>{if(env===undefined)delete process.env.CANONICAL_DISPLAY_RIGHTS_JSON;else process.env.CANONICAL_DISPLAY_RIGHTS_JSON=env;});
  process.env.CANONICAL_DISPLAY_RIGHTS_JSON=JSON.stringify({
    settrade:{status:'CONFIRMED',markets:['thai'],evidenceId:'test-rights',verifiedAt:asOf,validUntil:new Date(now+86400000).toISOString()},
  });
  const row=(symbol,extra={})=>({market:'thai',symbol,instrumentId:'THAI:'+symbol,providerId:'settrade',
    providerState:'READY',dataMode:'EOD',dataKind:'SCANNER_CANDIDATE',dataAsOf:asOf,closed:true,qualityVerified:true,data:{price:12},...extra});
  const load=async()=>[row('ONE'),row('TWO'),row('OPEN',{closed:false}),row('FUTURE',{dataAsOf:new Date(now+1000).toISOString()}),row('OTHER',{providerId:'yahoo'})];
  const board=await researchBoard(analyst,'thai',now,load);
  assert.deepEqual(board.rows.map(r=>r.symbol),['ONE','TWO']);
  const plan={market:'thai',chosen:'ONE',compared:'TWO',thesis:'Compare the two before the next close',asOf,comparedAsOf:asOf};
  await assert.rejects(saveResearch(analyst,{...plan,compared:'FUTURE'},now,load),/BOARD_CHANGED/);
  const saved=await saveResearch(analyst,plan,now,load);
  assert.equal(saved.note.chosen,'ONE');
  const missingFeed=()=>assert.fail('replay requested a new scan');
  assert.deepEqual(await saveResearch(analyst,plan,now,missingFeed),saved);
  await assert.rejects(saveResearch(analyst,{...plan,thesis:'A different thesis submitted in another tab'},now,missingFeed),/BOARD_CHANGED/);
});
test('GM voice and mission publishing authorize the owner and public rooms only',async()=>{
  const gm=await player(),other=await player();
  process.env.ADMIN_LINE_IDS=gm.member.line_id;
  const publicRoom=(await createRoRoom(gm.member,{title:'Market study',tag:'thai'})).roomId;
  const priv=(await createRoRoom(gm.member,{title:'Private topic',tag:'thai',isPrivate:true})).roomId;
  await assert.rejects(pinResearchRoom(other,publicRoom),/GM_OWNER_ONLY/);
  await assert.rejects(pinResearchRoom(gm,priv),/ROOM_NOT_FOUND/);
  await pinResearchRoom(gm,publicRoom);
  const room=(await listRoRooms(other.member)).find(r=>r.id===publicRoom);
  assert.ok(room.actorId);assert.ok(!(await listRoRooms(other.member)).some(r=>r.id===priv));
  const clip={mime:'audio/ogg',data:Buffer.concat([Buffer.from('OggS'),Buffer.alloc(24)]).toString('base64')};
  const order={text:'ทดสอบสถานี',requestId:randomUUID(),linkedRoom:publicRoom,expectedCost:0,clip,siteWide:true};
  await assert.rejects(publishBroadcast(other.member,order),/GM_OWNER_ONLY/);
  await assert.rejects(publishBroadcast(gm.member,{...order,linkedRoom:priv}),/ROOM_NOT_FOUND/);
  const sent=await publishBroadcast(gm.member,order);assert.equal((await publishBroadcast(gm.member,order)).seq,sent.seq);
  const feed=(await recentGmBroadcasts()).find(r=>r.seq===sent.seq);
  assert.equal(feed.hasAudio,1);assert.equal(feed.linkedRoom,publicRoom);
  const locked=await researchBoard({id:'guest',guest:true,member:null},'us',Date.now(),()=>assert.fail('guest requested data'));
  assert.equal(locked.status,'LOCKED');
  delete process.env.ADMIN_LINE_IDS;
});
