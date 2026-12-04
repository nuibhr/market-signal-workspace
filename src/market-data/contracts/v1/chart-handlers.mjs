import {canonicalTier,displayRights,projectEnvelope} from './pipeline.mjs';
import {providerFor} from './adapters.mjs';
import {ENTITLEMENT_CAPS,MARKET_IDS} from './status-codes.mjs';
import {apiError,privateHeaders} from './http.mjs';
import {validateOutput} from './schema-validator.mjs';
// Legacy chart adapter owns only an authorized, single projected instrument.
export function createChartHandler({read,stockIntraday,intradayDisplayAllowed,currentMember,membershipFor,assets,scanAssets,evidence,closedAt,market:fixedMarket,clock=Date.now}){
 return async request=>{
  try{
   const params=new URL(request.url).searchParams,symbol=params.get('symbol')?.trim().toUpperCase(),timeframe=params.get('timeframe')??'1d';
   let market=params.get('market')??fixedMarket;
   if(!market)market=assets.find(a=>a.symbol===symbol&&['thai','dr'].includes(a.id))?.id;
   if(!MARKET_IDS.includes(market)||(fixedMarket&&market!==fixedMarket))return apiError('INVALID_MARKET');
   if(!['15m','1h','4h','1d'].includes(timeframe))return apiError('INVALID_DATA_REQUEST');
   const isStockQuarter = ['thai','dr','us'].includes(market) && timeframe==='15m';
   if(market==='us'&&timeframe!=='1d'&&!isStockQuarter)return apiError('INVALID_DATA_REQUEST');
   const asset=assets.find(a=>a.id===market&&a.symbol===symbol);if(!asset)return apiError('INVALID_SYMBOL');
   const tier=canonicalTier(membershipFor(await currentMember(request)),market),cap=ENTITLEMENT_CAPS[tier].maxFullCards;
   if(tier!=='PRO'&&!scanAssets(market,asset.sectionId==='US_ETFS'?'etf':'default').slice(0,cap).some(a=>a.symbol===symbol))return apiError('MEMBERSHIP_REQUIRED');
   const now=clock(),rights=evidence(),sources=market==='us'?['fmp','yahoo']:market==='forex'?['owner-ingest']:market==='tfex'?['settrade']:['settrade','yahoo'];
   const allowedProviders=sources.filter(id=>displayRights(rights,market,id,now)==='CONFIRMED' && (!isStockQuarter || intradayDisplayAllowed(id)));
   if(!allowedProviders.length)return apiError('DISPLAY_RIGHTS_NOT_CONFIRMED');
   // Customer FX charts must originate from the owner ingest service, never the
   // old generic Yahoo/history path. That path cannot establish owner provenance.
   if(market==='forex')return apiError('SOURCE_NOT_CONFIGURED');
   const response=isStockQuarter ? await stockIntraday(asset,allowedProviders) : await read(request,{allowedProviders});if(!response.ok)return apiError(response.status===400?'INVALID_DATA_REQUEST':'PROVIDER_UNAVAILABLE');
   const data=await response.json();
   if(data.instrumentId!==asset.instrumentId||data.symbol!==symbol||data.timeframe!==timeframe)return apiError('PROVIDER_UNAVAILABLE');
   if(!allowedProviders.includes(providerFor(data.source)))return apiError('DISPLAY_RIGHTS_NOT_CONFIRMED');
   const bars=isStockQuarter&&Array.isArray(data.bars)?data.bars.slice(-1000):data.bars;
   if(!Array.isArray(bars)||!bars.length)return apiError('PROVIDER_UNAVAILABLE');
   const closed=closedAt(bars.at(-1),timeframe,market),dataAsOf=Number.isFinite(closed)?new Date(closed).toISOString():null;
   const envelope=projectEnvelope([{market,symbol,instrumentId:asset.instrumentId,assetType:asset.sectionId==='US_ETFS'?'ETF':undefined,
    providerId:providerFor(data.source),providerState:'READY',dataMode:timeframe==='1d'?'EOD':'DELAYED',
    dataKind:isStockQuarter?'CHART':{thai:'DAILY_BAR',dr:'DR_DAILY_BAR',us:asset.sectionId==='US_ETFS'?'ETF_EOD':'EQUITY_EOD',tfex:'CANDLE'}[market],
    dataAsOf,observedAt:data.observedAt??null,receivedAt:data.receivedAt??null,qualityVerified:false,closed:closed<=now,
    fallback:data.fallback===true||data.chartOnly===true,data:{bars:bars.map(b=>({...b,closedAt:Number.isFinite(closedAt(b,timeframe,market))?new Date(closedAt(b,timeframe,market)).toISOString():null})),timeframe}}],{market,tier,now,evidence:rights,policy:isStockQuarter?{id:'closed-quarter-hour',maxAgeSeconds:2700}:null,kind:'CHART'});
   if(!validateOutput(envelope).valid)return apiError('INTERNAL_ERROR');
   if(params.get('format')==='canonical')return Response.json(envelope,{headers:privateHeaders});
   const row=envelope.records[0];
   const outBars=row.data.bars??[];
   const lastOut=outBars.at(-1);
   const latestDay=timeframe==='1d'&&typeof lastOut?.time==='string'?lastOut.time:row.timestamps.dataAsOf?row.timestamps.dataAsOf.slice(0,10):null;
   const latestTime=timeframe==='1d'?null:(typeof lastOut?.time==='number'?new Date(lastOut.time*1000).toISOString():row.timestamps.dataAsOf??null);
   return Response.json({status:row.status.availability.toLowerCase(),instrumentId:asset.instrumentId,symbol,market,timeframe,
    source:row.source.providerId,receivedAt:row.timestamps.receivedAt,dataAsOf:row.timestamps.dataAsOf,observedAt:row.timestamps.observedAt,
    latestDay,latestTime,...(isStockQuarter?{minimumDelayMinutes:15,observedDelaySeconds:row.freshness.ageSeconds}:{}),
    freshness:row.status.freshness.toLowerCase(),signalEligible:false,executionEligible:false,chartOnly:row.eligibility.chart,
    fallback:row.source.fallback,live:false,isLiveFeed:false,quote:null,bars:outBars,availableBars:outBars.length}, {headers:privateHeaders});
  }catch{return apiError('INTERNAL_ERROR');}
 };
}
