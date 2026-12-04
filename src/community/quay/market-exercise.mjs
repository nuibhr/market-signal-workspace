import {calculatePositionSize} from '../../risk/calculator.mjs';

const bkk=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'});
export const cityDay=now=>bkk.format(now);
export const marketTasks=[
  {id:'momentum',title:'สองหุ้น โมเมนตัมต่างกัน',prompt:'เทียบการเปลี่ยนแปลงจากแท่งรายวัน แล้วอธิบายว่าต้องเห็นอะไรเพิ่มก่อนเข้า'},
  {id:'activity',title:'ตามหาแรงซื้อขาย',prompt:'เทียบวอลุ่มล่าสุดกับค่าเฉลี่ยของแต่ละหุ้น แล้วบอกเหตุผลที่เลือกเฝ้าหนึ่งตัว'},
  {id:'risk',title:'วางแผนก่อนเสี่ยง',prompt:'เทียบหุ้นสองตัวแล้วอธิบายว่าทำไมระยะคัทและงบเสี่ยงของตัวที่เลือกเหมาะกับแผนของคุณ'},
];
export function marketTaskFor(day) {
  const cycle=Math.floor(Date.parse(day+'T00:00:00Z')/86400000);
  return marketTasks[cycle%marketTasks.length]||marketTasks[0];
}
export function validateMarketPlan(input,rows) {
  const [a,b]=Array.isArray(input.pair)&&input.pair.length===2?input.pair:[];
  const names=rows.map(row=>row.symbol);
  if(a===b||!names.includes(a)||!names.includes(b)||![a,b].includes(input.symbol)) return {error:'CHOOSE_TWO'};
  const numbers=['capital','riskPercent','entry','stop','target'];
  if(numbers.some(key=>typeof input[key]!=='number'||!Number.isFinite(input[key])||input[key]<=0||input[key]>1e9)) return {error:'INVALID_PLAN'};
  if(input.riskPercent>5||input.stop>=input.entry||input.target<=input.entry) return {error:'INVALID_LEVELS'};
  const note=typeof input.reason==='string'?input.reason.trim().replace(/\s+/gu,' '):'';
  if(note.length<12||note.length>240) return {error:'EXPLAIN_CHOICE'};
  const size=calculatePositionSize({market:'thai',capital:input.capital,riskPercent:input.riskPercent,
    entryPrice:input.entry,stopLossPrice:input.stop,targetMultiple:(input.target-input.entry)/(input.entry-input.stop)});
  if(!size.isValid||size.units<100) return {error:'INSUFFICIENT_LOT'};
  return {plan:{pair:[a,b],symbol:input.symbol,capital:input.capital,riskPercent:input.riskPercent,entry:input.entry,
    stop:input.stop,target:input.target,reason:note,units:size.units,riskAmount:size.riskAmount,expectedLoss:size.expectedLoss,rr:size.riskRewardRatio}};
}
export function marketMilestone(points=0){
  if(points>=1500)return {title:'ปราชญ์กระดานทุน',form:2,next:0};
  if(points>=500)return {title:'นักวางแผนประจำตลาด',form:1,next:1500};
  return {title:points?'คนอ่านกระดาน':'นักสำรวจฝึกหัด',form:0,next:500};
}
