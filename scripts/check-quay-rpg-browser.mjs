// Run against a production build. The preview database and screenshots are local.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const require=createRequire(import.meta.url);
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const sharp=require('sharp');
const output=resolve(process.env.QUAY_RPG_QA_OUT||'/tmp/quay-rpg-browser');
await mkdir(output,{recursive:true});
const socket=createServer();
socket.listen(0,'127.0.0.1');
await once(socket,'listening');
const {port}=socket.address();
await new Promise(done=>socket.close(done));
const origin='http://127.0.0.1:'+port;
const child=spawn(process.execPath,['scripts/preview-quay.mjs','127.0.0.1',String(port),'--rpg-demo'],
  {stdio:['ignore','pipe','pipe'],env:process.env});
let logs='',opened=[];
for(const pipe of [child.stdout,child.stderr])pipe.on('data',data=>{logs=(logs+data).slice(-8000);});
const sections=[];
const errors=[];
const metrics=[];
const qa=async(name,check)=>{await check();sections.push(name);console.log('PASS',name);};
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const tab=(page,name)=>page.locator('[data-rpg-tab='+name+']');
const ready=page=>page.locator('[data-rpg-ready]').waitFor();
const profile=page=>page.getByRole('definition').allTextContents();
function watch(page){
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{
    if(response.url().includes('/quay/rpg/')&&/\.webp$/.test(response.url())&&response.status()>=400)errors.push(response.url()+' '+response.status());
  });
}
async function layout(page){
  const values=await page.locator('dialog[open]').evaluate(dialog=>{
    const sheet=dialog.firstElementChild;
    const box=dialog.querySelector('[data-rpg-ready]');
    return {width:window.innerWidth,documentWidth:document.documentElement.scrollWidth,sheetOverflow:sheet.scrollWidth-sheet.clientWidth,
      viewOverflow:box.scrollWidth-box.clientWidth,touchTargets:[...box.querySelectorAll('button,a')].filter(el=>el.getClientRects().length)
        .map(el=>Math.round(el.getBoundingClientRect().height)),imageBytes:performance.getEntriesByType('resource')
        .filter(entry=>entry.name.includes('/community/quay/rpg/')).reduce((size,item)=>size+item.encodedBodySize,0),
      fcpMs:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime||0)};
  });
  assert.equal(values.width,values.documentWidth);
  assert.ok(values.sheetOverflow<=1&&values.viewOverflow<=1,JSON.stringify(values));
  assert.ok(values.touchTargets.every(px=>px>=44),JSON.stringify(values));
  return values;
}
async function capture(page,file){
  await page.evaluate(()=>document.fonts.ready);
  await sharp(await page.screenshot({timeout:15000})).webp({quality:86}).toFile(resolve(output,file+'.webp'));
}
async function authenticate(page,link,panel='rpg'){
  await page.goto(link,{waitUntil:'domcontentloaded'});
  await page.goto(origin+'/community?panel='+panel,{waitUntil:'domcontentloaded'});
  await ready(page);
}
async function submit(page,ticker,thesis){
  await page.locator('dialog select').selectOption(ticker,{timeout:7000});
  await page.getByLabel('เหตุผลที่เลือก').fill(thesis);
  await button(page,'ส่ง Daily Pick').click();
  await page.getByText('ส่งแล้ว · '+ticker,{exact:true}).waitFor();
}
try{
  let match;
  for(let attempt=0;attempt<100;attempt++){
    match=logs.match(/Player A (http:[^\s]+)\s+Player B (http:[^\s]+)/);
    if(match)break;
    if(child.exitCode!==null)throw Error(logs);
    await delay(200);
  }
  assert.ok(match,'local preview is ready');
  const chrome=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chrome',headless:true});
  opened.push(chrome);
  const desktop=await chrome.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  watch(desktop);
  const peer=await chrome.newPage({viewport:{width:430,height:900},hasTouch:true,isMobile:true});
  watch(peer);
  await authenticate(desktop,match[1]);
  await authenticate(peer,match[2],'arena');
  await qa('1440px desktop shop, inspect seven items, buy and equip the breakout and cat',async()=>{
    await capture(desktop,'desktop-loadout');
    await tab(desktop,'shop').click();
    await desktop.getByRole('heading',{name:'กริชสวนกระแส'}).waitFor();
    assert.equal(await desktop.locator('[data-rpg-ready] article').count(),7);
    await desktop.locator('article').filter({has:desktop.getByRole('heading',{name:'ดาบทะลุกรอบ'})}).getByRole('button',{name:'ซื้อ · 60 เหรียญ'}).click();
    await button(desktop,'สวมใส่').click();
    await desktop.locator('article').filter({has:desktop.getByRole('heading',{name:'แมวกวัก'})}).getByRole('button',{name:'ซื้อ · 30 เหรียญ'}).click();
    await button(desktop,'สวมใส่').click();
    await desktop.getByRole('button',{name:'สวมอยู่',exact:true}).nth(1).waitFor();
    metrics.push({browser:'Chrome',panel:'shop',...(await layout(desktop))});
    await capture(desktop,'desktop-shop');
  });
  await qa('equipped item scans in one click, shows DEMO attribution and keeps the existing Thai workspace',async()=>{
    await button(desktop,'ปิดหน้าต่าง').click();
    await button(desktop,'ดูเวลาแมวกวัก').waitFor();
    await button(desktop,'สแกนด้วยไอเทม').click();
    await desktop.getByRole('heading',{name:/ผลสแกน ดาบทะลุกรอบ/}).waitFor();
    await desktop.getByText(/DEMO · ข้อมูลสมมติ/).waitFor();
    assert.ok((await profile(desktop)).includes('10'));
    await capture(desktop,'desktop-scan');
    await desktop.goto(origin+'/thai',{waitUntil:'domcontentloaded'});
    await desktop.getByRole('link',{name:/สแกนด้วยอุปกรณ์ RPG/}).click();
    await desktop.getByRole('heading',{name:/ผลสแกน ดาบทะลุกรอบ/}).waitFor();
  });
  await qa('two residents submit and settle once, get the expected result, and reinvest arena rewards',async()=>{
    await tab(desktop,'arena').click();
    await submit(desktop,'DEMO-B','เลือกจากวอลุ่มและวางจุดลดความเสี่ยง');
    await submit(peer,'DEMO-A','เลือกตามกรอบราคาและมีแผนรองรับ');
    await button(peer,'ปิดเขียว').click();
    await peer.getByText('โหวตแล้ว · เขียว',{exact:true}).waitFor();
    await button(desktop,'จำลองปิดรอบ DEMO').click();
    await desktop.getByText(/DEMO-A · นักเดินทาง B/).waitFor();
    assert.ok((await profile(desktop)).includes('210'));
    await capture(desktop,'desktop-arena');
    await peer.reload({waitUntil:'domcontentloaded'});
    await ready(peer);
    await peer.getByText(/DEMO-A · นักเดินทาง B/).waitFor();
    assert.ok((await profile(peer)).includes('300'));
    metrics.push({browser:'Chrome mobile',panel:'arena',...(await layout(peer))});
    await capture(peer,'mobile-arena');
    await tab(desktop,'refine').click();
    await button(desktop,'ตีบวก +1').click();
    await desktop.getByText('ตีบวกสำเร็จ · ระดับ +1',{exact:true}).waitFor();
    assert.ok((await profile(desktop)).includes('160'));
    await capture(desktop,'desktop-refine');
  });
  await qa('layout at 360, 390, 430, 1280, 1440 and 1920 pixels with 44px actions',async()=>{
    for(const width of [360,390,430,1280,1440,1920]){
      await desktop.setViewportSize({width,height:width<=430?840:900});
      await tab(desktop,'shop').click();
      metrics.push({browser:'Chrome',panel:'shop',...(await layout(desktop))});
      if(width===360||width===390)await capture(desktop,'chrome-'+width+'-shop');
    }
  });
  await qa('unauthenticated, cross-origin and Whale Room requests are rejected',async()=>{
    const outsider=await fetch(origin+'/api/community/quay/rpg/settle',{method:'POST'});
    assert.equal(outsider.status,401);
    const restricted=await desktop.request.get(origin+'/api/community/quay/rpg?view=whale');
    assert.equal(restricted.status(),403);
    const csrf=await desktop.request.post(origin+'/api/community/quay/rpg',{headers:{origin:'https://unrelated.invalid'},data:{action:'refine'}});
    assert.equal(csrf.status(),403);
    const guest=await chrome.newPage({viewport:{width:360,height:740}});
    watch(guest);
    await guest.goto(origin+'/community?panel=arena',{waitUntil:'domcontentloaded'});
    await ready(guest);
    await guest.getByRole('link',{name:'เข้า LINE เพื่อส่ง Daily Pick'}).waitFor();
    await guest.close();
  });
  if(process.env.QUAY_QA_WEBKIT==='1')await qa('iPhone WebKit 390px opens the shop, forge and Daily Pick',async()=>{
    const safari=await webkit.launch();
    opened.push(safari);
    const phone=await safari.newPage({...devices['iPhone 13']});
    watch(phone);
    await authenticate(phone,match[1]);
    for(const mode of ['loadout','shop','refine','arena']){
      await tab(phone,mode).click();
      await phone.locator('[data-rpg-tab='+mode+'][aria-pressed=true]').waitFor();
      metrics.push({browser:'iPhone WebKit',panel:mode,...(await layout(phone))});
      if(mode==='shop')await capture(phone,'iphone-390-shop');
    }
  });
  assert.deepEqual(errors,[]);
  await writeFile(resolve(output,'measurements.json'),JSON.stringify({checks:sections,metrics},null,2)+'\n');
}catch(error){
  console.error(error.message,logs.replace(/key=[0-9a-f]{40}/g,'key=[redacted]'));
  throw error;
}finally{
  for(const browser of opened)await browser.close();
  if(child.exitCode===null){const exited=once(child,'exit');child.kill('SIGTERM');await exited;}
}
