'use client';
import {browserId} from '../../security/browser-id.mjs';
import {readApiJson} from '../../security/api-response.mjs';
import {pollAfterCompletion} from '../../monitor/poll.mjs';
import {UI_POLL_INTERVAL_MS} from '../../signals/cadence.mjs';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {Bell,X} from 'lucide-react';
import {usePathname} from 'next/navigation';
import {ALL_ASSETS} from '../../markets/catalog.mjs';
import {createNotificationInbox} from '../../auto-pick/notification-inbox.mjs';
import {createMonitorAudio} from '../../monitor/audio.mjs';
import {receiveSignalPage,referenceAlertHistorical} from '../../signals/client.mjs';
import {MARKET_LABELS} from '../../monitor/view.mjs';
import {eventLabel,eventSpeech,tradeReference} from '../../monitor/records.mjs';
import {newsEvents} from '../../monitor/news.mjs';
import {
  soundPreference,
  saveSoundPreference,
  subscribeSoundPreference,
  SOUND_PREFERENCE_KEY,
  backgroundAudioPreference,
  saveBackgroundAudioPreference,
  BACKGROUND_AUDIO_PREFERENCE_KEY,
} from '../../monitor/preferences.mjs';
import {
  createSilentKeepAliveAudio,
  showBackgroundNotification,
  updateMediaSession,
} from '../../monitor/pwa.mjs';
import {stopAllSignalSpeech} from '../../auto-pick/speech.mjs';
import TradeRecordDialog from './trade-record.jsx';
const Context=createContext(null);
export const useMonitor=()=>useContext(Context);
const markets=Object.keys(MARKET_LABELS);
const formatTime=v=>v?new Date(v).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}):'—';
const WATCH_CUSTOM_KEY='nugaom-bell-custom-watch';
const BELL_SEEN_KEY='nugaom_bell_seen_v1';
const GM_SPOKEN_KEY='nugaom_gm_spoken_seqs_v1';
function readSpokenGmSeqs(){
  try{
    const arr=JSON.parse(window.localStorage.getItem(GM_SPOKEN_KEY)||'[]');
    return new Set(Array.isArray(arr)?arr.map(Number).filter(Number.isFinite):[]);
  }catch{return new Set();}
}
function markSpokenGmSeq(seq){
  const n=Number(seq);if(!Number.isFinite(n)||n<=0)return;
  try{
    const s=readSpokenGmSeqs();s.add(n);
    const trimmed=[...s].sort((a,b)=>a-b).slice(-120);
    window.localStorage.setItem(GM_SPOKEN_KEY,JSON.stringify(trimmed));
  }catch{}
}
const assetMarketOf=sym=>{const up=String(sym||'').trim().toUpperCase();return ALL_ASSETS.find(a=>a.symbol.toUpperCase()===up)?.id||'thai';};
function readLocalWatchlist(){
  const out=[];const seen=new Set();
  const push=(symbol,market)=>{
    const up=String(symbol||'').trim().toUpperCase();
    if(!up||seen.has(up))return;
    seen.add(up);
    out.push({market:market||assetMarketOf(up),symbol:up});
  };
  try{
    const guest=JSON.parse(window.localStorage.getItem('nugaom-ai-pick-favorites')||'[]');
    if(Array.isArray(guest))guest.forEach(s=>push(s));
    const custom=JSON.parse(window.localStorage.getItem(WATCH_CUSTOM_KEY)||'[]');
    if(Array.isArray(custom))custom.forEach(item=>typeof item==='string'?push(item):push(item?.symbol,item?.market));
  }catch{}
  return out;
}
export default function MonitorProvider({children}) {
  const pathname=usePathname(),active=/^\/(thai|dr|dr-strategy|tfex|us|forex|daytrade|community|playbook|account)(\/|$)/.test(pathname);
  const gmActive=Boolean(pathname)&&!/^\/admin(\/|$)/.test(pathname);
  const [gmHistory,setGmHistory]=useState([]);
  const gmAudio=useRef(null);
  const [revision,setRevision]=useState(0);
  const [swingSnapshots,setSwingSnapshots]=useState({});
  const [snapshots,setSnapshots]=useState({}),[errors,setErrors]=useState({}),[events,setEvents]=useState([]),[enabled,setEnabled]=useState(true),[audio,setAudio]=useState('idle'),[durable,setDurable]=useState(true),[now,setNow]=useState(null);
  const [newsHistory,setNewsHistory]=useState([]),[newsStatus,setNewsStatus]=useState(null),[newsPolicy,setNewsPolicy]=useState(null),[newsArticles,setNewsArticles]=useState([]),[gestureReady,setGestureReady]=useState(false),[record,setRecord]=useState(null),[toast,setToast]=useState(null),[intradayRev,setIntradayRev]=useState(0),[watchSymbols,setWatchSymbols]=useState([]),[watchlistItems,setWatchlistItems]=useState([]),[lastSeenAlertAt,setLastSeenAlertAt]=useState(0),[backgroundMode,setBackgroundMode]=useState(true);
  const externalBoxes=useRef(new Map());
  const boxes=useRef(new Map()),adapter=useRef(null),sound=useRef(true),backgroundRef=useRef(true),keepAliveRef=useRef(null),identity=useRef(null);
  const syncBackgroundAudio=(ready=gestureReady)=>{
    if(typeof window==='undefined')return;
    const allowBg=sound.current&&backgroundRef.current&&ready;
    if(allowBg){
      keepAliveRef.current?.start();
      updateMediaSession(window,{
        title:'Nugaom AI Pick · เฝ้าตลาดพื้นหลัง',
        artist:'Nugaom Monitor',
        album:'แจ้งเตือนเสียงและข่าวสด',
        playing:true,
        onPlay:()=>{if(!sound.current)toggle();},
        onPause:()=>{if(sound.current)toggle();},
      });
    }else{
      keepAliveRef.current?.stop();
      updateMediaSession(window,{
        title:'Nugaom AI Pick · พักเสียงเฝ้าตลาด',
        artist:'Nugaom Monitor',
        playing:false,
        onPlay:()=>{if(!sound.current)toggle();},
        onPause:()=>{if(sound.current)toggle();},
      });
    }
  };
  const toggleBackgroundMode=()=>{
    const next=!backgroundRef.current;
    backgroundRef.current=next;
    setBackgroundMode(next);
    try{saveBackgroundAudioPreference(window.localStorage,next);}catch{}
    if(next&&typeof Notification!=='undefined'&&Notification.permission==='default'){
      Notification.requestPermission().catch(()=>{});
    }
    syncBackgroundAudio(true);
    setGestureReady(true);
    if(next)adapter.current?.visible?.();
  };
  const speak=(text,done=()=>{},eligible,key)=>adapter.current?.play(text,done,eligible,key)??false;
  function stopGmAudio(){const old=gmAudio.current;if(old){gmAudio.current=null;old.onended=old.onerror=null;old.pause();old.removeAttribute('src');old.load();}}
  function playGm(event,done=()=>{},eligible=()=>true){
    stopGmAudio();
    if(!eligible())return;
    const text=eventSpeech(event);
    if(!text){done('muted');return;}
    speak(text,done,eligible,'gm-'+event.id);
  }
  useEffect(()=>{if(!enabled)stopGmAudio();return ()=>stopGmAudio();},[enabled]);
  const toggle=()=>{
    const next=!sound.current||!gestureReady||['blocked','failed'].includes(audio);
    sound.current=next;
    setEnabled(next);
    if(next){
      adapter.current?.unlock?.();
    }else{
      stopAllSignalSpeech(window);
      if(typeof window!=='undefined'&&window.speechSynthesis){
        try{window.speechSynthesis.cancel();}catch{}
      }
    }
    adapter.current?.enable(next);
    try{saveSoundPreference(window.localStorage,next);}catch{}
    setGestureReady(true);
    syncBackgroundAudio(true);
    if(next)speak('ทดสอบเสียงแจ้งเตือนทุกตลาด');
  };
  useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(null),30000);return()=>clearTimeout(timer);},[toast]);
  useEffect(()=>{
    adapter.current=createMonitorAudio(window,{onState:setAudio,visible:()=>backgroundRef.current||document.visibilityState==='visible'});
    keepAliveRef.current=createSilentKeepAliveAudio(window);
    if(!adapter.current.supported)setAudio('unsupported');
    let storage;try{storage=window.localStorage;}catch{}
    sound.current=soundPreference(storage);setEnabled(sound.current);adapter.current.enable(sound.current);
    backgroundRef.current=backgroundAudioPreference(storage);setBackgroundMode(backgroundRef.current);
    const unlock=event=>{
      if(!event.isTrusted||event.target?.closest?.('.monitor-sound'))return;
      setGestureReady(true);
      if(sound.current){
        adapter.current?.unlock?.();
        adapter.current?.enable(true);
        syncBackgroundAudio(true);
      }
      document.removeEventListener('pointerdown',unlock);
      document.removeEventListener('touchend',unlock);
      document.removeEventListener('click',unlock);
      document.removeEventListener('keydown',unlock);
    };
    document.addEventListener('pointerdown',unlock,{passive:true});
    document.addEventListener('touchend',unlock,{passive:true});
    document.addEventListener('click',unlock,{passive:true});
    document.addEventListener('keydown',unlock);
    const preference=event=>{
      if(event.key===SOUND_PREFERENCE_KEY){sound.current=soundPreference(storage);setEnabled(sound.current);adapter.current.enable(sound.current);syncBackgroundAudio();}
      if(event.key===BACKGROUND_AUDIO_PREFERENCE_KEY){backgroundRef.current=backgroundAudioPreference(storage);setBackgroundMode(backgroundRef.current);syncBackgroundAudio();}
    };
    window.addEventListener('storage',preference);
    const tick=setInterval(()=>setNow(Date.now()),30_000);setNow(Date.now());
    const visible=()=>{adapter.current.visible();if(document.visibilityState==='visible'&&sound.current&&backgroundRef.current)keepAliveRef.current?.start();};document.addEventListener('visibilitychange',visible);
    // Recover gracefully if an overnight-open tab hits a stale Next.js chunk after a new production deploy
    const recoverChunkError=(event)=>{
      const msg=String(event?.message||event?.reason?.message||event?.reason||'');
      if(!/ChunkLoadError|Loading chunk .* failed|Failed to fetch dynamically imported module/i.test(msg))return;
      try{
        const key='nugaom:chunk-reload-at';
        const last=Number(window.sessionStorage.getItem(key)||0);
        if(Date.now()-last<120_000)return;
        window.sessionStorage.setItem(key,String(Date.now()));
        window.location.reload();
      }catch{}
    };
    window.addEventListener('error',recoverChunkError);
    window.addEventListener('unhandledrejection',recoverChunkError);
    return()=>{clearInterval(tick);keepAliveRef.current?.dispose();keepAliveRef.current=null;adapter.current.stop();document.removeEventListener('visibilitychange',visible);window.removeEventListener('error',recoverChunkError);window.removeEventListener('unhandledrejection',recoverChunkError);document.removeEventListener('pointerdown',unlock);document.removeEventListener('touchend',unlock);document.removeEventListener('click',unlock);document.removeEventListener('keydown',unlock);window.removeEventListener('storage',preference);};
  },[]);
  useEffect(()=>{
    if(typeof window==='undefined')return;
    try{
      const savedSeen=Number(window.localStorage.getItem(BELL_SEEN_KEY)||0);
      if(Number.isFinite(savedSeen)&&savedSeen>0){setLastSeenAlertAt(savedSeen);}
      else{const init=Date.now()-30*60*1000;window.localStorage.setItem(BELL_SEEN_KEY,String(init));setLastSeenAlertAt(init);}
    }catch{}
    const controller=new AbortController();
    const syncWatchlist=async()=>{
      const localList=readLocalWatchlist();
      let merged=[...localList];
      try{
        const r=await fetch('/api/favorites',{cache:'no-store',signal:controller.signal});
        if(r.ok){
          const payload=await readApiJson(r);
          if(Array.isArray(payload?.items)){
            const seen=new Set();const next=[];
            for(const row of [...payload.items,...localList]){
              const up=String(row?.symbol||'').trim().toUpperCase();
              if(!up||seen.has(up))continue;
              seen.add(up);
              next.push({market:row?.market||assetMarketOf(up),symbol:up});
            }
            merged=next;
          }
        }
      }catch{}
      if(controller.signal.aborted)return;
      setWatchlistItems(merged);
      setWatchSymbols(prev=>[...new Set([...merged.map(i=>i.symbol),...prev])].slice(0,20));
    };
    syncWatchlist();
    const onWatchUpdate=()=>syncWatchlist();
    window.addEventListener('nugaom:watchlist-updated',onWatchUpdate);
    window.addEventListener('storage',onWatchUpdate);
    return()=>{controller.abort();window.removeEventListener('nugaom:watchlist-updated',onWatchUpdate);window.removeEventListener('storage',onWatchUpdate);};
  },[revision]);
  useEffect(()=>{
    if(!active)return;
    let disposed=false,timer,storage;try{storage=window.localStorage;}catch{setDurable(false);}
    const controller=new AbortController(),box=createNotificationInbox({scope:'news:public:v1',owner:browserId(),storage,historyLimit:1000,locks:navigator.locks,onPersistenceError:()=>setDurable(false)});
    const poll=async()=>{
      try{
        const r=await fetch('/api/news?alerts=1',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])}),feed=await readApiJson(r);
        if(disposed)return;
        setNewsStatus(r.ok?feed.status:feed.code||'SOURCE_UNAVAILABLE');
        setNewsPolicy(feed.newsPolicy||'source-impact');setNewsArticles((feed.markets||[]).filter(m=>m.status==='available').flatMap(m=>m.articles||[]).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)).slice(0,6));
        if(r.ok){
          await box.receiveSnapshot(newsEvents(feed));
          for(let i=0;i<500&&!disposed;i++){
            const e=await box.claim(backgroundRef.current||document.visibilityState==='visible');if(!e)break;await box.displayed(e.id);if(!referenceAlertHistorical(e)){setToast(e);void showBackgroundNotification(window,{title:`ข่าวตลาด · ${e.symbol||''}`.trim(),body:e.title||'',url:pathname||'/thai',tag:`news-${e.id}`});}
            if(!referenceAlertHistorical(e)&&e.deliveryVoice==='pending'){
              const text=eventSpeech(e);
              if(!text){
                await box.voice(e.id,'muted');
              }else{
                await box.voice(e.id,sound.current?'attempted':'muted');
                if(sound.current)speak(text,value=>box.voice(e.id,value),()=>!referenceAlertHistorical(e),e.id);
              }
            }
            await box.dismiss(e.id);
          }
        }
        const history=await box.history();if(!disposed)setNewsHistory(history);
      }catch{if(!disposed){setNewsStatus('SOURCE_UNAVAILABLE');setNewsArticles([]);}}
      if(!disposed)timer=setTimeout(poll,180_000);
    };const kickoff=setTimeout(poll,3500);return()=>{disposed=true;controller.abort();clearTimeout(kickoff);clearTimeout(timer);box.release();};
  },[active]);
  useEffect(()=>{
    if(!gmActive)return;
    let disposed=false,timer,storage,afterSeq=0,inFlight=false;try{storage=window.localStorage;}catch{setDurable(false);}
    const controller=new AbortController(),box=createNotificationInbox({scope:'gm-broadcast:owner:v2',owner:browserId(),storage,historyLimit:200,locks:navigator.locks,onPersistenceError:()=>setDurable(false)});
    const poll=async()=>{
      if(inFlight||disposed)return;
      inFlight=true;
      try{
        const r=await fetch(`/api/community/broadcasts?after=${afterSeq}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(12000)])}),feed=await readApiJson(r);
        if(disposed)return;
        if(r.ok&&Array.isArray(feed?.broadcasts)){
          if(feed.broadcasts.length){
            afterSeq=Math.max(afterSeq,Number(feed.broadcasts.at(-1).seq)||0);
          }
          await box.receiveSnapshot(feed.broadcasts);
          const spokenSeqs=readSpokenGmSeqs();
          for(let i=0;i<50&&!disposed;i++){
            const e=await box.claim(backgroundRef.current||document.visibilityState==='visible');if(!e)break;
            await box.displayed(e.id);
            const seqNum=Number(e.seq);
            const alreadySpoken=Number.isFinite(seqNum)&&spokenSeqs.has(seqNum);
            if(!referenceAlertHistorical(e)&&!alreadySpoken){
              setToast(e);
              void showBackgroundNotification(window,{title:`📣 ประกาศจาก GM ${e.alias||''}`.trim(),body:e.body||'',url:e.href||'/community',tag:`gm-${e.seq||e.id}`});
            }
            if(!referenceAlertHistorical(e)&&e.deliveryVoice==='pending'&&!alreadySpoken){
              const text=eventSpeech(e);
              if(!text){
                await box.voice(e.id,'muted');
              }else{
                if(Number.isFinite(seqNum)){spokenSeqs.add(seqNum);markSpokenGmSeq(seqNum);}
                await box.voice(e.id,sound.current?'attempted':'muted');
                if(sound.current)playGm(e,value=>box.voice(e.id,value),()=>sound.current&&!referenceAlertHistorical(e));
              }
            }else if(alreadySpoken&&e.deliveryVoice==='pending'){
              await box.voice(e.id,'ended');
            }
            await box.dismiss(e.id);
          }
          const history=await box.history();
          if(!disposed&&history.length){
            setGmHistory(history.filter(e=>e.type==='GM_BROADCAST'));
          }
        }
      }catch{}finally{
        inFlight=false;
        if(!disposed)timer=setTimeout(poll,45_000);
      }
    };
    const kickoff=setTimeout(poll,2500);
    const onGmSent=()=>{clearTimeout(timer);poll();};
    window.addEventListener('nugaom:gm-broadcast-sent',onGmSent);
    return()=>{disposed=true;controller.abort();clearTimeout(kickoff);clearTimeout(timer);window.removeEventListener('nugaom:gm-broadcast-sent',onGmSent);box.release();};
  },[gmActive]);
  useEffect(()=>{
    if(!active)return;
    let disposed=false,timer,storage;try{storage=window.localStorage;}catch{setDurable(false);}
    const controller=new AbortController(),owner=browserId();
    let box=null;
    const poll=async()=>{
      try{
        const access = await fetch('/api/intraday-plans?view=access', {
          cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
        });
        if (disposed) return;
        if (!access.ok || (await readApiJson(access)).allowed !== true) return;
        const qs=watchSymbols.length?`?symbols=${encodeURIComponent(watchSymbols.slice(0,10).join(','))}`:'';
        const r=await fetch(`/api/intraday-plans${qs}`,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});
        const feed=await readApiJson(r);
        if(disposed)return;
        if(r.ok&&feed.status==='available'&&Array.isArray(feed.events)&&feed.notificationScope){
          if(!box||box.scope!==feed.notificationScope){
            if(box)await box.release();
            box=createNotificationInbox({scope:feed.notificationScope,owner,storage,historyLimit:400,locks:navigator.locks,onPersistenceError:()=>setDurable(false)});
            externalBoxes.current.set(box.scope,box);
          }
          await box.receiveSnapshot(feed.events);
          for(let i=0;i<50&&!disposed;i++){
            const e=await box.claim(backgroundRef.current||document.visibilityState==='visible');if(!e)break;
            await box.displayed(e.id);
            if(!referenceAlertHistorical(e)){setToast(e);void showBackgroundNotification(window,{title:`${eventLabel(e)} · ${e.symbol}`,body:`${e.side||''} ราคาอ้างอิง ${e.price??'—'}`,url:pathname||'/thai',tag:`intraday-${e.id}`});}
            if(!referenceAlertHistorical(e)&&e.deliveryVoice==='pending'){
              const text=eventSpeech(e);
              if(!text){
                await box.voice(e.id,'muted');
              }else{
                await box.voice(e.id,sound.current?'attempted':'muted');
                if(sound.current)speak(text,value=>box.voice(e.id,value),()=>!referenceAlertHistorical(e),e.id);
              }
            }
            await box.dismiss(e.id);
          }
          const history=await box.history();
          if(!disposed&&history.length){
            setEvents(prev=>{
              const merged=new Map(prev.map(item=>[`${item.ledger||item.mode}:${item.market}:${item.id}`,item]));
              for(const item of history)merged.set(`${item.ledger||item.mode}:${item.market}:${item.id}`,item);
              return [...merged.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
            });
          }
        }
      }catch{} finally {
        if (!disposed) timer = setTimeout(poll, 180_000);
      }
    };
    const kickoff=setTimeout(poll,intradayRev>0?200:6000);
    return()=>{disposed=true;controller.abort();clearTimeout(kickoff);clearTimeout(timer);if(box){externalBoxes.current.delete(box.scope);box.release();}};
  },[active,intradayRev,watchSymbols]);
  useEffect(()=>{
    if(!active)return;
    let disposed=false,timer;const controller=new AbortController(),owner=browserId();
    const request=async url=>{const r=await fetch(url,{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});const d=await readApiJson(r);if(!r.ok)throw Error(d.error?.code||d.code||d.error||`HTTP_${r.status}`);return d;};
    const boxFor=scope=>{
      if(!boxes.current.has(scope)){let storage;try{storage=window.localStorage;}catch{setDurable(false);}
        boxes.current.set(scope,createNotificationInbox({scope,owner,storage,historyLimit:1000,locks:navigator.locks,onPersistenceError:()=>setDurable(false)}));}
      return boxes.current.get(scope);
    };
    const consume=async box=>{
      for(let i=0;i<500&&!disposed;i++){
        const e=await box.claim(backgroundRef.current||document.visibilityState==='visible');if(!e)break;
        await box.displayed(e.id);
        if(!referenceAlertHistorical(e)){setToast(e);void showBackgroundNotification(window,{title:`${eventLabel(e)} · ${e.symbol}`,body:`${e.side||''} ราคาอ้างอิง ${e.price??'—'} · ${MARKET_LABELS[e.market]||''}`,url:`/${e.market||'thai'}`,tag:`signal-${e.id}`});}
        if(!referenceAlertHistorical(e)&&e.deliveryVoice==='pending'){
          const text=eventSpeech(e);
          if(!text){
            await box.voice(e.id,'muted');
          }else{
            await box.voice(e.id,sound.current?'attempted':'muted');
            if(sound.current)speak(text,value=>box.voice(e.id,value),()=>!referenceAlertHistorical(e));
          }
        }
        await box.dismiss(e.id);
      }
    };
    const poll=async()=>{
      const next={},legacy={},fail={};
      let allowedMarkets;
      try {
        const {rights} = await request('/api/membership');
        allowedMarkets = rights?.authenticated && rights.capabilities?.autoPickFeed
          ? markets.filter(market => rights.markets?.includes(market)) : [];
      } catch {
        return;
      }
      if (disposed) return;
      await Promise.all([
        ...allowedMarkets.map(async market=>{try{const d=await request(`/api/daytrade?market=${market}&compact=1`);if(!disposed)next[market]=d;}catch(e){fail[market]=e.message;}}),
        ...allowedMarkets.filter(market => ['thai','dr','us'].includes(market)).map(async market=>{try{const d=await request(`/api/signals?market=${market}&overview=0`);if(!disposed)legacy[market]=d;}catch(e){if(e.message!=='MEMBERSHIP_REQUIRED')fail[`swing-${market}`]=e.message;}})
      ]);
      if(disposed)return;
      const identities=new Set([...Object.values(next),...Object.values(legacy)].map(d=>d.notificationScope.split(':')[1]));
      const clear=async()=>{await Promise.all([...boxes.current.values()].map(b=>b.release()));boxes.current.clear();setEvents([]);setRecord(null);setToast(null);adapter.current?.stop();adapter.current?.enable(sound.current);};
      if(!allowedMarkets.length||identities.size>1||Object.values(fail).includes('SIGN_IN_REQUIRED')){
        if(identity.current||boxes.current.size)await clear();setSnapshots({});setSwingSnapshots({});setErrors(fail);identity.current=null;
      }else{
        const member=[...identities][0];
        if(member&&identity.current&&identity.current!==member)await clear();
        if(member)identity.current=member;
        for(const [market,d] of Object.entries(next)){
          for(const [scope,old] of boxes.current)if(scope.startsWith('daytrade:')&&scope.endsWith(`:${market}`)&&scope!==d.notificationScope){await old.release();boxes.current.delete(scope);}
          const box=boxFor(d.notificationScope);
          if(d.signalAccess){if(!await box.receiveSnapshot(d.monitorEvents||[]))fail[market]='รอรับแจ้งเตือนชุดถัดไป · รายการเดิมยังอยู่';await consume(box);}
          else {await box.release();boxes.current.delete(d.notificationScope);for(const [scope,old] of boxes.current)if(scope.startsWith('swing:')&&scope.endsWith(`:${market}`)){await old.release();boxes.current.delete(scope);}}
        }
        for(const [market,page] of Object.entries(legacy)){
          try{
            const box=boxFor(page.notificationScope);
            await receiveSignalPage({page,requestCursor:null,inbox:box,expectedScope:page.notificationScope,fetchAfter:after=>request(`/api/signals?market=${market}&after=${after}&overview=0`)});
            await consume(box);
          }catch(e){fail[`swing-${market}`]=e.message;}
        }
        const allowSignals=Object.values(next).some(d=>d.signalAccess)||Object.keys(legacy).length>0;
        const history=(await Promise.all([...boxes.current.values(),...externalBoxes.current.values()].filter(b=>b.scope.includes(':')||allowSignals&&b.scope===identity.current).map(b=>b.history()))).flat();
        if(!disposed){setSnapshots(next);setSwingSnapshots(legacy);setErrors(fail);setEvents(history.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));}
      }
    };let stop=()=>{};const kickoff=setTimeout(()=>{if(!disposed)stop=pollAfterCompletion(poll,{intervalMs:UI_POLL_INTERVAL_MS});},4500);
    return()=>{disposed=true;clearTimeout(kickoff);stop();controller.abort();for(const box of boxes.current.values())box.release();boxes.current.clear();};
  },[active,revision]);
  const mergedEvents=[...events,...gmHistory,...newsHistory].sort((a,b)=>(b.priceAt||b.createdAt||'').localeCompare(a.priceAt||a.createdAt||''));
  const markAllAlertsRead=()=>{
    const ts=Date.now();
    setLastSeenAlertAt(ts);
    try{window.localStorage.setItem(BELL_SEEN_KEY,String(ts));}catch{}
  };
  const toggleWatchlistSymbol=async(symbolInput,marketInput)=>{
    const sym=String(symbolInput||'').trim().toUpperCase().replace(/[^A-Z0-9._-]/g,'');
    if(!sym)return false;
    const mkt=marketInput||assetMarketOf(sym);
    const exists=watchlistItems.some(i=>i.symbol===sym);
    const nextItems=exists?watchlistItems.filter(i=>i.symbol!==sym):[{market:mkt,symbol:sym},...watchlistItems].slice(0,25);
    setWatchlistItems(nextItems);
    setWatchSymbols(nextItems.map(i=>i.symbol).slice(0,20));
    setIntradayRev(v=>v+1);
    try{
      const guest=JSON.parse(window.localStorage.getItem('nugaom-ai-pick-favorites')||'[]');
      const nextGuest=exists?(Array.isArray(guest)?guest.filter(x=>String(x).toUpperCase()!==sym):[]):[...new Set([sym,...(Array.isArray(guest)?guest:[])])];
      window.localStorage.setItem('nugaom-ai-pick-favorites',JSON.stringify(nextGuest));
      window.localStorage.setItem(WATCH_CUSTOM_KEY,JSON.stringify(nextItems));
      window.dispatchEvent(new CustomEvent('nugaom:watchlist-updated'));
    }catch{}
    if(ALL_ASSETS.some(a=>a.id===mkt&&a.symbol===sym)){
      fetch('/api/favorites',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({market:mkt,symbol:sym,saved:!exists})}).catch(()=>null);
    }
    return !exists;
  };
  const toastWatched=Boolean(toast?.symbol&&watchSymbols.includes(String(toast.symbol).toUpperCase()));
  return <Context.Provider value={{gmHistory,playGm,gmToast:toast?.type==='GM_BROADCAST'?toast:null,dismissToast:()=>setToast(null),snapshots,swingSnapshots,errors,events:mergedEvents,newsStatus,newsPolicy,newsArticles,gestureReady,enabled,backgroundMode,toggleBackgroundMode,audio,durable,now,toggle,speak,watchSymbols,watchlistItems,lastSeenAlertAt,markAllAlertsRead,toggleWatchlistSymbol,watchSymbol:sym=>{const s=String(sym||'').trim().toUpperCase();if(s){setWatchSymbols(p=>p.includes(s)?p:[s,...p].slice(0,20));setWatchlistItems(p=>p.some(i=>i.symbol===s)?p:[{market:assetMarketOf(s),symbol:s},...p].slice(0,25));try{window.localStorage.setItem(WATCH_CUSTOM_KEY,JSON.stringify([...new Set([s,...watchSymbols])]));}catch{}setIntradayRev(v=>v+1);}},refreshIntradayAlerts:()=>setIntradayRev(v=>v+1),inspectTrade:setRecord,refresh:()=>setRevision(v=>v+1),registerInbox:box=>externalBoxes.current.set(box.scope,box),cancelSpeech:key=>adapter.current?.cancel(key),isSpeechPending:key=>adapter.current?.has(key)}}>{children}{toast&&<aside className="monitor-event-toast" role="status" aria-live="polite" style={toastWatched?{borderLeftColor:'#facc15'}:undefined}><button className="monitor-toast-close" type="button" aria-label="ปิดแจ้งเตือน" onClick={()=>setToast(null)}>×</button><strong>{toastWatched?'⭐ WATCHLIST · ':''}{eventLabel(toast)} · {toast.symbol}</strong><p>{toast.type==='NEWS'?toast.title:toast.type==='GM_BROADCAST'?toast.body:`${toast.side||''} · ราคาอ้างอิง ${toast.price??'—'} ${toast.market==='us'?'$':'฿'} · ${MARKET_LABELS[toast.market]}`}</p>{toast.type==='GM_BROADCAST'?<button type="button" onClick={()=>{adapter.current?.unlock?.();playGm(toast);}}>🔊 ฟังเสียงประกาศ</button>:toast.type==='NEWS'?<a href={toast.url} target="_blank" rel="noopener noreferrer">อ่านจาก {toast.source} ↗</a>:tradeReference(toast)&&<button type="button" onClick={()=>{setRecord(tradeReference(toast));setToast(null);}}>ดูไม้ / สถิติ ↗</button>}{toast.type==='GM_BROADCAST'&&<a href={toast.href||'/community'}>เปิดสภานักลงทุน ↗</a>}<small>ทุกเหตุการณ์เก็บในประวัติแจ้งเตือน</small></aside>}{record&&<TradeRecordDialog key={`${record.ledger}:${record.market}:${record.tradeId}`} reference={record} onClose={()=>setRecord(null)}/>}</Context.Provider>;
}
export function NotificationBell(){
  const m=useMonitor();
  const [open,setOpen]=useState(false);
  const [tab,setTab]=useState('all');
  const [inputSym,setInputSym]=useState('');
  const wrapRef=useRef(null);
  useEffect(()=>{
    if(!open)return undefined;
    const onDown=e=>{if(wrapRef.current&&!wrapRef.current.contains(e.target))setOpen(false);};
    const onKey=e=>{if(e.key==='Escape')setOpen(false);};
    document.addEventListener('pointerdown',onDown);
    window.addEventListener('keydown',onKey);
    return()=>{document.removeEventListener('pointerdown',onDown);window.removeEventListener('keydown',onKey);};
  },[open]);
  if(!m)return null;
  const watchSet=new Set((m.watchSymbols||[]).map(s=>String(s).toUpperCase()));
  const allAlerts=m.events||[];
  const isWatch=e=>Boolean(e?.symbol&&watchSet.has(String(e.symbol).toUpperCase()));
  const watchAlerts=allAlerts.filter(isWatch);
  const gmAlerts=allAlerts.filter(e=>e.type==='GM_BROADCAST');
  const newsAlerts=allAlerts.filter(e=>e.type==='NEWS');
  const signalAlerts=allAlerts.filter(e=>e.type!=='NEWS'&&e.type!=='GM_BROADCAST');
  const unreadCount=allAlerts.filter(e=>{
    const ts=Date.parse(e.priceAt||e.createdAt||'');
    return Number.isFinite(ts)&&ts>(m.lastSeenAlertAt||0);
  }).length;
  const visibleAlerts=(tab==='watchlist'?watchAlerts:tab==='gm'?gmAlerts:tab==='news'?newsAlerts:tab==='signal'?signalAlerts:allAlerts).slice(0,25);
  return (
    <span className="monitor-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className="monitor-bell-btn"
        data-unread={unreadCount>0?'true':'false'}
        aria-expanded={open}
        aria-label="ศูนย์แจ้งเตือนและ Watchlist"
        onClick={()=>{
          const next=!open;
          setOpen(next);
          if(next&&unreadCount>0)m.markAllAlertsRead?.();
        }}
        title={`ศูนย์แจ้งเตือน (${unreadCount} ใหม่ · เฝ้า ${m.watchlistItems?.length||0} หุ้น)`}
      >
        <Bell size={14} aria-hidden="true" />
        <span>แจ้งเตือน</span>
        {unreadCount>0&&<span className="monitor-bell-badge">{unreadCount>99?'99+':unreadCount}</span>}
      </button>
      {open&&(
        <div className="monitor-bell-popover" role="dialog" aria-label="ศูนย์แจ้งเตือนและ Watchlist">
          <div className="monitor-bell-head">
            <strong>🔔 ศูนย์แจ้งเตือน · Watchlist ({m.watchlistItems?.length||0})</strong>
            <div style={{display:'flex',gap:'6px',alignItems:'center'}}>
              <button type="button" className="monitor-bell-readbtn" onClick={()=>m.markAllAlertsRead?.()}>อ่านทั้งหมดแล้ว</button>
              <button type="button" className="monitor-bell-readbtn" aria-label="ปิดหน้าต่างแจ้งเตือน" onClick={()=>setOpen(false)} style={{padding:'4px 7px'}}><X size={13}/></button>
            </div>
          </div>
          <div className="monitor-bell-watch">
            <form className="monitor-bell-add" onSubmit={e=>{
              e.preventDefault();
              if(!inputSym.trim())return;
              m.toggleWatchlistSymbol?.(inputSym.trim());
              setInputSym('');
            }}>
              <input
                type="text"
                maxLength={14}
                value={inputSym}
                onChange={e=>setInputSym(e.target.value.toUpperCase())}
                placeholder="เพิ่ม Watchlist เช่น PTT, HANA, NVDA80"
              />
              <button type="submit">+ เฝ้าหุ้น</button>
            </form>
            {(m.watchlistItems?.length||0)>0?(
              <div className="monitor-bell-chips">
                {m.watchlistItems.slice(0,10).map(item=>(
                  <span key={`${item.market}:${item.symbol}`} className="monitor-bell-chip">
                    ⭐ {item.symbol}
                    <button type="button" aria-label={`นำ ${item.symbol} ออกจาก Watchlist`} onClick={()=>m.toggleWatchlistSymbol?.(item.symbol,item.market)}>×</button>
                  </span>
                ))}
              </div>
            ):(
              <small style={{fontSize:'11px',color:'#94a3b8'}}>ยังไม่มีหุ้นใน Watchlist — พิมพ์ชื่อหุ้นด้านบน หรือกด ★ ที่ตารางสแกนเพื่อรับแจ้งเตือนตรงตัว</small>
            )}
          </div>
          <div className="monitor-bell-tabs" role="tablist">
            {[
              ['all',`ทั้งหมด (${allAlerts.length})`],
              ['watchlist',`⭐ Watchlist (${watchAlerts.length})`],
              ['gm',`📣 GM (${gmAlerts.length})`],
              ['news',`📰 ข่าว (${newsAlerts.length})`],
              ['signal',`🎯 สัญญาณ (${signalAlerts.length})`],
            ].map(([id,lbl])=>(
              <button key={id} type="button" role="tab" aria-selected={tab===id} className="monitor-bell-tab" onClick={()=>setTab(id)}>{lbl}</button>
            ))}
          </div>
          <div className="monitor-bell-list">
            {visibleAlerts.length===0?(
              <div style={{padding:'18px 14px',textAlign:'center',color:'#94a3b8',fontSize:'12px'}}>
                {tab==='watchlist'?'ยังไม่มีแจ้งเตือนตรงกับหุ้นใน Watchlist ตอนนี้':'ยังไม่มีรายการแจ้งเตือนใหม่ในหมวดนี้'}
              </div>
            ):visibleAlerts.map(e=>{
              const watched=isWatch(e);
              const targetHref=e.type==='NEWS'&&e.url?e.url:e.type==='GM_BROADCAST'?(e.href||'/community'):`/${e.market||assetMarketOf(e.symbol)}?symbol=${encodeURIComponent(e.symbol||'PTT')}#chart-panel`;
              const ref=tradeReference(e);
              return (
                <div key={`${e.ledger||e.mode||e.type}:${e.market||'all'}:${e.id}`} className="monitor-bell-item" data-watch={watched?'true':'false'}>
                  <div className="monitor-bell-item-top">
                    <b>{watched?'⭐ ':e.type==='GM_BROADCAST'?'📣 ':e.type==='NEWS'?'📰 ':'🎯 '}{eventLabel(e)} · {e.symbol}</b>
                    <small>{formatTime(e.priceAt||e.createdAt)}</small>
                  </div>
                  <span style={{color:'#cbd5e1',lineHeight:1.45}}>
                    {e.type==='NEWS'?e.title:e.type==='GM_BROADCAST'?e.body:`${e.side||''} ราคาอ้างอิง ${e.price??'—'} ${e.market==='us'?'$':'฿'} · ${MARKET_LABELS[e.market]||''}`}
                  </span>
                  <div style={{display:'flex',gap:'10px',alignItems:'center'}}>
                    {e.type==='NEWS'&&e.url?(
                      <a href={e.url} target="_blank" rel="noopener noreferrer">อ่านข่าวจาก {e.source} ↗</a>
                    ):(
                      <a href={targetHref} onClick={()=>setOpen(false)}>{e.type==='GM_BROADCAST'?'เปิดลานนักเทรด ↗':`ดูกราฟ ${e.symbol} →`}</a>
                    )}
                    {e.type==='GM_BROADCAST'&&(
                      <button type="button" onClick={()=>{m.playGm(e);}}>🔊 ฟังเสียง</button>
                    )}
                    {ref&&<button type="button" onClick={()=>{m.inspectTrade?.(ref);setOpen(false);}}>ดูสถิติไม้ ↗</button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </span>
  );
}
export function SoundControl({ live = false } = {}){
  const monitor=useMonitor();if(!monitor)return null;
  const label=monitor.audio==='unsupported'?'ไม่รองรับเสียง':['blocked','failed'].includes(monitor.audio)?'แตะเพื่อเปิดเสียง':!monitor.enabled?'ปิดเสียงอยู่':monitor.audio==='speaking'?'กำลังอ่านเสียง':monitor.audio==='starting'?'กำลังเริ่มเสียง':!monitor.gestureReady?'แตะเพื่อเปิดเสียง':'เปิดเสียงแล้ว';
  const icon=monitor.enabled?'🔊':'🔇';
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
      <button className="monitor-sound" type="button" aria-pressed={monitor.enabled} disabled={monitor.audio==='unsupported'} onClick={monitor.toggle} title={monitor.enabled ? 'กดเพื่อปิดเสียงแจ้งเตือนทุกอย่างในระบบ (Mute All)' : 'กดเพื่อเปิดเสียงแจ้งเตือนทุกอย่างในระบบ (Unmute All)'}><span className="sound-icon" aria-hidden="true">{icon}</span><span className="sound-label">{live ? `เสียงสด · ${label}` : label}</span></button>
      {monitor.enabled && (
        <button
          className="monitor-sound"
          type="button"
          aria-pressed={monitor.backgroundMode}
          onClick={monitor.toggleBackgroundMode}
          title={monitor.backgroundMode ? 'โหมดเล่นเสียงพื้นหลังเปิดอยู่ (กดเพื่อปิด)' : 'เปิดโหมดเล่นเสียงพื้นหลังเมื่อพับจอ'}
          style={{ padding: '6px 10px', fontSize: '11px' }}
        >
          <span aria-hidden="true">{monitor.backgroundMode ? '🎧' : '⏸️'}</span>
          <span className="sound-label">{monitor.backgroundMode ? 'พื้นหลัง' : 'เฉพาะหน้านี้'}</span>
        </button>
      )}
    </span>
  );
}
export function AlertHistory(){
  const m=useMonitor(),[count,setCount]=useState(20);if(!m)return null;
  return <section className="monitor-history" aria-label="ประวัติแจ้งเตือนทุกตลาด"><header><h3>แจ้งเตือนทุกตลาด</h3><span role="status" aria-live="polite">{m.events.length} รายการที่เก็บในอุปกรณ์นี้ (ล่าสุดไม่เกิน 1,000 ต่อฟีด) · <a href="#section-results">ประวัติแผนบนเซิร์ฟเวอร์ ↗</a></span></header>
    <p>เข้า–ออกและสถิติอ้างอิงรหัสไม้เดียวกัน · หนึ่งไม้นับผลปิดครั้งเดียว · ปิดเสียงยังเก็บบันทึก · ข่าวสำคัญแยกจากผลเทรด</p>
    <p role="status">ข่าวหุ้นไทย / US: {m.newsStatus==='available'?'ตรวจข่าวใหม่ทุก 60 วินาที':m.newsStatus==='partial'?'บางแหล่งข่าวไม่พร้อม':m.newsStatus?'แหล่งข่าวยังไม่พร้อม':'กำลังตรวจแหล่งข่าว'} · {m.newsPolicy==='fresh-public-headlines'?'RSS สาธารณะจาก ข่าวหุ้นธุรกิจ / CNBC · แจ้งหัวข้อข่าวหุ้น พร้อมที่มา': 'Breaking News จากแหล่งข่าว หรือความสำคัญ 4–5/5'} · ขณะเปิดเว็บ</p>
    {m.newsArticles?.length>0&&<details className="monitor-news-latest"><summary>ข่าวล่าสุดจากแหล่งข้อมูล ({m.newsArticles.length})</summary><ul>{m.newsArticles.map(a=><li key={`${a.source}:${a.id}`}><a href={a.url} target="_blank" rel="noopener noreferrer">{a.title} ↗</a><small>{a.source} · {formatTime(a.publishedAt)}</small></li>)}</ul></details>}
    {!m.durable&&<p role="status">อุปกรณ์เก็บประวัติไม่ได้ รีเฟรชอาจได้รับรายการเดิมอีก</p>}
    {Object.keys(m.errors).some(k=>k.startsWith('swing-'))&&<p role="status">ฟีด Swing บางตลาดไม่พร้อม ประวัติเดิมยังอยู่</p>}
    <div className="monitor-history-scroll"><table><thead><tr><th>สินทรัพย์ / ตลาด</th><th>ราคา / ข่าว</th><th>เหตุการณ์ / บันทึก</th><th>เวลาเหตุการณ์</th><th>เสียง</th></tr></thead><tbody>{m.events.slice(0,count).map(e=>{const ref=tradeReference(e);return <tr key={`${e.ledger||e.mode}:${e.market}:${e.id}`}><td><b>{e.symbol}</b><small>{MARKET_LABELS[e.market]} {e.side}</small></td><td>{e.type==='NEWS'?<a href={e.url} target="_blank" rel="noopener noreferrer">{e.title} ↗</a>:e.type==='GM_BROADCAST'?<span>{e.body}</span>:Number.isFinite(e.price)?e.price.toLocaleString('en-US',{maximumFractionDigits:6}):'—'}<small>{e.type==='NEWS'?e.source:e.type==='GM_BROADCAST'?'ประกาศกลางจากทีม GM':e.type==='PICK_READY'?'ระดับเข้าแผน':'ราคาอ้างอิง'}</small></td><td>{eventLabel(e)}<small>{e.type==='NEWS'?'ข่าว · ไม่นับสถิติเทรด':e.type==='GM_BROADCAST'?'เสียงประกาศทุกหน้า':e.mode==='daytrade'?'EMA20/50 · แท่ง 15m':e.signalId?`Swing · ${e.mode}`:'Auto Pick Engine'}</small>{ref&&<button type="button" onClick={()=>m.inspectTrade(ref)}>ดูไม้ / สถิติ ↗</button>}</td><td>{formatTime(e.priceAt||e.createdAt)}</td><td>{({ended:'เบราว์เซอร์เล่นจบ',muted:'ปิดเสียง',attempted:'พยายามเล่น',blocked:'ถูกบล็อก',historical:'ย้อนหลัง',pending:'รอส่ง',failed:'เล่นไม่สำเร็จ',interrupted:'หยุดกลางทาง'})[e.deliveryVoice]||'ดูบันทึก'}</td></tr>;})}</tbody></table></div>
    {!m.events.length&&<p>ยังไม่มีเหตุการณ์ใหม่ในอุปกรณ์นี้ · สัญญาณเทรดใช้สิทธิสมาชิก · ข่าวใหม่เก็บขณะเปิดเว็บ</p>}
    {count<m.events.length&&<button onClick={()=>setCount(n=>n+50)}>ดูเพิ่ม ({m.events.length-count})</button>}
  </section>;
}
