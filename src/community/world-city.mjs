// Foot anchors are percentages of the existing 3200 × 2100 plaza.
export const citySites = {
  gardener: { x: 62, y: 67, label: 'ป้าบัว', asset: 'gardener' },
  nursery: { x: 67, y: 65, label: 'เรือนเพาะเมล็ด', asset: 'greenhouse' },
  bench: { x: 40, y: 70, label: 'ม้านั่งจำปา', asset: 'bench' },
  tree: { x: 36, y: 71, label: 'ต้นจำปา', asset: 'champaca' },
};

// A short loop by the nursery. Both clients derive the same destination from
// time. All stops remain within interaction distance of the conversation anchor.
const gardenRoutine = [
  { until: 26000, dx: 0, dy: 0, day: 'คัดเมล็ด', night: 'จดบันทึก' },
  { until: 50000, dx: 1.4, dy: -.6, day: 'รดน้ำต้นกล้า', night: 'ดูตะเกียง' },
  { until: 72000, dx: -.9, dy: .4, day: 'ชมดอกจำปา', night: 'ฟังเสียงน้ำพุ' },
];

export function gardenerAt(time, night = false) {
  const offset = time % gardenRoutine.at(-1).until;
  const stop = gardenRoutine.find(stop => offset < stop.until);
  return { x: citySites.gardener.x + stop.dx, y: citySites.gardener.y + stop.dy,
    activity: night ? stop.night : stop.day, nextMs: stop.until - offset };
}

export const cityChapters = [
  { stamp: 'canal-letter', site: 'gardener', title: 'พบคนสวนประจำลาน', action: 'รับปากช่วยป้าบัว',
    line: 'ลมเมื่อเช้าพัดซองเมล็ดจำปาของป้าหายไป ถ้าเดินผ่านม้านั่งใต้ต้นจำปา ลองก้มดูตรงรอยสลักรูปใบนะจ๊ะ' },
  { stamp: 'canal-seed', site: 'bench', title: 'ตามรอยที่ม้านั่งจำปา', action: 'เก็บซองเมล็ด',
    line: 'ใต้เบาะมีซองกระดาษผูกด้ายเขียว ตราทองเหลืองเป็นรูปใบเดียวกับที่ป้าบัววาดไว้' },
  { stamp: 'canal-keepsake', site: 'gardener', title: 'นำเมล็ดกลับไปให้ป้าบัว', action: 'คืนเมล็ดให้ป้าบัว',
    line: 'เจอจริงด้วย! ป้าจะเพาะมันไว้ริมลาน เก็บซองที่มีตราใบไม้นี้ไว้ วันไหนกลับมา เราจะได้จำต้นไม้ของเราด้วยกัน' },
];

export function cityProgress(owned = []) {
  const missing = cityChapters.findIndex(({ stamp }) => !owned.includes('badge:' + stamp));
  return missing < 0 ? cityChapters.length : missing;
}

export function cityDialogue(site, progress, night) {
  const chapter = cityChapters[progress];
  if (site === chapter?.site) return chapter.line;
  if (site === 'gardener') return progress === 3
    ? 'เมล็ดที่เราช่วยกันเก็บเริ่มออกรากแล้วจ้ะ เดินมาทักป้าได้เสมอนะ'
    : 'มองหาพนักไม้ที่สลักรูปใบจำปานะจ๊ะ อยู่ทางซ้ายของน้ำพุ';
  if (site === 'bench') return progress === 0
    ? 'รอยสลักรูปใบไม้ตรงขาม้านั่งยังใหม่อยู่ คนสวนที่เรือนเพาะเมล็ดอาจรู้ที่มา'
    : 'มีรอยด้ายสีเขียวติดไม้ตรงมุมเดิม กลิ่นดอกจำปาลอยมาเบา ๆ';
  if (site === 'tree') return night
    ? 'เมื่อโคมไฟติด ดอกจำปาที่ซ่อนใต้ใบจะเห็นชัดขึ้น กลีบหนึ่งตกอยู่ข้างม้านั่ง'
    : 'ลมผ่านยอดจำปาแล้วพัดไปทางม้านั่ง ป้าบัวผูกด้ายไว้ตรงกิ่งที่ออกดอกครั้งแรก';
  return night ? 'แสงจากตะเกียงส่องถาดเพาะเมล็ด สมุดของป้าบัวเปิดค้างอยู่ที่หน้า “เพาะหลังฝน”'
    : 'กระถางดินเรียงตามวันที่หว่าน สมุดคนสวนมีรอยวาดใบจำปาเล็ก ๆ ที่มุมทุกหน้า';
}
