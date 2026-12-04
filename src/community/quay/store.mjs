import { randomUUID } from 'node:crypto';
import { storage, operation } from '../../storage/database.mjs';
import { RequestError } from '../../security/request-guard.mjs';
import { defaultAppearance, guestPresenceLook, readAppearance } from '../appearance.mjs';
import { resolveMemberContext } from '../plaza-access.mjs';
import { distance, spawn, travelAt } from './terrain.mjs';
import { missions, sources, station } from './catalog.mjs';
import { opaqueId } from './session.mjs';
import { activityState, characterProgress, rewardAction } from './rewards.mjs';
import { arriveInZone, changeMotion, crowd, currentWalker, reserveDestination, enterWalker, roomState, roomVersion, switchChannel } from './players.mjs';

const PERIOD=15*60_000;
const DAY=86400000;
const LIMIT=24;
const fail=(code,status=409)=>{throw new RequestError(code,status);};
let cleaned=0;
async function prepareRoom(identity,now) {
  const room=roomState(identity.room,now);
  const cycle=Math.floor(now/PERIOD);
  if(room.cycle!==cycle) {
    await storage.batch(sources.map((slot,i)=>operation(
      'INSERT OR IGNORE INTO quay_items(id,kind,room,x,y,expires) VALUES(?,?,?,?,?,?)',
      opaqueId(identity.room,cycle,i),slot.kind,identity.room,slot.x,slot.y,(cycle+1)*PERIOD)));
    room.cycle=cycle;
  }
  if(now-cleaned>3600000) {
    await storage.batch([operation('DELETE FROM quay_items WHERE owner IS NULL AND expires IS NOT NULL AND expires<=?',now),
      operation('DELETE FROM quay_items WHERE room IN (SELECT id FROM quay_profiles WHERE member_id IS NULL AND last_visit<?)',now-7*DAY),
      operation('DELETE FROM quay_profiles WHERE member_id IS NULL AND last_visit<?',now-7*DAY)]);
    cleaned=now;
  }
}
async function accountLook(identity,profile) {
  if(identity.guest) return {...guestPresenceLook(profile.guest_look ? readAppearance(profile.guest_look) : defaultAppearance),
    alias:profile.guest_look ? readAppearance(profile.guest_look).alias || 'นักเดินทาง' : 'นักเดินทาง'};
  const [ctx,row]=await Promise.all([resolveMemberContext(identity.member),storage.first('SELECT appearance FROM community_avatars WHERE member_id=?',identity.member.id)]);
  const look=readAppearance(row?.appearance,ctx?.gm?.kind);
  return {...look,alias:look.alias || identity.member.display_name || 'นักเดินทาง'};
}
export async function enterDistrict(identity,now=Date.now()) {
  await storage.run('INSERT INTO quay_profiles(id,member_id,x,y,last_visit) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET last_visit=excluded.last_visit',
    identity.id,identity.member?.id??null,spawn.x,spawn.y,now);
  const profile=await storage.first('SELECT * FROM quay_profiles WHERE id=?',identity.id);
  const [look,progress]=await Promise.all([accountLook(identity,profile),characterProgress(identity)]);
  enterWalker(identity,profile,look,now).progress=progress;
  return districtSnapshot(identity,'',now);
}
export async function districtSnapshot(identity,known='',now=Date.now()) {
  const actor=currentWalker(identity,now);
  // A completed route writes one checkpoint. Idle presence polls do not write player coordinates.
  const sequence=actor.seq;
  if(!actor.travelling && actor.savedSeq!==sequence && now>=actor.route.start+actor.route.duration) {
    const point=travelAt(actor.route,now);
    await storage.run('UPDATE quay_profiles SET x=?, y=?, last_visit=? WHERE id=? AND district=? AND last_visit<=?',point.x,point.y,now,identity.id,actor.zone,now);
    actor.savedSeq=Math.max(actor.savedSeq,sequence);
  }
  await prepareRoom(identity,now);
  const date=new Date(now+7*3600000).toISOString().slice(0,10);
  const version=roomVersion(identity.room,now)+'-'+date+'-'+actor.zone;
  const view={...crowd(identity,actor,now),version};
  if(version===known) return view;
  const [ground,bag,contracts,activity]=await Promise.all([
    storage.all('SELECT id,kind,x,y,version,item_level AS itemLevel,(reserved IS NOT NULL) AS bound FROM quay_items WHERE room=? AND district=? AND owner IS NULL AND (reserved IS NULL OR reserved=?) AND (expires IS NULL OR expires>?) ORDER BY (reserved IS NOT NULL) DESC,id LIMIT 120',identity.room,actor.zone,identity.id,now),
    storage.all('SELECT id,kind,version,item_level AS itemLevel,(reserved IS NOT NULL) AS bound FROM quay_items WHERE owner=? ORDER BY kind,id',identity.id),
    storage.all('SELECT mission AS id,accepted,completed FROM quay_contracts WHERE profile=? ORDER BY accepted',identity.id),
    activityState(identity,now),
  ]);
  return {...view,ground,bag,contracts,...activity};
}
function tokenId(body) {
  if(typeof body.item!=='string'||!/^[a-f0-9]{28}$/.test(body.item)||!Number.isSafeInteger(body.version)||body.version<0) fail('BAD_ITEM',400);
}
async function transfer(identity,body,here,now,zone) {
  tokenId(body);
  if(body.type==='pickup') {
    const row=await storage.first('SELECT x,y FROM quay_items WHERE id=? AND room=? AND district=? AND owner IS NULL AND (reserved IS NULL OR reserved=?)',body.item,identity.room,zone,identity.id);
    if(!row) fail('ALREADY_TAKEN');
    if(distance(here,row)>64) fail('TOO_FAR');
    // Mission evidence has a reserved slot, even when the regular satchel is full.
    const result=await storage.run(`UPDATE quay_items SET owner=?,version=version+1,expires=NULL WHERE id=? AND version=? AND room=? AND district=?
      AND owner IS NULL AND (reserved IS NULL OR reserved=?) AND (expires IS NULL OR expires>?)
      AND (reserved IS NOT NULL OR (SELECT count(*) FROM quay_items WHERE owner=? AND reserved IS NULL)<?)`,
      identity.id,body.item,body.version,identity.room,zone,identity.id,now,identity.id,LIMIT);
    if(!result.changes) fail('ITEM_CHANGED_OR_BAG_FULL');
  } else {
    const [result]=await storage.batch([
      operation("UPDATE quay_items SET owner=NULL,x=?,y=?,district=?,version=version+1,expires=CASE WHEN reserved IS NULL THEN ? ELSE NULL END WHERE id=? AND owner=? AND version=? AND room=? AND (reserved IS NULL OR ?='quay')",
        here.x,here.y,zone,now+DAY,body.item,identity.id,body.version,identity.room,zone),
      operation('UPDATE quay_profiles SET equipped=NULL WHERE id=? AND equipped=? AND NOT EXISTS(SELECT 1 FROM quay_items WHERE id=? AND owner=?)',
        identity.id,body.item,body.item,identity.id),
    ]);
    if(!result.changes) fail('ITEM_CHANGED');
  }
}
async function contract(identity,body,here,now) {
  const mission=missions.find(m=>m.id===body.mission);
  if(!mission) fail('BAD_MISSION',400);
  const clue=opaqueId(identity.id,mission.id,'evidence');
  if(body.type==='accept') {
    await storage.batch([operation('INSERT OR IGNORE INTO quay_contracts(profile,mission,accepted) VALUES(?,?,?)',identity.id,mission.id,now),
      operation(`INSERT OR IGNORE INTO quay_items(id,kind,room,x,y,reserved) SELECT ?,?,?,?,?,? WHERE EXISTS
        (SELECT 1 FROM quay_contracts WHERE profile=? AND mission=? AND completed IS NULL)`,
        clue,mission.kind,identity.room,mission.point.x,mission.point.y,identity.id,identity.id,mission.id)]);
    return;
  }
  const previous=await storage.first('SELECT completed FROM quay_contracts WHERE profile=? AND mission=?',identity.id,mission.id);
  if(previous?.completed!=null) return;
  if(!previous) fail('ACCEPT_FIRST');
  if(distance(here,station)>72) fail('VISIT_REGISTRAR');
  if(body.answer!==mission.correct) fail('TRY_ANSWER',422);
  const receipt=randomUUID();
  const gated='EXISTS(SELECT 1 FROM quay_contracts WHERE profile=? AND mission=? AND receipt=?)';
  const gate=[identity.id,mission.id,receipt];
  const changes=[
    operation('UPDATE quay_contracts SET completed=?,receipt=? WHERE profile=? AND mission=? AND completed IS NULL AND EXISTS(SELECT 1 FROM quay_items WHERE id=? AND owner=?)',now,receipt,identity.id,mission.id,clue,identity.id),
    operation('DELETE FROM quay_items WHERE id=? AND owner=? AND '+gated,clue,identity.id,...gate),
    operation('INSERT OR IGNORE INTO quay_items(id,kind,room,x,y,owner) SELECT ?,?,?,?,?,? WHERE '+gated,opaqueId(identity.id,mission.id,'reward'),mission.reward,identity.room,here.x,here.y,identity.id,...gate),
  ];
  if(!identity.guest) changes.push(operation("INSERT OR IGNORE INTO community_owned_items(member_id,item_type,item_id,source,acquired_at) SELECT ?,'badge',?,'quay-contract',? WHERE "+gated,identity.member.id,'quay-'+mission.id,new Date(now).toISOString(),...gate));
  const [done]=await storage.batch(changes);
  if(!done.changes && !(await storage.first('SELECT completed FROM quay_contracts WHERE profile=? AND mission=?',identity.id,mission.id))?.completed) fail('NEED_EVIDENCE');
}
export async function districtAction(identity,body,now=Date.now()) {
  const actor=currentWalker(identity,now);
  const here=travelAt(actor.route,now);
  if(body.type==='travel') {
    const {next,release}=reserveDestination(actor,body.district,now);
    try {
      const saved=await storage.run('UPDATE quay_profiles SET district=?,x=?,y=?,last_visit=? WHERE id=? AND district=?',
        next.id,next.arrival.x,next.arrival.y,now,identity.id,actor.zone);
      if(!saved.changes) fail('VISIT_CITY_GATE');
      arriveInZone(identity,actor,next,now);
    } finally {release();}
    return districtSnapshot(identity,'',now);
  }
  if(actor.travelling) fail('VISIT_CITY_GATE');
  if(body.type==='channel') {
    switchChannel(identity,actor,body.channel,now);
    return {...crowd(identity,actor,now),version:roomVersion(identity.room,now)};
  }
  if(['move','stop','rest','emote'].includes(body.type)) {
    changeMotion(actor,body,now);
    return {...crowd(identity,actor,now),version:roomVersion(identity.room,now)};
  }
  if(body.type==='look') {
    if(identity.guest) {
      const safe=guestPresenceLook(body.look);
      safe.alias=String(body.look?.alias || 'นักเดินทาง').replace(/[\u0000-\u001f]/g,'').slice(0,24);
      await storage.run('UPDATE quay_profiles SET guest_look=? WHERE id=?',JSON.stringify(safe),identity.id);
    }
    actor.look=await accountLook(identity,await storage.first('SELECT guest_look FROM quay_profiles WHERE id=?',identity.id));
  } else if(['pickup','drop'].includes(body.type)) {
    await transfer(identity,body,here,now,actor.zone);
    if(body.type==='pickup') actor.pickupAt=now;
  }
  else if(['accept','submit'].includes(body.type)) {
    if(actor.zone!=='quay') fail('VISIT_REGISTRAR');
    await contract(identity,body,here,now);
  }
  else if(['openBox','upgrade','equip','guess'].includes(body.type)) await rewardAction(identity,body,here,now);
  else fail('BAD_ACTION',400);
  if(['submit','equip','upgrade','drop'].includes(body.type)) actor.progress=await characterProgress(identity);
  await storage.run('UPDATE quay_profiles SET x=?,y=?,last_visit=? WHERE id=? AND district=? AND last_visit<=?',here.x,here.y,now,identity.id,actor.zone,now);
  roomState(identity.room,now).revision++;
  return districtSnapshot(identity,'',now);
}
