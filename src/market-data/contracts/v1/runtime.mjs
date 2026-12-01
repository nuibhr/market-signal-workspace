import {isIP} from 'node:net';
import {rateLimit} from '../../../security/request-guard.mjs';
import {createSettradeClient,createTfexClient} from '../../settrade.mjs';
import {getUsDailyBars} from '../../us-eod.mjs';
import {getYahooHistory} from '../../yahoo-history.mjs';
import {sharedDaily} from '../../shared-policy.mjs';
import {createNativeSource,emptyNativeInput} from './native-source.mjs';
import {storage} from '../../../storage/database.mjs';
import {isAdmin} from '../../../membership/store.mjs';
import {receiverConfiguration} from '../../../forex-mt5/runtime-policy.mjs';
import {storeFor} from '../../../forex-mt5/store.mjs';
import {currentMember} from '../../../membership/server.mjs';
import {membershipFor} from '../../../membership/rights.mjs';
import {US_FOCUS_SYMBOLS,US_ROTATION_SYMBOLS} from '../../desk-feed.mjs';
import {ALL_ASSETS} from '../../../markets/catalog.mjs';
import {candleClosedAt} from '../../delayed-candles.mjs';
import {expectedThaiDailySession} from '../../thai-feed-meta.mjs';
import {createCanonicalHandler} from './handlers.mjs';
import {displayRights} from './pipeline.mjs';
import {
  fallbackPreferredSymbols,
  getActiveDailyRoster,
  loadFullUniverseInputs,
  universeAssetsFor,
} from './universe-scanner.mjs';
// This registry must be provisioned only after evidence is reviewed. A provider
// flag, successful request, test fixture or development mode is not evidence.
export function rightsEvidence(env=process.env){
 try {const v=JSON.parse(env.CANONICAL_DISPLAY_RIGHTS_JSON||'{}');return v&&typeof v==='object'&&!Array.isArray(v)?v:{};}catch{return {};}
}
const closeAt=(market,day)=>{const ms=candleClosedAt({time:day},'1d',market);return Number.isFinite(ms)?new Date(ms).toISOString():null;};
function calendar(market,now){
 if(market!=='thai')return null; // Other exchange calendars still need approved evidence.
 const day=expectedThaiDailySession(now);return day?{verified:true,closeAt:closeAt(market,day)}:null;
}
export function scanAssets(market,universe="default"){
 const active=getActiveDailyRoster(market,universe);
 if(active?.length)return active;
 const preferred=fallbackPreferredSymbols(market,universe);
 const full=universeAssetsFor(market,universe);
 if(!preferred.length)return full;
 const prefSet=new Set(preferred);
 const head=preferred.map(symbol=>full.find(a=>a.symbol===symbol)??{id:market,symbol,instrumentId:`${market.toUpperCase()}:${symbol}`});
 return [...head,...full.filter(a=>!prefSet.has(a.symbol))];
}
const unavailable=(market,universe)=>scanAssets(market,universe).slice(0,market==='dr'?6:8).map(a=>emptyNativeInput(a,market));
export const nativeSource=createNativeSource({assets:scanAssets,createSettrade:()=>createSettradeClient(),createTfex:()=>createTfexClient(),
 getUsBars:(symbol,now,asset)=>getUsDailyBars(symbol,{now,assetKind:asset?.sectionId==='US_ETFS'?'etf':'stock',allowedProviders:['fmp','yahoo'].filter(p=>displayRights(rightsEvidence(),'us',p,now)==='CONFIRMED')}),
 getThaiDrFallback:async(asset,market,now)=>{
  if(displayRights(rightsEvidence(),market,'yahoo',now)!=='CONFIRMED')return null;
  try{return await getYahooHistory(asset,'1d');}catch{return null;}
 }});
async function fetchUniverseSeries(asset,market,now,evidence){
 try{
  if(market==='us'){
   const allowed=['fmp','yahoo'].filter(p=>displayRights(evidence,'us',p,now)==='CONFIRMED');
   if(!allowed.length)return null;
   return await getUsDailyBars(asset.symbol,{now,assetKind:asset?.sectionId==='US_ETFS'?'etf':'stock',allowedProviders:allowed});
  }
  const settradeClient=createSettradeClient();
  if(settradeClient.configuration.configured&&displayRights(evidence,market,'settrade',now)==='CONFIRMED'){
   try{return await settradeClient.getDailyCandles(asset.symbol,300);}catch{}
  }
  if(displayRights(evidence,market,'yahoo',now)==='CONFIRMED'){
   return await getYahooHistory(asset,'1d');
  }
 }catch{}
 return null;
}
async function loadInputs(market,{now,evidence,universe}){
 if(market==='forex')return loadForex({now,evidence});
 const providers=sharedDaily()?(market==='tfex'?['settrade']:market==='us'?['fmp','yahoo']:['settrade','yahoo']):(market==='us'?['fmp','yahoo']:market==='tfex'?['settrade']:['settrade','yahoo']);
 if(!providers.some(provider=>displayRights(evidence,market,provider,now)==='CONFIRMED'))return unavailable(market,universe);
 if(['thai','dr','us'].includes(market)){
  const isShared=sharedDaily();
  return loadFullUniverseInputs(market,{
   universe,
   now,
   evidence,
   allowBackfill:!isShared,
   fetchSeries:isShared?null:(asset,m,t)=>fetchUniverseSeries(asset,m,t,evidence),
  });
 }
 return nativeSource(market,{universe});
}
function guestIdentity(request) {
 // The VPS entry point authenticates the proxy, then replaces this header with the edge IP.
 const ip = process.env.VPS_ORIGIN_SECRET ? request.headers.get('x-forwarded-for')?.trim() : null;
 return ip && isIP(ip) ? `guest:${ip}` : 'public';
}
export function marketHandler(market=null,legacyView=null){
 return createCanonicalHandler({currentMember,membershipFor,loadInputs,evidence:rightsEvidence,calendar,market,legacyView,rateLimit,guestIdentity});
}

async function loadForex({now,evidence}) {
 if(displayRights(evidence,'forex','owner-ingest',now)!=='CONFIRMED')return unavailable('forex');
 const ownerId=process.env.CANONICAL_FOREX_OWNER_ID;
 if(!ownerId)return unavailable('forex');
 const owner=await storage.first('SELECT id,line_id FROM members WHERE id=?',ownerId);
 if(!isAdmin(owner))return unavailable('forex');
 const config=receiverConfiguration();if(!config.enabled)return unavailable('forex');
 const store=storeFor(config),connection=store.connection(`owner:${ownerId}`);
 if(!connection||connection.expires<=now||connection.revoked||!config.servers.includes(connection.server))return unavailable('forex');
 const snapshot=JSON.parse(connection.snapshot||'null'),quotes=JSON.parse(connection.quotes),charts=JSON.parse(connection.charts);
 return scanAssets('forex').map(a=>{
  const instrument=snapshot?.instruments.find(i=>i.canonical_symbol===a.symbol||i.canonical_symbol===a.symbol.replace('/',''));
  const quote=quotes[instrument?.broker_symbol],chart=charts[`${instrument?.broker_symbol}|15m`];
  const sourceTime=Number.isFinite(quote?.time)?new Date(quote.time*1000).toISOString():null;
  return {market:'forex',symbol:a.symbol,instrumentId:a.instrumentId,providerId:'owner-ingest',providerState:quote?'READY':'UNAVAILABLE',
   dataMode:'DELAYED',dataKind:'SCAN_CANDIDATE',ownerIngest:true,connectionActive:true,heartbeatAt:connection.last_seen?new Date(connection.last_seen).toISOString():null,
   dataAsOf:sourceTime,observedAt:sourceTime,receivedAt:quote?.received_at??null,closed:true,qualityVerified:false,
   data:{price:quote?.bid,bid:quote?.bid,ask:quote?.ask,bars:chart?.bars,timeframe:'15m'}};
 });
}
