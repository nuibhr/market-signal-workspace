import test from 'node:test';
import assert from 'node:assert/strict';
import {createStockIntradayReader,getFmpIntraday,intradayDisplayAllowed} from './stock-intraday.mjs';
import {createChartHandler} from './contracts/v1/chart-handlers.mjs';
import {candleClosedAt} from './delayed-candles.mjs';

const asset={id:'thai',instrumentId:'SET100:PTT',symbol:'PTT'};
const quarter=900000, start=Date.parse('2026-11-30T06:00:00Z');
const bar=(ms,price=10)=>({time:ms/1000,open:price,low:price,high:price,close:price,volume:2});
const native=now=>({...asset,instrumentId:'SET:PTT',timeframe:'15m',source:'Settrade',bars:[bar(now-2*quarter),bar(now-quarter)]});

test('simultaneous customers share one read, closed bars advance by a quarter and never use a future or daily bar',async()=>{
  let now=start,calls=0,saves=0;
  const read=createStockIntradayReader({clock:()=>now,snapshot:async()=>null,publish:async()=>{saves++;},
    sources:{settrade:async()=>{calls++;return native(now);}}});
  const [a,b]=await Promise.all([read(asset,['settrade']),read(asset,['settrade'])]);
  assert.equal(a,b);assert.equal(calls,1);assert.equal(a.bars.length,1);assert.equal(a.dataAsOf,new Date(now-quarter).toISOString());
  now+=quarter;
  const next=await read(asset,['settrade']);
  assert.equal(saves,2);assert.equal(next.bars[0].time-a.bars[0].time,900);
});

test('a provider outage keeps its authorized snapshot, and a changed provider allowlist cannot reuse it',async()=>{
  const saved={source:'Settrade',dataAsOf:new Date(start-quarter*9).toISOString(),receivedAt:new Date(start-quarter*8).toISOString()};
  const read=createStockIntradayReader({clock:()=>start,snapshot:async()=>saved,sources:{settrade:async()=>{throw Error();},yahoo:async()=>{throw Error();}}});
  assert.equal(await read(asset,['settrade']),saved);
  await assert.rejects(read(asset,['yahoo']),/PROVIDER_UNAVAILABLE/);
  assert.equal(intradayDisplayAllowed('yahoo',{YAHOO_EOD_DISPLAY_RIGHTS_CONFIRMED:'true'}),false);
});

test('FMP normalizes US exchange wall time across DST and drops extended-hours rows',async()=>{
  const dates=['2026-11-02 09:30:00','2026-11-02 08:30:00','2026-10-30 09:30:00'];
  const output=await getFmpIntraday({id:'us',symbol:'AAPL',instrumentId:'US:AAPL'},{now:start,apiKey:'fixture',fetcher:async u=>{
    assert.equal(u.pathname,'/stable/historical-chart/15min');return Response.json(dates.map(date=>({...bar(start),date})));
  }});
  assert.deepEqual(output.bars.map(b=>new Date(b.time*1000).toISOString()),['2026-10-30T13:30:00.000Z','2026-11-02T14:30:00.000Z']);
});

test('stock quarter chart enforces tier and intraday rights before reading, exposes verified close time on Thai, DR and US',async()=>{
  for(const market of ['thai','dr','us']){
    const a={id:market,instrumentId:market+':TEST',symbol:'TEST'},provider=market==='us'?'fmp':'settrade';
    let tier='guest',display=false,reads=0;
    const get=createChartHandler({assets:[a],market,scanAssets:()=>[a],clock:()=>start,closedAt:candleClosedAt,
      membershipFor:()=>({tier,planId:'pro'}),currentMember:async()=>({}),intradayDisplayAllowed:()=>display,
      evidence:()=>({[provider]:{status:'CONFIRMED',markets:[market],evidenceId:'fixture',verifiedAt:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}}),
      stockIntraday:async()=>{reads++;return Response.json({...a,source:provider,timeframe:'15m',bars:[bar(start-2*quarter)],chartOnly:true});},
      read:()=>{throw Error('must use stock candles');}});
    const req=new Request('https://fixture.invalid/?symbol=TEST&timeframe=15m');
    assert.equal((await get(req)).status,403);tier='subscriber';
    assert.equal((await get(req)).status,503);assert.equal(reads,0);display=true;
    const response=await get(req);const data=await response.json();
    assert.equal(response.status,200,JSON.stringify(data));assert.equal(data.bars.length,1);assert.equal(data.dataAsOf,new Date(start-quarter).toISOString());assert.equal(data.freshness,'fresh');assert.equal(data.signalEligible,false);assert.equal(reads,1);
  }
});
