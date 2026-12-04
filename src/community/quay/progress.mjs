export const fieldRanks = [
  {id:'rookie',name:'นักลงทุนฝึกหัด',minimum:0},
  {id:'scout',name:'นักสำรวจตลาด',minimum:1},
  {id:'harbormaster',name:'นักวางกลยุทธ์',minimum:3},
];
export function fieldRank(completed) {
  return fieldRanks.findLast(rank=>completed>=rank.minimum) || fieldRanks[0];
}

export const boxPool = [
  {kind:'lens',percent:55,label:'ทั่วไป'},
  {kind:'compass',percent:30,label:'หายาก'},
  {kind:'rosette',percent:15,label:'พิเศษ'},
];

export const marketLessons = [
  {id:'morning',name:'รอบเช้า',index:'SET'},
  {id:'afternoon',name:'รอบบ่าย',index:'SET50'},
];

export const upgradeable = kind=>kind==='compass'||kind==='rosette';
