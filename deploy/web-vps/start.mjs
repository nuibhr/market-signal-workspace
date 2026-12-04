import http from 'node:http';
import path from 'node:path';
import {timingSafeEqual} from 'node:crypto';
import next from 'next';
const storageMode=process.env.STORAGE_PROVIDER;
const storageOk=storageMode==='d1-http'||(storageMode==='sqlite'&&path.isAbsolute(process.env.DATABASE_PATH||''));
if(!storageOk||typeof process.env.VPS_ORIGIN_SECRET!=='string'||process.env.VPS_ORIGIN_SECRET.length<43)throw Error('VPS_WEB_CONFIGURATION_REQUIRED');
const origin=new URL(process.env.APP_ORIGIN);if(origin.protocol!=='https:')throw Error('HTTPS_ORIGIN_REQUIRED');
const expected=Buffer.from(process.env.VPS_ORIGIN_SECRET);
const app=next({dev:false,hostname:'0.0.0.0',port:3000});await app.prepare();const handle=app.getRequestHandler();
const server=http.createServer((req,res)=>{
 const token=Buffer.from(req.headers['x-nugaom-origin-secret']||'');
 if(token.length!==expected.length||!timingSafeEqual(token,expected)){res.writeHead(404,{'Cache-Control':'no-store'});res.end();return;}
 delete req.headers['x-nugaom-origin-secret'];
 req.headers.host=origin.host;req.headers['x-forwarded-host']=origin.host;req.headers['x-forwarded-proto']='https';
 req.headers['x-forwarded-for']=req.headers['x-nugaom-client-ip']||'';delete req.headers['x-nugaom-client-ip'];
 handle(req,res).catch(()=>{if(!res.headersSent)res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end('{"code":"SERVER_TEMPORARILY_UNAVAILABLE"}');});
});server.requestTimeout=100000;server.headersTimeout=15000;server.listen(3000,'0.0.0.0');
let stopWeekly2R;
if (process.env.COMMUNITY_2R_SETTLEMENT_ENABLED === 'true') {
 const {startWeekly2RSettlement}=await import('../../src/community/weekly-2r-settlement.mjs');
 console.log('community-2r settlement scheduled');
 stopWeekly2R=startWeekly2RSettlement({
  onResult: result => {
   if (result.instruments || result.rewarded || result.rewardRetries) console.log('community-2r', JSON.stringify(result));
  },
  onError: () => console.error('community-2r settlement failed'),
 });
}
const {startPlaybookTracking}=await import('../../src/playbook/monitor.mjs');
const stopPlaybookTracking=startPlaybookTracking({onError:()=>console.error('playbook tracking failed')});
const {startTfexIntelligence}=await import('../../src/tfex-intelligence/worker.mjs');
const stopTfexIntelligence=startTfexIntelligence({onError:()=>console.error('TFEX intelligence scan failed')});
const {startTfexTelegramMonitor}=await import('../../src/tfex-intelligence/telegram-alerts.mjs');
const stopTfexTelegramMonitor=startTfexTelegramMonitor({
 onResult:r=>{if(r.briefsSent||r.zoneAlerts||r.customAlerts)console.log('tfex-telegram-alerts',JSON.stringify(r));},
 onError:()=>console.error('tfex-telegram-alerts failed'),
});
const {startCandleArchiveSync}=await import('../../src/market-data/candle-archive-sync.mjs');
const stopCandleArchiveSync=startCandleArchiveSync({
 onResult:r=>{if(r.upsertedBars>0)console.log('candle-archive-sync',JSON.stringify(r));},
 onError:()=>console.error('candle-archive-sync failed'),
});
const {settleRpgRounds}=await import('../../src/community/quay/rpg-store.mjs');
let rpgArenaStopped=false,rpgArenaTimer;
async function runRpgArenaTick(){
 try{const res=await settleRpgRounds();if(res.some(r=>r.awarded>0||r.status==='SETTLED'))console.log('rpg-arena-settle',JSON.stringify(res));}
 catch{console.error('rpg-arena-settle failed');}
 if(!rpgArenaStopped)rpgArenaTimer=setTimeout(runRpgArenaTick,30*60_000).unref();
}
rpgArenaTimer=setTimeout(runRpgArenaTick,45_000).unref();
for(const signal of ['SIGTERM','SIGINT'])process.once(signal,()=>{rpgArenaStopped=true;clearTimeout(rpgArenaTimer);stopCandleArchiveSync();stopTfexTelegramMonitor();stopTfexIntelligence();stopPlaybookTracking();stopWeekly2R?.();server.close(()=>process.exit(0));setTimeout(()=>process.exit(1),85000).unref();});
