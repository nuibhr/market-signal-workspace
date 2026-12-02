import {START_CAPITAL,CLASS_CAPITAL,CAREER_XP,REBIRTH_CAPITAL,RESEARCH_TIME,careerFor,perks} from './career-catalog.mjs';
import {cases,training} from './career-cases.mjs';
import {cityDay} from './market-exercise.mjs';

const DAY=86400000;
const SEASONS=[
  {id:'rate',name:'ลดดอกเบี้ยเหนือคาด',detail:'ต้นทุนทางการเงินในเมืองลดลง บริษัทสมมุติที่ต้องกู้กลับมาได้รับความสนใจ',balanced:650,leverage:2200},
  {id:'supply',name:'วิกฤตเส้นทางขนส่ง',detail:'ต้นทุนนำเข้าของบริษัทสมมุติกระโดดแรง สภาพคล่องบางลงในช่วงเปิดรอบ',balanced:-550,leverage:-6000},
  {id:'margin',name:'แรงกดดันจากมาร์จิน',detail:'ราคาในฉากจำลองกระโดดผ่านระดับประกันของพอร์ตอัตราทด สถานะมาร์จินถูกปิดทั้งพอร์ต',balanced:-1100,leverage:-10000},
  {id:'earnings',name:'ฤดูรายงานกำไร',detail:'ยอดขายของกลุ่มค้าปลีกสมมุติโตเร็วกว่าที่ประเมิน',balanced:500,leverage:1700},
  {id:'inventory',name:'ระบายสินค้าค้างคลัง',detail:'ส่วนลดทำให้กระแสเงินสดดีขึ้น แต่บีบกำไรของกิจการจำลอง',balanced:-300,leverage:-1800},
  {id:'recovery',name:'อุปสงค์กลับมา',detail:'คำสั่งซื้อใหม่ช่วยให้กิจการจำลองฟื้นตัวพร้อมกันหลายกลุ่ม',balanced:800,leverage:2500},
];

const thaiClock=day=>Date.parse(day+'T00:00:00+07:00');
const dateIndex=day=>Math.floor(Date.parse(day+'T00:00:00Z')/DAY);
export function eventWindow(now){
  const today=cityDay(now);
  const base=thaiClock(today);
  const nextSlots=[];
  const rounds=[];
  for(let offset=-2;offset<=1;offset++){
    const day=cityDay(base+offset*DAY+3600000);
    for(const [slot,hours] of [['am',9.5],['pm',16]]) {
      const at=thaiClock(day)+hours*3600000;
      const kind=SEASONS[((dateIndex(day)*2+(slot==='pm'?1:0))%SEASONS.length+SEASONS.length)%SEASONS.length];
      const round={...kind,id:day+'-'+slot,at,day,slot};
      if(at>now) nextSlots.push(at);
      else if(now-at<2*DAY) rounds.push({...round,kind:kind.id});
    }
  }
  return {nextAt:nextSlots[0],rounds:rounds.reverse()};
}
export const initialCareer=()=>({path:null,xp:0,balance:START_CAPITAL,trained:false,lessonDays:[],events:[],incomeDay:null,
  fragments:0,research:null,reports:[],rebirths:0,legacy:null,perks:{research:0,discipline:0},marketClaimed:0});
export const careerRank=state=>state.path?CAREER_XP.filter(value=>state.xp>=value).length:0;
export function careerStamp(state=initialCareer()){
  const rank=careerRank(state);
  return {path:state.path,rank,title:careerFor(state.path)?.titles[rank-1]||'Retail Investor',prestige:careerFor(state.legacy)?.reborn||null};
}
function lessonFor(state,day){
  if(!state.trained) return {id:'intro',...training};
  if(!state.path||state.lessonDays.includes(day))return null;
  const list=cases[state.path];
  return {id:day+'-'+state.path,...list[(dateIndex(day)+Math.max(0,careerRank(state)-1))%list.length]};
}
export function canRebirth(state){
  if(state.research||!state.trained||!state.path)return null;
  if(state.balance===0&&state.xp>=CAREER_XP[1])return 'recover';
  if(careerRank(state)===4&&state.balance>=REBIRTH_CAPITAL)return 'master';
  return null;
}
export function publicCareer(state,now,marketPoints){
  const track=careerFor(state.path),rank=careerRank(state),day=cityDay(now);
  const set=eventWindow(now);
  const lesson=lessonFor(state,day);
  const played=new Set(state.events.map(item=>item.id));
  return {
    ...state,day,
    ...careerStamp(state),
    nextXp:CAREER_XP[rank]||null,
    canChoose:!track&&state.trained&&state.xp>=CAREER_XP[0]&&state.balance>=CLASS_CAPITAL,
    canRebirth:canRebirth(state),
    perksMastered:perks.every(perk=>state.perks[perk.id]>=3),
    unclaimedXp:Math.floor(Math.max(0,marketPoints-state.marketClaimed)*.5),
    incomeReady:state.path==='income'&&state.incomeDay!==day&&state.events.some(item=>item.day===day),
    lesson:lesson?{id:lesson.id,question:lesson.question,options:lesson.options}:null,
    rounds:set.rounds.map(({id,name,detail,at,day,slot})=>({id,name,detail,at,day,slot,played:played.has(id)})),
    nextRoundAt:set.nextAt,serverTime:now,
  };
}
const error=code=>({error:code});
const success=(state,message)=>({state,message});
export function careerAction(state,body,now,marketPoints=0){
  const day=cityDay(now);
  if(body.type==='lesson'){
    const entry=lessonFor(state,day);
    if(!entry||entry.id!==body.lesson)return error('LESSON_CLOSED');
    if(entry.answer!==body.answer)return error('CHECK_ANSWER');
    const intro=!state.trained;
    return success({...state,trained:true,xp:state.xp+(intro?80:120),fragments:state.fragments+1,
      lessonDays:intro?state.lessonDays:[day,...state.lessonDays].slice(0,14)},entry.explain);
  }
  if(body.type==='choose'){
    if(state.path||!careerFor(body.path)||!publicCareer(state,now,marketPoints).canChoose)return error('CAREER_LOCKED');
    return success({...state,path:body.path},'เริ่มสาย '+careerFor(body.path).label+' แล้ว');
  }
  if(!state.trained)return error('TRAINING_REQUIRED');
  if(body.type==='importXp'){
    const points=Math.max(0,marketPoints-state.marketClaimed),earned=Math.floor(points*.5);
    if(!earned)return error('NO_MARKET_XP');
    return success({...state,marketClaimed:marketPoints,xp:state.xp+earned},'รับ '+earned+' XP จากสมุดแผนหุ้นจริง');
  }
  if(body.type==='event'){
    const round=eventWindow(now).rounds.find(item=>item.id===body.round);
    if(!round||state.events.some(item=>item.id===round.id))return error('EVENT_CLOSED');
    if(!['reserve','balanced','leverage'].includes(body.mode)||(body.mode==='leverage'&&state.path!=='risk'))return error('EVENT_MODE_LOCKED');
    const rate=body.mode==='reserve'?0:round[body.mode];
    const fees=body.mode==='reserve'?0:Math.max(0,35-state.perks.discipline*10);
    const delta=Math.max(-state.balance,Math.round(state.balance*(rate-fees)/10000));
    const event={id:round.id,day:round.day,name:round.name,mode:body.mode,delta};
    return success({...state,balance:Math.min(2_000_000,state.balance+delta),xp:state.xp+35,fragments:state.fragments+1,
      events:[event,...state.events].slice(0,20)},round.detail);
  }
  if(body.type==='income'){
    if(!publicCareer(state,now,marketPoints).incomeReady)return error('INCOME_LOCKED');
    const income=Math.min(1200,Math.round(state.balance*.004));
    if(!income)return error('INCOME_LOCKED');
    return success({...state,incomeDay:day,balance:Math.min(2_000_000,state.balance+income)},'รับดอกผลในเกม '+income+' เครดิต');
  }
  if(body.type==='research'){
    if(!state.path||state.research||state.fragments<1)return error('RESEARCH_LOCKED');
    const quality=['R','R','SR','SSR'][Math.max(0,careerRank(state)-1)];
    return success({...state,fragments:state.fragments-1,research:{path:state.path,quality,readyAt:now+RESEARCH_TIME-state.perks.research*60_000}},
      'เริ่มวิจัยแล้ว กลับมารับรายงานได้เมื่อครบเวลา');
  }
  if(body.type==='collect'){
    if(!state.research||state.research.readyAt>now)return error('RESEARCH_WAITING');
    const examples=cases[state.research.path];
    const example=examples[(dateIndex(day)+state.reports.length)%examples.length];
    const report={...state.research,claimedAt:now,question:example.question,insight:example.explain};
    return success({...state,research:null,xp:state.xp+55,reports:[report,...state.reports].slice(0,12)},'ได้รับบทวิเคราะห์ '+report.quality+' และ 55 XP');
  }
  if(body.type==='rebirth'){
    const honor=body.perk==='honor'&&perks.every(perk=>state.perks[perk.id]>=3);
    const eligible=perks.some(item=>item.id===body.perk)&&state.perks[body.perk]<3;
    if(!canRebirth(state)||(!honor&&!eligible))return error('REBIRTH_LOCKED');
    const permanent=honor?state.perks:{...state.perks,[body.perk]:state.perks[body.perk]+1};
    return success({...initialCareer(),legacy:state.path,rebirths:state.rebirths+1,perks:permanent,
      marketClaimed:marketPoints,reports:state.reports,events:state.events,lessonDays:state.lessonDays,incomeDay:state.incomeDay},
    'เริ่มรอบใหม่ด้วยทุนจำลอง 100,000 เครดิต และได้รับฉายาจุติ');
  }
  return error('INVALID_CAREER_ACTION');
}
