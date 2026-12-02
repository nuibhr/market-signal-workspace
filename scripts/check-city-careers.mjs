// Run against a fresh local A/B preview. This changes only its two temporary game profiles.
import assert from 'node:assert/strict';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';

const require=createRequire(import.meta.url);
const {chromium,webkit,devices}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const links=[...(await readFile(process.env.CITY_PREVIEW_LOG,'utf8')).matchAll(/^Player ([AB]) (http:\/\/\S+)$/gm)].map(match=>match[2]);
assert.equal(links.length,2);
const origin=new URL(links[0]).origin;
const artifacts=process.env.CITY_QA_OUT||'/tmp/market-career-qa';
await mkdir(artifacts,{recursive:true});
const browser=await chromium.launch({...(process.env.PLAYWRIGHT_CHANNEL?{channel:process.env.PLAYWRIGHT_CHANNEL}:{}),
  args:['--no-proxy-server','--disable-backgrounding-occluded-windows']});
const failures=[], checks=[];
const hall=page=>page.getByRole('region',{name:'สถาบันอาชีพ'});
const button=(page,name)=>hall(page).getByRole('button',{name,exact:true});
const title=(page,name)=>hall(page).getByRole('heading',{name,exact:true});
function pass(check){checks.push(check);console.log('PASS',check);}
async function open(engine,viewport,url){
  const session=await engine.newContext(viewport);
  const page=await session.newPage();
  page.on('pageerror',error=>failures.push(error.message));
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.locator('[data-quay-game][data-ready=true]').waitFor();
  if(!(await page.locator('dialog[open]').count())){
    await page.locator('[data-nav=character]').click();
    await page.getByRole('button',{name:'คลาส',exact:true}).click();
  }
  await title(page,'Retail Investor').waitFor();
  return page;
}
async function choose(page,id,first){
  assert.equal(await hall(page).locator('[data-career]').count(),6);
  await page.locator('[data-career="'+id+'"]').click();
  assert.ok(await button(page,'เลือก '+first).isDisabled());
  await button(page,'1,000 เครดิต').click();
  await button(page,'เลือก '+first).click();
  await title(page,first).waitFor();
}
try{
  const a=await open(browser,{viewport:{width:1440,height:960}},links[0]);
  const b=await open(browser,{viewport:{width:360,height:800},hasTouch:true},links[1]);
  await choose(a,'business','Angel Investor');
  await choose(b,'news','News Reader');
  assert.equal(await b.evaluate(()=>document.documentElement.scrollWidth),360);
  assert.ok(await b.locator('dialog[open]').evaluate(el=>el.firstElementChild.scrollWidth-el.firstElementChild.clientWidth<=1));
  await a.screenshot({path:join(artifacts,'careers-desktop.png')});
  await b.screenshot({path:join(artifacts,'careers-mobile.png')});
  pass('six tracks, training gate, separate careers and 360 px layout');
  await button(a,'รอบตลาด').click();
  await hall(a).getByRole('button',{name:'ทดลองกับพอร์ตจำลอง',exact:true}).first().click();
  await hall(a).getByText(/ส่งแผนแล้ว.*35 XP/).waitFor();
  await button(a,'วิจัย').click();
  await button(a,'เริ่มวิจัย').click();
  await button(a,'รับบทวิเคราะห์ R').waitFor();
  assert.ok(await button(a,'รับบทวิเคราะห์ R').isDisabled());
  pass('simulated event and durable queued research with server timer');

  await button(a,'กองทุน').click();
  await hall(a).getByLabel('ชื่อกองทุน').fill('ทีมคลองข้อมูล');
  await button(a,'ตั้งกองทุนจำลอง').click();
  const code=await hall(a).getByText(/^รหัสเชิญ/).locator('strong').textContent();
  assert.match(code,/^[0-9A-F]{10}$/);
  await button(b,'กองทุน').tap();
  await hall(b).getByLabel('รหัสเชิญ').fill(code);
  await button(b,'เข้าร่วมกองทุน').tap();
  await hall(b).getByText(/สมาชิก 2\/8/).waitFor();
  const offer=page=>hall(page).locator('article').filter({has:page.getByRole('heading',{name:'หอข้อมูลการค้า',exact:true})});
  for(const page of [a,b])await offer(page).getByRole('button',{name:'โหวตและสมทบ 1,000',exact:true}).click();
  await button(a,'อัปเดตผลโหวต').click();
  await offer(a).getByRole('button',{name:'ปิดดีล',exact:true}).click();
  await hall(a).getByText('ปิดดีลวันนี้แล้ว · หอข้อมูลการค้า',{exact:true}).waitFor();
  await a.screenshot({path:join(artifacts,'career-fund.png')});
  await a.goto(origin+'/community?panel=class',{waitUntil:'domcontentloaded'});
  await title(a,'Angel Investor').waitFor();
  await button(a,'วิจัย').click();
  await button(a,'รับบทวิเคราะห์ R').waitFor();
  await button(a,'กองทุน').click();
  await hall(a).getByText('ปิดดีลวันนี้แล้ว · หอข้อมูลการค้า',{exact:true}).waitFor();
  pass('two accounts join by invitation, both vote, owner settles and data survives reload');

  if(process.env.CITY_QA_WEBKIT==='1'){
    const engine=await webkit.launch();
    try{
      const guest=await open(engine,devices['iPhone 13'],origin+'/community?panel=class');
      await choose(guest,'value','Analyst');
      assert.equal(await guest.evaluate(()=>document.documentElement.scrollWidth),390);
      await button(guest,'กองทุน').click();
      await hall(guest).getByRole('link',{name:'เข้าสู่ระบบ LINE เพื่อเล่นกับเพื่อน'}).waitFor();
      pass('WebKit iPhone 13 training and guest fund boundary');
    }finally{await engine.close();}
  }
  assert.deepEqual(failures,[]);
  await writeFile(join(artifacts,'checks.json'),JSON.stringify({checks,failures},null,2)+'\n');
}finally{await browser.close();}
