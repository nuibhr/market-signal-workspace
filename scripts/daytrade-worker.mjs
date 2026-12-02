import {DaytradeLocalStore} from '../src/daytrade/local-store.mjs';
import {createNativeScanner} from '../src/daytrade/native-worker.mjs';
const store=new DaytradeLocalStore(process.env.DAYTRADE_DATABASE_PATH||'data/daytrade.sqlite');
const step=createNativeScanner({db:store.db});
let stopped=false,wake;
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{stopped=true;wake?.();});
console.log('15m collector started: Thai / DR observation-only (new Daytrade paused); TFEX unchanged. Existing positions continue tracking. CFD uses the authenticated MT5 bridge.');
while(!stopped){
  try{await step();}catch{console.error('DAYTRADE_CYCLE_FAILED');}
  if(!stopped)await new Promise(resolve=>{const timer=setTimeout(resolve,1000);wake=()=>{clearTimeout(timer);resolve();};});
}
store.db.close();
