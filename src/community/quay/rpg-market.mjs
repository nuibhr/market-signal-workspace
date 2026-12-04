import {storage} from '../../storage/database.mjs';
import {membershipFor} from '../../membership/rights.mjs';
import {providerFor} from '../../market-data/contracts/v1/adapters.mjs';
import {canonicalTier,displayRights,projectEnvelope} from '../../market-data/contracts/v1/pipeline.mjs';
import {universeAssetsFor} from '../../market-data/contracts/v1/universe-scanner.mjs';
import {expectedThaiDailySession} from '../../market-data/thai-feed-meta.mjs';
import {loadThaiBenchmark} from '../../signals/thai-context.mjs';
import {marketBoardCalendar,sharedMarketInputs} from './market-board.mjs';
import {DEMO_SECURITIES,RPG_HOUR} from './rpg-rules.mjs';

const symbols=new Set(universeAssetsFor('thai').map(asset=>asset.symbol));
export const marketSymbol=symbol=>symbols.has(symbol);
export const rpgTier=identity=>canonicalTier(membershipFor(identity.member),'thai');
export function rpgEvidence(){
  try{return JSON.parse(process.env.CANONICAL_DISPLAY_RIGHTS_JSON||'{}')||{};}catch{return {};}
}
export const providerAllowed=(provider,now,evidence=rpgEvidence())=>displayRights(evidence,'thai',provider,now)==='CONFIRMED';

export function isRpgPreview(env=process.env){
  if(env.QUAY_RPG_DEMO!=='true'||env.STORAGE_PROVIDER!=='sqlite'||!/^[a-f0-9]{40}$/.test(env.QUAY_PLAYTEST_KEY||''))return false;
  if(!/^\/(private\/)?tmp\/nugaom-quay-playtest-[a-z0-9]+\.sqlite$/.test(env.DATABASE_PATH||''))return false;
  try{
    const {hostname,protocol}=new URL(env.APP_ORIGIN);
    return protocol==='http:'&&/^(127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/.test(hostname);
  }catch{return false;}
}

const mean=(values)=>values.reduce((sum,value)=>sum+value,0)/values.length;
const finite=value=>Number.isFinite(value);
export function rsi14(closes){
  if(closes.length<15||!closes.every(finite))return null;
  const changes=closes.slice(1).map((close,index)=>close-closes[index]);
  let up=mean(changes.slice(0,14).map(v=>Math.max(v,0)));
  let down=mean(changes.slice(0,14).map(v=>Math.max(-v,0)));
  for(const value of changes.slice(14)){
    up=(13*up+Math.max(value,0))/14;
    down=(13*down+Math.max(-value,0))/14;
  }
  return down?100-100/(1+up/down):up?100:50;
}
export function presetMetric(item,bars,profile){
  const last=bars.at(-1), prior=bars.slice(-21,-1);
  const closes=bars.map(bar=>bar.close);
  if(item==='BREAKOUT_SWORD'&&prior.length===20&&prior.every(bar=>finite(bar.high))){
    const peak=Math.max(...prior.map(bar=>bar.high));
    return peak>0?{value:(last.close/peak-1)*100,pass:last.close>peak,unit:'%'}:null;
  }
  if(item==='TREND_BOW'&&closes.length>=50&&closes.slice(-50).every(finite)){
    const slow=mean(closes.slice(-50)),fast=mean(closes.slice(-20));
    return slow>0?{value:(last.close/slow-1)*100,pass:last.close>fast&&fast>slow,unit:'%'}:null;
  }
  if(item==='VOLUME_LANCE'&&prior.length===20&&finite(last.volume)&&prior.every(bar=>finite(bar.volume))){
    const baseline=mean(prior.map(bar=>bar.volume));
    return baseline>0?{value:last.volume/baseline,pass:last.volume>=1.5*baseline,unit:'×'}:null;
  }
  if(item==='DIVIDEND_SHIELD'&&finite(profile?.dividendPercent)&&finite(profile?.pe)){
    return {value:profile.dividendPercent,pass:profile.dividendPercent>=4&&profile.pe>0&&profile.pe<=12,unit:'%'};
  }
  if(item==='RSI_DAGGER'){
    const value=rsi14(closes);
    return value===null?null:{value,pass:value<30,unit:''};
  }
  return null;
}
function demoScan(item,now){
  const rows=Object.entries(DEMO_SECURITIES).flatMap(([symbol,quote],index)=>{
    const bars=Array.from({length:60},(_,n)=>{
      const close=quote.open*(1+(n-59)*(index===3?-.007:.002));
      return {close:n===59?quote.close:close,high:close*1.012,volume:n===59&&index<2?220:100};
    });
    const metric=presetMetric(item,bars,{dividendPercent:6-index,pe:9+index*2});
    return metric?.pass?[{symbol,price:quote.close,provider:'demo',value:metric.value,unit:metric.unit}]:[];
  });
  return {status:'READY',mode:'demo',asOf:new Date(now).toISOString(),rows};
}
const cachedScans=globalThis[Symbol.for('nugaom.quay.rpg.scan-cache')]??=new Map();
export async function screenRpg(identity,item,now,{load=sharedMarketInputs,db=storage}={}){
  const tier=rpgTier(identity),evidence=rpgEvidence(),demo=isRpgPreview();
  if(load!==sharedMarketInputs||db!==storage)return computeScan(tier,item,now,evidence,demo,load,db);
  const key=tier+':'+item,rights=JSON.stringify(evidence);
  const entry=cachedScans.get(key);
  if(entry?.rights===rights&&entry.demo===demo&&entry.at<=now&&entry.until>now)return entry.task;
  const expiries=Object.keys(evidence).filter(key=>providerAllowed(key,now,evidence)).map(key=>Date.parse(evidence[key].validUntil));
  const until=Math.min(now+30000, ...expiries);
  const task=computeScan(tier,item,now,evidence,demo,load,db).catch(error=>{
    if(cachedScans.get(key)?.task===task)cachedScans.delete(key);
    throw error;
  });
  cachedScans.set(key,{rights,demo,at:now,until,task});
  return task;
}
async function computeScan(tier,item,now,evidence,demo,load,db){
  if(tier==='GUEST')return demo?demoScan(item,now):{status:'LOCKED'};
  const allowed=Object.keys(evidence).some(provider=>providerAllowed(provider,now,evidence));
  if(!allowed)return demo?demoScan(item,now):{status:'UNAVAILABLE'};
  const [inputs,fundamentals]=await Promise.all([
    load(evidence,now),
    item==='DIVIDEND_SHIELD'&&providerAllowed('yahoo',now,evidence)
      ?db.all("SELECT payload_json FROM provider_cache WHERE id LIKE 'thai-stage2-profile:%' AND expires_at>?",now):[],
  ]);
  const details=new Map(fundamentals.map(row=>JSON.parse(row.payload_json))
    .filter(row=>row.status==='available'&&providerFor(row.source)==='yahoo').map(row=>[row.symbol,row]));
  const envelope=projectEnvelope(inputs,{market:'thai',tier,now,calendar:marketBoardCalendar,evidence});
  const usable=envelope.records.filter(row=>row.projection==='FULL'&&row.status.availability==='AVAILABLE'&&row.status.rights==='CONFIRMED'&&
    row.session.closed===true&&row.source.dataMode==='EOD'&&Array.isArray(row.data.bars)&&row.data.bars.length&&
    now-Date.parse(row.timestamps.dataAsOf)>=0&&now-Date.parse(row.timestamps.dataAsOf)<=45*24*RPG_HOUR);
  const asOf=usable.map(row=>row.timestamps.dataAsOf).sort().at(-1);
  let checked=0;
  const rows=usable.filter(row=>row.timestamps.dataAsOf===asOf).flatMap(row=>{
    const {symbol}=row.instrument,bars=row.data.bars;
    const metric=presetMetric(item,bars,details.get(symbol));
    if(!metric)return [];
    checked++;
    return metric.pass?[{symbol,price:bars.at(-1).close,provider:row.source.providerId,value:metric.value,unit:metric.unit}]:[];
  }).sort((a,b)=>item==='RSI_DAGGER'?a.value-b.value:b.value-a.value);
  if(!checked)return demo?demoScan(item,now):{status:'UNAVAILABLE'};
  return {status:'READY',mode:marketBoardCalendar('thai',now)?.closeAt===asOf?'latest':'archive',asOf,rows:rows.slice(0,12)};
}

export async function arenaPrices(day,symbolList,now,db=storage){
  if(!symbolList.length)return new Map();
  const filters=JSON.stringify(symbolList);
  const rows=await db.all("SELECT symbol,bar_json,source FROM scanner_candles WHERE timeframe='1d' AND time=? AND symbol IN (SELECT value FROM json_each(?))",day,filters);
  const evidence=rpgEvidence();
  return new Map(rows.flatMap(row=>{
    const provider=providerFor(row.source);
    if(!providerAllowed(provider,now,evidence))return [];
    const {time,open,close}=JSON.parse(row.bar_json);
    return time===day&&finite(open)&&open>0&&finite(close)&&close>0?[[row.symbol,{open,close,provider}]]:[];
  }));
}
export async function arenaIndex(day,now,load=loadThaiBenchmark){
  const evidence=rpgEvidence();
  const mayQuery=Object.keys(evidence).some(provider=>['settrade','yahoo'].includes(provider)&&providerAllowed(provider,now,evidence));
  if(!mayQuery)return null;
  const value=await load();
  if(value?.status!=='available'||value.symbol!=='SET'||!Array.isArray(value.bars)||!providerAllowed(providerFor(value.source),now,evidence))return null;
  const previousDay=expectedThaiDailySession(Date.parse(day+'T09:00:00+07:00'));
  const close=value.bars.find(bar=>bar.time===day)?.close;
  const previous=value.bars.find(bar=>bar.time===previousDay)?.close;
  if(!finite(close)||close<=0||!finite(previous)||previous<=0)return null;
  return close<previous?'RED':close>previous?'GREEN':'FLAT';
}
