// Sector taxonomy for SET100 / mai leaders & Regional/Thematic taxonomy for Thai DR instruments.
export const THAI_SECTOR_GROUPS = [
  {
    id: 'energy',
    label: 'พลังงาน & สาธารณูปโภค (Energy & Utilities)',
    shortLabel: 'พลังงาน & ไฟฟ้า',
    symbols: ['PTT', 'PTTEP', 'TOP', 'BCP', 'OR', 'GULF', 'GPSC', 'BGRIM', 'EGCO', 'RATCH', 'BANPU', 'EA', 'SPRC', 'IRPC'],
  },
  {
    id: 'banking',
    label: 'ธนาคาร & การเงิน (Banking & Finance)',
    shortLabel: 'แบงก์ & ลีสซิ่ง',
    symbols: ['KBANK', 'SCB', 'BBL', 'KTB', 'TTB', 'TISCO', 'KKP', 'MTC', 'SAWAD', 'TIDLOR', 'KTC', 'AEONTS', 'BAM', 'JMT'],
  },
  {
    id: 'ict_tech',
    label: 'สื่อสาร & เทคโนโลยี (ICT & Electronics)',
    shortLabel: 'สื่อสาร & อิเล็กฯ',
    symbols: ['ADVANC', 'TRUE', 'DELTA', 'HANA', 'KCE', 'CCET', 'COM7', 'SYNEX', 'JMART', 'BBIK', 'BE8'],
  },
  {
    id: 'commerce',
    label: 'ค้าปลีก & พาณิชย์ (Commerce & Retail)',
    shortLabel: 'ค้าปลีก & บริโภค',
    symbols: ['CPALL', 'CPAXT', 'CRC', 'HMPRO', 'GLOBAL', 'DOHOME', 'BJC', 'CBG', 'OSP', 'ICHI', 'SAPPE', 'M'],
  },
  {
    id: 'health_tourism',
    label: 'โรงพยาบาล & ท่องเที่ยว (Healthcare & Tourism)',
    shortLabel: 'รพ. & ท่องเที่ยว',
    symbols: ['BDMS', 'BH', 'BCH', 'CHG', 'PR9', 'AOT', 'MINT', 'CENTEL', 'ERW', 'BA', 'AAV', 'BEM', 'BTS'],
  },
  {
    id: 'property_ind',
    label: 'นิคม อสังหา & วัสดุก่อสร้าง (Property & Industrial)',
    shortLabel: 'อสังหา & นิคม',
    symbols: ['CPN', 'AWC', 'LH', 'AP', 'SPALI', 'SIRI', 'SC', 'WHA', 'AMATA', 'SCC', 'SCGP', 'IVL', 'PTTGC', 'CK', 'STEC'],
  },
  {
    id: 'food_agro',
    label: 'อาหาร & เกษตรส่งออก (Food & Agribusiness)',
    shortLabel: 'อาหาร & ส่งออก',
    symbols: ['CPF', 'BTG', 'TU', 'ITC', 'GFPT', 'KSL', 'STA', 'STGT', 'TFG', 'NER'],
  },
];

export const DR_THEME_GROUPS = [
  {
    id: 'us_ai_tech',
    label: 'US AI Chips & Mega-Cap Tech (อเมริกาเทค)',
    shortLabel: 'US AI & Mega Tech',
    symbols: ['NVDA80', 'AAPL80', 'MSFT80', 'GOOG80', 'META80', 'AMZN80', 'AMD80', 'AVGO80', 'TSLA80', 'NFLX80', 'PLTR80', 'SMCI80', 'TSM80', 'ARM80'],
  },
  {
    id: 'us_consumer',
    label: 'US Consumer, Health & Travel (แบรนด์โลก)',
    shortLabel: 'แบรนด์โลก & สุขภาพ',
    symbols: ['KO80', 'PEP80', 'SBUX80', 'NKE80', 'BKNG80', 'COST80', 'LLY80', 'JPM80', 'BRKB80', 'MA80', 'V80'],
  },
  {
    id: 'hk_china',
    label: 'China & Hong Kong Leaders (จีน & ฮ่องกง)',
    shortLabel: 'จีน & ฮ่องกง',
    symbols: ['BABA80', 'TENCENT80', 'BYDCOM80', 'XIAOMI80', 'MEITUAN80', 'PINGAN80', 'NETEASE80', 'TRIPCOM80', 'BIDU80', 'JD80', 'POPMART80', 'NDX01'],
  },
  {
    id: 'jp_eu_asia',
    label: 'Japan, Europe & Global Semi (ญี่ปุ่น & ยุโรป)',
    shortLabel: 'ญี่ปุ่น & ยุโรป',
    symbols: ['ASML01', 'LVMH01', 'SONY80', 'TOYOTA80', 'UNIQLO80', 'NINTENDO80', 'E1VFVN3001', 'FUEVFVND01'],
  },
];

const THAI_SYM_MAP = new Map();
for (const group of THAI_SECTOR_GROUPS) {
  for (const sym of group.symbols) THAI_SYM_MAP.set(sym, group);
}

const DR_SYM_MAP = new Map();
for (const group of DR_THEME_GROUPS) {
  for (const sym of group.symbols) DR_SYM_MAP.set(sym, group);
}

export function resolveThaiSector(symbol, providerCode = null, providerLabel = null) {
  const clean = String(symbol || '').trim().toUpperCase();
  const group = THAI_SYM_MAP.get(clean);
  if (group) return { id: group.id, label: group.label, shortLabel: group.shortLabel };
  if (providerCode || providerLabel) {
    return {
      id: String(providerCode || 'other').toLowerCase(),
      label: providerLabel || providerCode || 'กลุ่มอื่นๆ SET',
      shortLabel: providerLabel || providerCode || 'SET อื่นๆ',
    };
  }
  return { id: 'other', label: 'SET100 / mai อื่นๆ', shortLabel: 'SET อื่นๆ' };
}

export function resolveDrTheme(symbol, name = '') {
  const clean = String(symbol || '').trim().toUpperCase();
  const group = DR_SYM_MAP.get(clean);
  if (group) return { id: group.id, label: group.label, shortLabel: group.shortLabel };
  if (clean.endsWith('01') || /vietnam|vn/i.test(name)) {
    return { id: 'jp_eu_asia', label: 'Asia / Global ETF DR', shortLabel: 'เอเชีย & ETF' };
  }
  if (/hk|china|hkex|baba|tencent|meituan/i.test(name)) {
    return { id: 'hk_china', label: 'China & Hong Kong Leaders', shortLabel: 'จีน & ฮ่องกง' };
  }
  return { id: 'us_ai_tech', label: 'Global & US Equities DR', shortLabel: 'หุ้นโลก DR' };
}
