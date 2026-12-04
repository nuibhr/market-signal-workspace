// Catalog used by the career interface and the simulated career service.
export const careers = [
  {"id":"technical","label":"กราฟ","focus":"ฝึกแยกจังหวะเข้าออกจากสัญญาณรบกวน","icon":"chart","accent":"#e3c66f","titles":["Chartist","Day Trader","Swing Trader","Market Maker"],"reborn":"Lord Trader","skill":"สมุดดูกราฟ · เลือกเงื่อนไขยืนยันก่อนเปิดสถานะจำลอง"},
  {"id":"value","label":"พื้นฐานและคุณค่า","focus":"อ่านกำไร ประเมินมูลค่า และเผื่อความคลาดเคลื่อน","icon":"book","accent":"#b7a5ee","titles":["Analyst","Value Investor","Fund Manager","Oracle"],"reborn":"High VI","skill":"โต๊ะอ่านงบ · ฝึกเทียบมูลค่าและคุณภาพกำไร"},
  {"id":"income","label":"ปันผลและกระแสเงินสด","focus":"อ่านผลตอบแทนเงินสดและความยั่งยืนของการจ่าย","icon":"coins","accent":"#9be0a8","titles":["Saver","Dividend Hunter","Asset Builder","Rentier"],"reborn":"Dividend Steward","skill":"รับดอกผลในเกมวันละครั้ง หลังร่วมรอบตลาดแล้ว"},
  {"id":"risk","label":"เก็งกำไรและอนุพันธ์","focus":"ทดลองอัตราทดและอ่านผลเสียก่อนเลือกเสี่ยง","icon":"bolt","accent":"#f5ad88","titles":["Speculator","Scalper","Arbitrageur","Whale"],"reborn":"Risk Architect","skill":"ห้องทดสอบมาร์จิน · เล่นสถานการณ์อัตราทดจำลองในกิจกรรมตลาด"},
  {"id":"news","label":"ข้อมูลและข่าวสาร","focus":"แยกข่าวยืนยันแล้ว ข่าวลือ และผลกระทบต่อกิจการ","icon":"signal","accent":"#9adfeb","titles":["News Reader","Macro Trader","Event Analyst","Trend Setter"],"reborn":"Market Correspondent","skill":"โต๊ะข่าวสาธารณะ · ฝึกเทียบเวลาเผยแพร่และหลักฐาน"},
  {"id":"business","label":"สร้างธุรกิจและควบรวม","focus":"ประเมินดีล โครงสร้างทุน และสิทธิ์ผู้ถือหุ้น","icon":"building","accent":"#f1d999","titles":["Angel Investor","Venture Capital","Activist Investor","Tycoon"],"reborn":"Legacy Tycoon","skill":"ห้องกองทุน · ตั้งทีมและโหวตดีลบริษัทสมมุติ"}
];
export const careerFor=id=>careers.find(track=>track.id===id);
export const CAREER_XP=[60,220,400,650];
export const START_CAPITAL=100000;
export const CLASS_CAPITAL=80000;
export const REBIRTH_CAPITAL=120000;
export const RESEARCH_TIME=5*60_000;
export const perks=[
  {id:'research',name:'นักวิจัยชั้นสูง',description:'ลดเวลาวิจัยครั้งละ 1 นาที สูงสุด 3 ขั้น'},
  {id:'discipline',name:'วินัยต้นทุน',description:'ลดค่าธรรมเนียมจำลอง 0.10% ต่อขั้น สูงสุด 3 ขั้น'},
];
export const makeSpecialties=[{id:'reserve',name:'สำรองสภาพคล่อง',detail:'คงเงินทุนเดิมและรับบทเรียน'},
  {id:'balanced',name:'พอร์ตสมดุล',detail:'รับผลกระทบจากสินทรัพย์ตามแบบฝึก'},
  {id:'leverage',name:'มาร์จินจำลอง',detail:'เฉพาะสายเก็งกำไร · ขาดทุนได้ถึงทุนทั้งหมด'}];
export const deals=[
  {id:'canal-pantry',name:'โรงถนอมอาหารริมคลอง',cost:2000,description:'รายได้สม่ำเสมอ แต่ต้องปรับเครื่องจักร'},
  {id:'solar-yard',name:'ลานพลังงานชุมชน',cost:3000,description:'โตตามสัญญาโครงการ และใช้เงินลงทุนสูง'},
  {id:'trade-library',name:'หอข้อมูลการค้า',cost:1500,description:'ใช้สินทรัพย์น้อย แต่ต้องรักษาสมาชิกระยะยาว'},
];
