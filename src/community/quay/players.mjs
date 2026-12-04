import { RequestError } from '../../security/request-guard.mjs';
import { makeTravel, travelAt, walkable, distance } from './terrain.mjs';
import { cityZones, otherZone, restSpot } from './catalog.mjs';
import { opaqueId } from './session.mjs';
const state=globalThis[Symbol.for('nugaom.quay.v2')] ??= {actors:new Map(),rooms:new Map(),populations:new Map(),reservations:new Map(),epoch:opaqueId(Date.now(),Math.random())};
const ACTIVE_MS=110000;
const CHANNELS=[1,2,3,4,5];
const populationKey=(room,zone,channel=1)=>channel===1?room+':'+zone:`${room}:${zone}:ch${channel}`;
function population(room,zone,channel=1) {
  const key=populationKey(room,zone,channel);
  if(!state.populations.has(key)) state.populations.set(key,new Set());
  return state.populations.get(key);
}
function removeResident(actor,id) {
  const key=populationKey(actor.room,actor.zone,actor.channel||1);
  const people=state.populations.get(key);
  people?.delete(id);
  if(!people?.size) state.populations.delete(key);
}
function guardCapacity(room,zone,now,channel=1) {
  const people=population(room,zone,channel);
  let active=state.reservations.get(populationKey(room,zone,channel))||0;
  for(const id of people) if(now-state.actors.get(id)?.seen<ACTIVE_MS) active++;
  if(active>=100) throw new RequestError('DISTRICT_FULL',429);
}
export function enterWalker(identity,profile,look,now) {
  const existing=state.actors.get(identity.id);
  if(existing && now-existing.seen<ACTIVE_MS) { existing.look=look;existing.seen=now;return existing; }
  for(const [id,actor] of state.actors) if(now-actor.seen>=ACTIVE_MS) {
    removeResident(actor,id);
    state.actors.delete(id);
  }
  for(const [id,room] of state.rooms) if(now-room.seen>3600000) state.rooms.delete(id);
  const zone=cityZones[profile.district]?.id??'quay';
  const channel=1;
  guardCapacity(identity.room,zone,now,channel);
  const start=walkable(profile,zone) ? {x:profile.x,y:profile.y} : cityZones[zone].spawn;
  const actor={publicId:opaqueId(identity.id),room:identity.room,zone,channel,look,route:makeTravel(start,start,now,undefined,zone),seq:0,savedSeq:0,pickupAt:0,pose:'standing',mood:'',moodUntil:0,seen:now};
  state.actors.set(identity.id,actor);
  population(identity.room,zone,channel).add(identity.id);
  return actor;
}
export function switchChannel(identity,actor,nextChannel,now) {
  const ch=Number(nextChannel);
  if(!CHANNELS.includes(ch)) throw new RequestError('BAD_CHANNEL',400);
  if((actor.channel||1)===ch) return actor;
  guardCapacity(identity.room,actor.zone,now,ch);
  removeResident(actor,identity.id);
  actor.channel=ch;
  actor.seen=now;
  population(identity.room,actor.zone,ch).add(identity.id);
  return actor;
}
export function currentWalker(identity,now) {
  const actor=state.actors.get(identity.id);
  if(!actor || now-actor.seen>=ACTIVE_MS) throw new RequestError('REJOIN',409);
  actor.seen=now; return actor;
}
export function roomState(room,now) {
  let entry=state.rooms.get(room);
  if(!entry){entry={revision:0,cycle:-1,seen:now};state.rooms.set(room,entry);}
  entry.seen=now;return entry;
}
export function roomVersion(room,now) {
  const entry=roomState(room,now);
  return state.epoch+'-'+entry.cycle+'-'+entry.revision;
}
export function changeMotion(actor,action,now) {
  const here=travelAt(actor.route,now);
  const square={x:here.x,y:here.y};
  if(action.type==='move' && (!Number.isFinite(action.x)||!Number.isFinite(action.y)||action.x<0||action.x>1500||action.y<0||action.y>1000)) throw new RequestError('BAD_DESTINATION',400);
  if(action.type==='rest' && (actor.zone!=='quay'||distance(here,restSpot)>62 || !['seated','sleeping'].includes(action.pose))) throw new RequestError('VISIT_BENCH',409);
  if(action.type==='emote') {
    if(!['wave','heart','idea'].includes(action.mood)) throw new RequestError('BAD_EMOTE',400);
    actor.mood=action.mood;actor.moodUntil=now+4400;
  } else {
    actor.route=makeTravel(square,action.type==='move' ? {x:action.x,y:action.y}:square,now,{dx:here.dx,dy:here.dy},actor.zone);
    actor.seq++;actor.pose=action.type==='rest' ? action.pose : 'standing';
  }
}
export function reserveDestination(actor,district,now) {
  const point=travelAt(actor.route,now), next=otherZone(actor.zone);
  if(actor.travelling) throw new RequestError('VISIT_CITY_GATE',409);
  if(district!==next.id||distance(point,cityZones[actor.zone].gate)>64) throw new RequestError('VISIT_CITY_GATE',409);
  guardCapacity(actor.room,next.id,now);
  const key=populationKey(actor.room,next.id);
  state.reservations.set(key,(state.reservations.get(key)||0)+1);
  actor.travelling=true;
  return {next,release(){
    actor.travelling=false;
    const remaining=state.reservations.get(key)-1;
    if(remaining)state.reservations.set(key,remaining);
    else state.reservations.delete(key);
  }};
}
export function arriveInZone(identity,actor,next,now) {
  removeResident(actor,identity.id);
  actor.zone=next.id;
  actor.route=makeTravel(next.arrival,next.arrival,now,undefined,next.id);
  actor.savedSeq=++actor.seq;
  actor.pose='standing';actor.mood='';actor.pickupAt=0;
  population(identity.room,actor.zone).add(identity.id);
}
export function profileIdForPublicId(publicId) {
  if (!publicId) return null;
  for (const [profileId, actor] of state.actors) {
    if (actor.publicId === publicId) return profileId;
  }
  return null;
}
const publicView=(actor,now)=>({id:actor.publicId,look:actor.look,route:actor.route,seq:actor.seq,pose:actor.pose,
  progress:actor.progress,pickupAt:now-actor.pickupAt<4500?actor.pickupAt:0,mood:actor.moodUntil>now?actor.mood:''});
export function crowd(identity,actor,now) {
  const here=travelAt(actor.route,now);
  const channel=actor.channel||1;
  const nearby=[];
  let districtCount=1;
  for(const id of population(identity.room,actor.zone,channel)) {
    const other=state.actors.get(id);
    if(id===identity.id||!other||now-other.seen>=ACTIVE_MS) continue;
    districtCount++;
    const gap=distance(here,travelAt(other.route,now));
    if(gap<950) nearby.push({other,gap});
  }
  nearby.sort((a,b)=>a.gap-b.gap);
  const peers=nearby.slice(0,30).map(({other})=>publicView(other,now));
  const channels=CHANNELS.map(ch=>{
    let count=0;
    for(const id of population(identity.room,actor.zone,ch)) if(now-state.actors.get(id)?.seen<ACTIVE_MS) count++;
    return {id:ch,count,comfortMax:40};
  });
  return {self:publicView(actor,now),peers,districtCount,district:actor.zone,channel,channels,serverTime:now,guest:identity.guest};
}
