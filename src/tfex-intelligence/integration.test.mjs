import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { normalizeManifest, createTfexAdapter, quoteIsTimely, selectActiveContract, continuousHistory, safeSnapshot } from './adapter.mjs';
import { createIntelligenceHandlers } from './handlers.mjs';
import { tfexEntitlements } from './entitlements.mjs';
import { deliverTfexAlerts, getPreferences, savePreferences, webAlerts } from './alerts.mjs';
import { ENGINE_VERSION } from './engine.mjs';
import { demoFor } from './demo.mjs';
import { claimScan, loadSnapshot, openSignals, publishSignal, trackSignal, latestSignal, saveSnapshot } from './store.mjs';
import { TFEX_INTELLIGENCE_SCHEMA } from './schema.mjs';
import { runTfexScan } from './worker.mjs';
import { closeStorage, storage } from '../storage/database.mjs';

const temp = mkdtempSync(path.join(os.tmpdir(),'tfex-intel-tests-'));
process.env.STORAGE_PROVIDER = 'sqlite';
process.env.DATABASE_PATH = path.join(temp,'db.sqlite');
process.env.STRIPE_PRICE_STARTER_MONTHLY = 'price_testStarter';
process.env.STRIPE_PRICE_PRO_MONTHLY = 'price_testPro';
after(async () => { await closeStorage(); rmSync(temp,{recursive:true,force:true}); });

const now = demoFor('S50').asOf;
const iso = epoch => new Date(epoch * 1000).toISOString();
const liveQuote = (symbol, observed = now-2, volume = 100) => ({ symbol, bid:858.2, ask:858.3, price:858.3, volume, openInterest:1000, observedAt:iso(observed), source:'fixture' });
const round = {start:now-3600,end:now+1800,tradeDay:'2026-12-01'};
const raw = {root:'S50',symbol:'S50Z26',lastTradingAt:now+18000,costValidUntil:now+9000,costSource:'fixture', feePerSide:30,
  margin:14000,slippageTicks:1,maxSpreadTicks:3,sessions:[round]};
const manifest = options => normalizeManifest({source:'test fixture',validUntil:now+86000,delaySeconds:0,contracts:[raw,...options]});
const req = (query = '', init) => new Request('https://example.test/api/tfex/intelligence'+query,init);
const future = new Date(Date.now()+86400000*2).toISOString();
const pro = { id:'pro', billing:{plan_id:'pro',status:'active',paid_until:future}};
const trial = { id:'trial',trial_ends_at:future };
const starter = { id:'starter', billing:{plan_id:'starter',status:'active',paid_until:future}};

test('licensed adapter rejects stale/unobserved quotes, expired contracts and incomplete bars', async () => {
  const first=manifest([{...raw,symbol:'S50H27'}]);
  assert.equal(selectActiveContract(first.contracts, {S50Z26:liveQuote('S50Z26'),S50H27:liveQuote('S50H27',now-2,200)},'S50',now).contract.symbol,'S50H27');
  const outdated = {...first.contracts[1],costValidUntil:now-1};
  assert.equal(selectActiveContract([outdated],{S50H27:liveQuote('S50H27')},'S50',now),null);
  assert.equal(quoteIsTimely({...liveQuote('S50Z26'),observedAt:null,receivedAt:iso(now)},now),false);
  assert.equal(quoteIsTimely(liveQuote('S50Z26',now-901),now,900),true);
  assert.equal(quoteIsTimely(liveQuote('S50Z26',now-3),now,900),false);
  for (const item of [{...raw,margin:null},{...raw,symbol:'S50garbage'},{...raw,sessions:[round,round]}]) assert.throws(()=>manifest([item]),/TFEX_/);
  const sample = time => ({time,open:858,low:857,high:859,close:858,volume:100});
  const calls=[];
  const adapter = createTfexAdapter({client:{
    getQuote:async symbol=>liveQuote(symbol),
    getCandles:async (symbol,frame)=>{calls.push(frame);return {symbol,bars:[sample(now-3600),sample(now-600),sample(now-300),sample(now)]};},
  }});
  assert.equal((await adapter.candles(first.contracts[0],'60m',now,100)).length,1);
  const bars = await adapter.candles(first.contracts[0],'5m',now,100);
  assert.deepEqual(bars.slice(-2).map(bar=>bar.time),[now-600,now-300]);
  assert.deepEqual(calls,['1h','5m']);
  assert.equal(continuousHistory(bars,[round],300,now,4,3).length,0);
  assert.equal(continuousHistory(bars,[round],300,now,4,2).length,2);
  assert.equal(safeSnapshot({...demoFor('S50'),quality:'LIVE',expiresAt:now},now).scan.setup,undefined);
});

test('entitlement preserves trial, legacy PRO and Starter market boundaries', () => {
  assert.deepEqual(tfexEntitlements(null),{market:false,alerts:false,backtest:false,signedIn:false,plan:'guest'});
  assert.equal(tfexEntitlements({id:'old', subscription_ends_at:future}).alerts,true);
  assert.equal(tfexEntitlements(starter).market,false);
  assert.equal(tfexEntitlements(trial).market,true);
  assert.equal(tfexEntitlements(trial).alerts,false);
  assert.equal(tfexEntitlements(pro).backtest,true);
  assert.equal(tfexEntitlements({...pro,demo:{role:'pro',expiresAt:future}}).market,false);
});

test('HTTP boundary permits labelled demo and rejects unauthorized market, POST origins and unprovisioned LINE', async () => {
  let member=null, touched=0, licensed=false, written=null;
  const handlers=createIntelligenceHandlers({ currentMember:async()=>member,sameOrigin:r=>r.headers.get('origin')==='https://example.test',
    limit:async()=>null,clock:()=>now,licensed:()=>licensed,env:{},snapshot:async()=>{
      touched++;return {...demoFor('S50'),quality:'LIVE',asOf:now-30,expiresAt:now-2};
    },preferences:async()=>({preferences:{}}),loadAlerts:async()=>({preferences:{},events:[]}),save:async(id,value)=>{written={id,value};} });
  assert.equal((await (await handlers.GET(req('?mode=demo'))).json()).snapshot.quality,'DEMO');
  assert.equal((await handlers.GET(req('?product=../../x'))).status,400);
  assert.equal((await handlers.GET(req('?mode=market'))).status,401);
  member=starter;
  assert.equal((await handlers.GET(req('?mode=market'))).status,403);
  assert.equal(touched,0);
  member=trial;
  assert.equal((await handlers.GET(req('?mode=market&section=alerts'))).status,403);
  assert.equal((await (await handlers.GET(req('?mode=market'))).json()).reason,'SOURCE_NOT_AUTHORIZED');
  licensed=true;
  const response=await handlers.GET(req('?mode=market'));
  assert.match(response.headers.get('cache-control'),/private, no-store/);
  assert.equal((await response.json()).snapshot.quality,'STALE');
  const save=(body,origin='https://example.test')=>handlers.POST(req('',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}));
  member=pro;
  assert.equal((await save({},'https://evil.example')).status,403);
  assert.equal((await save({})).status,400);
  const prefs={web:true,line:false,roots:['GO'],events:['TP1']};
  assert.equal((await save({...prefs,line:true})).status,409);
  assert.equal((await save(prefs)).status,200);
  assert.deepEqual(written,{id:pro.id,value:prefs});
});

test('migration parity, lease, append-only lifecycle, dedup and LINE retry are consistent', async () => {
  const sql=readFileSync(new URL('../../deploy/cloudflare/migrations/0033_tfex_intelligence.sql',import.meta.url),'utf8');
  assert.equal(TFEX_INTELLIGENCE_SCHEMA.trim(),sql.trim());
  const create=new DatabaseSync(':memory:');
  create.exec('PRAGMA foreign_keys=ON; CREATE TABLE members(id TEXT PRIMARY KEY);'+sql);
  assert.equal(create.prepare("SELECT count(*) AS qty FROM sqlite_master WHERE type='table' AND name LIKE 'tfex_intel_%'").get().qty,7);
  create.close();
  assert.equal((await storage.first('SELECT version FROM storage_migrations WHERE version=33')).version,33);
  const [lease,other]=await Promise.all([claimScan(now),claimScan(now)]);
  assert.equal([lease,other].filter(Boolean).length,1);
  const demo=demoFor('S50');
  const setup={...demo.scan.setup, expiresAt:now+2700,manageUntil:now+3600};
  const info={root:'S50',symbol:demo.contract.symbol,tradeDay:'2026-12-01',setup,engineVersion:ENGINE_VERSION,contract:demo.contract};
  const row=await publishSignal(info);
  const another=await publishSignal({...info,setup:{...setup,tp2:999}});
  assert.equal(row.id,another.id);
  assert.equal(another.setup.tp2,setup.tp2);
  const [lo,hi]=setup.zone;
  const bars=[
    {time:now,open:lo,low:lo,high:hi,close:hi},
    {time:now+300,open:lo,low:lo,high:hi+.1,close:hi},
    {time:now+600,open:hi,low:lo,high:setup.tp2+.1,close:setup.tp1},
  ];
  assert.equal((await Promise.all([trackSignal(row,bars,now+900),trackSignal(row,bars,now+900)])).filter(Boolean).length,1);
  const signal=await latestSignal(demo.contract.symbol,now+900);
  assert.deepEqual(signal.events.map(event=>event.status),['WAITING','ENTRY_TOUCHED','CONFIRMED','ACTIVE','TP1','TP2']);
  assert.equal((await openSignals('S50')).length,0);
  await saveSnapshot('S50',{asOf:now,quality:'LIVE'});
  await saveSnapshot('S50',{asOf:now-1,quality:'STALE'});
  assert.equal((await loadSnapshot('S50')).quality,'LIVE');
  const member='tfex-integration-pro', lineId='U'+'a'.repeat(32);
  await storage.run('INSERT INTO members(id,line_id,display_name,subscription_ends_at,created_at,updated_at) VALUES(?,?,?,?,?,?)',
    member,lineId,'Fixture',future,iso(now),iso(now));
  const prefs={web:true,line:true,roots:['S50'],events:['TP1']};
  await savePreferences(member,prefs,now);
  assert.deepEqual((await getPreferences(member)).preferences,prefs);
  assert.deepEqual((await webAlerts(member,now+920)).events.map(event=>event.kind),['TP1']);
  const keys=[];
  const env={TFEX_INTELLIGENCE_LINE_ENABLED:'true',TFEX_INTELLIGENCE_LINE_PROVIDER_VERIFIED:'true',LINE_CHANNEL_ACCESS_TOKEN:'test only'};
  assert.equal(await deliverTfexAlerts({env,now:now+920,send:async value=>{keys.push(value.retryKey);throw Error('timeout');}}),0);
  assert.equal(await deliverTfexAlerts({env,now:now+968,send:async value=>{keys.push(value.retryKey);return {sent:true};}}),1);
  assert.equal(keys[0],keys[1]);
  assert.equal(await deliverTfexAlerts({env,now:now+980,send:async()=>{throw Error('should never send twice');}}),0);
});

test('central scan uses the injected licensed adapter and fails closed without rights', async () => {
  const fixture=demoFor('S50');
  const hour=now-now%3600;
  const sessions=[{start:hour-240*3600,end:hour-3600,tradeDay:'2026-11-30'},{start:hour-3600,end:now+1800,tradeDay:'2026-12-01'}];
  // The test feeds closed exchange-aligned fixtures; rights evidence is entirely synthetic.
  const metadata={ source:'fixture', validUntil:now+18000, delaySeconds:0, contracts:[{...fixture.contract,sessions,lastTradingAt:now+7200,costValidUntil:now+6200}] };
  const env={TFEX_INTELLIGENCE_ENABLED:'true',TFEX_DISPLAY_RIGHTS_CONFIRMED:'true'};
  const evidence={settrade:{status:'CONFIRMED',markets:['tfex'],evidenceId:'test evidence',verifiedAt:iso(now-5),validUntil:iso(now+9000)}};
  const at=now+150; // after lease from the preceding test, before the next 5m close
  const calls=[];
  const adapter={quote: async contract=>{calls.push('quote');return liveQuote(contract.symbol,at-3);},
    candles:async (contract,frame)=>{calls.push(frame);return frame==='1d'?[{time:'2026-11-30',high:858,low:854,close:856}]:fixture.frames[frame];}};
  assert.equal((await runTfexScan({env, now:at, load:async()=>metadata, adapter,evidence:{}})).status,'DISABLED');
  assert.deepEqual(calls,[]);
  const ran=await runTfexScan({env,now:at,load:async()=>metadata,adapter,evidence,deliver:async()=>0});
  assert.equal(ran.status,'OK');
  assert.deepEqual(calls.toSorted(),['15m','1d','5m','60m','quote']);
  const shared=await loadSnapshot('S50');
  assert.equal(shared.mode,'market');
  assert.equal(shared.quality,'LIVE');
  assert.equal(shared.scan.side,'LONG');
  assert.equal((await runTfexScan({env,now:at,load:async()=>metadata,adapter,evidence})).status,'BUSY');
});

test('a delayed-only deployment derives displayed close from delayed bars and emits no plans or pushes', async () => {
  const demo = demoFor('S50');
  const hour=now-now%3600;
  const delayedTime=now+950;
  const verified={settrade:{status:'CONFIRMED',markets:['tfex'],evidenceId:'test',verifiedAt:iso(now-100),validUntil:iso(now+9000)}};
  const env={TFEX_INTELLIGENCE_ENABLED:'true',TFEX_DISPLAY_RIGHTS_CONFIRMED:'true'};
  const sessions=[{start:hour-240*3600,end:hour-3600,tradeDay:'2026-11-30'},{start:hour-3600,end:now+3600,tradeDay:'2026-12-01'}];
  const meta={source:'fixture',delaySeconds:900,validUntil:now+18000,contracts:[{...demo.contract,sessions,lastTradingAt:now+7200,costValidUntil:now+6200}]};
  const called=[];
  const result=await runTfexScan({env,now:delayedTime,evidence:verified,load:async()=>meta,adapter:{
    quote:async()=>{called.push('quote');throw Error('delayed uses no quote');},
    candles:async (contract,frame)=>demo.frames[frame],
  },deliver:async()=>{called.push('alert');}});
  assert.equal(result.status,'OK');
  assert.deepEqual(called,[]);
  const state=await loadSnapshot('S50');
  assert.equal(state.quality,'DELAYED');
  assert.equal(state.observedAt,now);
  assert.equal(state.quote.price,demo.frames['5m'].at(-1).close);
  assert.equal(state.quote.bid,null);
  assert.equal(state.scan.reason,'DELAYED_DATA');
  assert.equal(state.signal,null);
});
