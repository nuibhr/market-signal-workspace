'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {ArrowUpRight,BookOpen,ChartCandlestick,Coins,Hammer,LockKeyhole,PawPrint,Shield,ShoppingBag,Swords,Trophy,Volume2,VolumeX} from 'lucide-react';
import {browserId} from '../../../security/browser-id.mjs';
import {DEMO_SECURITIES,RPG_CLASSES,RPG_ITEMS} from '../../../community/quay/rpg-rules.mjs';
import {DAILY_PICK_TAGS} from '../../../community/quay/rise-catalog.mjs';
import {REFINE_TIERS} from '../../../community/quay/rise-gacha-catalog.mjs';
import s from './quay.module.css';

const endpoint='/api/community/quay/rpg';
const scrollIcon='/community/quay/rpg/scroll.webp';
const errors={
  RPG_LOGIN_REQUIRED:'เข้าสู่ระบบด้วย LINE เพื่อร่วมสนามหรือเปลี่ยนคลาส',
  RPG_NO_COINS:'เหรียญยังไม่พอ รับเพิ่มได้จากเช็กอินรายวัน Daily Pick และแมวกวัก',
  RPG_ALREADY_OWNED:'คุณมีไอเทมชิ้นนี้ในคลังแล้ว',
  RPG_NOT_OWNED:'ซื้อไอเทมจากร้านก่อนสวมใส่',
  RPG_ITEM_CLASS_REQUIRED:'ปลดล็อกคลาสของไอเทมนี้ก่อน',
  RPG_NO_SCROLL:'ใบกันแตกใช้ได้เมื่อการตีบวกมีโอกาสลดขั้น และต้องมีใบในคลัง',
  RPG_MAX_REFINE:'ถึงระดับสูงสุด +10 แล้ว',
  RPG_PET_NOT_READY:'แมวกวักยังสะสมเวลาเล่นไม่ครบ 60 นาที',
  RPG_ROUND_CLOSED:'สนามรอบนี้ปิดรับแล้ว',
  RPG_INVALID_SYMBOL:'เลือกชื่อย่อหุ้นในรายการที่ระบบรองรับ',
  RPG_INVALID_THESIS:'เขียนเหตุผลหนึ่งบรรทัด 8–160 ตัวอักษร',
  RPG_PICK_ALREADY_SENT:'คุณส่งหุ้นของวันนี้ไปแล้ว',
  RPG_VOTE_ALREADY_SENT:'คุณโหวตทิศทางของวันนี้ไปแล้ว',
  RPG_CLASS_LOCKED:'ทำเงื่อนไขของคลาสให้ครบก่อน',
  RPG_CLASS_CHOSEN:'ตัวละครนี้เลือกคลาสไปแล้ว',
  RPG_SCANNER_LOCKED:'สแกนเนอร์ต้องใช้สิทธิ์หุ้นไทยของสมาชิก',
  RPG_NO_DATA:'ยังไม่มีข้อมูลที่ผ่านเงื่อนไขสำหรับตัวกรองนี้',
  RPG_SCAN_QUOTA:'ใช้หอกคลื่นวอลุ่มครบ 5 ครั้งแล้ววันนี้',
  RPG_WHALE_LOCKED:'ต้องมีระดับ +7 และสิทธิ์สแกนหุ้นไทยเพื่อเข้าห้องวาฬ',
  RPG_EQUIP_WEAPON:'สวมอุปกรณ์สแกนในคลังก่อน',
};
const phases={UPCOMING:'เปิด 09:00 น.',OPEN:'รับโพย',IN_SESSION:'ปิดรับ · ตลาดกำลังซื้อขาย',PENDING:'รอราคาเปิดและราคาปิดที่ยืนยันแล้ว',
  CLOSING:'ตลาดกำลังจับคู่ราคาปิด',SETTLED:'ประกาศผลแล้ว',CLOSED:'ตลาดปิดหรือยังไม่ยืนยันปฏิทิน'};
const shopOrder=['BREAKOUT_SWORD','LUCKY_CAT','TREND_BOW','BULL_PUP','VOLUME_LANCE','DIVIDEND_SHIELD','RSI_DAGGER'];
const tabs=[['loadout','ตัวละคร',Swords],['shop','ร้านไอเทม',ShoppingBag],['refine','ตีบวก',Hammer],['arena','Daily Pick',Trophy]];

async function requestRpg(view,payload,signal){
  const response=await fetch(endpoint+(view?'?view='+view:''),{cache:'no-store',signal,
    ...(payload?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)}:{})});
  const result=await response.json();
  if(!response.ok)throw Error(result.error||'RPG_REQUEST_FAILED');
  return result;
}
export function useQuayRpg(ready){
  const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const pending=useRef(false),retry=useRef(null),profile=data?.profile;
  const load=useCallback(async(view,signal)=>{
    try{
      const result=await requestRpg(view,null,signal);
      if(!signal?.aborted)setData(previous=>mergeView(previous,result));
    }catch(cause){if(!signal?.aborted)setError(cause.message);}
  },[]);
  useEffect(()=>{
    if(!ready)return;
    const controller=new AbortController();
    void load('summary',controller.signal);
    return ()=>controller.abort();
  },[ready,load]);
  useEffect(()=>{
    if(!ready||profile?.pet!=='LUCKY_CAT'||profile.petClaim.ready)return;
    let lastInput=0,active=false;
    const controller=new AbortController();
    async function record(){
      if(active||document.visibilityState!=='visible'||Date.now()-lastInput>75000)return;
      active=true;
      try{
        const result=await requestRpg(null,{action:'heartbeat'},controller.signal);
        if(!controller.signal.aborted)setData(previous=>mergeView(previous,{profile:result.profile}));
      }catch{}
      finally{active=false;}
    }
    function onInput(){
      const wasAway=Date.now()-lastInput>75000;
      lastInput=Date.now();
      if(wasAway)void record();
    }
    const events=['pointerdown','pointermove','keydown','touchstart'];
    events.forEach(event=>window.addEventListener(event,onInput,{passive:true}));
    const timer=setInterval(record,30000);
    return ()=>{
      controller.abort();
      clearInterval(timer);
      events.forEach(event=>window.removeEventListener(event,onInput));
    };
  },[ready,profile?.pet,profile?.petClaim?.ready]);
  async function action(body){
    if(pending.current||!ready)return null;
    pending.current=true;setBusy(true);setError('');
    const intent=JSON.stringify(body);
    if(retry.current?.intent!==intent)retry.current={intent,operation:browserId()};
    try{
      const result=await requestRpg(null,{...body,operation:retry.current.operation});
      retry.current=null;
      setData(previous=>mergeView(previous,result));
      return result;
    }catch(cause){
      if(errors[cause.message])retry.current=null;
      setError(cause.message);
      return null;
    }finally{pending.current=false;setBusy(false);}
  }
  return {data,load,action,busy,error,ready};
}

function mergeView(previous,result){
  if((previous?.profile?.revision??-1)>(result.profile?.revision??-1)){
    return !previous.items&&result.items?{...result,...previous}:previous;
  }
  return {...previous,...result};
}

function ItemArt({icon}){return <img src={icon} alt="" width="72" height="72" loading="lazy"/>;}
const notifyText=error=>errors[error]||'เชื่อมต่อคลัง RPG ไม่สำเร็จ ลองอีกครั้ง';
export function LuckyCatWidget({rpg,open,notify}){
  const profile=rpg.data?.profile;
  if(profile?.pet!=='LUCKY_CAT')return null;
  return <button className={s.luckyWidget} disabled={rpg.busy||!rpg.ready}
    aria-label={profile.petClaim.ready?'รับ 10 เหรียญจากแมวกวัก':'ดูเวลาแมวกวัก'}
    onClick={async()=>{
      if(!profile.petClaim.ready){open();return;}
      if(await rpg.action({action:'claim'}))notify('แมวกวักให้คุณ +10 เหรียญเข้ากระเป๋าหลักแล้ว');
      else open();
    }}><ItemArt icon={RPG_ITEMS.LUCKY_CAT.icon}/><span>{profile.petClaim.ready?'รับ +10 เหรียญ':Math.ceil(profile.petClaim.remainingMs/60000)+' นาที'}</span></button>;
}
function Profile({profile,avatar,alias}){
  const klass=RPG_CLASSES[profile.classId];
  return <div className={s.rpgProfile} data-frame={klass.frame}>
    <div className={s.rpgIdentity}><img src={avatar} alt="" width="56" height="56"/><div><h3>{alias}</h3><span>ตราความเชี่ยวชาญ · {klass.name}</span></div></div>
    <dl aria-label="ค่าสถานะ RPG"><div><dt><Coins size={14}/>เหรียญรวม</dt><dd>{profile.coins.toLocaleString('th-TH')}</dd></div>
    <div><dt>EXP</dt><dd>{profile.exp.toLocaleString('th-TH')}</dd></div><div><dt>ตีบวก</dt><dd>+{profile.refine}</dd></div></dl>
  </div>;
}
function Slots({rpg,onShop,scanResult,setScanResult,autoScan,whale,setWhale,onOpenScanner}){
  const {profile,volumeLeft,canWhale}=rpg.data;
  const weapon=RPG_ITEMS[profile.weapon],pet=RPG_ITEMS[profile.pet];
  const available=rpg.ready&&!rpg.busy;
  const scanned=useRef(false);
  async function runScan(){
    setScanResult(null);
    const result=await rpg.action({action:'scan'});
    if(result?.outcome?.scan)setScanResult(result.outcome.scan);
  }
  useEffect(()=>{
    if(autoScan&&available&&weapon&&!scanned.current){scanned.current=true;void runScan();}
    // The dashboard shortcut runs only once per visit and uses the equipped item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[autoScan,available,weapon]);
  async function viewWhale(){
    try{setWhale(await requestRpg('whale'));}
    catch(cause){setWhale({error:cause.message});}
  }
  return <>
    <div className={s.rpgSlots}>
      <section>
        <div><Swords size={16}/> อุปกรณ์สแกน</div>
        {weapon?<><ItemArt icon={weapon.icon}/><strong>{weapon.name}</strong><p>{weapon.detail}</p>
        {profile.weapon==='VOLUME_LANCE'&&<small>วันนี้เหลือ {volumeLeft}/5 ครั้ง</small>}
        <button className={s.primary} disabled={!available} onClick={runScan}><ChartCandlestick size={16}/>สแกนด้วยอุปกรณ์</button></>:
          <><ChartCandlestick className={s.rpgEmptyIcon} aria-hidden="true"/><strong>ช่องอุปกรณ์ว่าง</strong><p>เปิดตัวกรองหุ้นจากไอเทมที่สวม</p><button className={s.secondary} onClick={onShop}>เลือกร้านไอเทม</button></>}
      </section>
      <section>
        <div><PawPrint size={16}/> คู่หู RPG</div>
        {pet?<><ItemArt icon={pet.icon}/><strong>{pet.name}</strong><p>{pet.detail}</p>
        {profile.pet==='LUCKY_CAT'&&<button className={s.secondary} disabled={!available||!profile.petClaim.ready} onClick={()=>rpg.action({action:'claim'})}>
          {profile.petClaim.ready?'รับ 10 เหรียญ RPG':'เหลืออีก '+Math.ceil(profile.petClaim.remainingMs/60000)+' นาทีเล่น'}
        </button>}</>:<><PawPrint className={s.rpgEmptyIcon} aria-hidden="true"/><strong>ช่องคู่หูว่าง</strong><p>รับโบนัสจากคู่หูที่ติดตาม</p><button className={s.secondary} onClick={onShop}>เลือกคู่หู</button></>}
      </section>
    </div>
    {scanResult&&<section className={s.rpgBox} aria-live="polite"><h3>ผลสแกน {RPG_ITEMS[scanResult.item]?.name}</h3>
      <p>{scanResult.mode==='demo'?'DEMO · ข้อมูลสมมติ':scanResult.mode==='archive'?'ข้อมูลย้อนหลัง':'แท่งวันล่าสุด'} · {formatDate(scanResult.asOf)}</p>
      {scanResult.rows.length?<ol className={s.rpgResults}>{scanResult.rows.map(row=><li key={row.symbol}>
        {scanResult.mode==='demo'?<strong>{row.symbol}</strong>:onOpenScanner?<button type="button" className={s.secondary} onClick={()=>onOpenScanner('thai',row.symbol)}>{row.symbol} <ArrowUpRight size={13}/></button>:<a href={'/thai?symbol='+encodeURIComponent(row.symbol)}>{row.symbol}<ArrowUpRight size={13}/></a>}
        <span>{row.price.toFixed(2)} บาท</span><b>{row.value.toFixed(2)}{row.unit}</b></li>)}</ol>:<p>รอบข้อมูลนี้ไม่มีหุ้นผ่านตัวกรอง</p>}
    </section>}
    {canWhale&&<section className={s.rpgBox}><h3>ห้องวาฬ +7</h3><p>หุ้นที่สมาชิกห้องวาฬยินยอมแชร์ใน 24 ชั่วโมง</p>
      <label className={s.rpgCheck}><input type="checkbox" checked={profile.share} disabled={!available}
        onChange={event=>rpg.action({action:'share',enabled:event.target.checked})}/>แชร์เฉพาะชื่อย่อหุ้นอันดับแรกของผลสแกน</label>
      <button className={s.secondary} onClick={viewWhale}>ดูหุ้นที่แชร์</button>
      {whale?.error&&<p role="alert">{notifyText(whale.error)}</p>}
      {whale?.scans&&(whale.scans.length?<ol className={s.rpgResults}>{whale.scans.map(row=><li key={row.symbol}>
        <a href={'/thai?symbol='+encodeURIComponent(row.symbol)}>{row.symbol}</a><span>{RPG_ITEMS[row.item]?.name}</span><small>{formatDate(row.shared,true)}</small></li>)}</ol>:<p>ยังไม่มีผลสแกนที่แชร์</p>)}
    </section>}
  </>;
}
function Shop({rpg,onStalls}){
  const {profile,items}=rpg.data;
  return <><div className={s.rpgShop}>{shopOrder.map(key=>{
    const item=RPG_ITEMS[key];
    const owned=items.includes(key),equipped=key===profile.weapon||key===profile.pet,locked=item.requires&&item.requires!==profile.classId;
    return <article key={key}><ItemArt icon={item.icon}/><div><h3>{item.name}</h3><p>{item.detail}</p>
      <button className={s.secondary} disabled={rpg.busy||!rpg.ready||locked||equipped||(!owned&&profile.coins<item.cost)}
        onClick={()=>rpg.action({action:owned?'equip':'buy',item:key})}>
        {locked?<><LockKeyhole size={14}/>{RPG_CLASSES[item.requires].name}</>:equipped?'สวมอยู่':owned?'สวมใส่':'ซื้อ · '+item.cost+' เหรียญ'}
      </button>
    </div></article>;
  })}</div>
  {onStalls&&<button type="button" className={s.secondary} onClick={onStalls}><ShoppingBag size={16}/>เปิดร้านแผงผู้เล่น (ซื้อขายของสะสม P2P ด้วยเหรียญเดียวกัน)</button>}</>;
}
function ScanClasses({rpg,guest,onJumpArena}){
  const {profile,progress}=rpg.data;
  const [symbol,setSymbol]=useState('PTT');
  const valid=/^[A-Z0-9-]{1,20}$/.test(symbol.trim().toUpperCase());
  return <details className={s.rpgBox} open><summary>ตราความเชี่ยวชาญสแกนหุ้น · ปลดล็อกกรอบสีพิเศษ + อาวุธสูตรลับฟรี!</summary>
    <p style={{margin:'8px 0 6px',fontSize:'12.5px'}}>สะสมผลงานจริงเพื่อเลือก 1 ใน 3 สายความเชี่ยวชาญ รับกรอบโปรไฟล์สีพิเศษและอาวุธสแกนหุ้นสูตรเฉพาะฟรีทันที</p>
    <div className={s.rpgClasses}>{Object.entries(RPG_CLASSES).filter(([key])=>key!=='NOVICE').map(([key,klass])=>{
      const complete=klass.requirements.every(([metric,goal])=>progress[metric]>=goal);
      const rewardItem=RPG_ITEMS[klass.item];
      return <article key={key} data-frame={klass.frame}>
        <h3>{klass.name} · ได้ฟรี {rewardItem.name}</h3>
        <p><strong>ผลลัพธ์:</strong> ปลดล็อกปุ่มสแกน 1 คลิก — {rewardItem.detail}</p>
        <ul>{klass.requirements.map(([metric,goal,label])=><li key={metric}>{label} <b>{Math.min(progress[metric],goal)}/{goal}</b></li>)}</ul>
        <div className={s.row}>
          {profile.classId==='NOVICE'&&<button className={s.primary} disabled={!rpg.ready||rpg.busy||guest||!complete}
            onClick={()=>rpg.action({action:'class',item:key})}>{complete?'รับตรา '+klass.name:'ยังไม่ครบเงื่อนไข'}</button>}
          {(key==='DAY_TRADER'||key==='CONTRARIAN')&&onJumpArena&&<button type="button" className={s.secondary} onClick={onJumpArena}>ไปทำที่ Daily Pick / โหวต SET →</button>}
          {key==='VALUE_INVESTOR'&&!guest&&<a className={s.secondary} href="/community?compose=1&roomId=thai&symbol=PTT&market=thai&timeframe=1d&rpgReview=fundamental">ขั้น 2: เขียนบทวิเคราะห์พื้นฐาน →</a>}
        </div>
        {key==='VALUE_INVESTOR'&&<small>วิธีปลดล็อก: ขั้น 1 พิมพ์ชื่อหุ้นไทยด้านล่างแล้วกด "เปิดงบบน SET" ให้ครบ 20 ตัว → ขั้น 2 กดปุ่มเขียนบทวิเคราะห์พื้นฐานครบ 3 ตัว</small>}
      </article>;
    })}</div>
    {!guest&&<><form className={s.rpgForm} onSubmit={async event=>{
      event.preventDefault();
      const tab=window.open('about:blank','_blank');
      if(tab)tab.opener=null;
      const result=await rpg.action({action:'statement',symbol});
      if(!result?.outcome?.url){tab?.close();return;}
      if(tab)tab.location.replace(result.outcome.url);
      else window.location.assign(result.outcome.url);
    }}><label>เช็กงบบริษัทบน SET (เก็บแต้ม Value Investor)<input value={symbol} maxLength={20} onChange={event=>setSymbol(event.target.value.toUpperCase())}/></label>
    <button className={s.secondary} disabled={rpg.busy||!valid}><BookOpen size={15}/>เปิดงบ {symbol} บน SET</button></form>
    <div className={s.row}><a className={s.secondary} href="/community?compose=1&roomId=thai&symbol=PTT&market=thai&timeframe=1h">เขียนบทวิเคราะห์สั้น</a>
    <a className={s.secondary} href="/community?compose=1&roomId=thai&symbol=PTT&market=thai&timeframe=1d&rpgReview=fundamental">เขียนบทวิเคราะห์พื้นฐาน</a></div></>}
  </details>;
}
function playTone(audio,success){
  if(!audio)return;
  const oscillator=audio.createOscillator(),gain=audio.createGain(),now=audio.currentTime;
  oscillator.type='sine';
  oscillator.frequency.setValueAtTime(success?440:235,now);
  oscillator.frequency.exponentialRampToValueAtTime(success?780:150,now+.25);
  gain.gain.setValueAtTime(.001,now);
  gain.gain.exponentialRampToValueAtTime(.09,now+.04);
  gain.gain.exponentialRampToValueAtTime(.001,now+.4);
  oscillator.connect(gain).connect(audio.destination);
  oscillator.start(now);oscillator.stop(now+.42);
}
function Refining({rpg,onOpenWhale}){
  const {profile,refining}=rpg.data;
  const [protection,setProtection]=useState(true),[sound,setSound]=useState(false),[feedback,setFeedback]=useState(null);
  const audio=useRef(null);
  useEffect(()=>()=>{void audio.current?.close();},[]);
  async function refine(){
    if(sound&&window.AudioContext){
      audio.current??=new AudioContext();
      void audio.current.resume();
    }
    setFeedback(null);
    const response=await rpg.action({action:'refine',protection:Boolean(refining.canDowngrade&&profile.scrolls&&protection)});
    if(response){setFeedback(response.outcome);if(sound)playTone(audio.current,response.outcome.success);}
  }
  return <section className={s.rpgForge}>
    <div className={s.rpgForgeMark} aria-hidden="true"><Hammer size={38}/></div>
    <h3>ระดับ +{profile.refine}{refining?' → +'+refining.target:''}</h3>
    <progress aria-label="ระดับการตีบวก" value={profile.refine} max={10}/>
    {refining?<><p>ครั้งละ <b>{refining.cost} NUGA Coin</b> · โอกาสสำเร็จ <b>{refining.chance}%</b></p>
      <p style={{color:refining.canDowngrade?'#ffb3a7':'#a8f0dc',fontWeight:600}}>{refining.breakLabel || (refining.canDowngrade?'ถ้าพลาดจะลดขั้น ใช้ใบกันแตกเพื่อป้องกัน':'ปลอดภัย ไม่ลดขั้น')} (ตัวอาวุธสแกนไม่หาย แตกเฉพาะระดับ +X)</p>
      <label className={s.rpgCheck}><input type="checkbox" checked={protection&&profile.scrolls>0&&refining.canDowngrade} disabled={!profile.scrolls||!refining.canDowngrade||rpg.busy}
        onChange={event=>setProtection(event.target.checked)}/><ItemArt icon={scrollIcon}/>ใบกันแตก {profile.scrolls} ใบ</label>
      <div className={s.row}><button className={s.primary} disabled={!rpg.ready||rpg.busy||profile.coins<refining.cost} onClick={refine}><Hammer size={16}/>
        {rpg.busy?'กำลังตีบวก…':'ตีบวก +'+refining.target}</button>
        <button className={s.secondary} aria-pressed={sound} onClick={()=>setSound(value=>!value)}>{sound?<Volume2 size={16}/>:<VolumeX size={16}/>} เสียง</button></div>
    </>:<p>ถึงระดับสูงสุดแล้ว</p>}
    <p role="status" className={s.rpgRefineResult} data-result={feedback?.success?'success':feedback?'fail':'none'}>{feedback?
      feedback.success?'🔥 ตีบวกสำเร็จ · เลื่อนเป็น +'+feedback.level+'!':feedback.protected?'🛡️ ตีบวกพลาด · ใบกันแตกช่วยไว้ ระดับยังอยู่ +'+feedback.level:
        feedback.broken?'💥 ตีบวกแตก! ระดับตกลงมาที่ +'+feedback.level+' (อาวุธสแกนยังอยู่ครบ)':'ตีบวกพลาด · ระดับยังอยู่ +'+feedback.level:''}</p>
    <div className={s.refineTierList} aria-label="ผลลัพธ์และออร่าแต่ละขั้นการตีบวก">
      {REFINE_TIERS.filter(t=>t.min>0).map(tier=><div key={tier.id} className={s.refineTierRow} data-active={profile.refine>=tier.min?'true':undefined}>
        <strong>{tier.name}</strong>
        <small>{tier.aura} · {tier.perk}</small>
      </div>)}
    </div>
    {onOpenWhale&&<button type="button" className={s.secondary} style={{marginTop:10}} onClick={onOpenWhale}><Shield size={15}/> เปิดซุ้ม VIP ห้องวาฬ (+7) บนลาน</button>}
  </section>;
}
const formatDate=(value,withTime=false)=>value?new Intl.DateTimeFormat('th-TH-u-ca-gregory',{timeZone:'Asia/Bangkok',dateStyle:'medium',...(withTime?{timeStyle:'short'}:{})}).format(new Date(value)):'';
const percent=bps=>(bps>0?'+':'')+(bps/100).toFixed(2)+'%';
function Arena({rpg}){
  const {arena,guest}=rpg.data;
  const [symbol,setSymbol]=useState(arena.mode==='demo'?'DEMO-A':''),[thesis,setThesis]=useState('');
  const busy=!rpg.ready||rpg.busy;
  return <>
    <section className={s.rpgArena}><div className={s.rpgArenaHead}><Trophy size={28}/><div><h3>Daily Pick Arena</h3><p>{formatDate(arena.day)} · {phases[arena.phase]}</p></div>{arena.mode==='demo'&&<span>DEMO</span>}</div>
    <p>เลือกหุ้น 1 ตัว ใส่เหตุผล 1 บรรทัด ผู้ได้ผลตอบแทนจากราคาเปิดถึงปิดสูงสุด 3 คน รับ 200 เหรียญ และใบกันแตก 1 ใบ</p>
    {!guest&&arena.phase==='OPEN'&&<small>ถ้าติดอันดับ ชื่อที่แสดงในเกมและเหตุผลจะขึ้น Hall of Fame</small>}
    <small>{arena.mode==='demo'?'รอบฝึกใช้หุ้นและราคาสมมติ':'รับโพย 09:00–09:55 น. ตามเวลาไทยในวันซื้อขาย'}</small>
    {guest?<a className={s.primary} href="/api/auth/line/start?returnTo=%2Fcommunity%3Fpanel%3Darena">เข้า LINE เพื่อส่ง Daily Pick</a>:
      arena.own?<p className={s.rpgSent}><b>ส่งแล้ว · {arena.own.symbol}</b><span>{arena.own.thesis}</span></p>:
        arena.phase==='OPEN'&&<form className={s.rpgForm} onSubmit={event=>{event.preventDefault();void rpg.action({action:'pick',symbol,thesis});}}>
          <label>ชื่อย่อหุ้น{arena.mode==='demo'?<select aria-label="ชื่อย่อหุ้น" value={symbol} onChange={event=>setSymbol(event.target.value)}>{Object.keys(DEMO_SECURITIES).map(ticker=><option key={ticker}>{ticker}</option>)}</select>:
            <input value={symbol} required placeholder="เช่น PTT" maxLength={20} onChange={event=>setSymbol(event.target.value.toUpperCase())}/>}</label>
          <div className={s.pickTags} role="group" aria-label="เลือกแท็กเหตุผลด่วน">
            {DAILY_PICK_TAGS.map(tag=><button key={tag} type="button" className={s.secondary} aria-pressed={thesis===tag} onClick={()=>setThesis(tag)}>{tag}</button>)}
          </div>
          <label>เหตุผลที่เลือก (แตะแท็กด้านบนหรือพิมพ์เพิ่ม)<input value={thesis} maxLength={160} minLength={8} required placeholder="แตะแท็กด้านบนได้เลย ไม่ต้องพิมพ์ยาว" onChange={event=>setThesis(event.target.value)}/></label>
          <button className={s.primary} disabled={busy}>ส่ง Daily Pick</button>
        </form>}
    {!guest&&(arena.vote||arena.phase==='OPEN')&&<div className={s.rpgVote}><strong>วันนี้ SET จะปิดสีอะไร?</strong>
      {arena.vote?<span>โหวตแล้ว · {arena.vote==='RED'?'แดง':'เขียว'}</span>:<div className={s.row}>{[['GREEN','ปิดเขียว'],['RED','ปิดแดง']].map(([direction,label])=>
        <button key={direction} className={s.secondary} disabled={busy} onClick={()=>rpg.action({action:'vote',direction})}>{label}</button>)}</div>}
    </div>}
    {!guest&&arena.mode==='demo'&&arena.phase==='OPEN'&&arena.own&&<button className={s.secondary} disabled={busy}
      onClick={()=>rpg.action({action:'demoSettle'})}>จำลองปิดรอบ DEMO</button>}
    </section>
    <section className={s.rpgBox}><h3>Hall of Fame {arena.mode==='demo'&&<small>· DEMO</small>}</h3>
      {arena.completed&&<p>{formatDate(arena.completed.day)}{arena.completed.result&&' · SET '+arena.completed.result}
        {arena.completed.result&&arena.completed.greenShare!==null&&' · โหวตเขียว '+Math.round(arena.completed.greenShare*100)+'%'}</p>}
      {arena.board.length?<ol className={s.rpgLeaderboard}>{arena.board.map(row=><li key={row.place}>
        <strong>{row.place}</strong><div><b>{row.symbol} · {row.alias}</b><span>{row.thesis}</span></div><b data-gain={row.gainBps>=0}>{percent(row.gainBps)}</b>
      </li>)}</ol>:<p>ยังไม่มีผลที่แสดงได้</p>}
    </section>
  </>;
}
export default function QuayRpg({rpg,initialTab,autoScan,avatar,alias,guest,onStalls,onOpenWhale,onOpenScanner}){
  const [tab,setTab]=useState(initialTab||'loadout'),[scanResult,setScanResult]=useState(null),[whale,setWhale]=useState(null);
  const {ready,load,data,error}=rpg;
  useEffect(()=>{
    if(!ready)return;
    const controller=new AbortController();
    void load('',controller.signal);
    const timer=tab==='arena'?setInterval(()=>void load('',controller.signal),60000):null;
    return ()=>{controller.abort();if(timer)clearInterval(timer);};
  },[tab,ready,load]);
  if(!data?.items)return <div className={s.panelBody}><p role="status">{error?notifyText(error):'กำลังเปิดคลัง RPG…'}</p>
    {error&&<button className={s.secondary} disabled={!ready} onClick={()=>load('')}>ลองอีกครั้ง</button>}</div>;
  return <div className={s.rpgBody} data-rpg-ready>
    <Profile profile={data.profile} avatar={avatar} alias={alias}/>
    <nav className={s.rpgTabs} aria-label="เมนู RPG">{tabs.map(([id,label,Icon])=>
      <button key={id} type="button" data-rpg-tab={id} aria-pressed={id===tab} onClick={()=>setTab(id)}><Icon size={16}/>{label}</button>)}</nav>
    {error&&<p className={s.rpgError} role="alert">{notifyText(error)}</p>}
    {tab==='loadout'&&<><Slots rpg={rpg} onShop={()=>setTab('shop')} autoScan={autoScan} scanResult={scanResult} setScanResult={setScanResult}
      whale={whale} setWhale={setWhale} onOpenScanner={onOpenScanner}/><ScanClasses rpg={rpg} guest={guest} onJumpArena={()=>setTab('arena')}/></>}
    {tab==='shop'&&<Shop rpg={rpg} onStalls={onStalls}/>}
    {tab==='refine'&&<Refining rpg={rpg} onOpenWhale={onOpenWhale}/>}
    {tab==='arena'&&<Arena rpg={rpg}/>}
  </div>;
}
