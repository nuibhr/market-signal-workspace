import {EVENT_LABELS,MARKET_LABELS} from './view.mjs';

const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/;

export function isThaiText(text) {
  return THAI_CHAR_REGEX.test(text || '');
}

export function cleanNewsTitle(title) {
  if (typeof title !== 'string') return '';
  return title
    .replace(/\[\s*(?:มีคลิป|คลิป|ชมคลิป|ด่วน|LIVE|สด|อัปเดต|update).*?\]/gi, '')
    .replace(/\(\s*(?:มีคลิป|คลิป|ชมคลิป|ด่วน|LIVE|สด|อัปเดต|update).*?\)/gi, '')
    .replace(/\|\s*(?:ข่าวหุ้นธุรกิจออนไลน์|ข่าวหุ้นธุรกิจ|Kaohoon|InfoQuest|อินโฟเควสท์|CNBC).*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tradeReference(event) {
  const ledger=event.ledger||(event.mode==='daytrade'?'daytrade':event.signalId?'swing':null);
  const tradeId=ledger==='daytrade'?event.tradeId||(event.mode==='daytrade'?event.id?.replace(/:(plan|entry|exit|review|expired)$/,''):null):ledger==='swing'?event.signalId:null;
  return ['daytrade','swing'].includes(ledger)&&tradeId&&MARKET_LABELS[event.market]?{ledger,tradeId,market:event.market}:null;
}

export function eventLabel(event) {
  if(event.type==='GM_BROADCAST')return 'ประกาศจาก GM';
  if(event.type==='NEWS')return event.breaking?'Breaking News':event.publicHeadline?'ข่าวตลาดใหม่':'ข่าวสำคัญ';
  if(event.type==='INTRADAY_PLAN')return event.triggerLabel||'แผนหุ้นระหว่างวัน';
  if(event.type==='TARGET')return (event.ledger==='swing'||event.signalId)?'ถึง TP1 · ปิดบางส่วน':event.mode==='daytrade'?'ถึง TP · ปิดไม้':'ถึง TP';
  return EVENT_LABELS[event.type]||event.type;
}

export function eventSpeech(event) {
  if(event.type==='GM_BROADCAST') {
    const body = String(event.body || '').trim();
    if (!body) return null;
    const rawAlias = String(event.alias || 'หนุ่ย').trim().replace(/^(?:GM|จีเอ็ม)\s*/i, '');
    const speakerName = !rawAlias || rawAlias === 'ทีมงาน' ? 'หนุ่ย' : rawAlias;
    return `จีเอ็ม${speakerName} บอกว่า[[PAUSE:500]]${body}`;
  }
  if(event.type==='NEWS') {
    if(!isThaiText(event.title)) return null;
    const clean = cleanNewsTitle(event.title) || event.title;
    return event.breaking ? `อัพเดทด่วน ${clean}` : `อัพเดท ${clean}`;
  }
  if(typeof event.speechText==='string'&&event.speechText.trim()) {
    const raw = event.speechText.trim();
    return raw.startsWith('แผนหุ้น') ? raw : `แผนหุ้น ${raw}`;
  }
  const sym = event.spokenName || event.symbol || 'ตัวนี้';
  if(event.type === 'ENTRY') {
    return `แผนหุ้น ${sym} ${event.side==='SHORT'?'ฝั่ง SHORT ':'จุดซื้อ'}มาแล้วนะ แถว ${event.price??'นี้'}`;
  }
  if(event.type === 'TARGET') {
    return `แผนหุ้น ${sym} ถึงเป้าทำกำไรแล้วนะ ใครมีของอย่าลืมล็อคกำไร`;
  }
  if(event.type === 'STOP') {
    return `แผนหุ้น ${sym} เตือนหลุดจุดคัทแล้ว คุมความเสี่ยงกันด้วย`;
  }
  if(event.type === 'EXIT') {
    return `แผนหุ้น ${sym} จบแผนแล้วนะ`;
  }
  return `แผนหุ้น ${sym} ${event.side||''} ${eventLabel(event)} แถว ${event.price??''}`.replace(/\s+/g,' ').trim();
}

export function countedTrade(record,ledger) {
  return Number.isFinite(record.netR)&&(ledger==='daytrade'?record.status==='CLOSED':['STOP','CLOSED'].includes(record.status));
}

export const recordStatus={WAITING:'รอยืนยันเข้า',OPEN:'เข้าแล้ว · ยังติดตาม',RUNNER:'ปิดบางส่วน · ยังติดตาม',CLOSED:'ปิดครบแล้ว',STOP:'ปิดครบที่ Stop',REVIEW:'พักผล · ต้องตรวจข้อมูล',EXPIRED:'หมดอายุ · ไม่ได้เข้า'};
