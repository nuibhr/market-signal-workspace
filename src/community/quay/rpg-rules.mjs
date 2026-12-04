import {nativeTradingDay} from '../../daytrade/calendar.mjs';

export const RPG_HOUR=3600000;
const ART='/community/quay/rpg/';
export const RPG_ITEMS={
  BREAKOUT_SWORD:{name:'ดาบทะลุกรอบ',slot:'weapon',cost:60,detail:'ราคาปิดสูงกว่าจุดสูงสุด 20 วันก่อนหน้า',metric:'ทะลุกรอบ',icon:ART+'breakout.webp'},
  TREND_BOW:{name:'ธนูตามเทรนด์',slot:'weapon',cost:65,detail:'ราคาเหนือ SMA 20 และ SMA 20 เหนือ SMA 50',metric:'เหนือ SMA 50',icon:ART+'trend.webp'},
  VOLUME_LANCE:{name:'หอกคลื่นวอลุ่ม',slot:'weapon',cost:0,requires:'DAY_TRADER',detail:'วอลุ่ม ≥ 1.5 เท่าของค่าเฉลี่ย 20 วัน ใช้ได้วันละ 5 ครั้ง',metric:'RVOL',icon:ART+'volume.webp'},
  DIVIDEND_SHIELD:{name:'โล่ปันผล',slot:'weapon',cost:0,requires:'VALUE_INVESTOR',detail:'อัตราปันผล ≥ 4% และ 0 < P/E ≤ 12',metric:'ปันผล',icon:ART+'dividend.webp'},
  RSI_DAGGER:{name:'กริชสวนกระแส',slot:'weapon',cost:0,requires:'CONTRARIAN',detail:'RSI 14 แบบ Wilder ต่ำกว่า 30',metric:'RSI 14',icon:ART+'rsi.webp'},
  LUCKY_CAT:{name:'แมวกวัก',slot:'pet',cost:30,detail:'รับ 10 เหรียญ RPG ทุก 60 นาทีที่เล่นอยู่',icon:ART+'cat.webp'},
  BULL_PUP:{name:'ลูกวัวตลาด',slot:'pet',cost:55,detail:'ได้ EXP เพิ่ม 5 เมื่อส่ง Daily Pick',icon:ART+'bull.webp'},
};
export const RPG_CLASSES={
  NOVICE:{name:'Novice',frame:'novice',requirements:[]},
  DAY_TRADER:{name:'Day Trader',frame:'day',item:'VOLUME_LANCE',requirements:[['short',5,'บทวิเคราะห์หุ้นไทยระยะสั้น'],['wins',3,'ติด Top 3 ใน Daily Pick']]},
  VALUE_INVESTOR:{name:'Value Investor',frame:'value',item:'DIVIDEND_SHIELD',requirements:[['statements',20,'เปิดหน้างบบริษัทต่างกัน'],['fundamental',3,'บทวิเคราะห์พื้นฐานหุ้นไทย']]},
  CONTRARIAN:{name:'Contrarian',frame:'contrarian',item:'RSI_DAGGER',requirements:[['contrarian',2,'โหวตแดงถูกเมื่อโหวตเขียวเกิน 70%']]},
};
export const DEMO_SECURITIES={
  'DEMO-A':{open:10,close:10.6},'DEMO-B':{open:20,close:20.6},'DEMO-C':{open:15,close:15.3},'DEMO-D':{open:8,close:7.6},
};
export function arenaWindow(now,mode='market'){
  const calendar=nativeTradingDay(Math.floor(now/1000));
  const local=new Date(now+7*RPG_HOUR),minute=local.getUTCHours()*60+local.getUTCMinutes();
  const trading=calendar.calendarVerified&&!calendar.closedReason;
  return {day:calendar.day,verified:calendar.calendarVerified,phase:mode==='demo'?'OPEN':
    !trading?'CLOSED':minute<540?'UPCOMING':minute<595?'OPEN':minute<990?'IN_SESSION':minute<1020?'CLOSING':'PENDING'};
}
const REFINE_TABLE=[
  {target:1,chance:100,failLevel:0,breakLabel:'ปลอดภัย 100%'},
  {target:2,chance:100,failLevel:1,breakLabel:'ปลอดภัย 100%'},
  {target:3,chance:100,failLevel:2,breakLabel:'ปลอดภัย 100%'},
  {target:4,chance:85,failLevel:3,breakLabel:'ปลอดภัย (พลาดอยู่ +3)'},
  {target:5,chance:55,failLevel:3,breakLabel:'พลาดลด 1 ขั้น (กลับ +3)'},
  {target:6,chance:40,failLevel:4,breakLabel:'พลาดลด 1 ขั้น (กลับ +4)'},
  {target:7,chance:25,failLevel:4,breakLabel:'พลาดแตกกลับ +4! (ใส่ใบกันแตกได้)'},
  {target:8,chance:18,failLevel:4,breakLabel:'พลาดแตกกลับ +4! (ใส่ใบกันแตกได้)'},
  {target:9,chance:12,failLevel:0,breakLabel:'พลาดแตกกลับ +0! (ต้องใช้ใบกันแตก)'},
  {target:10,chance:7,failLevel:0,breakLabel:'พลาดแตกกลับ +0! (ต้องใช้ใบกันแตก)'},
];
export function refinementOffer(level){
  if(level>=10||level<0)return null;
  const row=REFINE_TABLE[level];
  return {target:row.target,cost:50,chance:row.chance,canDowngrade:row.failLevel<level,failLevel:row.failLevel,breakLabel:row.breakLabel};
}
export function refinementOutcome(level,roll,protection){
  const offer=refinementOffer(level);
  const success=roll<offer.chance, protectedScroll=!success&&offer.canDowngrade&&protection;
  const broken=!success&&offer.canDowngrade&&!protectedScroll;
  return {success,protected:protectedScroll,broken,level:success?offer.target:broken?offer.failLevel:level};
}
export function rankPicks(picks,prices){
  return picks.map(pick=>{
    const price=prices[pick.symbol];
    return {...pick,...price,gainBps:Math.round((price.close/price.open-1)*10000)};
  }).sort((a,b)=>b.close/b.open-a.close/a.open||a.submitted-b.submitted||a.profile.localeCompare(b.profile))
    .map((pick,index)=>({...pick,place:index+1}));
}
