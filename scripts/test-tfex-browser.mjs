import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.TFEX_PLAYWRIGHT_PATH || 'playwright');
const origin = process.env.TFEX_TEST_ORIGIN || 'http://127.0.0.1:3131';
const output = resolve(process.env.TFEX_SCREENSHOT_DIR || './tfex-browser-output');
await mkdir(output, { recursive:true });
const browser = await chromium.launch(process.env.TFEX_CHROME_CHANNEL ? { channel:process.env.TFEX_CHROME_CHANNEL } : {});
const results = [];
try {
  for (const [width,height] of [[360,800],[390,844],[430,932],[1280,900],[1440,900],[1920,1080]]) {
    const context = await browser.newContext({ viewport:{width,height}, deviceScaleFactor:1, permissions:['clipboard-read','clipboard-write'],
      reducedMotion:'reduce' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const route = await page.goto(origin+'/tfex?view=intelligence', {waitUntil:'load'});
    assert.equal(route.status(),200);
    const setup = page.locator('#tfex-setup:visible'), chart = page.locator('#tfex-chart:visible');
    await page.waitForFunction(() => document.querySelector('#tfex-chart canvas')?.width > 0);
    const yes = async (condition,message) => assert(await condition,message);
    await yes(page.getByRole('heading',{name:'TFEX Intelligence',exact:true}).isVisible(),'page heading');
    const copy = setup.getByRole('button',{name:'คัดลอกแผน',exact:true});
    const box = await copy.boundingBox();
    assert(box.height >= 44 && box.y+box.height <= height, 'copy must be first screen '+width);
    if(width<760) {
      assert((await setup.boundingBox()).y < (await chart.boundingBox()).y,'setup first on mobile');
      const nav = page.getByRole('navigation',{name:'เมนูด้านล่าง TFEX'});
      for(const control of await nav.getByRole('link').all()) assert((await control.boundingBox()).height >= 44);
    }
    const noOverflow = () => page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);
    assert(await noOverflow(), 'initial horizontal overflow '+width);
    const timings = await page.evaluate(() => {
      const nav=performance.getEntriesByType('navigation')[0];
      const fcp=performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null;
      const same=performance.getEntriesByType('resource').filter(item=>item.name.startsWith(location.origin));
      const sum=(items,field)=>items.reduce((total,item)=>total+item[field],0);
      const js=same.filter(item=>item.name.includes('/_next/static/')&&item.name.includes('.js'));
      return { ttfbMs:Math.round(nav.responseStart), fcpMs:fcp===null?null:Math.round(fcp),
        htmlEncodedBytes:nav.encodedBodySize, jsEncodedBytes:sum(js,'encodedBodySize'), sameOriginRequests:same.length };
    });
    await page.screenshot({path:resolve(output,width+'.png'),animations:'disabled'});
    await copy.click();
    await setup.getByText('คัดลอกแผนแล้ว').waitFor();
    const content = await page.evaluate(()=>navigator.clipboard.readText());
    assert.match(content,/DEMO · S50Z26 LONG/);
    for(const term of ['TP1','TP2','จุดตัดขาดทุน','RR หลังต้นทุน','5 นาที']) assert(content.includes(term));
    await page.getByRole('button',{name:/ทองคำ/}).click();
    await chart.getByRole('heading',{name:'GOZ26'}).waitFor();
    assert(await noOverflow(),'gold horizontal overflow '+width);
    await copy.click();
    await setup.getByText('คัดลอกแผนแล้ว').waitFor();
    assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/DEMO · GOZ26 SHORT/);
    await chart.getByRole('button',{name:'5m',exact:true}).click();
    assert.equal(await chart.getByRole('button',{name:'5m',exact:true}).getAttribute('aria-pressed'),'true');
    const navigation=page.getByRole('navigation',{name:width<760?'เมนูด้านล่าง TFEX':'เมนู TFEX',exact:true});
    await navigation.getByRole('link',{name:'ขนาดสัญญา'}).click();
    await page.getByLabel('เงินทุน (บาท)').fill('100');
    assert.match(await page.locator('#tfex-risk').innerText(),/0 สัญญา/);
    await navigation.getByRole('link',{name:'แจ้งเตือน'}).click();
    await page.getByLabel('แจ้งบนเว็บ').uncheck();
    await page.getByRole('button',{name:'บันทึกการแจ้งเตือน'}).click();
    await page.getByText('บันทึกการตั้งค่าทดลองแล้ว').waitFor();
    await navigation.getByRole('link',{name:'ผลย้อนหลัง'}).click();
    assert.match(await page.locator('#tfex-backtest').innerText(),/ยังไม่มีผล Walk-forward/);
    assert.equal(await page.locator('#tfex-backtest').getByText('Win rate',{exact:true}).count(),0);
    await page.getByRole('button',{name:'ใช้ธีมมืด'}).click();
    assert.equal(await page.locator('[data-tfex-intelligence]').getAttribute('data-intel-theme'),'dark');
    if(width===390) {
      await page.evaluate(()=>scrollTo(0,0));
      await page.screenshot({path:resolve(output,'390-dark.png'),animations:'disabled'});
      await context.setOffline(true);
      await page.getByText(/ออฟไลน์/).first().waitFor();
      await context.setOffline(false);
      await page.getByText(/ออฟไลน์/).first().waitFor({state:'hidden'});
    }
    assert(await noOverflow(),'dark horizontal overflow '+width);
    const privateResponse = await page.request.get(origin+'/api/tfex/intelligence?mode=market');
    assert.equal(privateResponse.status(),401);
    if (width===390) {
      await page.goto(origin+'/tfex?view=intelligence&mode=market');
      await page.getByRole('link',{name:'เข้าสู่ระบบ LINE',exact:true}).waitFor();
      assert.equal(await page.getByRole('button',{name:'คัดลอกแผน',exact:true}).count(),0);
      await page.goto(origin+'/tfex?view=workspace',{waitUntil:'domcontentloaded'});
      assert.equal(await page.locator('[data-tfex-intelligence]').count(),0);
      await page.goto(origin+'/tfex?symbol=S50Z26',{waitUntil:'domcontentloaded'});
      assert.equal(await page.locator('[data-tfex-intelligence]').count(),0);
    }
    assert.deepEqual(errors,[]);
    results.push({ width,height,copyTopPx:Math.round(box.y),...timings });
    await context.close();
  }
} finally { await browser.close(); }
await writeFile(resolve(output,'measurements.json'),JSON.stringify(results,null,2)+'\n');
console.log(JSON.stringify(results));
