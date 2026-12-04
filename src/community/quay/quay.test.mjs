import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {storage,withD1Database} from '../../storage/database.mjs';
import {sharedDatabase} from '../../storage/sqlite.mjs';
import {QUAY_SCHEMA,FIELD_REWARDS_SCHEMA,MARKET_QUEST_SCHEMA,CITY_CAREER_SCHEMA} from './schema.mjs';
import {quayIdentity} from './session.mjs';
import {enterDistrict,districtSnapshot,districtAction} from './store.mjs';
import {makeTravel,travelAt,walkable,clearSegment,inDirection,distance,spawn,WORLD} from './terrain.mjs';
import {missions,station,restSpot,workshops,cityZones,researchDesk} from './catalog.mjs';
import {crowd,enterWalker} from './players.mjs';
import {POST,GET} from '../../app/api/community/quay/route.js';

const dir=mkdtempSync(join(tmpdir(),'quay-db-'));
process.env.DATABASE_PATH=join(dir,'test.sqlite');process.env.STORAGE_PROVIDER='sqlite';process.env.APP_ORIGIN='http://localhost:3210';
after(()=>{sharedDatabase().close();rmSync(dir,{recursive:true,force:true});});
const now=Math.floor(Date.now()/900000)*900000+6000;
const timeFor=(view,at)=>at+Math.ceil(view.self.route.duration)+2;
const walk=(id,to,at)=>districtAction(id,{type:'move',x:to.x,y:to.y},at);
async function member(id) {
  await storage.run('INSERT INTO members(id,line_id,display_name,created_at,updated_at) VALUES(?,?,?,?,?)',id,id,id,'2026-12-02','2026-12-02');
  return quayIdentity({id,display_name:id},null);
}
test('step distance is direction-independent, routes accelerate and never travel through the fountain or benches',()=>{
  for(const [dx,dy] of [[1,0],[0,1],[-1,1]]) assert.ok(Math.abs(distance(spawn,inDirection(spawn,dx,dy))-WORLD.stride)<.01);
  const start={x:520,y:420},goal={x:1000,y:420};
  assert.equal(clearSegment(start,goal),false);
  const r=makeTravel(start,goal,510);assert.ok(r.path.length>2);
  const p=travelAt(r,510);assert.equal(p.x,start.x);
  for(let i=0;i<=r.duration;i+=20) assert.ok(walkable(travelAt(r,510+i)));
  assert.equal(travelAt(r,510+r.duration+1).moving,false);
  assert.ok(Math.abs(travelAt(r,510+r.duration+1).x-goal.x)<.001);
  assert.ok(distance(start,travelAt(r,520))<1);
  const blocked=makeTravel(start,{x:750,y:425},0);assert.ok(walkable(blocked.path.at(-1)));
  for(const target of [restSpot,station,...workshops,...missions.map(m=>m.point)]) {
    assert.ok(walkable(target));
    assert.ok(distance(makeTravel(spawn,target,0).path.at(-1),target)<.01);
  }
});
test('migration and guest isolation, actor authority, HTTP origin and reconnect',async()=>{
  assert.equal(QUAY_SCHEMA.trim(),readFileSync('deploy/cloudflare/migrations/0034_investor_quay.sql','utf8').trim());
  const a=quayIdentity(null,null,true),b=quayIdentity({id:'demo',demo:true},null,true);
  assert.notEqual(a.room,b.room);assert.deepEqual(quayIdentity(null,a.issued).id,a.id);
  assert.equal(quayIdentity(null,a.issued,true).issued,a.issued);
  const v=await enterDistrict(a,now);await enterDistrict(b,now);assert.equal((await districtSnapshot(a,'',now)).peers.length,0);
  await assert.rejects(districtAction(b,{type:'pickup',item:v.ground[0].id,version:0},now),/ALREADY_TAKEN/);
  await assert.rejects(walk(a,{x:Infinity,y:0},now),/BAD_DESTINATION/);
  const payload=await walk(a,station,now);await assert.rejects(districtAction(a,{type:'rest',pose:'sleeping'},now+1),/VISIT_BENCH/);
  assert.ok(distance(travelAt(payload.self.route,now+10),spawn)<1);
  const settled=timeFor(payload,now);
  await districtSnapshot(a,'',settled);
  await assert.rejects(districtSnapshot(a,'',settled+111000),/REJOIN/);
  const reentered=await enterDistrict(a,settled+111000);
  assert.ok(distance(reentered.self.route.path[0],station)<1);
  const res=await POST(new Request('http://localhost:3210/api/community/quay',{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:'{"type":"enter"}'}));
  assert.equal(res.status,403);assert.equal((await GET(new Request('http://localhost:3210/api/community/quay'))).status,409);
});
test('two residents racing for one item get exactly one copy; drop and stale retry respect item revision',async()=>{
  const a=await member('quay-a'),b=await member('quay-b');const first=await enterDistrict(a,now);await enterDistrict(b,now);
  assert.equal((await districtSnapshot(a,'',now)).peers.length,1);
  const lens=first.ground.find(i=>i.kind==='lens');const t=timeFor(await walk(a,lens,now),now);await walk(b,lens,now);
  const pickup={type:'pickup',item:lens.id,version:lens.version};
  const results=await Promise.allSettled([districtAction(a,pickup,t),districtAction(b,pickup,t)]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const owner=results[0].status==='fulfilled'?a:b,other=owner===a?b:a;
  assert.equal((await districtSnapshot(other,'',t)).peers.find(p=>p.pickupAt===t)?.pickupAt,t);
  const owned=(await districtSnapshot(owner,'',t)).bag.find(i=>i.id===lens.id);assert.equal(owned.version,1);
  await districtAction(owner,{type:'drop',item:lens.id,version:1},t);
  await assert.rejects(districtAction(owner,{type:'drop',item:lens.id,version:1},t),/ITEM_CHANGED/);
  await assert.rejects(districtAction(other,pickup,t),/ITEM_CHANGED_OR_BAG_FULL/);
  const taken=await districtAction(other,{...pickup,version:2},t+1);assert.ok(taken.bag.find(i=>i.id===lens.id));
  assert.ok(!(await districtSnapshot(owner,'',t+1)).bag.some(i=>i.id===lens.id));
});
async function contractJourney(identity,at){
  const m=missions[0];
  await enterDistrict(identity,at);
  const accept={type:'accept',mission:m.id};let view=await districtAction(identity,accept,at);
  const clue=view.ground.find(i=>i.bound&&i.kind===m.kind);assert.ok(clue);
  await assert.rejects(districtAction(identity,{type:'pickup',item:clue.id,version:0},at),/TOO_FAR/);
  const motion=await walk(identity,clue,at);
  await assert.rejects(districtAction(identity,{type:'pickup',item:clue.id,version:0},at+5),/TOO_FAR/);
  at=timeFor(motion,at);await districtAction(identity,{type:'pickup',item:clue.id,version:0},at);
  const submit={type:'submit',mission:m.id,answer:m.correct};
  await assert.rejects(districtAction(identity,submit,at),/VISIT_REGISTRAR/);
  at=timeFor(await walk(identity,station,at),at);
  await assert.rejects(districtAction(identity,{...submit,answer:0},at),/TRY_ANSWER/);
  await Promise.all([districtAction(identity,submit,at),districtAction(identity,submit,at)]);
  await districtAction(identity,accept,at+1);
  view=await enterDistrict(identity,at+2);
  assert.ok(view.contracts.find(c=>c.id===m.id).completed);assert.equal(view.bag.filter(i=>i.kind===m.reward).length,1);
  assert.equal(view.ground.filter(i=>i.id===clue.id).length,0);assert.equal(view.bag.filter(i=>i.id===clue.id).length,0);
}
test('member contract takes evidence and grants one durable reward and account badge',async()=>{
  const id=await member('quay-scribe');
  await contractJourney(id,now);
  assert.equal((await storage.first("SELECT count(*) AS n FROM community_owned_items WHERE member_id=? AND source='quay-contract'",id.member.id)).n,1);
});
test('a guest completes the volume and allocation field contracts using their own clues',async()=>{
  const id=quayIdentity(null,null,true);
  let at=now, view=await enterDistrict(id,at);
  for(const mission of missions.slice(1)) {
    view=await districtAction(id,{type:'accept',mission:mission.id},at);
    const clue=view.ground.find(item=>item.bound&&item.kind===mission.kind);
    at=timeFor(await walk(id,clue,at),at);
    await districtAction(id,{type:'pickup',item:clue.id,version:clue.version},at);
    at=timeFor(await walk(id,station,at),at);
    view=await districtAction(id,{type:'submit',mission:mission.id,answer:mission.correct},at);
    assert.ok(view.contracts.find(entry=>entry.id===mission.id)?.completed);
    assert.ok(view.bag.some(item=>item.kind===mission.reward));
  }
  assert.equal(view.bag.length,2);
});
test('field boxes, cosmetic upgrades and the daily simulator cannot be rerolled or duplicated',async()=>{
  assert.equal(FIELD_REWARDS_SCHEMA.trim(),readFileSync('deploy/cloudflare/migrations/0035_quay_field_rewards.sql','utf8').trim());
  const id=quayIdentity(null,null,true);
  await contractJourney(id,now);
  const command={type:'openBox',mission:'risk'};
  const at=now+20_000;
  const [first,second]=await Promise.all([districtAction(id,command,at),districtAction(id,command,at)]);
  assert.deepEqual(first.boxes,second.boxes);
  assert.equal(first.boxes.length,1);
  assert.equal(first.self.progress.rank,'scout');
  const material=first.ground.find(i=>i.kind==='lens');
  const arrived=timeFor(await walk(id,material,at),at);
  await districtAction(id,{type:'pickup',item:material.id,version:material.version},arrived);
  const compass=first.bag.find(i=>i.kind==='compass');
  const upgrade={type:'upgrade',item:compass.id,version:compass.version};
  const outcomes=await Promise.allSettled([districtAction(id,upgrade,arrived),districtAction(id,upgrade,arrived)]);
  assert.equal(outcomes.filter(result=>result.status==='fulfilled').length,1);
  const equipped=await districtAction(id,{type:'equip',item:compass.id},arrived);
  assert.equal(equipped.self.progress.relic.itemLevel,1);
  const dropped=await districtAction(id,{type:'drop',item:compass.id,version:compass.version+1},arrived);
  assert.equal(dropped.self.progress.relic,null);
  assert.equal(dropped.ground.find(item=>item.id===compass.id).itemLevel,1);
  const pick=await districtAction(id,{type:'guess',round:'morning',digit:4},arrived);
  const retry=await districtAction(id,{type:'guess',round:'morning',digit:8},arrived+1);
  assert.deepEqual(pick.picks,retry.picks);
  assert.equal(retry.picks[0].digit,4);
});
test('the city gate requires arrival, isolates presence and items by district, and survives reconnect',async()=>{
  assert.equal(MARKET_QUEST_SCHEMA.trim(),readFileSync('deploy/cloudflare/migrations/0036_city_market_quests.sql','utf8').trim());
  const a=await member('city-travel-a'),b=await member('city-travel-b');
  await enterDistrict(a,now);await enterDistrict(b,now);
  await assert.rejects(districtAction(a,{type:'travel',district:'market'},now),/VISIT_CITY_GATE/);
  const aStart=await districtSnapshot(a,'',now);
  const drop=aStart.ground.find(item=>item.kind==='lens');
  const grabbedAt=timeFor(await walk(a,drop,now),now);
  await districtAction(a,{type:'pickup',item:drop.id,version:drop.version},grabbedAt);
  const at=timeFor(await walk(a,cityZones.quay.gate,grabbedAt),grabbedAt);
  const moved=await districtAction(a,{type:'travel',district:'market'},at);
  assert.equal(moved.district,'market');assert.equal(moved.peers.length,0);
  assert.equal((await districtSnapshot(b,'',at)).peers.some(peer=>peer.id===moved.self.id),false);
  await assert.rejects(districtAction(a,{type:'accept',mission:'risk'},at),/VISIT_REGISTRAR/);
  await districtAction(a,{type:'drop',item:drop.id,version:drop.version+1},at);
  assert.equal((await districtSnapshot(b,'',at)).ground.some(item=>item.id===drop.id),false);
  const reconnect=await enterDistrict(a,at+115000);
  assert.equal(reconnect.district,'market');
  assert.ok(walkable(researchDesk,'market')&&clearSegment(cityZones.market.arrival,researchDesk,'market'));
  assert.ok(reconnect.ground.some(item=>item.id===drop.id));
});
test('district caps one hundred active residents and each viewer receives a bounded nearby roster',()=>{
  const resident=i=>({id:'capacity-'+i,room:'capacity-room',guest:false});
  const first=enterWalker(resident(0),{district:'market',...cityZones.market.spawn},{alias:'แรก'},now);
  for(let i=1;i<100;i++) enterWalker(resident(i),{district:'market',...cityZones.market.spawn},{alias:'ทดสอบ'},now);
  assert.throws(()=>enterWalker(resident(101),{district:'market',...cityZones.market.spawn},{alias:'เกิน'},now),/DISTRICT_FULL/);
  const snapshot=crowd(resident(0),first,now);
  assert.equal(snapshot.districtCount,100);
  assert.equal(snapshot.peers.length,30);
  assert.ok(Buffer.byteLength(JSON.stringify(snapshot))<24000);
});
test('native D1 migration and isolated guest contract transaction survive retries',async()=>{
  const {getPlatformProxy}=await import('wrangler');
  const proxy=await getPlatformProxy({configPath:'deploy/cloudflare/wrangler.local.jsonc',persist:false});
  try {
    await proxy.env.DB.prepare('CREATE TABLE members(id TEXT PRIMARY KEY)').run();
    for(const sql of (QUAY_SCHEMA+FIELD_REWARDS_SCHEMA+MARKET_QUEST_SCHEMA+CITY_CAREER_SCHEMA).split(';').map(i=>i.trim()).filter(Boolean)) await proxy.env.DB.prepare(sql).run();
    await withD1Database(proxy.env.DB,()=>contractJourney(quayIdentity(null,null,true),now));
  } finally {await proxy.dispose();}
});
