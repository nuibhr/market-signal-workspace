import { RequestError } from '../../security/request-guard.mjs';
import { makeTravel, travelAt, walkable, spawn, distance } from './terrain.mjs';
import { restSpot } from './catalog.mjs';
import { opaqueId } from './session.mjs';
const state=globalThis[Symbol.for('nugaom.quay.v1')] ??= {actors:new Map(),rooms:new Map(),epoch:opaqueId(Date.now(),Math.random())};
const ACTIVE_MS=110000;
export function enterWalker(identity,profile,look,now) {
  const existing=state.actors.get(identity.id);
  if(existing && now-existing.seen<ACTIVE_MS) { existing.look=look;existing.seen=now;return existing; }
  for(const [id,actor] of state.actors) if(now-actor.seen>=ACTIVE_MS) state.actors.delete(id);
  for(const [id,room] of state.rooms) if(now-room.seen>3600000) state.rooms.delete(id);
  if([...state.actors.values()].filter(actor=>actor.room===identity.room).length>=100) throw new RequestError('DISTRICT_FULL',429);
  const start=walkable(profile) ? {x:profile.x,y:profile.y} : spawn;
  const actor={publicId:opaqueId(identity.id),room:identity.room,look,route:makeTravel(start,start,now),seq:0,savedSeq:0,pickupAt:0,pose:'standing',mood:'',moodUntil:0,seen:now};
  state.actors.set(identity.id,actor);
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
  if(action.type==='rest' && (distance(here,restSpot)>62 || !['seated','sleeping'].includes(action.pose))) throw new RequestError('VISIT_BENCH',409);
  if(action.type==='emote') {
    if(!['wave','heart','idea'].includes(action.mood)) throw new RequestError('BAD_EMOTE',400);
    actor.mood=action.mood;actor.moodUntil=now+4400;
  } else {
    actor.route=makeTravel(square,action.type==='move' ? {x:action.x,y:action.y}:square,now,{dx:here.dx,dy:here.dy});
    actor.seq++;actor.pose=action.type==='rest' ? action.pose : 'standing';
  }
}
const publicView=(actor,now)=>({id:actor.publicId,look:actor.look,route:actor.route,seq:actor.seq,pose:actor.pose,
  progress:actor.progress,pickupAt:now-actor.pickupAt<4500?actor.pickupAt:0,mood:actor.moodUntil>now?actor.mood:''});
export function crowd(identity,actor,now) {
  const peers=[];
  for(const [id,other] of state.actors) if(id!==identity.id && other.room===identity.room && now-other.seen<ACTIVE_MS) peers.push(publicView(other,now));
  return {self:publicView(actor,now),peers,serverTime:now,guest:identity.guest};
}
