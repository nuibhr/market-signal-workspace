import { storage } from '../storage/database.mjs';
import { isDemoIdentity } from '../membership/demo-policy.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { cityChapters, cityProgress, citySites } from './world-city.mjs';
import { walkerNear } from './presence.mjs';

async function savedProgress(id) {
  const rows = await storage.all(
    "SELECT item_id FROM community_owned_items WHERE member_id=? AND item_type='badge' AND source='canal-journal'", id);
  return cityProgress(rows.map(row => 'badge:' + row.item_id));
}

export async function discoverCityStamp(actor, stamp) {
  if (!actor) throw new RequestError('LOGIN_REQUIRED', 401);
  if (actor.demo || isDemoIdentity(actor)) throw new RequestError('DEMO_READ_ONLY', 403);
  const index = cityChapters.findIndex(chapter => chapter.stamp === stamp);
  if (index < 0) throw new RequestError('UNKNOWN_STAMP', 400);
  const step = await savedProgress(actor.id);
  if (step > index) return { step };
  if (step < index) throw new RequestError('EARLIER_CHAPTER_REQUIRED', 409);
  if (!walkerNear('m:' + actor.id, citySites[cityChapters[index].site])) {
    throw new RequestError('VISIT_SITE_FIRST', 409);
  }
  // The progression is append-only. The shared inventory primary key handles
  // double taps, requests from different tabs, and retries across connections.
  await storage.run(
    "INSERT INTO community_owned_items(member_id,item_type,item_id,source,acquired_at) VALUES(?,'badge',?,'canal-journal',?) ON CONFLICT(member_id,item_type,item_id) DO NOTHING",
    actor.id, stamp, new Date().toISOString());
  return { step: await savedProgress(actor.id) };
}
