// Run against an isolated archive preview. The first synthetic resident submits today's exercise.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const urls=[...(await readFile(process.env.CITY_PREVIEW_LOG,'utf8')).matchAll(/^Player ([AB]) (http:\/\/\S+)$/gm)].map(match=>match[2]);
assert.equal(urls.length,2);
const origin=new URL(urls[0]).origin;
const artifacts=process.env.CITY_QA_OUT||'/tmp/market-city-qa';
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{}),args:['--no-proxy-server','--disable-backgrounding-occluded-windows']});
const logs=[],errors=[];
function pass(text){logs.push(text);console.log('PASS',text);}
const dialog=page=>page.locator('dialog[open]');
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const main=page=>page.locator('[data-quay-game]');
const api='/api/community/quay/market';

async function context(engine,spec,url){
  const view=await engine.newContext(spec);
  const page=await view.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('response',r=>{if(r.status()>=400&&r.url().includes('/community/quay/')&&r.url().endsWith('.webp'))errors.push('texture '+r.status());});
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await main(page).and(page.locator('[data-ready=true]')).waitFor();
  return {page,view};
}
async function district(page,label,identifier){
  await page.locator('[data-nav=map]').click();
  await dialog(page).getByRole('button',{name:'เดินไป'+label,exact:true}).click();
  await main(page).and(page.locator('[data-district="'+identifier+'"]')).waitFor();
}
async function desk(page){
  await button(page,'เดินไปกระดานสแกน').click();
  await dialog(page).getByRole('heading',{name:'กระดานสแกนตลาด',exact:true}).waitFor();
}
async function get(page,path=api){
  return page.evaluate(async path=>{
    const response=await fetch(path);return {status:response.status,value:await response.json()};
  },path);
}
const close=page=>dialog(page).getByRole('button',{name:'ปิดหน้าต่าง',exact:true}).click();
try{
  const {page:a}=await context(browser,{viewport:{width:1440,height:960}},urls[0]);
  const {page:b}=await context(browser,{viewport:{width:390,height:844},hasTouch:true},urls[1]);
  await a.locator('[data-q-actor]:not([data-self])').waitFor({state:'attached'});
  assert.equal((await get(a)).value.error,'VISIT_MARKET_BOARD');
  await district(a,'ย่านตลาดหุ้น','market');
  await b.locator('[data-q-actor]:not([data-self])').waitFor({state:'detached'});
  assert.equal((await get(a)).value.error,'VISIT_MARKET_BOARD');
  await a.screenshot({path:join(artifacts,'market-desktop.png')});
  await district(b,'ย่านตลาดหุ้น','market');
  await a.locator('[data-q-actor]:not([data-self])').waitFor({state:'attached'});
  pass('physical gate, district separation and two players meeting again');
  await desk(a);
  const feed=(await get(a)).value;
  assert.equal(feed.status,'READY');
  assert.ok(feed.board.rows.length>=2 && feed.board.rows.every(row=>row.asOf===feed.board.asOf));
  const [first,second]=feed.board.rows;
  await a.locator('[data-market-symbol="'+first.symbol+'"]').click();
  await a.locator('[data-market-symbol="'+second.symbol+'"]').click();
  await button(a,'วางแผน '+first.symbol).click();
  const entry=first.price;
  const stop=Math.max(.01,Math.round(entry*.97*100)/100);
  const target=Math.round(entry*1.08*100)/100;
  for(const [label,value] of [['ราคาเข้า',entry],['จุดตัดขาดทุน',stop],['ราคาเป้าหมาย',target]]) await a.getByLabel(label,{exact:true}).fill(String(value));
  await a.getByLabel('เหตุผลและเงื่อนไขเข้าของคุณ').fill('ผมจะรอให้ปิดเหนือแนวเดิมพร้อมวอลุ่มดีขึ้น แล้วค่อยประเมินขนาดสถานะ');
  await a.screenshot({path:join(artifacts,'market-plan.png')});
  await button(a,'บันทึกแผนและส่งภารกิจ').click();
  await dialog(a).getByText('วันนี้ส่งแผนแล้ว · 100 แต้ม',{exact:true}).waitFor();
  await a.reload({waitUntil:'domcontentloaded'});
  await main(a).and(a.locator('[data-ready=true][data-district=market]')).waitFor();
  await desk(a);
  await dialog(a).getByText('วันนี้ส่งแผนแล้ว · 100 แต้ม',{exact:true}).waitFor();
  await dialog(a).getByText(/ดูกราฟ/).waitFor();
  pass('authorized real archive, choose two, author a risk plan, award once and reload');
  await desk(b);
  await b.locator('[data-market-symbol]').first().waitFor();
  await b.locator('[data-market-symbol]').nth(0).tap();
  await b.locator('[data-market-symbol]').nth(1).tap();
  assert.equal((await get(b)).value.journal.length,0);
  const layout=await b.evaluate(()=>({view:innerWidth,doc:document.documentElement.scrollWidth}));
  assert.deepEqual(layout,{view:390,doc:390});
  assert.ok(await dialog(b).evaluate(el=>el.firstElementChild.scrollWidth-el.firstElementChild.clientWidth<=1));
  await b.screenshot({path:join(artifacts,'market-mobile.png')});
  await close(b);
  await b.locator('[data-nav=character]').tap();
  for(const name of ['คลาส','คู่หู','อุปกรณ์']){
    await dialog(b).getByRole('button',{name,exact:true}).tap();
    assert.equal(await b.locator('dialog[open]').count(),1);
    assert.equal(await dialog(b).locator('a[href*="district=fountain"]').count(),0);
  }
  await close(b);
  await b.locator('[data-scan-link]').waitFor();
  assert.equal(await b.locator('[data-scan-link]').getAttribute('href'),'/thai');
  await district(b,'ย่านท่าเรือนักลงทุน','quay');
  pass('mobile comparison, a single wardrobe, scanner shortcut and the return gate');
  const guest=await context(browser,{viewport:{width:360,height:800},hasTouch:true},origin+'/community');
  await district(guest.page,'ย่านตลาดหุ้น','market');await desk(guest.page);
  await dialog(guest.page).getByText('เข้าสู่ระบบ LINE',{exact:true}).waitFor();
  assert.equal((await get(guest.page)).value.status,'LOCKED');
  assert.equal(await guest.page.locator('[data-market-symbol]').count(),0);
  pass('guest sees the login action without privileged prices');
  if(process.env.CITY_QA_WEBKIT==='1'){
    const safari=await webkit.launch();
    try{
      const guest=await context(safari,devices['iPhone 13'],origin+'/community');
      await district(guest.page,'ย่านตลาดหุ้น','market');await desk(guest.page);
      await dialog(guest.page).getByText('เข้าสู่ระบบ LINE',{exact:true}).waitFor();
      assert.equal(await guest.page.evaluate(()=>document.documentElement.scrollWidth),390);
      pass('WebKit iPhone 13 emulation can travel and open the market desk');
    }finally{await safari.close();}
  }
  assert.deepEqual(errors,[]);
  await writeFile(join(artifacts,'checks.json'),JSON.stringify({checks:logs,scannerAsOf:feed.board.asOf,sourceMode:feed.board.mode},null,2)+'\n');
}finally{await browser.close();}
