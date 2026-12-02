// Local production-build acceptance. All test accounts, sessions and data live in a fresh temp directory.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const sharp = require('sharp');
const dir = await mkdtemp(join(tmpdir(), 'world2-browser-'));
const artifacts = resolve(process.env.WORLD_QA_OUT || dir + '-results');
await mkdir(artifacts, {recursive:true});
const socket = createServer();
socket.listen(0, '127.0.0.1');
await once(socket, 'listening');
const { port } = socket.address();
await new Promise(done => socket.close(done));
const origin = 'http://127.0.0.1:' + port;
Object.assign(process.env, { STORAGE_PROVIDER:'sqlite', DATABASE_PATH:join(dir,'fixture.sqlite'), APP_ORIGIN:origin,
  SESSION_SECRET:randomBytes(40).toString('hex'), NEXT_TELEMETRY_DISABLED:'1' });
const { upsertLineMember, createSession } = await import('../src/membership/store.mjs');
const { savePlazaAppearance } = await import('../src/community/plaza.mjs');
const { defaultAppearance } = await import('../src/community/appearance.mjs');
const { sharedDatabase } = await import('../src/storage/sqlite.mjs');
const { storage, operation } = await import('../src/storage/database.mjs');
const member = await upsertLineMember({lineId:'local-world-qa',displayName:'มะลิทดสอบ'});
await storage.batch(Array.from({length:6},(_,i)=>operation('INSERT INTO community_scan_days VALUES(?,?)',member.id,'2026-01-0'+(i+1))));
await savePlazaAppearance(member, { ...defaultAppearance, alias:'มะลิทดสอบ' });
const session = await createSession(member.id);
const peerMember = await upsertLineMember({lineId:'local-world-peer',displayName:'คนสวนอีกคน'});
const peerSession = await createSession(peerMember.id);
const server = spawn(process.execPath, ['node_modules/next/dist/bin/next','start','-p',String(port),'-H','127.0.0.1'],
  { stdio:['ignore','pipe','pipe'], env:process.env });
let serverLog = '';
server.stdout.on('data', d => { serverLog = (serverLog+d).slice(-5000); });
server.stderr.on('data', d => { serverLog = (serverLog+d).slice(-5000); });
let browser;
const errors = [];
const checks = [];
const results = [];
function check(name) { checks.push(name); console.log('PASS',name); }
function watch(page) {
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', res => {
    if (/\/community\/(quay|world-2)\//.test(res.url()) && res.status() >= 400) errors.push('Texture HTTP ' + res.status()+' '+new URL(res.url()).pathname);
  });
}
const button = (page, name) => page.getByRole('button',{name,exact:true});
const sheet = page => page.locator('dialog[open]');
async function checkWardrobeLayout(wardrobe) {
  const layout = await wardrobe.evaluate(dialog => {
    const card=dialog.firstElementChild;
    const buttons=[...dialog.querySelectorAll('nav button')];
    return {overflow:card.scrollWidth-card.clientWidth, heights:buttons.map(el=>el.getBoundingClientRect().height)};
  });
  assert.ok(layout.overflow<=1,'wardrobe fits inside the dialog');
  assert.equal(layout.heights.length,4);
  assert.ok(layout.heights.every(height=>height>=44),'wardrobe menu has 44px touch targets');
}
async function picture(page,name) {
  const png = await page.screenshot({timeout:18000});
  await sharp(png).webp({quality:83}).toFile(join(artifacts,name+'.webp'));
}
async function pageReady(page) {
  await page.goto(origin+'/community?district=fountain',{waitUntil:'domcontentloaded'});
  await page.locator('[data-city-self]').waitFor();
  await page.waitForFunction(() => /ออนไลน์ [1-9]/.test(document.body.innerText));
  await page.evaluate(() => document.fonts.ready);
}
async function frameSample(page) {
  return page.evaluate(() => new Promise(resolve => {
    const sample = [];
    let last;
    function frame(now) {
      if (last !== undefined) sample.push(now-last);
      last = now;
      if (sample.length < 90) return requestAnimationFrame(frame);
      sample.sort((a,b)=>a-b);
      resolve({samples:sample.length, p50ms:+sample[44].toFixed(1),p95ms:+sample[85].toFixed(1)});
    }
    requestAnimationFrame(frame);
  }));
}
async function measure(page,width) {
  await page.bringToFront();
  await page.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0, null, {timeout:5000});
  const perf = await page.evaluate(() => {
    const map = document.querySelector('[data-city-self]').closest('[tabindex]').getBoundingClientRect();
    const resources = performance.getEntriesByType('resource');
    const first = performance.getEntriesByName('first-contentful-paint')[0];
    return { width:innerWidth, documentWidth:document.documentElement.scrollWidth,
      firstViewMapHeight:Math.max(0,Math.round(Math.min(innerHeight,map.bottom)-Math.max(0,map.top))),
      fcpMs:first ? Math.round(first.startTime) : null,
      cityTextureBytes:resources.filter(e => e.name.includes('/community/world-2/')).reduce((sum,e)=>sum+e.encodedBodySize,0),
      mapTextureBytes:resources.filter(e => e.name.includes('/community/scenes/')).reduce((sum,e)=>sum+e.encodedBodySize,0),
      jsBytes:resources.filter(e => /\.js(?:\?|$)/.test(e.name)).reduce((sum,e)=>sum+e.encodedBodySize,0) };
  });
  assert.equal(perf.documentWidth,width,'horizontal overflow');
  assert.ok(perf.firstViewMapHeight >= 165,'Visible map on entry at '+width+'px: '+perf.firstViewMapHeight+'px');
  if (width <= 430) {
    const rowSpread = await page.getByRole('navigation',{name:'เลือกหน้าตลาด'}).locator('a').evaluateAll(links => {
      const centers=links.map(link=>{ const r=link.getBoundingClientRect(); return r.top+r.height/2; });
      return Math.max(...centers)-Math.min(...centers);
    });
    assert.ok(rowSpread<=1,'market links share a single horizontally scrollable row');
  }
  await page.locator('[data-city-self]').evaluate(el=>el.closest('[tabindex]').scrollIntoView({block:'center',behavior:'instant'}));
  perf.frames = await frameSample(page);
  results.push(perf);
  return perf;
}
try {
  for (let i=0;i<120;i++) {
    if (server.exitCode!==null) throw Error(serverLog);
    try { if ((await fetch(origin+'/api/health')).ok) break; } catch {}
    await delay(500);
  }
  browser = await chromium.launch({ ...(process.env.PLAYWRIGHT_CHANNEL ? {channel:process.env.PLAYWRIGHT_CHANNEL} : {}),
    args:['--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows'] });
  if(process.env.WORLD_QA_ONLY!=='fountain') {
    const {checkQuay}=await import('./check-quay-browser.mjs');
    const traveler=await upsertLineMember({lineId:'local-quay-member',displayName:'คนเรือ'});
    const friend=await upsertLineMember({lineId:'local-quay-peer',displayName:'เพื่อนท่าเรือ'});
    await storage.run('INSERT INTO plaza_broadcasts(member_id,request_id,receipt_id,alias,body,cost,created_at) VALUES(?,?,?,?,?,0,?)',traveler.id,randomBytes(16).toString('hex'),randomBytes(16).toString('hex'),'ทีมพรีวิว','ท่าเรือเปิดให้สำรวจ',Date.now());
    await storage.batch(Array.from({length:6},(_,i)=>operation('INSERT INTO community_scan_days VALUES(?,?)',traveler.id,'2026-01-0'+(i+1))));
    await checkQuay({browser,webkit,devices,origin,artifacts,check,watch,picture,frameSample,
      session:(await createSession(traveler.id)).value,peerSession:(await createSession(friend.id)).value});
  }
  if(process.env.WORLD_QA_ONLY!=='quay') {
  const desktop = await browser.newContext({ viewport:{width:1440,height:960} });
  await desktop.addCookies([{ name:'nugaom_session',value:session.value,url:origin }]);
  const a = await desktop.newPage(); watch(a);
  await pageReady(a);
  await picture(a,'desktop');
  const perf = await measure(a,1440);
  await button(a,'เครื่องมือลาน ▾').click();
  await a.getByRole('button',{name:/ทดสอบ 100 คน/}).click();
  await a.waitForFunction(()=>document.querySelectorAll('[data-walker]').length>=90);
  const actors = await a.locator('[data-walker]').count();
  await a.locator('[data-city-self]').evaluate(el=>el.closest('[tabindex]').scrollIntoView({block:'center',behavior:'instant'}));
  await a.waitForTimeout(1000);
  perf.simulation = {actors, ...await frameSample(a)};
  await a.getByRole('button',{name:/ลาน 100 คน/}).click();
  await button(a,'เครื่องมือลาน ▴').click();
  check('Desktop layout and simulated crowd');
  await button(a,'แต่งตัวละคร').click();
  const wardrobe = a.getByRole('dialog',{name:'ตัวละครและคู่หูของฉัน'});
  await wardrobe.getByRole('button').filter({hasText:'ผ้าคลุมนักสำรวจคลอง'}).click();
  await wardrobe.getByRole('button',{name:/สวมชุดและบันทึกเข้าลาน/}).click();
  await wardrobe.waitFor({state:'hidden'});
  await a.locator('[data-city-self] [data-city-sprite=idle]').waitFor();
  await a.reload(); await a.locator('[data-city-self] [data-city-sprite=idle]').waitFor();
  check('Existing wardrobe saves costume through session and restores it after reload');

  await button(a,'คลาสและคู่หู').click();
  const classes=wardrobe.getByRole('region',{name:'เส้นทางคลาส'});
  await checkWardrobeLayout(wardrobe);
  await classes.getByRole('button',{name:/จับจังหวะ/}).click();
  assert.ok(await classes.getByRole('button',{name:/นักวางแผน TFEX/}).isDisabled());
  await classes.getByRole('button',{name:/นักล่าแนวโน้ม/}).click();
  await picture(a,'class-path');
  await button(wardrobe,'คู่หู').click();
  await wardrobe.locator('[data-species=bull]').click();
  assert.equal(await button(wardrobe,'บันทึกคู่หูที่เลือก').count(),0);
  await wardrobe.locator('[data-species=owl]').click();
  await button(wardrobe,'บันทึกคู่หูที่เลือก').click();
  await wardrobe.waitFor({state:'hidden'});
  const stored=JSON.parse((await storage.first('SELECT appearance FROM community_avatars WHERE member_id=?',member.id)).appearance);
  assert.equal(stored.job,'trend_hunter'); assert.equal(stored.pet,'owl');
  assert.equal((await storage.first('SELECT pet_type FROM community_pet_companions WHERE member_id=?',member.id)).pet_type,'owl');
  check('Career rank gate, unlocked class, collection price, and one companion in wardrobe and nursery');
  await button(a,'คลาสและคู่หู').click();
  await button(wardrobe,'คู่หู').click();
  await button(wardrobe,'ดูแลคู่หูที่บ้าน').click();
  const home=a.getByRole('dialog',{name:/บอร์ดกิจกรรมกลางลาน/});
  const petting=home.getByRole('button',{name:/ลูบหัวน้อง/});
  await petting.click();
  await home.getByText(/ลูบหัว.*แล้ว · \+15 EXP/).first().waitFor();
  assert.equal((await storage.first('SELECT exp FROM community_pet_companions WHERE member_id=?',member.id)).exp,15);
  assert.ok(await petting.isDisabled(),'petting becomes unavailable during its cooldown');
  await button(home,'ปิดบอร์ดกิจกรรม').click();
  check('Three taps from plaza to pet care; petting persists EXP and a cooldown');

  const mobile = await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true});
  const b = await mobile.newPage(); watch(b); await pageReady(b);
  await picture(b,'mobile'); await measure(b,390);
  await button(b,'เปิดสมุดสำรวจ').tap();
  await button(b,'ไปที่ป้าบัว').tap();
  await button(b,'รับปากช่วยป้าบัว').tap();
  await sheet(b).getByText('ค้นพบ 1 / 3').waitFor();
  await b.reload(); await button(b,'สมุดสำรวจของฉัน').tap();
  await sheet(b).getByText('ค้นพบ 1 / 3').waitFor();
  await picture(b,'mobile-journal');
  await button(b,'ปิดสมุดสำรวจ').tap();
  const map = b.locator('[data-city-self]').locator('xpath=ancestor::*[@tabindex][1]');
  await map.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const spot = await map.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    for (const dy of [.45,.57,.63,.32]) for(const dx of [.28,.67,.78,.45]) {
      const x=rect.left+rect.width*dx, y=rect.top+rect.height*dy, hit=document.elementFromPoint(x,y);
      if (hit && el.contains(hit) && !hit.closest('button,[data-interactive]')) return {x,y};
    }
    return null;
  });
  assert.ok(spot,'there is walkable ground on screen');
  const oldPos=await b.locator('[data-city-self]').getAttribute('style');
  await b.touchscreen.tap(spot.x,spot.y);
  await b.waitForFunction(old=>document.querySelector('[data-city-self]').getAttribute('style')!==old,oldPos);
  check('Mobile ground tap, guest progress, reload and journal');
  await button(b,'คลาสและคู่หู').tap();
  const mobileCloset=b.getByRole('dialog',{name:'ตัวละครและคู่หูของฉัน'});
  await button(mobileCloset,'คู่หู').tap();
  await checkWardrobeLayout(mobileCloset);
  await mobileCloset.locator('[data-species=owl]').scrollIntoViewIfNeeded();
  assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),390);
  await picture(b,'mobile-pets');
  await button(mobileCloset,'ปิดตู้เสื้อผ้า').tap();
  const peer = b.locator('[data-walker="m:'+member.id+'"]');
  await peer.locator('[data-city-sprite=idle]').waitFor({timeout:20000});
  await button(a,'เปิดสมุดสำรวจ').click();
  await button(a,'ไปที่ป้าบัว').click();
  await button(a,'รับปากช่วยป้าบัว').click();
  await button(a,'ไปที่ม้านั่งจำปา').click();
  await button(a,'เก็บซองเมล็ด').click();
  await button(a,'นอนพัก').click();
  await a.waitForFunction(()=>document.querySelector('[data-city-self]').dataset.pose==='sleeping');
  await peer.locator('[data-city-sprite=sleep]').waitFor({timeout:20000});
  await picture(a,'rest');
  await a.locator('[data-city-self]').evaluate(el=>el.closest('[tabindex]').focus());
  await a.keyboard.press('ArrowRight');
  await a.waitForFunction(()=>document.querySelector('[data-city-self]').dataset.pose==='standing');
  await peer.locator('[data-city-sprite=idle]').waitFor({timeout:20000});
  await button(a,'สมุดสำรวจของฉัน').click();
  await button(a,'ไปที่ป้าบัว').click();
  await button(a,'คืนเมล็ดให้ป้าบัว').click();
  await sheet(a).getByText('ของที่ระลึกในคลังของคุณ').waitFor();
  await button(a,'โบกมือทักทาย').click();
  await peer.getByText(/โบกมือ|ทักทาย/).first().waitFor({timeout:15000});
  await a.reload(); await button(a,'สมุดสำรวจของฉัน').click();
  await sheet(a).getByText('ค้นพบ 3 / 3').waitFor();
  await picture(a,'keepsake');
  await button(a,'ปิดสมุดสำรวจ').click();
  const inventory = sharedDatabase().prepare("SELECT count(*) AS n FROM community_owned_items WHERE member_id=? AND source='canal-journal'").get(member.id);
  assert.equal(inventory.n,3);
  check('Two independent clients see the same costume, movement, sleep, wake and greeting; member keepsake persists');

  const peerContext = await browser.newContext({viewport:{width:1280,height:800}});
  await peerContext.addCookies([{name:'nugaom_session',value:peerSession.value,url:origin}]);
  const second = await peerContext.newPage(); watch(second); await pageReady(second);
  await second.locator('[data-walker="m:'+member.id+'"] [data-city-sprite]').waitFor();
  await a.locator('[data-walker="m:'+peerMember.id+'"]').waitFor();
  await button(second,'เปิดสมุดสำรวจ').click();
  await sheet(second).getByText('ค้นพบ 0 / 3').waitFor();
  await peerContext.close();
  check('Two member sessions meet in the same plaza with separate inventories');

  const small = await browser.newContext({viewport:{width:360,height:800},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const phone = await small.newPage(); watch(phone); await pageReady(phone);
  await measure(phone,360);
  await button(phone,'คลาสและคู่หู').tap();
  await checkWardrobeLayout(sheet(phone));
  await button(sheet(phone),'ปิดตู้เสื้อผ้า').tap();
  assert.equal(await phone.locator('[data-site=tree] img').evaluate(el=>getComputedStyle(el).animationName),'none');
  await button(phone,'เปิดสมุดสำรวจ').tap(); await button(phone,'ไปที่ป้าบัว').tap();
  await button(phone,'รับปากช่วยป้าบัว').tap(); await button(phone,'ไปที่ม้านั่งจำปา').tap();
  await button(phone,'นั่งที่ม้านั่ง').tap();
  await phone.locator('[data-city-self][data-pose=seated]').waitFor();
  check('360px, reduced motion, seated pose');
  for (const width of [430,1280,1920]) {
    const device = await browser.newContext({viewport:{width,height:900},isMobile:width===430,hasTouch:width===430});
    const screen = await device.newPage(); watch(screen); await pageReady(screen);
    await measure(screen,width);
    await device.close();
  }
  check('Visible map and no document overflow at 360, 390, 430, 1280, 1440 and 1920px');
  for (const path of ['/thai','/tfex','/dr','/us','/research']) {
    assert.equal((await desktop.request.get(origin+path)).status(),200,path);
  }
  assert.equal((await mobile.request.post(origin+'/api/community/economy',{headers:{origin},data:{action:'city_discover',stamp:'canal-letter'}})).status(),401);
  assert.equal((await desktop.request.post(origin+'/api/community/economy',{headers:{origin:'https://unrelated.invalid'},data:{action:'city_discover',stamp:'canal-letter'}})).status(),403);
  check('Four scanner routes, Research Studio and API access controls');
  if (process.env.WORLD_QA_WEBKIT === '1') {
    const safari = await webkit.launch();
    try {
      const iphone = await safari.newPage({...devices['iPhone 13'],deviceScaleFactor:1,reducedMotion:'reduce'});
      watch(iphone); await pageReady(iphone);
      await button(iphone,'คลาสและคู่หู').tap();
      await button(sheet(iphone),'คู่หู').tap();
      await checkWardrobeLayout(sheet(iphone));
      assert.equal(await sheet(iphone).locator('[data-species]').count(),3);
      await picture(iphone,'webkit-pets');
      await button(sheet(iphone),'ปิดตู้เสื้อผ้า').tap();
      await button(iphone,'เปิดสมุดสำรวจ').tap(); await button(iphone,'ไปที่ป้าบัว').tap();
      await button(iphone,'รับปากช่วยป้าบัว').tap();
      await sheet(iphone).getByText('ค้นพบ 1 / 3').waitFor();
      await iphone.reload(); await button(iphone,'สมุดสำรวจของฉัน').tap();
      await sheet(iphone).getByText('ค้นพบ 1 / 3').waitFor();
      const width=await iphone.evaluate(()=>({viewport:innerWidth,document:document.documentElement.scrollWidth}));
      assert.equal(width.document,width.viewport);
      await writeFile(join(artifacts,'webkit.json'),JSON.stringify({engine:await safari.version(),device:'iPhone 13 (emulated)',width,
        checks:['touch wardrobe tabs and three species','44px wardrobe menu','guest chapter after reload','no horizontal overflow']},null,2)+'\n');
      check('WebKit iPhone emulation, touch wardrobe, pets and guest journal restoration');
    } finally { await safari.close(); }
  }
  }
  assert.deepEqual(errors,[]);
  await writeFile(join(artifacts,'measurements.json'),JSON.stringify({engine:await browser.version(),results,checks,pageErrors:errors},null,2)+'\n');
  console.log('Artifacts',artifacts);
} catch (error) {
  if (browser) {
    const pages=browser.contexts().flatMap(c=>c.pages());
    for (const [i,p] of pages.entries()) {
      await picture(p,'failed-'+i).catch(()=>{});
      console.error((await p.locator('dialog[open]').allTextContents()).join(' ').slice(0,700));
    }
  }
  console.error(serverLog);
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode===null) { const exited=once(server,'exit');server.kill('SIGTERM');await exited; }
  sharedDatabase().close();
  await rm(dir,{recursive:true,force:true});
}
