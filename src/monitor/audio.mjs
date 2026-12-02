import {createSignalSpeaker, stopAllSignalSpeech} from '../auto-pick/speech.mjs';
// One browser adapter queues all markets. Muting changes delivery only.
export function createMonitorAudio(browser,{onState=()=>{},visible=()=>true,setTimer=setTimeout,clearTimer=clearTimeout}={}) {
  let enabled=false,paused=false,current=null,timer=null;
  const queue=[];
  const drain=()=>{
    if(!enabled||paused||current||!queue.length||!visible())return;
    current=queue.shift();if(!current.eligible()){const p=current;current=null;p.done('historical');drain();return;}speaker.play(current.text);
  };
  const speaker=createSignalSpeaker(browser,(state,meta)=>{
    clearTimer(timer);onState(state);
    if(state==='starting')timer=setTimer(()=>{const p=current;current=null;paused=true;speaker.stop();onState('blocked');p?.done('blocked');},10000);
    if(state==='idle'&&meta?.reason==='ended'||['blocked','failed','unsupported'].includes(state)){
      const p=current;current=null;if(state!=='idle')paused=true;
      p?.done(meta?.reason==='ended'?'ended':state);if(state==='idle')drain();
    }
  });
  return {
    supported:speaker.supported,
    unlock(){speaker.unlock?.();if(enabled&&paused){paused=false;drain();}},
    enable(value){enabled=value;paused=false;if(!value){clearTimer(timer);queue.splice(0).forEach(p=>p.done('muted'));current?.done('interrupted');current=null;speaker.stop();stopAllSignalSpeech(browser);}else drain();},
    play(text,done=()=>{},eligible=()=>true,key=null){if(!enabled){done('muted');return false;}if(key&&(current?.key===key||queue.some(p=>p.key===key))){return false;}queue.push({text,done,eligible,key});drain();return true;},
    cancel(key){if(!key)return;for(let i=queue.length-1;i>=0;i--)if(queue[i].key===key)queue.splice(i,1)[0].done('interrupted');if(current?.key===key){clearTimer(timer);const p=current;current=null;speaker.stop();p.done('interrupted');drain();}},
    has(key){return Boolean(key&&(current?.key===key||queue.some(p=>p.key===key)));},
    visible:drain,
    stop(){this.enable(false);},
    get enabled(){return enabled;},get pending(){return queue.length+(current?1:0);}
  };
}
