'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import styles from './nugaom-pro-chart.module.css';

const EMPTY_ARR = Object.freeze([]);
let customOverlaysRegistered = false;

/* ─── Full-Option Catalog: All 27 Native KLineChart Indicators ─── */
const MAIN_INDICATORS = [
  { id: 'EMA', name: 'EMA (20 / 50 / 200)', badge: 'เทรนด์หลัก', desc: 'เส้นค่าเฉลี่ยเอกซ์โปเนนเชียล จับเทรนด์และจุดเด้งไว', calcParams: [20, 50, 200] },
  { id: 'MA', name: 'MA (5 / 10 / 30 / 60)', badge: 'ค่าเฉลี่ย', desc: 'เส้นค่าเฉลี่ยเคลื่อนที่มาตรฐาน ดูแนวโน้มระยะสั้น–กลาง', calcParams: [5, 10, 30, 60] },
  { id: 'BOLL', name: 'Bollinger Bands (20, 2)', badge: 'กรอบผันผวน', desc: 'กรอบบน–ล่างวัดความผันผวน จับจังหวะบีบตัวเบรกเอาต์', calcParams: [20, 2] },
  { id: 'AVP', name: 'VWAP / Average Price', badge: 'ต้นทุนเฉลี่ย', desc: 'ราคาเฉลี่ยถ่วงน้ำหนักวอลุ่ม ดูต้นทุนรายใหญ่ในรอบ', calcParams: [] },
  { id: 'SAR', name: 'Parabolic SAR', badge: 'จุดกลับตัว', desc: 'จุดไข่ปลาบอกจุดเปลี่ยนเทรนด์และเลื่อน Trailing Stop', calcParams: [2, 2, 20] },
  { id: 'SMA', name: 'SMA (Smoothed MA)', badge: 'เรียบเนียน', desc: 'เส้นค่าเฉลี่ยปรับเรียบ ลดสัญญาณรบกวนในตลาดแกว่ง', calcParams: [12, 2] },
  { id: 'BBI', name: 'BBI (Bull & Bear Index)', badge: 'กระทิง–หมี', desc: 'เส้นรวม 4 ระยะ (3/6/12/24) แยกโซนขาขึ้นกับขาลง', calcParams: [3, 6, 12, 24] },
];

const SUB_INDICATORS = [
  { id: 'VOL', name: 'Volume (VOL)', group: 'ปริมาณซื้อขาย', badge: 'วอลุ่ม', desc: 'ปริมาณการซื้อขายรายแท่ง พร้อมเส้นเฉลี่ยเช็กแรงเข้า', height: 84 },
  { id: 'RSI', name: 'RSI (6 / 12 / 24)', group: 'โมเมนตัมยอดนิยม', badge: 'OB/OS', desc: 'ดัชนีวัดแรงซื้อขายมากเกินไป (>70 แรงซื้อสูง / <30 ขายมากเกิน)', height: 96 },
  { id: 'MACD', name: 'MACD (12, 26, 9)', group: 'โมเมนตัมยอดนิยม', badge: 'รอบคลื่น', desc: 'จับจุดตัดเปลี่ยนรอบแนวโน้มและ Divergence', height: 98 },
  { id: 'KDJ', name: 'KDJ Stochastic', group: 'โมเมนตัมยอดนิยม', badge: 'เข้าออกไว', desc: 'สโตแคสติกไวต่อจุดกลับตัวระยะสั้น ใช้จังหวะย่อรับ', height: 96 },
  { id: 'DMI', name: 'DMI / ADX', group: 'โมเมนตัมยอดนิยม', badge: 'ความแรงเทรนด์', desc: 'วัดความแข็งแรงของเทรนด์ (ADX > 25 = เทรนด์ชัด)', height: 96 },
  { id: 'OBV', name: 'OBV (On-Balance Volume)', group: 'ปริมาณซื้อขาย', badge: 'กระแสเงิน', desc: 'สะสมวอลุ่มตามทิศทางราคา จับการเก็บของก่อนราคาวิ่ง', height: 90 },
  { id: 'CCI', name: 'CCI (Commodity Channel)', group: 'โมเมนตัมยอดนิยม', badge: 'เบรกกรอบ', desc: 'วัดความเบี่ยงเบนจากค่าเฉลี่ย จับจังหวะทะลุรอบใหม่', height: 92 },
  { id: 'WR', name: 'Williams %R (WR)', group: 'โมเมนตัมยอดนิยม', badge: 'กลับตัว', desc: 'วัดโซนซื้อมากเกิน (-20) และขายมากเกิน (-80)', height: 90 },
  { id: 'AO', name: 'Awesome Oscillator (AO)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'แรงเหวี่ยง', desc: 'ฮิสโตแกรมวัดแรงส่งตลาดและจังหวะ Saucer / Twin Peaks', height: 90 },
  { id: 'BIAS', name: 'BIAS (ระยะห่างค่าเฉลี่ย)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'ยืดตัว', desc: 'ดูว่าราคาห่างจากเส้นเฉลี่ยเกินไปหรือยัง เพื่อระวังการย่อ', height: 88 },
  { id: 'ROC', name: 'ROC (Rate of Change)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'อัตราเร่ง', desc: 'อัตราการเปลี่ยนแปลงราคาเทียบย้อนหลัง จับสปีดการวิ่ง', height: 88 },
  { id: 'MTM', name: 'MTM (Momentum)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'แรงส่ง', desc: 'วัดแรงส่งราคาและจุดตัดเส้นศูนย์ยืนยันเทรนด์', height: 88 },
  { id: 'TRIX', name: 'TRIX (Triple EMA)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'กรองสัญญาณ', desc: 'กรองความผันผวนระยะสั้น เน้นจับเทรนด์ใหญ่ที่ชัดจริง', height: 88 },
  { id: 'DMA', name: 'DMA (Diff Moving Avg)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'ส่วนต่าง MA', desc: 'ส่วนต่างค่าเฉลี่ยระยะสั้น–ยาว ดูรอบการกลับตัว', height: 88 },
  { id: 'PSY', name: 'PSY (Psychological Line)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'จิตวิทยา', desc: 'สัดส่วนวันที่ปิดบวก วัดความคึกคักหรือกลัวของตลาด', height: 88 },
  { id: 'VR', name: 'VR (Volatility Volume)', group: 'ปริมาณซื้อขาย', badge: 'แรงวอลุ่ม', desc: 'เปรียบเทียบวอลุ่มวันขึ้นกับวันลง ดูแรงซื้อสะสม', height: 88 },
  { id: 'BRAR', name: 'BRAR Sentiment', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'อารมณ์ตลาด', desc: 'วัดความนิยมและแรงสู้ราคาของผู้ซื้อกับผู้ขาย', height: 88 },
  { id: 'CR', name: 'CR (Energy Index)', group: 'อินดิเคเตอร์ขั้นสูง', badge: 'พลังงานราคา', desc: 'วัดพลังงานการเคลื่อนไหวเทียบราคากลางย้อนหลัง', height: 88 },
  { id: 'EMV', name: 'EMV (Ease of Movement)', group: 'ปริมาณซื้อขาย', badge: 'ความลื่นไหล', desc: 'ราคาขึ้นง่ายหรือยากเมื่อเทียบปริมาณซื้อขาย', height: 88 },
  { id: 'PVT', name: 'PVT (Price Volume Trend)', group: 'ปริมาณซื้อขาย', badge: 'เทรนด์วอลุ่ม', desc: 'สะสมวอลุ่มถ่วงน้ำหนักตาม % การเปลี่ยนของราคา', height: 88 },
];

const CHART_STYLES = [
  { id: 'candle_solid', label: 'แท่งเทียน', short: 'แท่งทึบ', icon: 'candles', desc: 'แท่งเทียนญี่ปุ่นสีทึบ (มาตรฐานอ่านง่ายสุด)' },
  { id: 'candle_stroke', label: 'Hollow', short: 'โปร่ง', icon: 'hollow', desc: 'แท่งเทียนโปร่งทุกแท่ง เห็นเส้นอินดิเคเตอร์ชัดเจน' },
  { id: 'candle_up_stroke', label: 'ขึ้นโปร่ง', short: 'ขึ้นโปร่ง', icon: 'upHollow', desc: 'แท่งเขียวโปร่ง / แท่งแดงทึบ สไตล์สถาบัน' },
  { id: 'ohlc', label: 'OHLC', short: 'OHLC', icon: 'ohlc', desc: 'แท่งบาร์เปิด–สูง–ต่ำ–ปิดแบบคลาสสิก' },
  { id: 'area', label: 'Area', short: 'พื้นที่', icon: 'area', desc: 'กราฟเส้นพร้อมเฉดสีพื้นที่ ดูภาพรวมแนวโน้มลื่นตา' },
];

/* ─── Redesigned Drawing Toolbar with Rich Thai/EN Meaning & How-To Tooltips ─── */
const DRAW_TOOL_GROUPS = [
  {
    id: 'select',
    tools: [
      {
        id: 'cursor',
        name: 'เคอร์เซอร์เลือก',
        en: 'CURSOR',
        meaning: 'โหมดปกติสำหรับเลื่อนดูกราฟ ซูม และคลิกลากจุดเส้นที่วาดไว้เพื่อปรับตำแหน่ง',
        usage: 'คลิกลากจุดเพื่อขยับเส้น · คลิกขวาที่เส้นเพื่อลบ',
        icon: 'cursor',
        accent: '#38bdf8',
      },
    ],
  },
  {
    id: 'lines',
    tools: [
      {
        id: 'segment',
        name: 'เส้นเทรนด์ไลน์',
        en: 'TRENDLINE',
        meaning: 'ลากเส้นเชื่อมจุดต่ำสุด (ขาขึ้น) หรือจุดสูงสุด (ขาลง) เพื่อหาแนวโน้มและจุดเบรก',
        usage: 'คลิกจุดเริ่ม → คลิกจุดปลาย (2 จุด)',
        icon: 'trend',
        accent: '#38bdf8',
      },
      {
        id: 'rayLine',
        name: 'เส้น Ray พุ่งต่อแนวโน้ม',
        en: 'RAY LINE',
        meaning: 'ลากเส้นทะลุไปด้านขวาแบบไม่สิ้นสุด ใช้คาดการณ์แนวรับ–แนวต้านเฉียงในอนาคต',
        usage: 'คลิกจุดตั้งต้น → คลิกจุดกำหนดทิศทาง (2 จุด)',
        icon: 'ray',
        accent: '#60a5fa',
      },
      {
        id: 'horizontalStraightLine',
        name: 'เส้นแนวรับ / แนวต้าน',
        en: 'H-LEVEL',
        meaning: 'ตีเส้นแนวนอนพาดทั้งกราฟเพื่อมาร์กระดับราคาสำคัญ แนวรับ แนวต้าน หรือจุดเบรก',
        usage: 'คลิก 1 ครั้งตรงระดับราคา (ลากขึ้น–ลงได้)',
        icon: 'hline',
        accent: '#10b981',
      },
      {
        id: 'verticalStraightLine',
        name: 'เส้นแบ่งเวลาแนวตั้ง',
        en: 'V-TIME',
        meaning: 'ตีเส้นแนวตั้งมาร์กวันประกาศงบ วันเปิดตลาด หรือจุดเริ่มต้นรอบราคา',
        usage: 'คลิก 1 ครั้งตรงแท่งเวลาที่ต้องการ',
        icon: 'vline',
        accent: '#a78bfa',
      },
      {
        id: 'parallelStraightLine',
        name: 'กรอบคู่ขนาน',
        en: 'CHANNEL',
        meaning: 'สร้างรางราคาคู่ขนาน (Price Channel) ดูกรอบบน–กรอบล่างของเทรนด์',
        usage: 'คลิก 2 จุดสร้างแกน → คลิกจุดที่ 3 ขยายความกว้าง',
        icon: 'channel',
        accent: '#22d3ee',
      },
    ],
  },
  {
    id: 'fib',
    tools: [
      {
        id: 'nugaomFib',
        name: 'ฟีโบนัชชี ย่อตัว',
        en: 'FIB RETRACE',
        meaning: 'วัดสัดส่วนการพักตัว 23.6% · 38.2% · 50% · 61.8% · 78.6% พร้อมแถบสีหาจุดรับสวยๆ',
        usage: 'คลิกจุด Swing Low → คลิกจุด Swing High (2 จุด)',
        icon: 'fib',
        accent: '#f59e0b',
      },
      {
        id: 'nugaomFibExt',
        name: 'ฟีโบนัชชี เป้าหมาย',
        en: 'FIB EXTEND',
        meaning: 'คำนวณเป้าวิ่งต่อ 1.0 · 1.272 · 1.618 · 2.0 · 2.618 จากคลื่น A→B→C เพื่อตั้ง Take Profit',
        usage: 'คลิก A (จุดเริ่ม) → B (ยอดคลื่น) → C (จุดย่อตัว)',
        icon: 'fibExt',
        accent: '#fbbf24',
      },
    ],
  },
  {
    id: 'shapes',
    tools: [
      {
        id: 'nugaomRectZone',
        name: 'กล่องโซน Supply / Demand',
        en: 'ZONE BOX',
        meaning: 'วาดกรอบสี่เหลี่ยมไฮไลต์โซนสะสมแรงซื้อ (Demand) หรือโซนแรงขาย (Supply)',
        usage: 'คลิกมุมแรก → คลิกมุมตรงข้าม (2 จุด)',
        icon: 'rectZone',
        accent: '#34d399',
      },
      {
        id: 'nugaomCircleMark',
        name: 'วงกลมเน้นจุดสำคัญ',
        en: 'SPOTLIGHT',
        meaning: 'วงกลมล้อมแท่งเทียนกลับตัว จุดตัด EMA หรือจุดเบรกเอาต์เพื่อจดจำ/แคปแชร์',
        usage: 'คลิกจุดศูนย์กลาง → ลากขยายรัศมี (2 จุด)',
        icon: 'circleMark',
        accent: '#c084fc',
      },
      {
        id: 'simpleAnnotation',
        name: 'ปักหมุดโน้ตข้อความ',
        en: 'PIN NOTE',
        meaning: 'ติดป้ายโน้ตสั้นๆ ลงบนแท่งเทียน เช่น "เบรกวอลุ่ม" หรือ "งบออก"',
        usage: 'พิมพ์ข้อความด้านบน → คลิก 1 ครั้งลงบนแท่งเทียน',
        icon: 'notePin',
        accent: '#fb923c',
      },
    ],
  },
  {
    id: 'risk',
    tools: [
      {
        id: 'nugaomLongRR',
        name: 'วางแผน Long 2R (ขาขึ้น)',
        en: 'LONG 2R',
        meaning: 'คำนวณกล่องกำไร/ขาดทุนฝั่งซื้อ (Long) โดยตั้งเป้า TP ที่ 2 เท่าของความเสี่ยง (2R) อัตโนมัติ',
        usage: 'คลิกจุดเข้า (Entry) → คลิกจุดตัดขาดทุน (SL)',
        icon: 'long',
        accent: '#10b981',
      },
      {
        id: 'nugaomShortRR',
        name: 'วางแผน Short 2R (ขาลง)',
        en: 'SHORT 2R',
        meaning: 'คำนวณกล่องกำไร/ขาดทุนฝั่งขาย (Short) พร้อมเป้า TP 2R และ % ความเสี่ยงอัตโนมัติ',
        usage: 'คลิกจุดเข้า (Entry) → คลิกจุดตัดขาดทุน (SL)',
        icon: 'short',
        accent: '#f43f5e',
      },
      {
        id: 'nugaomMeasure',
        name: 'ไม้บรรทัดวัดระยะ',
        en: 'MEASURE',
        meaning: 'วัดระยะห่างราคา เปอร์เซ็นต์ขึ้น–ลง (%) และจำนวนแท่งเทียนระหว่าง 2 จุดทันที',
        usage: 'คลิกจุดเริ่ม → คลิกจุดปลาย (2 จุด)',
        icon: 'measure',
        accent: '#38bdf8',
      },
    ],
  },
];

const ALL_DRAW_TOOLS = DRAW_TOOL_GROUPS.flatMap((g) => g.tools);

/* ─── Redesigned Multi-Tone Geometric SVG Icons ─── */
function Icon({ name, size = 16 }) {
  const base = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };

  switch (name) {
    case 'cursor':
      return (
        <svg {...base}>
          <path d="M5 4l6.2 15.5 2.4-5.2 5.4-2.2L5 4z" fill="rgba(56,189,248,0.18)" stroke="currentColor" />
          <path d="M14.5 14.5l4.2 4.2" stroke="#38bdf8" strokeWidth="2" />
        </svg>
      );
    case 'trend':
      return (
        <svg {...base}>
          <path d="M6.4 17.6 17.6 6.4" stroke="#38bdf8" strokeWidth="2" />
          <circle cx="5" cy="19" r="2.3" fill="#090d16" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="19" cy="5" r="2.3" fill="#38bdf8" stroke="#38bdf8" strokeWidth="1.6" />
        </svg>
      );
    case 'ray':
      return (
        <svg {...base}>
          <path d="M6.2 17.8 20 4" stroke="#60a5fa" strokeWidth="2" />
          <path d="M14.5 4H20v5.5" stroke="#60a5fa" strokeWidth="2" />
          <circle cx="5" cy="19" r="2.2" fill="#090d16" stroke="currentColor" />
        </svg>
      );
    case 'hline':
      return (
        <svg {...base}>
          <path d="M2.5 12h13" stroke="#10b981" strokeWidth="2" />
          <circle cx="8.5" cy="12" r="2.2" fill="#10b981" stroke="#090d16" strokeWidth="1.2" />
          <rect x="15.5" y="8.5" width="6.5" height="7" rx="2" fill="rgba(16,185,129,0.22)" stroke="#10b981" strokeWidth="1.5" />
        </svg>
      );
    case 'vline':
      return (
        <svg {...base}>
          <path d="M12 3v13" stroke="#a78bfa" strokeWidth="2" strokeDasharray="3 2.5" />
          <circle cx="12" cy="9.5" r="2.2" fill="#a78bfa" stroke="#090d16" strokeWidth="1.2" />
          <rect x="8.5" y="16" width="7" height="5.5" rx="1.6" fill="rgba(167,139,250,0.24)" stroke="#a78bfa" strokeWidth="1.4" />
        </svg>
      );
    case 'channel':
      return (
        <svg {...base}>
          <path d="M3.5 14.5 16.5 4.5 20.5 9.5 7.5 19.5Z" fill="rgba(34,211,238,0.16)" stroke="none" />
          <path d="M3.5 14.5 16.5 4.5" stroke="#22d3ee" strokeWidth="1.9" />
          <path d="M7.5 19.5 20.5 9.5" stroke="#22d3ee" strokeWidth="1.9" />
          <path d="M5.5 17 18.5 7" stroke="currentColor" strokeDasharray="2.5 2.5" strokeWidth="1.2" opacity="0.7" />
        </svg>
      );
    case 'fib':
      return (
        <svg {...base}>
          <path d="M3 4.5h18" stroke="#f43f5e" strokeWidth="1.7" />
          <path d="M3 9.5h18" stroke="#f59e0b" strokeWidth="1.8" />
          <path d="M3 14.5h18" stroke="#10b981" strokeWidth="2" />
          <path d="M3 19.5h18" stroke="#22d3ee" strokeWidth="1.7" />
          <path d="M5.5 19.5 18.5 4.5" stroke="#fbbf24" strokeDasharray="2.2 2" strokeWidth="1.4" />
          <circle cx="5.5" cy="19.5" r="1.7" fill="#fbbf24" stroke="none" />
          <circle cx="18.5" cy="4.5" r="1.7" fill="#fbbf24" stroke="none" />
        </svg>
      );
    case 'fibExt':
      return (
        <svg {...base}>
          <path d="M4 19 10 9l4 5 6-10" stroke="#fbbf24" strokeWidth="2" />
          <path d="M12 4h9" stroke="#22d3ee" strokeWidth="1.6" />
          <path d="M14 8.5h7" stroke="#10b981" strokeWidth="1.5" strokeDasharray="2 1.8" />
          <circle cx="4" cy="19" r="1.7" fill="#fbbf24" stroke="none" />
          <circle cx="10" cy="9" r="1.7" fill="#fbbf24" stroke="none" />
          <circle cx="14" cy="14" r="1.7" fill="#fbbf24" stroke="none" />
        </svg>
      );
    case 'rectZone':
      return (
        <svg {...base}>
          <rect x="4" y="6" width="16" height="12" rx="2.5" fill="rgba(52,211,153,0.18)" stroke="#34d399" strokeWidth="1.8" />
          <circle cx="4" cy="6" r="1.8" fill="#34d399" stroke="none" />
          <circle cx="20" cy="18" r="1.8" fill="#34d399" stroke="none" />
        </svg>
      );
    case 'circleMark':
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="7.5" fill="rgba(192,132,252,0.14)" stroke="#c084fc" strokeWidth="1.8" strokeDasharray="3.5 2" />
          <circle cx="12" cy="12" r="2.1" fill="#c084fc" stroke="none" />
        </svg>
      );
    case 'notePin':
      return (
        <svg {...base}>
          <path d="M5 5.5A2.5 2.5 0 0 1 7.5 3h9A2.5 2.5 0 0 1 19 5.5v6A2.5 2.5 0 0 1 16.5 14H11l-4 4v-4H7.5A2.5 2.5 0 0 1 5 11.5v-6z" fill="rgba(251,146,60,0.2)" stroke="#fb923c" strokeWidth="1.75" />
          <path d="M8.5 7.5h7M8.5 10.5h4.5" stroke="#fdba74" strokeWidth="1.6" />
        </svg>
      );
    case 'long':
      return (
        <svg {...base}>
          <rect x="4" y="3.5" width="16" height="9" rx="1.8" fill="rgba(16,185,129,0.28)" stroke="#10b981" strokeWidth="1.6" />
          <rect x="4" y="12.5" width="16" height="7.5" rx="1.8" fill="rgba(244,63,94,0.24)" stroke="#f43f5e" strokeWidth="1.6" />
          <path d="M3.5 12.5h17" stroke="#38bdf8" strokeWidth="2" />
          <path d="M12 6v4M10 8l2-2 2 2" stroke="#6ee7b7" strokeWidth="1.5" />
        </svg>
      );
    case 'short':
      return (
        <svg {...base}>
          <rect x="4" y="3.5" width="16" height="7.5" rx="1.8" fill="rgba(244,63,94,0.24)" stroke="#f43f5e" strokeWidth="1.6" />
          <rect x="4" y="11" width="16" height="9" rx="1.8" fill="rgba(16,185,129,0.28)" stroke="#10b981" strokeWidth="1.6" />
          <path d="M3.5 11h17" stroke="#38bdf8" strokeWidth="2" />
          <path d="M12 13.5v4M10 15.5l2 2 2-2" stroke="#6ee7b7" strokeWidth="1.5" />
        </svg>
      );
    case 'measure':
      return (
        <svg {...base}>
          <path d="M16.5 3.5 20.5 7.5 7.5 20.5 3.5 16.5Z" fill="rgba(56,189,248,0.18)" stroke="#38bdf8" strokeWidth="1.75" />
          <path d="m13.5 6.5 2 2M10.5 9.5 13 12M7.5 12.5l2 2" stroke="#7dd3fc" strokeWidth="1.6" />
        </svg>
      );
    case 'magnet':
      return (
        <svg {...base}>
          <path d="M6 4v7a6 6 0 0 0 12 0V4" stroke="currentColor" strokeWidth="2" />
          <path d="M5 4h3.5v4H5zM15.5 4H19v4h-3.5z" fill="rgba(251,191,36,0.35)" stroke="#fbbf24" strokeWidth="1.5" />
        </svg>
      );
    case 'trash':
      return (
        <svg {...base}>
          <path d="M3.5 6.5h17" />
          <path d="M8.5 6.5V4.5a1 1 0 0 1 1-1h5a1 1 0 0 1 1 1v2" />
          <path d="M6 6.5l1 13.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5l1-13.5" />
          <path d="M10 11v6M14 11v6" strokeWidth="1.5" opacity="0.7" />
        </svg>
      );
    case 'candles':
      return (
        <svg {...base}>
          <path d="M8 3.5v3.5M8 15.5V20.5" stroke="#10b981" />
          <rect x="6" y="7" width="4" height="8.5" rx="0.9" fill="#10b981" stroke="#10b981" />
          <path d="M16 4v4M16 15v5.5" stroke="#f43f5e" />
          <rect x="14" y="8" width="4" height="7" rx="0.9" fill="#f43f5e" stroke="#f43f5e" />
        </svg>
      );
    case 'hollow':
      return (
        <svg {...base}>
          <path d="M8 4v3M8 15v5" />
          <rect x="6" y="7" width="4" height="8" rx="0.8" />
          <path d="M16 4v4M16 14v5" />
          <rect x="14" y="8" width="4" height="6" rx="0.8" />
        </svg>
      );
    case 'upHollow':
      return (
        <svg {...base}>
          <path d="M8 4v3M8 15v5" stroke="#10b981" />
          <rect x="6" y="7" width="4" height="8" rx="0.8" stroke="#10b981" />
          <path d="M16 4v4M16 14v5" stroke="#f43f5e" />
          <rect x="14" y="8" width="4" height="6" rx="0.8" fill="#f43f5e" stroke="#f43f5e" />
        </svg>
      );
    case 'ohlc':
      return (
        <svg {...base}>
          <path d="M8 4v16M5 9h3M8 15h3M16 4v16M13 13h3M16 8h3" />
        </svg>
      );
    case 'area':
      return (
        <svg {...base}>
          <path d="M3 18 9 11l4 4 8-9v12H3z" fill="rgba(56,189,248,0.2)" stroke="none" />
          <path d="M3 18 9 11l4 4 8-9" stroke="#38bdf8" strokeWidth="2" />
        </svg>
      );
    case 'fx':
      return (
        <svg {...base}>
          <path d="M6 18V9a4 4 0 0 1 4-4h2" />
          <path d="M4 11h6" />
          <path d="m14 11 6 7M20 11l-6 7" />
        </svg>
      );
    case 'grid':
      return (
        <svg {...base}>
          <rect x="3" y="3" width="18" height="18" rx="2" />
          <path d="M3 9h18M3 15h18M9 3v18M15 3v18" strokeWidth="1.4" />
        </svg>
      );
    case 'autofit':
      return (
        <svg {...base}>
          <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
          <circle cx="12" cy="12" r="2" />
        </svg>
      );
    case 'zoomIn':
      return (
        <svg {...base}>
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3M11 8v6M8 11h6" />
        </svg>
      );
    case 'zoomOut':
      return (
        <svg {...base}>
          <circle cx="11" cy="11" r="7" />
          <path d="m21 21-4.3-4.3M8 11h6" />
        </svg>
      );
    case 'camera':
      return (
        <svg {...base}>
          <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
          <circle cx="12" cy="14" r="3.5" />
        </svg>
      );
    case 'expand':
      return (
        <svg {...base}>
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
        </svg>
      );
    case 'shrink':
      return (
        <svg {...base}>
          <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7" />
        </svg>
      );
    case 'plan':
      return (
        <svg {...base}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 2v2M12 20v2M2 12h2M20 12h2" />
        </svg>
      );
    default:
      return null;
  }
}

/* ─── Register All Custom Nugaom Overlays Once ─── */
function registerNugaomOverlays(registerOverlay) {
  if (customOverlaysRegistered) return;
  customOverlaysRegistered = true;

  // 1. Color-Banded Draggable Fibonacci Retracement (2 points)
  const FIB_DEF = [
    { r: 0, color: '#94a3b8', fill: 'rgba(148, 163, 184, 0.06)' },
    { r: 0.236, color: '#f43f5e', fill: 'rgba(244, 63, 94, 0.07)' },
    { r: 0.382, color: '#f59e0b', fill: 'rgba(245, 158, 11, 0.08)' },
    { r: 0.5, color: '#10b981', fill: 'rgba(16, 185, 129, 0.09)' },
    { r: 0.618, color: '#22d3ee', fill: 'rgba(34, 211, 238, 0.12)' },
    { r: 0.786, color: '#818cf8', fill: 'rgba(129, 140, 248, 0.08)' },
    { r: 1, color: '#94a3b8', fill: null },
  ];

  registerOverlay({
    name: 'nugaomFib',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 2 || !Number.isFinite(points[0]?.value) || !Number.isFinite(points[1]?.value)) return [];
      const pPrec = precision?.price ?? 2;
      const startX = Math.min(coordinates[0].x, coordinates[1].x);
      const endX = Math.max(Math.max(coordinates[0].x, coordinates[1].x), Math.min(bounding.width, startX + 200));
      const yDiff = coordinates[0].y - coordinates[1].y;
      const valDiff = points[0].value - points[1].value;
      const figures = [
        {
          type: 'line',
          attrs: { coordinates: [coordinates[0], coordinates[1]] },
          styles: { style: 'dashed', dashedValue: [4, 4], color: 'rgba(251, 191, 36, 0.55)', size: 1 },
        },
      ];

      const levels = FIB_DEF.map((def) => ({
        ...def,
        y: coordinates[1].y + yDiff * def.r,
        val: points[1].value + valDiff * def.r,
      }));

      for (let i = 0; i < levels.length - 1; i++) {
        const a = levels[i];
        const b = levels[i + 1];
        if (!a.fill) continue;
        figures.push({
          type: 'rect',
          ignoreEvent: true,
          attrs: { x: startX, y: Math.min(a.y, b.y), width: Math.max(24, endX - startX), height: Math.abs(b.y - a.y) },
          styles: { style: 'fill', color: a.fill },
        });
      }

      for (const lvl of levels) {
        figures.push({
          type: 'line',
          attrs: { coordinates: [{ x: startX, y: lvl.y }, { x: endX, y: lvl.y }] },
          styles: {
            color: lvl.color,
            size: lvl.r === 0.618 || lvl.r === 0.5 ? 1.6 : 1.1,
            style: lvl.r === 0 || lvl.r === 1 ? 'solid' : 'dashed',
            dashedValue: [4, 3],
          },
        });
        figures.push({
          type: 'text',
          ignoreEvent: true,
          attrs: {
            x: startX + 6,
            y: lvl.y - 3,
            text: `${lvl.r.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')} (${lvl.val.toFixed(pPrec)})`,
            baseline: 'bottom',
          },
          styles: { color: lvl.color, size: 10.5, weight: 'bold', backgroundColor: 'transparent', paddingLeft: 0, paddingRight: 0 },
        });
      }
      return figures;
    },
  });

  // 2. Trend-Based Fibonacci Extension (3 points: A -> B -> C)
  const FIB_EXT_DEF = [
    { r: 0, color: '#94a3b8' },
    { r: 0.618, color: '#38bdf8' },
    { r: 1, color: '#10b981' },
    { r: 1.272, color: '#f59e0b' },
    { r: 1.618, color: '#fbbf24' },
    { r: 2, color: '#fb7185' },
    { r: 2.618, color: '#c084fc' },
  ];

  registerOverlay({
    name: 'nugaomFibExt',
    totalStep: 4,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 2) return [];
      const figures = [
        {
          type: 'line',
          attrs: { coordinates: [coordinates[0], coordinates[1]] },
          styles: { style: 'dashed', dashedValue: [4, 3], color: 'rgba(251, 191, 36, 0.72)', size: 1.2 },
        },
      ];
      if (coordinates.length < 3 || !Number.isFinite(points[0]?.value) || !Number.isFinite(points[1]?.value) || !Number.isFinite(points[2]?.value)) {
        return figures;
      }
      figures.push({
        type: 'line',
        attrs: { coordinates: [coordinates[1], coordinates[2]] },
        styles: { style: 'dashed', dashedValue: [4, 3], color: 'rgba(56, 189, 248, 0.72)', size: 1.2 },
      });
      const pPrec = precision?.price ?? 2;
      const yWave = coordinates[1].y - coordinates[0].y;
      const valWave = points[1].value - points[0].value;
      const startX = coordinates[2].x;
      const endX = Math.min(bounding.width - 8, Math.max(startX + 200, bounding.width * 0.85));

      for (const def of FIB_EXT_DEF) {
        const y = coordinates[2].y + yWave * def.r;
        const val = points[2].value + valWave * def.r;
        figures.push({
          type: 'line',
          attrs: { coordinates: [{ x: startX, y }, { x: endX, y }] },
          styles: {
            color: def.color,
            size: def.r === 1.618 || def.r === 1 ? 1.6 : 1.1,
            style: def.r === 0 || def.r === 1 || def.r === 1.618 ? 'solid' : 'dashed',
            dashedValue: [4, 3],
          },
        });
        figures.push({
          type: 'text',
          ignoreEvent: true,
          attrs: { x: startX + 6, y: y - 3, text: `Ext ${def.r} (${val.toFixed(pPrec)})`, baseline: 'bottom' },
          styles: { color: def.color, size: 10.5, weight: 'bold', backgroundColor: 'transparent', paddingLeft: 0, paddingRight: 0 },
        });
      }
      return figures;
    },
  });

  // 3. Draggable Supply / Demand Rectangle Zone (2 points)
  registerOverlay({
    name: 'nugaomRectZone',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 2) return [];
      const pPrec = precision?.price ?? 2;
      const left = Math.min(coordinates[0].x, coordinates[1].x);
      const top = Math.min(coordinates[0].y, coordinates[1].y);
      const width = Math.max(8, Math.abs(coordinates[1].x - coordinates[0].x));
      const height = Math.max(6, Math.abs(coordinates[1].y - coordinates[0].y));
      const hi = Math.max(points[0]?.value ?? 0, points[1]?.value ?? 0);
      const lo = Math.min(points[0]?.value ?? 0, points[1]?.value ?? 0);
      return [
        {
          type: 'rect',
          attrs: { x: left, y: top, width, height },
          styles: { style: 'stroke_fill', color: 'rgba(16, 185, 129, 0.16)', borderColor: 'rgba(52, 211, 153, 0.78)', borderSize: 1.4 },
        },
        {
          type: 'text',
          ignoreEvent: true,
          attrs: { x: left + 6, y: top + 5, text: `ZONE ${lo.toFixed(pPrec)} – ${hi.toFixed(pPrec)}`, baseline: 'top' },
          styles: { color: '#a7f3d0', backgroundColor: 'rgba(6, 78, 59, 0.85)', borderRadius: 4, paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2, size: 10, weight: 'bold' },
        },
      ];
    },
  });

  // 4. Draggable Highlight Circle (2 points: center -> radius)
  registerOverlay({
    name: 'nugaomCircleMark',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates }) => {
      if (coordinates.length < 2) return [];
      const dx = coordinates[1].x - coordinates[0].x;
      const dy = coordinates[1].y - coordinates[0].y;
      const r = Math.max(10, Math.hypot(dx, dy));
      return [
        {
          type: 'circle',
          attrs: { x: coordinates[0].x, y: coordinates[0].y, r },
          styles: { style: 'stroke_fill', color: 'rgba(192, 132, 252, 0.14)', borderColor: '#c084fc', borderSize: 1.8, borderStyle: 'dashed', borderDashedValue: [4, 3] },
        },
      ];
    },
  });

  // 5. Draggable Price Range / Measure Box
  registerOverlay({
    name: 'nugaomMeasure',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 2 || !Number.isFinite(points[0]?.value) || !Number.isFinite(points[1]?.value)) return [];
      const pPrec = precision?.price ?? 2;
      const left = Math.min(coordinates[0].x, coordinates[1].x);
      const top = Math.min(coordinates[0].y, coordinates[1].y);
      const width = Math.max(6, Math.abs(coordinates[1].x - coordinates[0].x));
      const height = Math.max(6, Math.abs(coordinates[1].y - coordinates[0].y));
      const delta = points[1].value - points[0].value;
      const pct = points[0].value > 0 ? (delta / points[0].value) * 100 : 0;
      const barsDiff = Number.isFinite(points[0].dataIndex) && Number.isFinite(points[1].dataIndex)
        ? Math.abs(points[1].dataIndex - points[0].dataIndex)
        : null;
      const up = delta >= 0;
      const stroke = up ? '#38bdf8' : '#fb7185';
      const fill = up ? 'rgba(56, 189, 248, 0.16)' : 'rgba(244, 63, 94, 0.16)';
      const label = `${delta >= 0 ? '+' : ''}${delta.toFixed(pPrec)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)${barsDiff != null ? ` · ${barsDiff} แท่ง` : ''}`;

      return [
        {
          type: 'rect',
          attrs: { x: left, y: top, width, height },
          styles: { style: 'stroke_fill', color: fill, borderColor: stroke, borderSize: 1.2, borderStyle: 'dashed' },
        },
        {
          type: 'text',
          ignoreEvent: true,
          attrs: { x: left + width / 2, y: Math.max(18, top - 6), text: label, align: 'center', baseline: 'bottom' },
          styles: {
            color: '#f8fafc',
            backgroundColor: up ? 'rgba(14, 116, 144, 0.94)' : 'rgba(159, 18, 57, 0.94)',
            borderRadius: 5,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 4,
            paddingBottom: 4,
            size: 11,
            weight: 'bold',
          },
        },
      ];
    },
  });

  // 6. Draggable Long / Short 2R Position Calculator Box
  function makeRrOverlay(name, isLong) {
    registerOverlay({
      name,
      totalStep: 3,
      needDefaultPointFigure: true,
      needDefaultXAxisFigure: true,
      needDefaultYAxisFigure: true,
      createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
        const points = overlay.points || [];
        if (coordinates.length < 2 || !Number.isFinite(points[0]?.value) || !Number.isFinite(points[1]?.value)) return [];
        const pPrec = precision?.price ?? 2;
        const entry = points[0].value;
        const stop = points[1].value;
        const risk = Math.abs(entry - stop);
        if (risk <= 0) return [];
        const yEntry = coordinates[0].y;
        const yStop = coordinates[1].y;
        const yRiskPx = Math.abs(yStop - yEntry);
        const yTarget = isLong ? yEntry - yRiskPx * 2 : yEntry + yRiskPx * 2;
        const targetVal = isLong ? entry + risk * 2 : entry - risk * 2;
        const startX = Math.min(coordinates[0].x, coordinates[1].x);
        const boxW = Math.max(150, Math.min(250, bounding.width - startX - 10));

        const pTop = Math.min(yEntry, yTarget);
        const pH = Math.max(6, Math.abs(yTarget - yEntry));
        const rTop = Math.min(yEntry, yStop);
        const rH = Math.max(6, Math.abs(yStop - yEntry));
        const gainPct = entry > 0 ? ((targetVal - entry) / entry) * 100 : 0;
        const riskPct = entry > 0 ? ((stop - entry) / entry) * 100 : 0;

        return [
          {
            type: 'rect',
            attrs: { x: startX, y: pTop, width: boxW, height: pH },
            styles: { style: 'stroke_fill', color: 'rgba(16, 185, 129, 0.20)', borderColor: 'rgba(16, 185, 129, 0.72)', borderSize: 1 },
          },
          {
            type: 'rect',
            attrs: { x: startX, y: rTop, width: boxW, height: rH },
            styles: { style: 'stroke_fill', color: 'rgba(244, 63, 94, 0.20)', borderColor: 'rgba(244, 63, 94, 0.72)', borderSize: 1 },
          },
          {
            type: 'line',
            attrs: { coordinates: [{ x: startX, y: yEntry }, { x: startX + boxW, y: yEntry }] },
            styles: { color: '#38bdf8', size: 1.8 },
          },
          {
            type: 'text',
            ignoreEvent: true,
            attrs: { x: startX + 6, y: pTop + 4, text: `2R TP ${targetVal.toFixed(pPrec)} (${gainPct >= 0 ? '+' : ''}${gainPct.toFixed(2)}%)`, baseline: 'top' },
            styles: { color: '#6ee7b7', backgroundColor: 'rgba(6, 78, 59, 0.9)', paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2, borderRadius: 4, size: 10.5, weight: 'bold' },
          },
          {
            type: 'text',
            ignoreEvent: true,
            attrs: { x: startX + 6, y: rTop + rH - 4, text: `SL ${stop.toFixed(pPrec)} (${riskPct >= 0 ? '+' : ''}${riskPct.toFixed(2)}%)`, baseline: 'bottom' },
            styles: { color: '#fda4af', backgroundColor: 'rgba(136, 19, 55, 0.9)', paddingLeft: 5, paddingRight: 5, paddingTop: 2, paddingBottom: 2, borderRadius: 4, size: 10.5, weight: 'bold' },
          },
        ];
      },
    });
  }
  makeRrOverlay('nugaomLongRR', true);
  makeRrOverlay('nugaomShortRR', false);

  // 7. System Overlay: Precision Candle-Anchored Trade Plan Box (Entry Zone / SL / TP1 / TP2 + De-Collided Labels)
  registerOverlay({
    name: 'nugaomPlanOverlay',
    totalStep: 5,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
      const points = overlay.points || [];
      if (coordinates.length < 3) return [];
      const pPrec = precision?.price ?? 2;
      const cfg = overlay.extendData || {};
      const yEntry = coordinates[0].y;
      const yStop = coordinates[1].y;
      const yTp1 = coordinates[2].y;
      const yTp2 = coordinates[3]?.y ?? yTp1;
      const hasZone = coordinates.length >= 6 && Number.isFinite(coordinates[4]?.y) && Number.isFinite(coordinates[5]?.y);
      const entryVal = points[0]?.value;
      const stopVal = points[1]?.value;
      const tp1Val = points[2]?.value;
      const tp2Val = points[3]?.value ?? tp1Val;
      const isShort = cfg.side === 'SHORT' || (Number.isFinite(entryVal) && Number.isFinite(stopVal) && stopVal > entryVal);

      // Anchor box horizontally to actual recent candles (startAnchor -> latest candle + forward projection)
      const anchorStartX = coordinates[0].x;
      const anchorLastX = coordinates[1].x;
      const rawStartX = Math.min(anchorStartX, anchorLastX - 48);
      const startX = Math.max(16, Math.min(bounding.width - 156, rawStartX));
      const desiredEndX = Math.max(anchorLastX + 96, startX + 150);
      const endX = Math.max(startX + 120, Math.min(bounding.width - 6, desiredEndX));
      const boxW = Math.max(96, endX - startX);
      const figures = [];

      // 1. Profit Zone (Entry -> TP2) with soft fill + left emerald accent bar
      const pTop = Math.min(yEntry, yTp2);
      const pH = Math.max(3, Math.abs(yTp2 - yEntry));
      figures.push({
        type: 'rect',
        ignoreEvent: true,
        attrs: { x: startX, y: pTop, width: boxW, height: pH },
        styles: { style: 'stroke_fill', color: 'rgba(16, 185, 129, 0.13)', borderColor: 'rgba(52, 211, 153, 0.36)', borderSize: 1 },
      });
      figures.push({
        type: 'rect',
        ignoreEvent: true,
        attrs: { x: startX, y: pTop, width: 3, height: pH },
        styles: { style: 'fill', color: '#10b981' },
      });

      // 2. Risk Zone (Entry -> SL) with soft rose fill + left rose accent bar
      const rTop = Math.min(yEntry, yStop);
      const rH = Math.max(3, Math.abs(yStop - yEntry));
      figures.push({
        type: 'rect',
        ignoreEvent: true,
        attrs: { x: startX, y: rTop, width: boxW, height: rH },
        styles: { style: 'stroke_fill', color: 'rgba(244, 63, 94, 0.14)', borderColor: 'rgba(251, 113, 133, 0.38)', borderSize: 1 },
      });
      figures.push({
        type: 'rect',
        ignoreEvent: true,
        attrs: { x: startX, y: rTop, width: 3, height: rH },
        styles: { style: 'fill', color: '#f43f5e' },
      });

      // 3. Optional Entry / Pullback Zone cyan highlight band
      if (hasZone) {
        const zTop = Math.min(coordinates[4].y, coordinates[5].y);
        const zH = Math.max(3, Math.abs(coordinates[5].y - coordinates[4].y));
        figures.push({
          type: 'rect',
          ignoreEvent: true,
          attrs: { x: startX, y: zTop, width: boxW, height: zH },
          styles: { style: 'stroke_fill', color: 'rgba(56, 189, 248, 0.16)', borderColor: 'rgba(56, 189, 248, 0.5)', borderSize: 1, borderStyle: 'dashed', borderDashedValue: [3, 3] },
        });
      }

      // Compute exact R-multiples and % move for crisp institutional tags
      const risk = Number.isFinite(entryVal) && Number.isFinite(stopVal) ? Math.abs(entryVal - stopVal) : 0;
      const riskPct = risk > 0 && entryVal > 0 ? ((risk / entryVal) * 100).toFixed(1) : null;
      const rr1 = risk > 0 && Number.isFinite(tp1Val) ? (Math.abs(tp1Val - entryVal) / risk).toFixed(1) : null;
      const rr2 = risk > 0 && Number.isFinite(tp2Val) ? (Math.abs(tp2Val - entryVal) / risk).toFixed(1) : null;

      // Subtle side header badge anchored to top-left of the plan box
      const boxTopY = Math.min(pTop, rTop);
      figures.push({
        type: 'text',
        ignoreEvent: true,
        attrs: {
          x: startX + 8,
          y: Math.max(18, boxTopY - 5),
          text: isShort ? '▼ SHORT PLAN' : '▲ LONG PLAN',
          align: 'left',
          baseline: 'bottom',
        },
        styles: {
          color: '#ffffff',
          backgroundColor: isShort ? 'rgba(190, 18, 60, 0.92)' : 'rgba(4, 120, 87, 0.92)',
          borderRadius: 4,
          paddingLeft: 6,
          paddingRight: 6,
          paddingTop: 2,
          paddingBottom: 2,
          size: 9.5,
          weight: 'bold',
        },
      });

      const items = [
        { key: 'entry', y: yEntry, color: '#38bdf8', label: `Entry ${entryVal?.toFixed(pPrec)}`, style: 'solid', size: 1.8, bg: 'rgba(2, 132, 199, 0.95)' },
        { key: 'sl', y: yStop, color: '#f43f5e', label: `SL ${stopVal?.toFixed(pPrec)}${riskPct ? ` (-${riskPct}%)` : ''}`, style: 'dashed', size: 1.3, bg: 'rgba(190, 18, 60, 0.95)' },
        { key: 'tp1', y: yTp1, color: '#10b981', label: `TP1 ${tp1Val?.toFixed(pPrec)}${rr1 ? ` (+${rr1}R)` : ''}`, style: 'dashed', size: 1.3, bg: 'rgba(4, 120, 87, 0.95)' },
      ];
      if (Number.isFinite(tp2Val) && Math.abs(tp2Val - tp1Val) > 1e-8) {
        items.push({ key: 'tp2', y: yTp2, color: '#34d399', label: `TP2 ${tp2Val.toFixed(pPrec)}${rr2 ? ` (+${rr2}R)` : ''}`, style: 'solid', size: 1.1, bg: 'rgba(6, 95, 70, 0.95)' });
      }

      // Draw exact horizontal price lines across the box
      for (const l of items) {
        figures.push({
          type: 'line',
          ignoreEvent: true,
          attrs: { coordinates: [{ x: startX, y: l.y }, { x: endX, y: l.y }] },
          styles: { color: l.color, size: l.size, style: l.style, dashedValue: [5, 3] },
        });
      }

      // Smart vertical de-collision so tight intraday levels NEVER overlap!
      const MIN_GAP = 19;
      const sorted = items.map(it => ({ ...it, labelY: it.y })).sort((a, b) => a.labelY - b.labelY);
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 1; i < sorted.length; i++) {
          const overlap = MIN_GAP - (sorted[i].labelY - sorted[i - 1].labelY);
          if (overlap > 0) {
            sorted[i - 1].labelY -= overlap * 0.5;
            sorted[i].labelY += overlap * 0.5;
          }
        }
        // Keep all tags comfortably inside canvas vertical bounds
        if (sorted[0].labelY < 14) {
          const shift = 14 - sorted[0].labelY;
          for (const it of sorted) it.labelY += shift;
        }
        const maxBottom = bounding.height - 14;
        if (sorted.at(-1).labelY > maxBottom) {
          const shift = sorted.at(-1).labelY - maxBottom;
          for (const it of sorted) it.labelY -= shift;
        }
      }

      for (const l of sorted) {
        if (Math.abs(l.labelY - l.y) >= 4) {
          figures.push({
            type: 'line',
            ignoreEvent: true,
            attrs: { coordinates: [{ x: endX - 6, y: l.y }, { x: endX - 2, y: l.labelY }] },
            styles: { color: l.color, size: 1, style: 'solid' },
          });
        }
        figures.push({
          type: 'text',
          ignoreEvent: true,
          attrs: { x: endX - 4, y: l.labelY, text: l.label, align: 'right', baseline: 'middle' },
          styles: {
            color: '#ffffff',
            backgroundColor: l.bg,
            borderRadius: 4,
            paddingLeft: 6,
            paddingRight: 6,
            paddingTop: 2,
            paddingBottom: 2,
            size: 10,
            weight: 'bold',
          },
        });
      }
      return figures;
    },
  });

  // 8. System Overlay: SMC Order Block / Fair Value Gap Shaded Band
  registerOverlay({
    name: 'nugaomSmcBand',
    totalStep: 2,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay }) => {
      if (coordinates.length < 2) return [];
      const cfg = overlay.extendData || {};
      const top = Math.min(coordinates[0].y, coordinates[1].y);
      const height = Math.max(4, Math.abs(coordinates[1].y - coordinates[0].y));
      const startX = Math.max(12, bounding.width * 0.18);
      const width = Math.max(60, bounding.width - startX - 8);
      return [
        {
          type: 'rect',
          ignoreEvent: true,
          attrs: { x: startX, y: top, width, height },
          styles: { style: 'stroke_fill', color: cfg.fill || 'rgba(16, 185, 129, 0.12)', borderColor: cfg.border || 'rgba(52, 211, 153, 0.45)', borderSize: 1, borderStyle: 'dashed', borderDashedValue: [4, 3] },
        },
        {
          type: 'text',
          ignoreEvent: true,
          attrs: { x: startX + 8, y: top + 3, text: cfg.label || 'SMC Zone', baseline: 'top' },
          styles: { color: cfg.labelColor || '#6ee7b7', backgroundColor: 'rgba(9, 13, 22, 0.72)', borderRadius: 4, paddingLeft: 5, paddingRight: 5, paddingTop: 1, paddingBottom: 1, size: 9.5, weight: 'bold' },
        },
      ];
    },
  });

  // 9. System Overlay: Support / Resistance / Pivot / Custom Price Line
  registerOverlay({
    name: 'nugaomHLevel',
    totalStep: 2,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, bounding, overlay, precision }) => {
      if (!coordinates.length) return [];
      const cfg = overlay.extendData || {};
      const pPrec = precision?.price ?? 2;
      const val = overlay.points?.[0]?.value;
      const y = coordinates[0].y;
      const color = cfg.color || 'rgba(148, 163, 184, 0.65)';
      const title = cfg.title ? `${cfg.title}${Number.isFinite(val) ? ` ${val.toFixed(pPrec)}` : ''}` : '';
      return [
        {
          type: 'line',
          ignoreEvent: true,
          attrs: { coordinates: [{ x: 0, y }, { x: bounding.width, y }] },
          styles: { color, size: cfg.lineWidth || 1, style: 'dashed', dashedValue: [4, 4] },
        },
        ...(title
          ? [{
              type: 'text',
              ignoreEvent: true,
              attrs: { x: 8, y: y - 3, text: title, align: 'left', baseline: 'bottom' },
              styles: { color, backgroundColor: 'rgba(9, 13, 22, 0.76)', borderRadius: 3, paddingLeft: 4, paddingRight: 4, paddingTop: 1, paddingBottom: 1, size: 9.5, weight: 'bold' },
            }]
          : []),
      ];
    },
  });

  // 10. System Overlay: Signal / SMC Event Pin Marker
  registerOverlay({
    name: 'nugaomPinMarker',
    totalStep: 2,
    lock: true,
    needDefaultPointFigure: false,
    needDefaultXAxisFigure: false,
    needDefaultYAxisFigure: false,
    createPointFigures: ({ coordinates, overlay }) => {
      if (!coordinates.length) return [];
      const cfg = overlay.extendData || {};
      const x = coordinates[0].x;
      const above = cfg.position === 'aboveBar';
      const y = above ? coordinates[0].y - 16 : coordinates[0].y + 16;
      const color = cfg.color || (above ? '#fb7185' : '#34d399');
      return [
        {
          type: 'line',
          ignoreEvent: true,
          attrs: { coordinates: [{ x, y: coordinates[0].y }, { x, y: above ? y + 4 : y - 4 }] },
          styles: { color, size: 1.2 },
        },
        {
          type: 'text',
          ignoreEvent: true,
          attrs: { x, y, text: cfg.text || '●', align: 'center', baseline: above ? 'bottom' : 'top' },
          styles: {
            color: '#ffffff',
            backgroundColor: color,
            borderRadius: 4,
            paddingLeft: 5,
            paddingRight: 5,
            paddingTop: 2,
            paddingBottom: 2,
            size: 9.5,
            weight: 'bold',
          },
        },
      ];
    },
  });
}

function parseTimestamp(timeVal) {
  if (typeof timeVal === 'number') return timeVal > 1e12 ? timeVal : timeVal * 1000;
  if (typeof timeVal === 'string') {
    const parsed = Date.parse(timeVal.includes('T') ? timeVal : `${timeVal}T00:00:00+07:00`);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function toKLineBars(rawBars) {
  if (!Array.isArray(rawBars) || !rawBars.length) return EMPTY_ARR;
  const byTs = new Map();
  for (const bar of rawBars) {
    if (!bar) continue;
    const open = Number(bar.open);
    const high = Number(bar.high);
    const low = Number(bar.low);
    const close = Number(bar.close);
    if (![open, high, low, close].every(Number.isFinite)) continue;
    const ts = parseTimestamp(bar.time ?? bar.timestamp);
    if (!Number.isFinite(ts)) continue;
    const vol = Number.isFinite(Number(bar.volume)) ? Number(bar.volume) : 0;
    const hi = Math.max(high, open, close);
    const lo = Math.min(low, open, close);
    const avgP = (open + hi + lo + close) / 4;
    byTs.set(ts, { timestamp: ts, open, high: hi, low: lo, close, volume: vol, turnover: vol * avgP });
  }
  return [...byTs.values()].sort((a, b) => a.timestamp - b.timestamp);
}

function mapExternalStyle(chartStyle) {
  if (chartStyle === 'line' || chartStyle === 'area') return 'area';
  if (chartStyle === 'ohlc') return 'ohlc';
  if (chartStyle === 'hollow' || chartStyle === 'candle_stroke') return 'candle_stroke';
  if (chartStyle === 'candle_up_stroke') return 'candle_up_stroke';
  return 'candle_solid';
}

function inferPrecision(bars, explicit) {
  if (Number.isFinite(explicit)) return Math.max(0, Math.min(6, explicit));
  const last = bars.at(-1)?.close;
  if (!Number.isFinite(last)) return 2;
  if (last >= 1000) return 1;
  if (last >= 1) return 2;
  if (last >= 0.1) return 3;
  return 4;
}

function formatCompactVol(v) {
  if (!Number.isFinite(v) || v <= 0) return '—';
  if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
  return String(Math.round(v));
}

export default function NugaomKLineChart({
  symbol = 'MARKET',
  timeframe = '1D',
  bars = EMPTY_ARR,
  theme = 'dark',
  chartStyle = 'candles',
  chartRange = 'recent',
  timeZone = 'Asia/Bangkok',
  pricePrecision,
  height = 500,
  plan = null,
  smc = null,
  analysis = null,
  overlays = null,
  priceLines = EMPTY_ARR,
  markers = EMPTY_ARR,
  initialToggles = null,
  compact = false,
  loading = false,
  scanning = false,
  scanMessage = '',
  emptyText = 'ยังไม่มีแท่งราคา',
  ariaLabel = '',
}) {
  const hostRef = useRef(null);
  const chartRef = useRef(null);
  const klineModRef = useRef(null);
  const subPanesRef = useRef(new Map());
  const fxPopRef = useRef(null);

  const [chartType, setChartType] = useState(() => mapExternalStyle(chartStyle));
  const [mainInds, setMainInds] = useState(() => ({
    EMA: initialToggles?.ema ?? true,
    MA: false,
    BOLL: false,
    AVP: initialToggles?.vwap ?? (timeframe !== '1d' && timeframe !== '1D'),
    SAR: false,
    SMA: false,
    BBI: false,
  }));
  const [subInds, setSubInds] = useState(() => ({
    VOL: initialToggles?.volume ?? true,
    RSI: initialToggles?.rsi ?? false,
    MACD: initialToggles?.macd ?? false,
    KDJ: false,
  }));

  const [showPlan, setShowPlan] = useState(() => initialToggles?.plan ?? Boolean(plan));
  const [showSmc, setShowSmc] = useState(() => initialToggles?.smc ?? Boolean(smc?.available));
  const [showPivots, setShowPivots] = useState(() => initialToggles?.pivots ?? false);
  const [showMarkers, setShowMarkers] = useState(true);
  const [showGrid, setShowGrid] = useState(true);
  const [scaleType, setScaleType] = useState('normal');
  const [magnet, setMagnet] = useState(true);
  const [activeTool, setActiveTool] = useState('cursor');
  const [noteText, setNoteText] = useState('จุดสังเกต');
  const [drawCount, setDrawCount] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [fxOpen, setFxOpen] = useState(false);
  const [fxSearch, setFxSearch] = useState('');
  const [shotStatus, setShotStatus] = useState('');
  const [chartReady, setChartReady] = useState(0);
  const [hoveredTool, setHoveredTool] = useState(null);

  // Sync external chartStyle prop changes
  useEffect(() => {
    setChartType(mapExternalStyle(chartStyle));
  }, [chartStyle]);

  // Enable plan toggle automatically when a new plan appears
  useEffect(() => {
    if (plan && Number.isFinite(plan.entry)) setShowPlan(true);
  }, [plan?.entry, plan?.stop]);

  // Close indicator popover on outside click & Escape key
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        if (activeTool !== 'cursor') setActiveTool('cursor');
        else if (fxOpen) setFxOpen(false);
        else if (fullscreen) setFullscreen(false);
      }
    };
    const onDown = (e) => {
      if (fxOpen && fxPopRef.current && !fxPopRef.current.contains(e.target)) {
        setFxOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [activeTool, fxOpen, fullscreen]);

  const dataList = useMemo(() => toKLineBars(bars), [bars]);
  const precision = useMemo(() => inferPrecision(dataList, pricePrecision), [dataList, pricePrecision]);

  const activeSubKeys = useMemo(() => Object.entries(subInds).filter(([, on]) => on).map(([k]) => k), [subInds]);
  const subPaneCount = activeSubKeys.length;
  const baseH = compact ? Math.max(height, 380) : Math.max(height, 504);
  const computedHeight = fullscreen
    ? 'calc(100vh - 118px)'
    : `${baseH + Math.max(0, subPaneCount - 1) * 90}px`;

  // Latest bar summary for top data ribbon
  const latestSummary = useMemo(() => {
    if (!dataList.length) return null;
    const last = dataList.at(-1);
    const prev = dataList.length > 1 ? dataList.at(-2) : last;
    const diff = last.close - prev.close;
    const pct = prev.close > 0 ? (diff / prev.close) * 100 : 0;
    return { ...last, diff, pct };
  }, [dataList]);

  // Initialize KLineChart once per mount/theme/timezone
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return undefined;
    let cancelled = false;
    let observer = null;

    async function boot() {
      const kline = await import('klinecharts');
      if (cancelled || !container) return;
      klineModRef.current = kline;
      registerNugaomOverlays(kline.registerOverlay);

      const dark = theme !== 'light';
      const chart = kline.init(container, {
        timezone: timeZone,
        styles: {
          grid: {
            show: true,
            horizontal: { show: true, size: 1, color: dark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.06)', style: 'dashed', dashedValue: [2, 3] },
            vertical: { show: true, size: 1, color: dark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(15, 23, 42, 0.06)', style: 'dashed', dashedValue: [2, 3] },
          },
          candle: {
            type: 'candle_solid',
            bar: {
              upColor: '#089981',
              downColor: '#f23645',
              noChangeColor: '#64748b',
              upBorderColor: '#089981',
              downBorderColor: '#f23645',
              noChangeBorderColor: '#64748b',
              upWickColor: '#089981',
              downWickColor: '#f23645',
              noChangeWickColor: '#64748b',
            },
            area: {
              lineSize: 2,
              lineColor: '#38bdf8',
              value: 'close',
              backgroundColor: [
                { offset: 0, color: 'rgba(56, 189, 248, 0.02)' },
                { offset: 1, color: 'rgba(56, 189, 248, 0.24)' },
              ],
            },
            priceMark: {
              show: true,
              high: { show: true, color: '#94a3b8', textSize: 10 },
              low: { show: true, color: '#94a3b8', textSize: 10 },
              last: {
                show: true,
                upColor: '#089981',
                downColor: '#f23645',
                noChangeColor: '#64748b',
                line: { show: true, style: 'dashed', dashedValue: [4, 4], size: 1 },
                text: { show: true, size: 11, paddingLeft: 6, paddingRight: 6, paddingTop: 3, paddingBottom: 3, borderRadius: 4, color: '#ffffff' },
              },
            },
            tooltip: {
              showRule: 'always',
              showType: 'standard',
              labels: ['เวลา ', 'O ', 'C ', 'H ', 'L ', 'Vol '],
              text: { size: 11, color: dark ? '#cbd5e1' : '#334155', marginLeft: 8, marginTop: 6 },
            },
          },
          indicator: {
            tooltip: { showRule: 'always', text: { size: 10.5, color: dark ? '#94a3b8' : '#475569' } },
            lines: [
              { style: 'solid', smooth: false, size: 1.5, color: '#f59e0b' },
              { style: 'solid', smooth: false, size: 1.5, color: '#a78bfa' },
              { style: 'solid', smooth: false, size: 1.4, color: '#38bdf8' },
              { style: 'solid', smooth: false, size: 1.4, color: '#facc15' },
              { style: 'solid', smooth: false, size: 1.4, color: '#fb7185' },
            ],
          },
          xAxis: {
            axisLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickText: { color: dark ? '#8b9bb4' : '#475569', size: 11 },
          },
          yAxis: {
            type: 'normal',
            axisLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickLine: { color: dark ? 'rgba(148, 163, 184, 0.16)' : '#cbd5e1' },
            tickText: { color: dark ? '#8b9bb4' : '#475569', size: 11 },
          },
          separator: { size: 1, color: dark ? 'rgba(148, 163, 184, 0.14)' : '#e2e8f0', activeBackgroundColor: 'rgba(56, 189, 248, 0.35)' },
          crosshair: {
            show: true,
            horizontal: {
              show: true,
              line: { show: true, style: 'dashed', dashedValue: [4, 3], size: 1, color: 'rgba(148, 163, 184, 0.42)' },
              text: { show: true, color: '#f8fafc', size: 11, backgroundColor: '#1e293b', borderRadius: 4 },
            },
            vertical: {
              show: true,
              line: { show: true, style: 'dashed', dashedValue: [4, 3], size: 1, color: 'rgba(148, 163, 184, 0.42)' },
              text: { show: true, color: '#f8fafc', size: 11, backgroundColor: '#1e293b', borderRadius: 4 },
            },
          },
          overlay: {
            point: {
              color: '#38bdf8',
              borderColor: 'rgba(56, 189, 248, 0.35)',
              borderSize: 3,
              radius: 4.5,
              activeColor: '#fbbf24',
              activeBorderColor: 'rgba(251, 191, 36, 0.4)',
              activeBorderSize: 4,
              activeRadius: 5.5,
            },
            line: { color: '#fbbf24', size: 1.8 },
            rect: { color: 'rgba(56, 189, 248, 0.15)', borderColor: '#38bdf8', borderSize: 1 },
            polygon: { color: 'rgba(56, 189, 248, 0.15)', borderColor: '#38bdf8', borderSize: 1 },
            text: { color: '#f8fafc', backgroundColor: 'rgba(15, 23, 42, 0.92)', size: 11, borderRadius: 4 },
          },
        },
      });
      chartRef.current = chart;
      chart.setOffsetRightDistance(96);
      chart.setBarSpace(chartRange === 'all' ? 5 : 10);
      chart.setPriceVolumePrecision(precision, 0);
      setChartReady((v) => v + 1);

      observer = new ResizeObserver(() => {
        try { chart.resize(); } catch {}
      });
      observer.observe(container);
    }

    boot();
    return () => {
      cancelled = true;
      observer?.disconnect();
      if (chartRef.current && klineModRef.current) {
        try { klineModRef.current.dispose(container); } catch {}
      }
      chartRef.current = null;
      subPanesRef.current.clear();
    };
  }, [theme, timeZone]);

  // Apply data, precision, and range
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    chart.setPriceVolumePrecision(precision, 0);
    if (dataList.length) {
      chart.applyNewData(dataList);
      chart.setBarSpace(chartRange === 'all' ? Math.max(3, Math.min(8, Math.floor(720 / Math.max(60, dataList.length)))) : 10);
      chart.setOffsetRightDistance(96);
      chart.scrollToRealTime(0);
    } else {
      chart.clearData();
    }
  }, [chartReady, symbol, timeframe, dataList, precision, chartRange]);

  // Sync chart style, scale mode, and grid visibility
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    chart.setStyles({
      candle: { type: chartType },
      yAxis: { type: scaleType },
      grid: { show: showGrid },
    });
  }, [chartReady, chartType, scaleType, showGrid]);

  // Sync Main-Pane Technical Overlays (all 7 native overlays)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    for (const ind of MAIN_INDICATORS) {
      try { chart.removeIndicator('candle_pane', ind.id); } catch {}
    }
    for (const ind of MAIN_INDICATORS) {
      if (!mainInds[ind.id]) continue;
      try {
        if (ind.calcParams.length) {
          chart.createIndicator({ name: ind.id, calcParams: ind.calcParams }, true, { id: 'candle_pane' });
        } else {
          chart.createIndicator(ind.id, true, { id: 'candle_pane' });
        }
      } catch {}
    }
  }, [chartReady, symbol, timeframe, mainInds, dataList]);

  // Sync Sub-Pane Indicators (all 20 native sub-panes dynamically)
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    const map = subPanesRef.current;
    for (const ind of SUB_INDICATORS) {
      const enabled = Boolean(subInds[ind.id]);
      const existingPaneId = map.get(ind.id);
      if (enabled && !existingPaneId) {
        try {
          const paneId = chart.createIndicator(ind.id, false, { height: ind.height });
          if (paneId) map.set(ind.id, paneId);
        } catch {}
      } else if (!enabled && existingPaneId) {
        try { chart.removeIndicator(existingPaneId, ind.id); } catch {}
        map.delete(ind.id);
      }
    }
    try { chart.resize(); } catch {}
  }, [chartReady, subInds]);

  // Sync System Overlays (Trade Plan, SMC OB/FVG, Pivot/S-R/PriceLines, Markers) without disturbing user drawings
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !chartReady) return;
    try { chart.removeOverlay({ groupId: 'nugaom_sys' }); } catch {}
    if (!dataList.length) return;

    const lastTs = dataList.at(-1).timestamp;
    const firstTs = dataList[0].timestamp;

    // 1. Active Trade Plan Box (anchored to recent 12 bars -> latest candle + forward projection)
    if (showPlan && plan && Number.isFinite(plan.entry) && Number.isFinite(plan.stop)) {
      const anchorStartBar = dataList[Math.max(0, dataList.length - 12)];
      const anchorStartTs = anchorStartBar?.timestamp ?? lastTs;
      const planPoints = [
        { timestamp: anchorStartTs, value: plan.entry },
        { timestamp: lastTs, value: plan.stop },
        { timestamp: lastTs, value: Number.isFinite(plan.tp1) ? plan.tp1 : plan.entry },
        { timestamp: lastTs, value: Number.isFinite(plan.tp2) ? plan.tp2 : (plan.tp1 ?? plan.entry) },
      ];
      if (Array.isArray(plan.entryZone) && plan.entryZone.length === 2 && plan.entryZone.every(Number.isFinite)) {
        planPoints.push(
          { timestamp: anchorStartTs, value: plan.entryZone[0] },
          { timestamp: lastTs, value: plan.entryZone[1] },
        );
      }
      chart.createOverlay({
        name: 'nugaomPlanOverlay',
        groupId: 'nugaom_sys',
        lock: true,
        points: planPoints,
        extendData: { side: plan.side || (plan.stop > plan.entry ? 'SHORT' : 'LONG') },
      });
    }

    // 2. SMC Order Block & Fair Value Gap
    if (showSmc && smc?.available) {
      if (smc.activeOb && Number.isFinite(smc.activeOb.top) && Number.isFinite(smc.activeOb.bottom)) {
        chart.createOverlay({
          name: 'nugaomSmcBand',
          groupId: 'nugaom_sys',
          lock: true,
          points: [
            { timestamp: firstTs, value: smc.activeOb.top },
            { timestamp: lastTs, value: smc.activeOb.bottom },
          ],
          extendData: {
            label: 'SMC Order Block',
            fill: 'rgba(16, 185, 129, 0.13)',
            border: 'rgba(52, 211, 153, 0.5)',
            labelColor: '#6ee7b7',
          },
        });
      }
      if (smc.activeFvg && Number.isFinite(smc.activeFvg.top) && Number.isFinite(smc.activeFvg.bottom)) {
        chart.createOverlay({
          name: 'nugaomSmcBand',
          groupId: 'nugaom_sys',
          lock: true,
          points: [
            { timestamp: firstTs, value: smc.activeFvg.top },
            { timestamp: lastTs, value: smc.activeFvg.bottom },
          ],
          extendData: {
            label: 'SMC FVG',
            fill: 'rgba(245, 158, 11, 0.12)',
            border: 'rgba(251, 191, 36, 0.5)',
            labelColor: '#fde68a',
          },
        });
      }
    }

    // 3. Support / Resistance / Pivots / TFEX Overlays / Caller Price Lines
    const levelItems = [];
    if (showPivots) {
      const piv = analysis?.levels?.pivots || analysis?.pivots || overlays;
      if (piv) {
        const defs = [
          ['Pivot', piv.PP ?? piv.pivot, '#94a3b8'],
          ['R1', piv.R1 ?? piv.r1 ?? analysis?.resistance, '#f59e0b'],
          ['S1', piv.S1 ?? piv.s1 ?? analysis?.support, '#10b981'],
          ['H3', piv.H3, '#38bdf8'],
          ['L3', piv.L3, '#fb923c'],
          ['PDH', piv.pdh ?? piv.previousHigh, '#fbbf24'],
          ['PDL', piv.pdl ?? piv.previousLow, '#34d399'],
        ];
        for (const [title, val, color] of defs) {
          if (Number.isFinite(val) && val > 0) levelItems.push({ price: val, title, color });
        }
      } else {
        if (Number.isFinite(analysis?.resistance) && analysis.resistance > 0) {
          levelItems.push({ price: analysis.resistance, title: 'แนวต้าน', color: '#f59e0b' });
        }
        if (Number.isFinite(analysis?.support) && analysis.support > 0) {
          levelItems.push({ price: analysis.support, title: 'แนวรับ', color: '#10b981' });
        }
      }
    }
    for (const pl of priceLines || []) {
      if (Number.isFinite(pl?.price) && pl.price > 0) {
        levelItems.push({ price: pl.price, title: pl.title || 'Level', color: pl.color || '#38bdf8', lineWidth: 1.4 });
      }
    }
    for (const lvl of levelItems) {
      chart.createOverlay({
        name: 'nugaomHLevel',
        groupId: 'nugaom_sys',
        lock: true,
        points: [{ timestamp: lastTs, value: lvl.price }],
        extendData: { title: lvl.title, color: lvl.color, lineWidth: lvl.lineWidth || 1 },
      });
    }

    // 4. Signal & SMC Markers
    if (showMarkers) {
      const combined = [...(markers || []), ...(showSmc && Array.isArray(smc?.markers) ? smc.markers : [])];
      if (combined.length) {
        const barMap = new Map(dataList.map((b) => [b.timestamp, b]));
        for (const m of combined.slice(-24)) {
          const ts = parseTimestamp(m?.time);
          if (!Number.isFinite(ts)) continue;
          const bar = barMap.get(ts);
          const above = m.position === 'aboveBar';
          const value = Number.isFinite(m.price) ? m.price : (bar ? (above ? bar.high : bar.low) : null);
          if (!Number.isFinite(value)) continue;
          chart.createOverlay({
            name: 'nugaomPinMarker',
            groupId: 'nugaom_sys',
            lock: true,
            points: [{ timestamp: ts, value }],
            extendData: { text: m.text || (above ? 'SELL' : 'BUY'), color: m.color, position: m.position },
          });
        }
      }
    }
  }, [chartReady, symbol, timeframe, showPlan, showSmc, showPivots, showMarkers, plan, smc, analysis, overlays, priceLines, markers, dataList]);

  // Trigger interactive KLineChart drawing tool
  const activateDrawingTool = useCallback((toolId) => {
    const chart = chartRef.current;
    setActiveTool(toolId);
    if (!chart || toolId === 'cursor') return;
    chart.createOverlay({
      name: toolId,
      groupId: 'nugaom_user',
      mode: magnet ? 'weak_magnet' : 'normal',
      ...(toolId === 'simpleAnnotation' ? { extendData: noteText.trim() || '📌 จุดสังเกต' } : {}),
      onDrawEnd: () => {
        setDrawCount((c) => c + 1);
        setActiveTool('cursor');
      },
      onRightClick: (event) => {
        if (event?.overlay?.id) {
          chart.removeOverlay(event.overlay.id);
          setDrawCount((c) => Math.max(0, c - 1));
        }
        return true;
      },
    });
  }, [magnet, noteText]);

  function autoFit() {
    const chart = chartRef.current;
    if (!chart) return;
    chart.setBarSpace(10);
    chart.setOffsetRightDistance(96);
    chart.scrollToRealTime(180);
  }

  function zoom(scale) {
    const chart = chartRef.current;
    if (!chart) return;
    try { chart.zoomAtCoordinate(scale); } catch {}
  }

  function clearUserDrawings() {
    const chart = chartRef.current;
    if (!chart) return;
    try { chart.removeOverlay({ groupId: 'nugaom_user' }); } catch {}
    setDrawCount(0);
    setActiveTool('cursor');
  }

  function resetIndicators() {
    setMainInds({ EMA: true, MA: false, BOLL: false, AVP: timeframe !== '1d' && timeframe !== '1D', SAR: false, SMA: false, BBI: false });
    setSubInds({ VOL: true, RSI: false, MACD: false, KDJ: false });
    setShowPlan(Boolean(plan));
    setShowSmc(Boolean(smc?.available));
    setShowPivots(false);
    setShowMarkers(true);
  }

  function capturePng() {
    const chart = chartRef.current;
    if (!chart || typeof chart.getConvertPictureUrl !== 'function') return;
    try {
      const url = chart.getConvertPictureUrl(true, 'png', theme === 'light' ? '#ffffff' : '#090d16');
      const link = document.createElement('a');
      link.download = `nugaom-kline-${symbol}-${timeframe}.png`;
      link.href = url;
      link.click();
      setShotStatus('Saved');
      setTimeout(() => setShotStatus(''), 2000);
    } catch {
      setShotStatus('Error');
      setTimeout(() => setShotStatus(''), 2000);
    }
  }

  const toggleMainInd = (id) => setMainInds((prev) => ({ ...prev, [id]: !prev[id] }));
  const toggleSubInd = (id) => setSubInds((prev) => ({ ...prev, [id]: !prev[id] }));

  const activeFxCount =
    Object.values(mainInds).filter(Boolean).length +
    activeSubKeys.length +
    (showPlan && plan ? 1 : 0) +
    (showSmc && smc?.available ? 1 : 0) +
    (showPivots ? 1 : 0);

  const q = fxSearch.trim().toLowerCase();
  const filteredMain = q
    ? MAIN_INDICATORS.filter((i) => `${i.id} ${i.name} ${i.desc} ${i.badge}`.toLowerCase().includes(q))
    : MAIN_INDICATORS;
  const filteredSub = q
    ? SUB_INDICATORS.filter((i) => `${i.id} ${i.name} ${i.desc} ${i.badge} ${i.group}`.toLowerCase().includes(q))
    : SUB_INDICATORS;

  const activeToolMeta = ALL_DRAW_TOOLS.find((t) => t.id === activeTool);
  const hasLevels = Boolean(analysis?.support || analysis?.resistance || analysis?.levels?.pivots || overlays || priceLines?.length);

  return (
    <div className={`${styles.shell} ${fullscreen ? styles.fullscreen : ''}`} data-theme={theme}>
      {/* ─── KLineChart Full-Option Top Command Bar ─── */}
      <div className={styles.topBar} role="toolbar" aria-label="แถบเครื่องมือกราฟ KLineChart Full Option">
        <div className={styles.barGroup}>
          <div className={styles.segmented} role="group" aria-label="รูปแบบแท่งเทียน">
            {CHART_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`${styles.segBtn} ${chartType === st.id ? styles.segBtnActive : ''}`}
                onClick={() => setChartType(st.id)}
                title={`${st.label} — ${st.desc}`}
                aria-label={st.label}
              >
                <Icon name={st.icon} size={14} />
                {chartType === st.id && <span className={styles.segLabel}>{st.short}</span>}
              </button>
            ))}
          </div>

          <span className={styles.vDivider} aria-hidden="true" />

          <div className={styles.popoverAnchor} ref={fxPopRef}>
            <button
              type="button"
              className={`${styles.cmdBtn} ${fxOpen ? styles.cmdBtnActive : ''}`}
              onClick={() => setFxOpen((v) => !v)}
              aria-expanded={fxOpen}
              title="เปิดคลังอินดิเคเตอร์ทั้งหมด 27 ตัว + SMC + แผนเทรด"
            >
              <Icon name="fx" size={14} />
              <span>อินดิเคเตอร์</span>
              <span className={styles.countBadge}>{activeFxCount}</span>
            </button>
            {fxOpen && (
              <div className={`${styles.fxPopover} ${styles.fxPopoverWide}`} role="dialog" aria-label="เลือกอินดิเคเตอร์ KLineChart Full Option">
                <div className={styles.fxSearchRow}>
                  <input
                    type="search"
                    className={styles.fxSearchInput}
                    value={fxSearch}
                    onChange={(e) => setFxSearch(e.target.value)}
                    placeholder="ค้นหา 27 อินดิเคเตอร์ เช่น RSI, SAR, DMI, OBV..."
                    aria-label="ค้นหาอินดิเคเตอร์"
                  />
                </div>
                <div className={styles.fxScroll}>
                  {!q && (
                    <>
                      <div className={styles.fxSectionTitle}>Nugaom Intelligence Overlays</div>
                      {plan && (
                        <label className={styles.fxRow}>
                          <input type="checkbox" checked={showPlan} onChange={(e) => setShowPlan(e.target.checked)} />
                          <span>Trade Plan (Entry / SL / TP)<em>กล่องแผนเทรด 2R อัตโนมัติ</em></span>
                          <small>Plan</small>
                        </label>
                      )}
                      {smc?.available && (
                        <label className={styles.fxRow}>
                          <input type="checkbox" checked={showSmc} onChange={(e) => setShowSmc(e.target.checked)} />
                          <span>SMC Smart Money<em>Order Block / FVG / BOS / CHoCH</em></span>
                          <small>SMC</small>
                        </label>
                      )}
                      <label className={styles.fxRow}>
                        <input type="checkbox" checked={showPivots} onChange={(e) => setShowPivots(e.target.checked)} />
                        <span>แนวรับ–แนวต้าน / Pivot<em>เส้นอ้างอิงสำคัญจากข้อมูลตลาด</em></span>
                        <small>S/R</small>
                      </label>
                      {(markers?.length > 0 || smc?.markers?.length > 0) && (
                        <label className={styles.fxRow}>
                          <input type="checkbox" checked={showMarkers} onChange={(e) => setShowMarkers(e.target.checked)} />
                          <span>หมุดสัญญาณบนแท่งเทียน<em>BUY / SELL / BOS / Sweep</em></span>
                          <small>Pin</small>
                        </label>
                      )}
                    </>
                  )}

                  {filteredMain.length > 0 && (
                    <>
                      <div className={styles.fxSectionTitle}>Main Chart Overlays ({filteredMain.length})</div>
                      {filteredMain.map((ind) => (
                        <label key={ind.id} className={styles.fxRow}>
                          <input type="checkbox" checked={Boolean(mainInds[ind.id])} onChange={() => toggleMainInd(ind.id)} />
                          <span>{ind.name}<em>{ind.desc}</em></span>
                          <small>{ind.badge}</small>
                        </label>
                      ))}
                    </>
                  )}

                  {filteredSub.length > 0 && (
                    <>
                      <div className={styles.fxSectionTitle}>Sub-Pane Indicators ({filteredSub.length} · ลากปรับความสูงได้)</div>
                      {filteredSub.map((ind) => (
                        <label key={ind.id} className={styles.fxRow}>
                          <input type="checkbox" checked={Boolean(subInds[ind.id])} onChange={() => toggleSubInd(ind.id)} />
                          <span>{ind.name}<em>{ind.desc}</em></span>
                          <small>{ind.badge}</small>
                        </label>
                      ))}
                    </>
                  )}
                </div>
                <div className={styles.fxFooter}>
                  <button type="button" className={styles.fxResetBtn} onClick={resetIndicators}>รีเซ็ตค่าเริ่มต้น</button>
                  <button type="button" className={styles.fxDoneBtn} onClick={() => setFxOpen(false)}>เสร็จสิ้น</button>
                </div>
              </div>
            )}
          </div>

          <button type="button" className={`${styles.quickChip} ${mainInds.EMA ? styles.quickChipActive : ''}`} onClick={() => toggleMainInd('EMA')} title="เส้นค่าเฉลี่ย EMA 20 / 50 / 200">EMA</button>
          <button type="button" className={`${styles.quickChip} ${mainInds.BOLL ? styles.quickChipActive : ''}`} onClick={() => toggleMainInd('BOLL')} title="กรอบความผันผวน Bollinger Bands">BOLL</button>
          <button type="button" className={`${styles.quickChip} ${mainInds.AVP ? styles.quickChipActive : ''}`} onClick={() => toggleMainInd('AVP')} title="เส้นต้นทุนเฉลี่ย VWAP / Average Price">VWAP</button>
          <button type="button" className={`${styles.quickChip} ${mainInds.SAR ? styles.quickChipActive : ''}`} onClick={() => toggleMainInd('SAR')} title="จุดกลับตัว Parabolic SAR">SAR</button>
          {plan && (
            <button type="button" className={`${styles.quickChip} ${showPlan ? styles.quickChipActive : ''}`} onClick={() => setShowPlan((v) => !v)} title="แสดง/ซ่อนกล่องแผนเทรด Entry / SL / TP">
              <Icon name="plan" size={12} /> Plan
            </button>
          )}
          {smc?.available && (
            <button type="button" className={`${styles.quickChip} ${showSmc ? styles.quickChipActive : ''}`} onClick={() => setShowSmc((v) => !v)} title="แสดง/ซ่อนโซน SMC Order Block & FVG">SMC</button>
          )}
          {hasLevels && (
            <button type="button" className={`${styles.quickChip} ${showPivots ? styles.quickChipActive : ''}`} onClick={() => setShowPivots((v) => !v)} title="แสดง/ซ่อนเส้นแนวรับ–แนวต้านและ Pivot">S/R</button>
          )}
          <button type="button" className={`${styles.quickChip} ${subInds.RSI ? styles.quickChipActive : ''}`} onClick={() => toggleSubInd('RSI')} title="เปิด/ปิด RSI โมเมนตัม">RSI</button>
          <button type="button" className={`${styles.quickChip} ${subInds.MACD ? styles.quickChipActive : ''}`} onClick={() => toggleSubInd('MACD')} title="เปิด/ปิด MACD รอบคลื่น">MACD</button>
          <button type="button" className={`${styles.quickChip} ${subInds.KDJ ? styles.quickChipActive : ''}`} onClick={() => toggleSubInd('KDJ')} title="เปิด/ปิด KDJ Stochastic">KDJ</button>
        </div>

        <div className={styles.barGroup}>
          <button
            type="button"
            className={`${styles.iconBtn} ${showGrid ? styles.iconBtnActive : ''}`}
            onClick={() => setShowGrid((v) => !v)}
            title={showGrid ? 'ซ่อนเส้นตารางพื้นหลัง (Grid)' : 'แสดงเส้นตารางพื้นหลัง (Grid)'}
            aria-label="เปิดปิดเส้นตาราง"
          >
            <Icon name="grid" size={14} />
          </button>
          <button type="button" className={`${styles.cmdBtn} ${styles.autoBtn}`} onClick={autoFit} title="Auto-Fit จัดระยะแท่งเทียนพอดีจอทันที (ดับเบิลคลิกกราฟได้)">
            <Icon name="autofit" size={14} />
            <span>Auto</span>
          </button>
          <div className={styles.iconPair}>
            <button type="button" className={styles.iconBtn} onClick={() => zoom(0.25)} title="ซูมเข้า (ขยายแท่งเทียน)"><Icon name="zoomIn" size={14} /></button>
            <button type="button" className={styles.iconBtn} onClick={() => zoom(-0.25)} title="ซูมออก (ดูภาพกว้าง)"><Icon name="zoomOut" size={14} /></button>
          </div>
          <button type="button" className={styles.iconBtn} onClick={capturePng} title="บันทึกรูปกราฟเป็นไฟล์ PNG">
            {shotStatus ? <span className={styles.shotOk}>{shotStatus}</span> : <Icon name="camera" size={14} />}
          </button>
          <button type="button" className={`${styles.iconBtn} ${fullscreen ? styles.iconBtnActive : ''}`} onClick={() => setFullscreen((v) => !v)} title={fullscreen ? 'ย่อกราฟกลับ (ESC)' : 'ขยายกราฟเต็มจอ'}>
            <Icon name={fullscreen ? 'shrink' : 'expand'} size={14} />
          </button>
        </div>
      </div>

      {/* ─── Compact Live Data & Context Ribbon (OHLCV + S/R + Trend) ─── */}
      {latestSummary && (
        <div className={styles.dataStrip} aria-label="สรุปข้อมูลราคาล่าสุดบนกราฟ">
          <span className={styles.stripSymbol}>{symbol}</span>
          <span className={styles.hudTf}>{timeframe}</span>
          <span className={styles.kv}>ปิด <b className={latestSummary.diff >= 0 ? styles.up : styles.down}>{latestSummary.close.toFixed(precision)}</b></span>
          <span className={`${styles.deltaBadge} ${latestSummary.diff >= 0 ? styles.deltaUp : styles.deltaDown}`}>
            {latestSummary.diff >= 0 ? '+' : ''}{latestSummary.diff.toFixed(precision)} ({latestSummary.pct >= 0 ? '+' : ''}{latestSummary.pct.toFixed(2)}%)
          </span>
          <span className={styles.kv}>H <b>{latestSummary.high.toFixed(precision)}</b></span>
          <span className={styles.kv}>L <b>{latestSummary.low.toFixed(precision)}</b></span>
          <span className={styles.kv}>Vol <b>{formatCompactVol(latestSummary.volume)}</b></span>
          {Number.isFinite(analysis?.support) && (
            <span className={styles.kv}>รับ <b className={styles.up}>{analysis.support.toFixed(precision)}</b></span>
          )}
          {Number.isFinite(analysis?.resistance) && (
            <span className={styles.kv}>ต้าน <b className={styles.down}>{analysis.resistance.toFixed(precision)}</b></span>
          )}
          {analysis?.trend && (
            <span className={styles.stripBadge}>
              {analysis.trend === 'up' ? '↗ ขาขึ้น' : analysis.trend === 'down' ? '↘ ขาลง' : '↔ แกว่งในกรอบ'}
            </span>
          )}
        </div>
      )}

      {/* ─── Left Vertical Redesigned Drawing Rail + Rich Hover Tooltips + KLineChart Canvas ─── */}
      <div className={styles.workspaceBody}>
        <aside className={styles.drawRail} aria-label="เครื่องมือวาดกราฟ KLineChart Pro">
          {DRAW_TOOL_GROUPS.map((group, gIdx) => (
            <div key={group.id} className={styles.railGroup}>
              {gIdx > 0 && <span className={styles.railDivider} aria-hidden="true" />}
              {group.tools.map((tool) => {
                const isActive = activeTool === tool.id;
                const isHovered = hoveredTool === tool.id;
                const nearBottom = gIdx >= 3;
                return (
                  <div
                    key={tool.id}
                    className={styles.railItemWrap}
                    onMouseEnter={() => setHoveredTool(tool.id)}
                    onMouseLeave={() => setHoveredTool((cur) => (cur === tool.id ? null : cur))}
                  >
                    <button
                      type="button"
                      className={`${styles.railBtn} ${isActive ? styles.railBtnActive : ''}`}
                      onClick={() => activateDrawingTool(tool.id)}
                      onFocus={() => setHoveredTool(tool.id)}
                      onBlur={() => setHoveredTool((cur) => (cur === tool.id ? null : cur))}
                      aria-label={`${tool.name} (${tool.en}) — ${tool.meaning}`}
                      aria-pressed={isActive}
                    >
                      <Icon name={tool.icon} size={15} />
                    </button>
                    {isHovered && (
                      <div
                        className={`${styles.railTooltip} ${nearBottom ? styles.railTooltipUp : ''}`}
                        role="tooltip"
                      >
                        <div className={styles.railTooltipHead}>
                          <strong style={{ color: tool.accent }}>{tool.name}</strong>
                          <span className={styles.railTooltipTag}>{tool.en}</span>
                        </div>
                        <p className={styles.railTooltipMeaning}>{tool.meaning}</p>
                        <small className={styles.railTooltipUsage}>💡 {tool.usage}</small>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          <div className={styles.railFooterGroup}>
            <span className={styles.railDivider} aria-hidden="true" />

            {/* Magnet Toggle with Rich Hover Tooltip */}
            <div
              className={styles.railItemWrap}
              onMouseEnter={() => setHoveredTool('__magnet')}
              onMouseLeave={() => setHoveredTool((cur) => (cur === '__magnet' ? null : cur))}
            >
              <button
                type="button"
                className={`${styles.railBtn} ${magnet ? styles.railBtnMagnet : ''}`}
                onClick={() => setMagnet((v) => !v)}
                onFocus={() => setHoveredTool('__magnet')}
                onBlur={() => setHoveredTool((cur) => (cur === '__magnet' ? null : cur))}
                aria-label="โหมดแม่เหล็ก OHLC"
                aria-pressed={magnet}
              >
                <Icon name="magnet" size={15} />
              </button>
              {hoveredTool === '__magnet' && (
                <div className={`${styles.railTooltip} ${styles.railTooltipUp}`} role="tooltip">
                  <div className={styles.railTooltipHead}>
                    <strong style={{ color: '#fbbf24' }}>โหมดแม่เหล็ก OHLC</strong>
                    <span className={styles.railTooltipTag}>{magnet ? 'เปิดอยู่' : 'ปิดอยู่'}</span>
                  </div>
                  <p className={styles.railTooltipMeaning}>ดูดจุดปลายเส้นวาดและฟีโบนัชชีให้เกาะตรง High / Low แท่งเทียนแบบแม่นยำ</p>
                  <small className={styles.railTooltipUsage}>💡 กดเพื่อเปิด/ปิดได้ตลอดเวลา</small>
                </div>
              )}
            </div>

            {/* Clear Drawings Button with Rich Hover Tooltip */}
            <div
              className={styles.railItemWrap}
              onMouseEnter={() => setHoveredTool('__trash')}
              onMouseLeave={() => setHoveredTool((cur) => (cur === '__trash' ? null : cur))}
            >
              <button
                type="button"
                className={`${styles.railBtn} ${drawCount > 0 ? styles.railBtnDanger : ''}`}
                onClick={clearUserDrawings}
                disabled={drawCount === 0}
                onFocus={() => setHoveredTool('__trash')}
                onBlur={() => setHoveredTool((cur) => (cur === '__trash' ? null : cur))}
                aria-label={`ล้างเส้นวาดทั้งหมด (${drawCount})`}
              >
                <Icon name="trash" size={15} />
                {drawCount > 0 && <span className={styles.railCount}>{drawCount}</span>}
              </button>
              {hoveredTool === '__trash' && (
                <div className={`${styles.railTooltip} ${styles.railTooltipUp}`} role="tooltip">
                  <div className={styles.railTooltipHead}>
                    <strong style={{ color: '#fb7185' }}>ล้างเส้นที่วาดทั้งหมด</strong>
                    <span className={styles.railTooltipTag}>{drawCount} เส้น</span>
                  </div>
                  <p className={styles.railTooltipMeaning}>ลบเฉพาะเส้นและฟีโบนัชชีที่คุณวาดเอง (ไม่ลบ Trade Plan / SMC ของระบบ)</p>
                  <small className={styles.railTooltipUsage}>💡 ลบทีละเส้นได้โดยคลิกขวาที่เส้นนั้น</small>
                </div>
              )}
            </div>
          </div>
        </aside>

        <div
          className={`${styles.canvasWrap} ${activeTool !== 'cursor' ? styles.canvasDrawing : ''}`}
          style={{ height: computedHeight }}
          onDoubleClick={autoFit}
        >
          <div
            ref={hostRef}
            className={styles.canvasHost}
            role="img"
            aria-label={ariaLabel || `กราฟ KLineChart Full Option ${symbol} ${timeframe}`}
          />

          {activeTool !== 'cursor' && activeToolMeta && (
            <div className={styles.toolHint}>
              <span>
                <b style={{ color: activeToolMeta.accent }}>{activeToolMeta.name}</b> · {activeToolMeta.usage}
              </span>
              {activeTool === 'simpleAnnotation' && (
                <input
                  type="text"
                  className={styles.noteInput}
                  value={noteText}
                  maxLength={32}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="พิมพ์โน้ต..."
                  aria-label="ข้อความปักหมุดบนกราฟ"
                />
              )}
              <button type="button" className={styles.hintEsc} onClick={() => setActiveTool('cursor')}>ยกเลิก (ESC)</button>
            </div>
          )}

          {scanning && (
            <div className={styles.scanPulse} role="status">
              <span className={styles.scanDot} />
              <span>{scanMessage || 'AI กำลังสแกนโครงสร้างราคาและแนวรับ–แนวต้าน…'}</span>
            </div>
          )}

          <div className={styles.scaleMicroBar} role="group" aria-label="ปรับสเกลแกนราคา">
            <button
              type="button"
              className={`${styles.microBtn} ${scaleType === 'percentage' ? styles.microBtnActive : ''}`}
              onClick={() => setScaleType((s) => (s === 'percentage' ? 'normal' : 'percentage'))}
              title="สเกลเปอร์เซ็นต์ (%)"
            >%</button>
            <button
              type="button"
              className={`${styles.microBtn} ${scaleType === 'log' ? styles.microBtnActive : ''}`}
              onClick={() => setScaleType((s) => (s === 'log' ? 'normal' : 'log'))}
              title="สเกล Logarithmic (เหมาะดูเทรนด์ระยะยาว)"
            >log</button>
            <button
              type="button"
              className={`${styles.microBtn} ${styles.microBtnAuto}`}
              onClick={autoFit}
              title="Auto-Fit จัดระยะกราฟพอดีจอ"
            >auto</button>
          </div>

          {!dataList.length && (
            <div className={styles.emptyOverlay} role="status">
              {loading ? `กำลังโหลดแท่งราคา ${symbol} (${timeframe})…` : emptyText}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
