'use client';
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { MapPin, Landmark, Armchair, ChartCandlestick, Hammer, Signpost } from 'lucide-react';
import { atlasRoot, distance, inDirection, travelAt, WORLD } from '../../../community/quay/terrain.mjs';
import { items,itemImage,station,restSpot,workshops,cityZones,otherZone,researchDesk } from '../../../community/quay/catalog.mjs';
import foreground from '../../../community/quay/occlusion.json';
import { gearById } from '../../../community/gear.mjs';
import s from './quay.module.css';

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const coords=point=>({left:point.x,top:point.y,zIndex:Math.round(point.y)});
const emotes={wave:'👋',heart:'♥',idea:'✦'};
const keyDirections={ArrowUp:[0,-1],w:[0,-1],ArrowDown:[0,1],s:[0,1],ArrowLeft:[-1,0],a:[-1,0],ArrowRight:[1,0],d:[1,0]};
function Actor({walker,self,nodes,room,onRoom}) {
  const look=walker.look;
  const rank=walker.progress?.rank||'rookie';
  const hero=look.character==='short';
  const relic=walker.progress?.relic;
  const petForm=walker.progress?.market?.form||0;
  const art=hero?'hero-'+rank:look.character;
  return <div ref={el=>{if(el)nodes.current.set(walker.id,el);else nodes.current.delete(walker.id);}} className={s.actor} data-q-actor={walker.id} data-self={self||undefined} data-pose={walker.pose} aria-label={look.alias || 'นักเดินทาง'}>
    <span className={s.shadow}/><span className={s.feet}/><span className={s.rankAura} data-rank={rank}/>
    <span className={s.figurine}>
      <span className={s.body} data-hero={hero||undefined} style={{backgroundImage:'url('+atlasRoot+'actor-'+art+'.webp)'}}/>
    </span>
    {relic&&<img className={s.relic} src={itemImage(relic.kind)} alt="" data-relic={relic.kind} data-level={relic.itemLevel}/>}
    <span className={s.poseArt} style={{'--pickup':'url('+atlasRoot+'pose-'+art+'-pickup.webp)','--seated':'url('+atlasRoot+'pose-'+art+'-seated.webp)','--sleeping':'url('+atlasRoot+'pose-'+art+'-sleeping.webp)'}}/>
    <span className={s.outfit} aria-hidden="true">
      {look.costume!=='traveler' && <span className={s.clothing} style={{'--cloth-front':'url('+atlasRoot+'wear-'+look.costume+'-front.webp)','--cloth-back':'url('+atlasRoot+'wear-'+look.costume+'-back.webp)'}}/>}
      {['hat','hand'].map(slot=>gearById.get(look[slot])&&<img key={slot} className={s[slot]} alt="" src={gearById.get(look[slot]).image}/>)}
    </span>
    {look.pet!=='none' && <span className={s.pet} data-form={petForm} style={{'--idle':'url('+atlasRoot+'pet-'+look.pet+(petForm?'-form-'+petForm:'-idle')+'.webp)','--walking':'url('+atlasRoot+'pet-'+look.pet+(petForm?'-form-'+petForm:'-walk')+'.webp)'}}/>}
    {room&&<button className={s.headSign} aria-label={'เข้าห้อง '+room.title} onClick={()=>onRoom(room.id)}><span>●</span>{room.title}</button>}
    <span className={s.name}>{self?'คุณ':look.alias||'นักเดินทาง'}</span>
    {walker.mood&&<span className={s.mood}>{emotes[walker.mood]}</span>}
  </div>;
}
const QuayScene=forwardRef(function QuayScene({world,live,clock,send,onInteract,onNearest,blocked,target,guide,atlasSkill,zoom,muted,rooms,onRoom},ref) {
  const zone=world.district||'quay', atMarket=zone==='market';
  const gate=cityZones[zone].gate, destination=otherZone(zone);
  const roomByActor=new Map();
  for(const room of rooms){
    const current=roomByActor.get(room.actorId);
    if(!current||room.createdAt>current.createdAt)roomByActor.set(room.actorId,room);
  }
  const stage=useRef(null),terrain=useRef(null),position=useRef(null),camera=useRef(null),intent=useRef(null),hold=useRef(null),keys=useRef(new Set()),pendingPickup=useRef(0);
  const config=useRef({});config.current={live,clock,send,onInteract,onNearest,blocked,zoom,muted};
  const nodes=useRef(new Map());
  const footSounds=useRef(null);
  function stopSound(){ if(footSounds.current) {footSounds.current.close().catch(()=>{});footSounds.current=null;} }
  function enableSound(){
    if(config.current.muted||footSounds.current) return;
    const Engine=window.AudioContext||window.webkitAudioContext;
    if(Engine){try{footSounds.current=new Engine();void footSounds.current.resume().catch(()=>{});}catch{}}
  }
  function tone(freq,length=.045) {
    const audio=footSounds.current;if(!audio||config.current.muted||audio.state!=='running') return;
    const oscillator=audio.createOscillator(), volume=audio.createGain();
    oscillator.type='sine';oscillator.frequency.setValueAtTime(freq,audio.currentTime);oscillator.frequency.exponentialRampToValueAtTime(Math.max(32,freq*.55),audio.currentTime+length);
    volume.gain.setValueAtTime(.05,audio.currentTime);volume.gain.exponentialRampToValueAtTime(.001,audio.currentTime+length);
    oscillator.connect(volume);volume.connect(audio.destination);oscillator.start();oscillator.stop(audio.currentTime+length);
  }
  function here(){return travelAt(config.current.live.current.self.route,Date.now()+config.current.clock.current);}
  function walk(point,after=null) {
    if(!point) return;
    enableSound();const current=here();
    intent.current=null;
    if(after&&distance(current,point)<38){onArrival(after);return;}
    intent.current={point,after};
    void config.current.send({type:'move',x:point.x,y:point.y}).then(ok=>{if(!ok&&intent.current?.point===point)intent.current=null;});
    stage.current?.focus({preventScroll:true});
  }
  function onArrival(action) {
    if(action.kind==='item') {
      pendingPickup.current=performance.now()+540;tone(540,.12);
    }
    config.current.onInteract(action);
  }
  function step(dx,dy,range) {
    const point=inDirection(here(),dx,dy,range,config.current.live.current.district);
    walk(point);
  }
  function release() {
    const wasHeld=hold.current?.long;
    clearTimeout(hold.current?.timer);hold.current=null;keys.current.clear();
    if(wasHeld){intent.current=null;void config.current.send({type:'stop'});}
  }
  function direction(dx,dy) {
    clearTimeout(hold.current?.timer);
    step(dx,dy,WORLD.stride);const key={long:false};hold.current=key;
    key.timer=setTimeout(()=>{key.long=true;step(dx,dy,1800);},150);
  }
  useImperativeHandle(ref,()=>({walk,step:(dx,dy)=>step(dx,dy,WORLD.stride),direction,release,
    nearest:()=>config.current.onNearest(here()),here,enableSound}),[]);
  useEffect(()=>{
    const node=stage.current,plane=terrain.current,pin=position.current;
    let raf=0,last=0,w=node.clientWidth,h=node.clientHeight,prevStep=-1,previousMotion=null;
    let latestWorld=null,people=new Map(),lastCamera='';
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const observer=new ResizeObserver(()=>{w=node.clientWidth;h=node.clientHeight;});observer.observe(node);
    function render(stamp) {
      const cfg=config.current,current=cfg.live.current,now=Date.now()+cfg.clock.current;
      const self=travelAt(current.self.route,now), phone=w<720;
      const k=Math.max(w/WORLD.width,h/WORLD.height,(phone?.91:1.02)*cfg.zoom);
      const destX=clamp(w*(phone?.5:.52)-self.x*k,Math.min(0,w-WORLD.width*k),0);
      const destY=clamp(h*(phone?.56:.60)-self.y*k,Math.min(0,h-WORLD.height*k),0);
      if(!camera.current) camera.current={x:destX,y:destY,k};
      const cam=camera.current;
      const damping=reduced.matches?1:1-Math.exp(-Math.min(stamp-last||16,80)/85);last=stamp;
      cam.x+=(destX-cam.x)*damping;cam.y+=(destY-cam.y)*damping;cam.k=k;
      const transform='translate3d('+cam.x.toFixed(2)+'px,'+cam.y.toFixed(2)+'px,0) scale('+k+')';
      if(transform!==lastCamera){plane.style.transform=transform;lastCamera=transform;}
      if(pin) {pin.style.left=(self.x/WORLD.width*100)+'%';pin.style.top=(self.y/WORLD.height*100)+'%';}
      if(current!==latestWorld){people=new Map(current.peers.map(p=>[p.id,p]));people.set(current.self.id,current.self);latestWorld=current;}
      for(const [id,el] of nodes.current) {
        const who=people.get(id);if(!who)continue;
        const me=who===current.self,p=me?self:travelAt(who.route,now);
        if(!me&&who.pickupAt&&el.dataset.pickupStamp!==String(who.pickupAt)){
          el.dataset.pickupStamp=String(who.pickupAt);
          el.dataset.pickupEnd=String(stamp+540);
        }
        const picking=me?stamp<pendingPickup.current:!p.moving&&stamp<Number(el.dataset.pickupEnd);
        const action=picking?'pickup':who.pose;
        if(!p.moving && el.dataset.idle===String(who.route.start) && el.dataset.action===action)continue;
        el.dataset.idle=p.moving?'':String(who.route.start);
        const frame=p.moving&&!reduced.matches ? 1+Math.floor(p.traveled/(WORLD.stride/2))%3:0;
        const back=p.dy<-1,flipped=p.dx<-.1;
        el.style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,0)';
        el.style.zIndex=Math.round(p.y);el.style.setProperty('--col',frame*100/3+'%');el.style.setProperty('--row',back?'100%':'0%');
        el.style.setProperty('--hero-col',frame%2?'100%':'0%');
        el.style.setProperty('--facing',flipped?'-1':'1');el.style.setProperty('--pet-x',flipped?'19px':'-55px');
        el.dataset.back=String(back);el.dataset.walking=String(p.moving);
        el.dataset.action=action;
        if(me){el.dataset.x=p.x.toFixed(1);el.dataset.y=p.y.toFixed(1);}
      }
      const stride=Math.floor(self.traveled/WORLD.stride);
      if(previousMotion!==current.self.route.start){previousMotion=current.self.route.start;prevStep=0;}
      if(self.moving&&stride>prevStep){prevStep=stride;tone(stride%2?105:90);}
      const nav=intent.current;
      if(nav&&!self.moving&&distance(self,nav.point)<42){intent.current=null;if(nav.after)onArrival(nav.after);}
      raf=requestAnimationFrame(render);
    }
    function visible(){if(document.hidden){cancelAnimationFrame(raf);release();}else {cancelAnimationFrame(raf);raf=requestAnimationFrame(render);}}
    function keyDown(e){
      if(config.current.blocked||e.ctrlKey||e.altKey||e.metaKey||e.target.closest?.('input,textarea,select,dialog,[contenteditable=true]')) return;
      const d=keyDirections[e.key];if(!d){if(e.key.toLowerCase()==='e'&&!e.repeat){e.preventDefault();config.current.onNearest(here());}return;}
      e.preventDefault();if(e.repeat||keys.current.has(e.key))return;
      keys.current.add(e.key);
      const vector=[...keys.current].reduce((p,k)=>[p[0]+keyDirections[k][0],p[1]+keyDirections[k][1]],[0,0]);
      direction(...vector);
    }
    function keyUp(e){
      if(!keys.current.delete(e.key))return;e.preventDefault();
      const remaining=[...keys.current];
      if(!remaining.length){release();return;}
      const vector=remaining.reduce((p,k)=>[p[0]+keyDirections[k][0],p[1]+keyDirections[k][1]],[0,0]);direction(...vector);
    }
    raf=requestAnimationFrame(render);document.addEventListener('visibilitychange',visible);window.addEventListener('keydown',keyDown);window.addEventListener('keyup',keyUp);window.addEventListener('blur',release);
    return ()=>{cancelAnimationFrame(raf);clearTimeout(hold.current?.timer);observer.disconnect();stopSound();document.removeEventListener('visibilitychange',visible);window.removeEventListener('keydown',keyDown);window.removeEventListener('keyup',keyUp);window.removeEventListener('blur',release);};
  },[]);
  const finger=useRef(null);
  return <><div ref={stage} className={s.stage} tabIndex={0} aria-label="แผนที่ท่าเรือ แตะพื้นเพื่อเดิน หรือใช้ปุ่มลูกศร"
    onPointerDown={e=>{if(!e.target.closest('button'))finger.current=[e.clientX,e.clientY];}}
    onPointerUp={e=>{const down=finger.current;finger.current=null;if(blocked||!down||e.target.closest('button')||Math.hypot(e.clientX-down[0],e.clientY-down[1])>12||!camera.current)return;
      const box=stage.current.getBoundingClientRect(),c=camera.current;
      walk({x:clamp((e.clientX-box.left-c.x)/c.k,0,WORLD.width),y:clamp((e.clientY-box.top-c.y)/c.k,0,WORLD.height)});}}
    onPointerCancel={()=>{finger.current=null;}}>
    <div className={s.terrain} data-district={zone} ref={terrain} style={{width:WORLD.width,height:WORLD.height}}>
      {!atMarket&&foreground.map(prop=>{
        const xs=prop.points.map(p=>Math.round(p[0]*5/3)),ys=prop.points.map(p=>Math.round(p[1]*5/3));
        return <img alt="" className={s.front} key={prop.id} src={atlasRoot+'front-'+prop.id+'.webp'} style={{left:Math.min(...xs),top:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs)+1,zIndex:Math.round(prop.foot*5/3)}}/>;
      })}
      {!atMarket&&<><span className={s.water} aria-hidden="true"/>
      <span className={s.stationNpc} aria-hidden="true" style={coords({x:station.x+19,y:station.y-7})}/>
      <button data-station type="button" className={s.landmark} style={coords(station)} onClick={()=>walk(station,{kind:'station'})}><Landmark/>นายทะเบียน</button>
      <button className={s.bench} data-bench type="button" style={coords(restSpot)} onClick={()=>walk(restSpot,{kind:'bench'})}><Armchair size={16}/>ม้านั่ง</button>
      {workshops.map(place=><button key={place.id} type="button" data-destination={place.id} className={s.districtSign} style={coords(place)} onClick={()=>walk(place,{kind:place.id})}>
        {place.id==='invest'?<ChartCandlestick size={16}/>:<Hammer size={16}/>} {place.name}
      </button>)}</>}
      <button type="button" data-city-gate={destination.id} className={s.districtSign} data-gate style={coords(gate)} onClick={()=>walk(gate,{kind:'travel',district:destination.id})}><Signpost size={18}/>{destination.name}</button>
      {atMarket&&<button type="button" data-market-desk className={s.districtSign} style={coords(researchDesk)} onClick={()=>walk(researchDesk,{kind:'marketBoard'})}><ChartCandlestick size={18}/>กระดานสแกนตลาด</button>}
      {world.ground.map(it=><button type="button" key={it.id} data-ground={it.kind} data-item-id={it.id} data-version={it.version} className={s.loot} data-bound={!!it.bound} style={coords(it)}
        aria-label={'เก็บ '+items[it.kind].name} onClick={()=>walk(it,{kind:'item',item:it})}><span/><img src={itemImage(it.kind)} alt=""/><i>⌄</i></button>)}
      {target&&<span className={s.beacon} style={coords(target)} aria-hidden="true"><MapPin size={21}/></span>}
      {world.peers.map(p=><Actor key={p.id} walker={p} nodes={nodes} room={roomByActor.get(p.id)} onRoom={onRoom}/>)}<Actor self walker={world.self} nodes={nodes} room={roomByActor.get(world.self.id)} onRoom={onRoom}/>
    </div>
  </div>
  <button type="button" className={s.mini} aria-label="เปิดแผนที่และสถานที่" onClick={()=>onInteract({kind:'map'})}>
    <span className={s.miniMap} data-district={zone}><i ref={position} className={s.youPin}/>
    {(atMarket?[gate,researchDesk]:[station,gate,...workshops]).map((place,i)=><b key={i} className={s.sitePin} style={{left:place.x/15+'%',top:place.y/10+'%'}}/>)}
    {guide&&<em style={{left:guide.x/15+'%',top:guide.y/10+'%'}}/>}
    {atlasSkill&&world.ground.filter(i=>!i.bound).map(i=><small key={i.id} style={{left:i.x/15+'%',top:i.y/10+'%'}}/>)}</span>
    <span>แผนที่เมือง <span>↗</span></span>
  </button></>;
});
export default QuayScene;
