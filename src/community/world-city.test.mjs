import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cityChapters, cityDialogue, cityProgress, citySites, gardenerAt } from './world-city.mjs';
import { discoverCityStamp } from './world-city-store.mjs';
import { listWalkers, upsertWalker, walkerNear } from './presence.mjs';
import { characters, costumes, defaultAppearance, guestPresenceLook, isCostumeUnlocked, readAppearance, spritePath } from './appearance.mjs';
import { storage } from '../storage/database.mjs';
import { sharedDatabase } from '../storage/sqlite.mjs';
import { POST as economyPost } from '../app/api/community/economy/route.js';

const dir = mkdtempSync(join(tmpdir(), 'nugaom-world-city-'));
process.env.STORAGE_PROVIDER = 'sqlite';
process.env.DATABASE_PATH = join(dir, 'city.sqlite');
process.env.APP_ORIGIN = 'http://localhost:3142';
after(() => { sharedDatabase().close(); rmSync(dir, { recursive: true, force: true }); });

test('every supported appearance has a real portrait in both poses; legacy identities keep their look', () => {
  for (const { id: character } of characters) {
    for (const { id: costume } of costumes) {
      for (const pose of ['standing', 'seated']) {
        const look = { ...defaultAppearance, character, costume, pose };
        assert.deepEqual(readAppearance(JSON.stringify(look)), look);
        assert.ok(statSync('public' + spritePath(look)).size > 100);
      }
    }
  }
  assert.ok(isCostumeUnlocked('canal', { level: 1 }));
  assert.equal(isCostumeUnlocked('commander', { level: 1 }), false);
  assert.ok(statSync('public' + spritePath({ character: 'short', costume:'canal', pose:'sleeping' })).size > 100);
});

test('story clues follow the authored location and time, and unrelated inventory cannot advance it', () => {
  assert.equal(cityProgress(['badge:crown', 'badge:canal-keepsake']), 0);
  assert.equal(cityProgress(cityChapters.map(c => 'badge:' + c.stamp)), 3);
  assert.notEqual(cityDialogue('tree', 0, true), cityDialogue('tree', 0, false));
  assert.equal(cityDialogue('gardener', 0, false), cityChapters[0].line);
  assert.notEqual(cityDialogue('gardener', 3, false), cityChapters[0].line);
});

test('the garden route repeats by wall clock with distinct night activities and reachable stops', () => {
  for (const time of [0, 25999, 26000, 49999, 50000, 71999]) {
    const point = gardenerAt(time);
    assert.deepEqual(point, gardenerAt(time + 72000));
    assert.notEqual(point.activity, gardenerAt(time, true).activity);
    assert.ok(point.nextMs > 0 && Math.hypot(point.x-citySites.gardener.x, point.y-citySites.gardener.y) < 2);
  }
  assert.notEqual(gardenerAt(0).x, gardenerAt(26000).x);
});

test('the public guest appearance keeps free equipment and filters premium preview pieces', () => {
  assert.equal(guestPresenceLook({ ...defaultAppearance, costume:'canal' }).costume, 'canal');
  const look = guestPresenceLook({ ...defaultAppearance, costume:'commander', pet:'bull', hat:'phoenix', job:'portfolio_commander' });
  assert.equal(look.costume, 'traveler');
  assert.equal(look.pet, 'none');
  assert.equal(look.hat, 'none');
  assert.equal(look.job, 'novice');
});

test('presence keeps sleep transient, replicates position, facing, emote, pet and clears movement on idle', () => {
  const now = Date.now();
  const id = 'g:world-movement';
  const look = { ...defaultAppearance, costume:'canal' };
  upsertWalker(id, { x:10,y:24,appearance:look }, now);
  upsertWalker(id, { ...citySites.bench, appearance:look, facing:'left', pose:'sleeping',emote:'wave' }, now+400);
  const read = t => listWalkers({now:t}).walkers.find(w => w.id === id);
  const peer = read(now+450);
  assert.equal(peer.appearance.pose, 'sleeping');
  assert.equal(peer.appearance.pet, 'cat');
  assert.equal(peer.facing, 'left');
  assert.equal(peer.emote, 'wave');
  assert.equal(peer.walking, true);
  assert.equal(read(now+2000).walking, false);
  assert.ok(walkerNear(id, citySites.bench, now+500));
  assert.equal(walkerNear(id, citySites.bench, now+122000), false);
  assert.equal(read(now+8000).emote, '');
  assert.equal(look.pose, 'standing');
});

test('a member earns ordered location-checked stamps exactly once across concurrent requests and reload', async () => {
  const actor = { id:'city-reader' };
  await storage.run('INSERT INTO members(id,line_id,display_name,created_at,updated_at) VALUES(?,?,?,?,?)',actor.id, 'city-fixture', 'คนอ่าน', '2026-12-02', '2026-12-02');
  await assert.rejects(discoverCityStamp(null, 'canal-letter'), /LOGIN_REQUIRED/);
  await assert.rejects(discoverCityStamp({ ...actor, demo:true }, 'canal-letter'), /DEMO_READ_ONLY/);
  await assert.rejects(discoverCityStamp(actor, 'crown'), /UNKNOWN_STAMP/);
  await assert.rejects(discoverCityStamp(actor, 'canal-seed'), /EARLIER_CHAPTER_REQUIRED/);
  await assert.rejects(discoverCityStamp(actor, 'canal-letter'), /VISIT_SITE_FIRST/);
  for (const [i, chapter] of cityChapters.entries()) {
    upsertWalker('m:' + actor.id, citySites[chapter.site]);
    const result = await Promise.all([discoverCityStamp(actor, chapter.stamp), discoverCityStamp(actor, chapter.stamp)]);
    assert.deepEqual(result, [{ step:i+1 }, { step:i+1 }]);
  }
  upsertWalker('m:' + actor.id, {x:90,y:90});
  assert.deepEqual(await discoverCityStamp(actor, 'canal-keepsake'), {step:3});
  assert.equal((await storage.first('SELECT count(*) AS n FROM community_owned_items WHERE member_id=?',actor.id)).n, 3);
  assert.equal((await storage.first('SELECT count(*) AS n FROM community_coin_ledger WHERE member_id=?',actor.id)).n, 0);
});

test('public and cross-origin HTTP writes cannot create a journal item', async () => {
  const request = origin => new Request('http://localhost:3142/api/community/economy', {
    method:'POST', headers:{ origin,'Content-Type':'application/json' }, body:JSON.stringify({action:'city_discover',stamp:'canal-letter'}),
  });
  assert.equal((await economyPost(request('http://localhost:3142'))).status, 401);
  assert.equal((await economyPost(request('https://unrelated.invalid'))).status, 403);
});

test('three paths cover each specialist once and share the first and last ranks', async () => {
  const {classPaths,classRanks,jobs,isJobUnlocked,rankHint,companionSpecies,nextBondStage,stageTitleForLevel} = await import('./progression.mjs');
  assert.deepEqual(classRanks.map(s=>s.minLevel),[1,2,4,6]);
  for (const path of classPaths) {
    const route=jobs.filter(j=>j.path===path.id || j.path==='shared');
    assert.deepEqual([...new Set(route.map(j=>j.tier))],[0,1,2,3]);
  }
  assert.equal(jobs.filter(j=>j.path==='shared').length,2);
  assert.ok(jobs.every(j=>readAppearance({...defaultAppearance,job:j.id}).job===j.id));
  assert.match(rankHint(classRanks[2],{level:3,days:8,metrics:{tpHits:0}}),/อีก 1 วัน.*TP อีก 1 ครั้ง/);
  assert.equal(isJobUnlocked('risk_knight',{level:2,tpHits:1}),true);
  assert.deepEqual(companionSpecies.map(p=>p.id),['cat','owl','bull']);
  assert.equal(stageTitleForLevel(7),'ไว้ใจ');
  assert.equal(nextBondStage(7).min,8);
  assert.equal(nextBondStage(20),null);
});

test('equipment and old rename clients share species entitlements; a legacy home pet and bond survive unrelated edits', async () => {
  const { savePlazaAppearance } = await import('./plaza.mjs');
  const { interactWithPet,getPetCompanionState } = await import('./pets.mjs');
  const actor={id:'city-owner'};
  await storage.run('INSERT INTO members(id,line_id,display_name,created_at,updated_at) VALUES(?,?,?,?,?)',actor.id,actor.id,'คนสวน','2026-12-02','2026-12-02');
  await storage.run("INSERT INTO community_pet_companions(member_id,pet_type,pet_name,exp,level,last_fed_at) VALUES(?,'bull','สายหมอก',735,8,1234)",actor.id);
  await savePlazaAppearance(actor,{...defaultAppearance,costume:'canal'});
  assert.equal((await getPetCompanionState(actor.id)).petType,'bull');
  await assert.rejects(interactWithPet(actor,{action:'rename',petType:'owl',petName:'สายหมอก'}),/PET_LOCKED/);
  await assert.rejects(savePlazaAppearance(actor,{...defaultAppearance,pet:'owl'}),/LEVEL_ITEM_LOCKED/);
  await storage.run("INSERT INTO community_owned_items VALUES(?,'pet','owl','coins',?)",actor.id,new Date().toISOString());
  await savePlazaAppearance(actor,{...defaultAppearance,pet:'owl',chooseCompanion:true});
  await savePlazaAppearance(actor,{...defaultAppearance,pet:'none'});
  let home=await getPetCompanionState(actor.id);
  assert.equal(home.petType,'owl');
  assert.equal(home.exp,735);
  assert.equal(home.petName,'สายหมอก');
  assert.equal((await storage.first('SELECT last_fed_at FROM community_pet_companions WHERE member_id=?',actor.id)).last_fed_at,1234);
  await interactWithPet(actor,{action:'rename',petType:'cat',petName:'ปุยฝ้าย'});
  assert.equal(readAppearance((await storage.first('SELECT appearance FROM community_avatars WHERE member_id=?',actor.id)).appearance).pet,'cat');
  home=await getPetCompanionState(actor.id);
  assert.equal(home.petType,'cat');
  assert.equal(home.petName,'ปุยฝ้าย');
  assert.equal(home.exp,735);
});

async function checkConcurrentCare(id) {
  const { interactWithPet,getPetCompanionState,companionEquipmentOperation }=await import('./pets.mjs');
  await storage.run('INSERT INTO members(id,line_id,display_name,created_at,updated_at) VALUES(?,?,?,?,?)',id,id,'คู่หู','2026-12-02','2026-12-02');
  await storage.run("INSERT INTO community_coin_wallets VALUES(?,40,40,'2026-12-02')",id);
  await getPetCompanionState(id);
  await storage.batch([companionEquipmentOperation(id,'owl',true,1000)]);
  const now=Date.now();
  const attempts=await Promise.allSettled([1,2].map(()=>interactWithPet({id},{action:'feed'},now)));
  assert.equal(attempts.filter(a=>a.status==='fulfilled').length,1);
  assert.match(attempts.find(a=>a.status==='rejected').reason.message,/FEED_COOLDOWN/);
  assert.equal((await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',id)).balance,30);
  assert.equal((await storage.first('SELECT COUNT(*) AS n FROM community_coin_ledger WHERE member_id=?',id)).n,1);
  assert.equal((await getPetCompanionState(id)).exp,25);
  assert.equal((await getPetCompanionState(id)).petType,'owl');
}

test('concurrent care debits and awards EXP once on SQLite',async()=>checkConcurrentCare('city-care-sqlite'));
test('native local D1 supports wardrobe upserts, one paid care per cooldown and journal retries',async()=>{
  const {getPlatformProxy}=await import('wrangler');
  const {withD1Database}=await import('../storage/database.mjs');
  const proxy=await getPlatformProxy({configPath:'deploy/cloudflare/wrangler.local.jsonc',persist:false});
  try {
    for (const name of ['members','community_coin_wallets','community_coin_ledger','community_avatars','community_pet_companions','community_owned_items']) {
      const {sql}=sharedDatabase().prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name=?").get(name);
      await proxy.env.DB.prepare(sql).run();
    }
    await withD1Database(proxy.env.DB,async()=>{
      const id='city-care-d1';
      await checkConcurrentCare(id);
      upsertWalker('m:'+id,citySites.gardener);
      assert.deepEqual(await discoverCityStamp({id},'canal-letter'),{step:1});
      assert.deepEqual(await discoverCityStamp({id},'canal-letter'),{step:1});
    });
  } finally { await proxy.dispose(); }
});
