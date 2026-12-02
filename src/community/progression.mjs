// Persisted IDs remain stable. Paths organise choices; rank unlocks do not require a prior job.
export const classPaths = [
  { id:'markets', name:'สำรวจตลาด', description:'หุ้นไทยและ DR', icon:'🧭' },
  { id:'momentum', name:'จับจังหวะ', description:'แนวโน้มและ TFEX', icon:'🏹' },
  { id:'portfolio', name:'วางพอร์ต', description:'ปันผลและความเสี่ยง', icon:'🌿' },
];
export const classRanks = [
  { tier:0, name:'ผู้มาใหม่', minLevel:1, tp:0 },
  { tier:1, name:'นักสำรวจ', minLevel:2, tp:0 },
  { tier:2, name:'ผู้เชี่ยวชาญ', minLevel:4, tp:1 },
  { tier:3, name:'ปรมาจารย์', minLevel:6, tp:3 },
];
const specialities = [
  ['novice',0,'shared','🌱','นักเดินทางฝึกหัด','เริ่มที่ลานน้ำพุและเลือกสายที่สนใจ'],
  ['explorer',1,'markets','🧭','นักสำรวจหุ้นไทย','ติดตามหุ้น SET และ mai'],
  ['dr_ranger',1,'markets','🌐','นักสำรวจ DR','ติดตามหุ้นต่างประเทศผ่าน DR'],
  ['trend_hunter',1,'momentum','🏹','นักล่าแนวโน้ม','อ่านจังหวะราคาหุ้น Stage 2'],
  ['dividend_sage',1,'portfolio','🌿','นักสะสมปันผล','ศึกษากิจการที่จ่ายปันผล'],
  ['quant_alchemist',2,'markets','🧪','นักวิจัยเชิงปริมาณ','เปรียบเทียบผลสแกนและแผนย้อนหลัง'],
  ['tfex_strategist',2,'momentum','📐','นักวางแผน TFEX','วางแผน SET50 และ Gold Futures'],
  ['risk_knight',2,'portfolio','🛡️','ผู้พิทักษ์ความเสี่ยง','วางขนาดสถานะและจุดตัดขาดทุน'],
  ['portfolio_commander',3,'shared','👑','แม่ทัพพอร์ตลงทุน','คลาสปลายทางร่วมของทั้งสามสาย'],
];
export const jobs = specialities.map(([id,tier,path,icon,name,detail]) => {
  const rank = classRanks[tier];
  const condition = rank.tp ? ' หรือแผนถึง TP '+rank.tp+' ครั้ง' : '';
  return {id,tier,path,icon,name,detail,minLevel:rank.minLevel,
    tierLabel:rank.name+' · Lv.'+rank.minLevel, requirement:'เลเวลเมือง '+rank.minLevel+condition};
});

export function isJobUnlocked(id, {level=1,tpHits=0,isVip=false,isGm=false}={}) {
  const job = jobs.find(j => j.id === id);
  if (!job) return false;
  const rank = classRanks[job.tier];
  return job.tier === 0 || isGm || isVip || level >= rank.minLevel || (rank.tp > 0 && tpHits >= rank.tp);
}
export function jobMeta(id) { return jobs.find(job=>job.id===id) || jobs[0]; }
export function jobName(id) { return jobMeta(id).name; }

export function rankHint(rank, viewer={}) {
  const days = viewer.days ?? Math.max(0, (Number(viewer.level || 1)-1)*3);
  const remaining = Math.max(0,(rank.minLevel-1)*3-days);
  if (viewer.isGm || viewer.isVip) return 'พร้อมเลือกตามสิทธิ์ของคุณ';
  if ((viewer.level || 1) >= rank.minLevel || (rank.tp && (viewer.metrics?.tpHits || 0) >= rank.tp)) return 'พร้อมเลือก';
  return 'เช็กอินหรือสแกนอีก '+remaining+' วัน' + (rank.tp ? ' หรือแผนถึง TP อีก '+(rank.tp-(viewer.metrics?.tpHits || 0))+' ครั้ง' : '');
}

export const companionSpecies = [
  { id:'cat', name:'แมวกวักปันผล', collection:'คู่หูเริ่มต้น', detail:'เพื่อนตัวแรกที่เดินข้างคุณ', minLevel:1, vipOnly:false, coinPrice:0, badge:'พร้อมตั้งแต่วันแรก', emoji:'🐱', defaultName:'น้องเหมียวปันผล' },
  { id:'owl', name:'นกฮูกเฝ้ากราฟ', collection:'คู่หูนักสำรวจ', detail:'เพื่อนประจำยามเย็นของลาน', minLevel:3, vipOnly:false, coinPrice:180, badge:'เลเวลเมือง 3 หรือ 180 เหรียญ', emoji:'🦉', defaultName:'น้องฮูกสแกนดึก' },
  { id:'bull', name:'กระทิงทอง', collection:'คู่หูสะสมพิเศษ', detail:'เพื่อนสีทองประจำเมือง', minLevel:1, vipOnly:true, coinPrice:360, badge:'VIP หรือ 360 เหรียญ', emoji:'🐂', defaultName:'น้องกระทิงทะลุแนว' },
].map(p=>({...p,label:p.name,sprite:'/community/pets/pet-'+p.id+'.webp'}));
export const companionById = Object.fromEntries(companionSpecies.map(p=>[p.id,p]));
export const pets = [
  {id:'none',name:'พักคู่หูที่บ้าน',detail:'ออกเดินคนเดียว',minLevel:1,vipOnly:false,coinPrice:0,badge:'เลือกได้เสมอ'},
  ...companionSpecies,
];
export function isPetUnlocked(id,{level=1,isVip=false,gmKind,ownedItems=[]}={}) {
  if (id==='none') return true;
  const pet = companionSpecies.find(p=>p.id===id);
  if (!pet) return false;
  if (gmKind) return gmKind==='super_admin' || pet.coinPrice===0;
  return ownedItems.includes('pet:'+id) || isVip || (!pet.vipOnly && level>=pet.minLevel);
}
export const bondStages = [
  {min:1,name:'เพิ่งรู้จัก'}, {min:3,name:'คุ้นเคย'}, {min:5,name:'ไว้ใจ'}, {min:8,name:'คู่ใจ'},
];
export function stageTitleForLevel(level) { return (bondStages.filter(s=>level>=s.min).at(-1) || bondStages[0]).name; }
export function nextBondStage(level) { return bondStages.find(s=>s.min>level) || null; }
