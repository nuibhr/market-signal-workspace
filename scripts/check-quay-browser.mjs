import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const button=(page,name)=>page.getByRole('button',{name,exact:true});
const dialog=page=>page.locator('dialog[open]');
const nav=(page,id)=>page.locator('[data-nav="'+id+'"]');
const close=page=>button(page,'ปิดหน้าต่าง').click();

export async function checkQuay({browser,webkit,devices,origin,artifacts,check,watch,picture,frameSample,session,peerSession}) {
  const metrics=[];
  async function open(engine,options={},token) {
    const context=await engine.newContext(options);
    if(token) await context.addCookies([{name:'nugaom_session',value:token,url:origin}]);
    const page=await context.newPage();
    if(options.viewport?.width===360) await page.addInitScript(()=>Object.defineProperty(crypto,'randomUUID',{value:undefined}));
    watch(page);
    await page.goto(origin+'/community',{waitUntil:'domcontentloaded'});
    await page.locator('[data-quay-game][data-ready=true]').waitFor();
    await page.locator('[data-self][data-x]').waitFor({state:'attached'});
    await page.evaluate(()=>document.fonts.ready);
    return {context,page};
  }
  async function layout(page,w) {
    const entry=await page.evaluate(()=>{
      const box=document.querySelector('[data-quay-game]').getBoundingClientRect();
      const resources=performance.getEntriesByType('resource');
      const bytes=match=>resources.filter(match).reduce((total,entry)=>total+entry.encodedBodySize,0);
      return {viewport:innerWidth,height:innerHeight,document:document.documentElement.scrollWidth,stageHeight:Math.round(box.height),
        controls:[...document.querySelectorAll('[data-nav]')].map(el=>Math.round(el.getBoundingClientRect().height)),
        fcpMs:Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime)||null,
        artBytes:bytes(r=>r.name.includes('/community/quay/')),jsBytes:bytes(r=>/\.js(?:\?|$)/.test(r.name))};
    });
    assert.equal(entry.document,w,'document fits at '+w+'px');
    assert.equal(entry.stageHeight,entry.height,'game fills first viewport at '+w);
    assert.ok(entry.controls.every(height=>height>=44),'navigation target height');
    metrics.push(entry);
  }
  async function visit(page,destination) {
    await nav(page,'map').click();
    await dialog(page).getByRole('button',{name:new RegExp('^'+destination)}).click();
    await page.getByRole('heading',{name:destination,exact:true}).waitFor();
  }
  const desktop={viewport:{width:1440,height:960}};
  const resident=await open(browser,desktop,session);
  const a=resident.page;
  await layout(a,1440);
  await picture(a,'quay-desktop');
  const at=()=>a.locator('[data-self]').evaluate(el=>Number(el.dataset.x));
  const x=await at();
  await a.keyboard.press('ArrowRight');
  await a.waitForFunction(start=>{const el=document.querySelector('[data-self]');return Number(el.dataset.x)>start+27 && el.dataset.walking==='false';},x);
  assert.ok(Math.abs(await at()-x-31)<1);
  check('quay keyboard tap advances exactly one stride and stops');

  const peer=await open(browser,desktop,peerSession);
  const b=peer.page;
  await a.locator('[data-q-actor]:not([data-self])').waitFor({state:'attached'});
  await button(a,'ประกาศ GM').click();await dialog(a).getByText('ท่าเรือเปิดให้สำรวจ').waitFor();await close(a);
  await a.locator('[data-ground=lens]').first().click();
  await a.locator('[data-nav=bag] b').waitFor();
  await button(a,'รับภารกิจ').click();
  await button(a,'เดินไปเก็บหลักฐาน').click();
  await button(a,'เดินไปส่งงาน').waitFor();
  assert.equal(await b.locator('[data-ground=ledger]').count(),0,'evidence is private');
  await button(a,'เดินไปส่งงาน').click();
  const frames=await frameSample(a);
  await dialog(a).getByText('สถานการณ์จำลอง',{exact:true}).waitFor();
  await picture(a,'quay-registrar');
  await button(a,'10 หน่วย').click();
  await dialog(a).getByRole('status').last().waitFor();
  await button(a,'20 หน่วย').click();
  await dialog(a).getByText('ส่งงานสำเร็จ',{exact:true}).waitFor();
  await close(a);
  await nav(a,'bag').click();await dialog(a).locator('[data-bag=compass]').waitFor();
  await dialog(a).locator('[data-bag=compass]').click();
  await button(a,'สวมเป็นของประดับ').click();
  await a.locator('[data-self] [data-relic=compass]').waitFor();
  await button(a,'อัปเกรดเป็น +1 · ใช้แว่น 1 ชิ้น').click();
  await a.locator('[data-self] [data-relic=compass][data-level="1"]').waitFor();
  await a.locator('[data-self] [style*="actor-hero-scout"]').waitFor();
  await picture(a,'quay-inventory');
  await button(a,'วางของลงพื้น').click();
  const dropped=a.locator('[data-ground=compass][data-version="2"]');
  await dropped.waitFor();
  const id=await dropped.getAttribute('data-item-id');
  const shared=b.locator('[data-item-id="'+id+'"]');
  await shared.waitFor({state:'attached'});
  await visit(b,'โต๊ะนายทะเบียน');await close(b);
  await shared.click();
  await shared.waitFor({state:'detached'});
  await dropped.waitFor({state:'detached'});
  await nav(b,'bag').click();await dialog(b).locator('[data-bag=compass]').getByText('เข็มทิศนักสำรวจ +1').waitFor();await close(b);
  await nav(a,'bag').click();await dialog(a).getByText('กระเป๋ายังว่าง').waitFor();await close(a);
  check('two signed-in browsers share one dropped reward, keep evidence private and complete the risk lesson');
  await nav(b,'map').click();
  await picture(b,'quay-map');
  await dialog(b).getByRole('button',{name:'เดินไปโรงช่างของสะสม',exact:true}).click();
  await dialog(b).getByRole('heading',{name:'โรงช่างของสะสม'}).waitFor();
  await dialog(b).getByRole('button',{name:/เข็มทิศนักสำรวจ \+1/}).click();
  await dialog(b).getByRole('heading',{name:'กระเป๋าภาคสนาม'}).waitFor();
  await close(b);
  check('map pin walks a resident around the city to the workshop and opens equipment');
  await nav(a,'bag').click();
  await button(a,'กล่องรางวัล · 1 กล่อง').click();
  await dialog(a).locator('[data-box=risk]').click();
  await dialog(a).locator('[data-box=risk]').getByText(/ได้รับ/).waitFor();
  await picture(a,'quay-rewards');
  await close(a);
  check('GM announcement, player evolution, recipe, wearable and earned loot box');

  await nav(a,'character').click();
  await button(a,'คลาส').click();
  await dialog(a).getByRole('heading',{name:'Retail Investor',exact:true}).waitFor();
  await dialog(a).getByRole('button',{name:'1,000 เครดิต',exact:true}).click();
  await a.locator('[data-career=technical]').click();
  await dialog(a).getByRole('button',{name:'เลือก Chartist',exact:true}).click();
  await dialog(a).getByRole('heading',{name:'Chartist',exact:true}).waitFor();
  await picture(a,'quay-classes');
  await button(a,'รูปลักษณ์').click();await a.locator('[data-character=braid]').click();
  await a.getByRole('button',{name:/ชุดนักปราชญ์กราฟ/}).click();
  await button(a,'บันทึกตัวละคร').click();
  await dialog(a).waitFor({state:'hidden'});
  await a.reload();await a.locator('[data-ready=true]').waitFor();
  const dressed=()=>a.locator('[data-self] [style*="wear-scholar-front"]');
  await dressed().waitFor({state:'attached'});
  await b.locator('[data-q-actor]:not([data-self]) [style*="wear-scholar-front"]').waitFor({state:'attached'});
  await visit(a,'ม้านั่งริมน้ำ');await button(a,'นั่งพัก').click();
  await a.locator('[data-self][data-action=seated]').waitFor({state:'attached'});
  await b.locator('[data-q-actor]:not([data-self])[data-action=seated]').waitFor({state:'attached'});
  assert.ok(await dressed().isVisible(),'outfit stays visible while seated');
  await visit(a,'ม้านั่งริมน้ำ');await button(a,'นอนพัก').click();
  await a.locator('[data-self][data-action=sleeping]').waitFor({state:'attached'});
  assert.ok(await dressed().isVisible(),'outfit stays visible while sleeping');
  await button(a,'ดูผู้เล่นในลาน').click();await dialog(a).getByRole('button',{name:'โบกมือ',exact:true}).click();
  await b.locator('[data-q-actor]:not([data-self])').getByText('👋').waitFor();
  check('wardrobe survives reload, remote clothes, seated pose and emote render in the other browser');
  await b.goto(origin+'/community?compose=1&roomId=tfex&market=tfex&symbol=S50Z26',{waitUntil:'domcontentloaded'});
  await b.locator('#plaza-ideas-board').waitFor();
  assert.equal(await b.locator('[data-quay-game]').count(),0);
  check('TFEX share link opens the existing trade board');
  await peer.context.close();await resident.context.close();

  for(const [width,height] of [[360,800],[390,844],[430,932],[1280,800],[1920,1080]]) {
    const {context,page}=await open(browser,{viewport:{width,height},hasTouch:width<600,reducedMotion:'reduce'});
    await layout(page,width);
    if(width===390 || width===360) {
      await picture(page,'quay-mobile-'+width);
      for(const section of ['missions','bag','character','map','invest']) {
        await nav(page,section).tap();
        const sheet=dialog(page);
        assert.ok(await sheet.evaluate(el=>el.firstElementChild.scrollWidth-el.firstElementChild.clientWidth<=1));
        await close(page);
      }
    }
    if(width===390){
      await nav(page,'invest').tap();
      for(const href of ['/thai','/tfex','/risk']) assert.equal(await dialog(page).locator('a[href="'+href+'"]').count(),1);
      await dialog(page).getByText('ลองวางแผนหุ้นไทยในเกม',{exact:true}).tap();
      await dialog(page).getByLabel('เงินทุนจำลอง').fill('20000');
      await dialog(page).getByText(/งบเสี่ยง 200 บาท/).waitFor();
      await button(page,'รอบเช้า เลข 7').tap();
      await dialog(page).getByText(/ปิดจำลอง.*คุณเลือก 7/).waitFor();
      await picture(page,'quay-investment');
      await close(page);
      await nav(page,'map').tap();
      await dialog(page).getByRole('button',{name:'เดินไปหอฝึกลงทุน',exact:true}).tap();
      await dialog(page).getByRole('heading',{name:'หอฝึกลงทุน',exact:true}).waitFor();
      await close(page);
      await button(page,'รับภารกิจ').tap();await button(page,'เดินไปเก็บหลักฐาน').tap();
      await button(page,'เดินไปส่งงาน').waitFor();
      await page.reload();await page.locator('[data-ready=true]').waitFor();
      await nav(page,'invest').tap();
      await dialog(page).getByText(/ปิดจำลอง.*คุณเลือก 7/).waitFor();
      await close(page);
      await nav(page,'bag').tap();await dialog(page).locator('[data-bag=ledger]').waitFor();
      await picture(page,'quay-mobile-bag');
    }
    await context.close();
  }
  check('six widths, mobile panels, touch pickup, private guest inventory after reload, reduced motion');
  let safariResult=null;
  if(process.env.WORLD_QA_WEBKIT==='1'){
    const safari=await webkit.launch();
    try {
      const {context,page}=await open(safari,{...devices['iPhone 13'],reducedMotion:'reduce'});
      await button(page,'รับภารกิจ').tap();await button(page,'เดินไปเก็บหลักฐาน').tap();
      await button(page,'เดินไปส่งงาน').waitFor();
      await page.reload();await page.locator('[data-ready=true]').waitFor();
      await nav(page,'bag').tap();await dialog(page).locator('[data-bag=ledger]').waitFor();
      safariResult={engine:await safari.version(),width:await page.evaluate(()=>innerWidth)};
      await context.close();
      check('quay WebKit iPhone emulation walks to evidence, picks it up by touch and restores it');
    }finally{await safari.close();}
  }
  await writeFile(join(artifacts,'quay-metrics.json'),JSON.stringify({engine:await browser.version(),frames,multiplayerAccounts:2,metrics,webkit:safariResult},null,2)+'\n');
}
