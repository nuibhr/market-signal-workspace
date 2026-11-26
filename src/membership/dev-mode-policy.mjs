const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function parseHostname(hostHeader) {
  const raw = String(hostHeader || '').split(',')[0].trim();
  if (!raw) return '';
  if (raw.startsWith('[')) {
    const end = raw.indexOf(']');
    return end > 0 ? raw.slice(0, end + 1).toLowerCase() : '';
  }
  return raw.split(':')[0].toLowerCase();
}

export function isLocalDevEnvironment(env = process.env) {
  if (env.LOCAL_DEV_MODE !== 'true') return false;
  if (env.STORAGE_PROVIDER && env.STORAGE_PROVIDER !== 'sqlite') return false;
  if (env.APP_ORIGIN) {
    try {
      const origin = new URL(env.APP_ORIGIN);
      if (origin.protocol !== 'http:' || !LOOPBACK_HOSTS.has(origin.hostname)) return false;
    } catch {
      return false;
    }
  }
  if (env.LINE_REDIRECT_URI) {
    try {
      const cb = new URL(env.LINE_REDIRECT_URI);
      if (cb.protocol !== 'http:' || !LOOPBACK_HOSTS.has(cb.hostname)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export function isLocalDevRequest(request, env = process.env) {
  if (!isLocalDevEnvironment(env)) return false;
  try {
    const url = new URL(request.url);
    if (url.protocol !== 'http:' || !LOOPBACK_HOSTS.has(url.hostname)) return false;
    const forwardedHost = request.headers?.get?.('x-forwarded-host');
    if (forwardedHost && !LOOPBACK_HOSTS.has(parseHostname(forwardedHost))) return false;
    const forwardedProto = request.headers?.get?.('x-forwarded-proto');
    if (forwardedProto && forwardedProto !== 'http') return false;
    const hostHeader = request.headers?.get?.('host');
    if (hostHeader && !LOOPBACK_HOSTS.has(parseHostname(hostHeader))) return false;
    return true;
  } catch {
    return false;
  }
}

export function isLocalDevHeaders(headerStore, env = process.env) {
  if (!isLocalDevEnvironment(env)) return false;
  try {
    const forwardedHost = headerStore?.get?.('x-forwarded-host');
    if (forwardedHost && !LOOPBACK_HOSTS.has(parseHostname(forwardedHost))) return false;
    const forwardedProto = headerStore?.get?.('x-forwarded-proto');
    if (forwardedProto && forwardedProto !== 'http') return false;
    const host = headerStore?.get?.('host');
    return Boolean(host && LOOPBACK_HOSTS.has(parseHostname(host)));
  } catch {
    return false;
  }
}

export const DEV_PROFILES = [
  {
    id: 'super_admin',
    group: 'admin',
    label: '👑 Super Admin (Owner)',
    badge: 'FULL SYSTEM + PRO VIP',
    description: 'ดูหลังบ้านครบทุกส่วน (Payments, Affiliates 30%, Partner Leads, EOD Sync, Coach) + สิทธิ์ใช้งานทุกตลาด 5 ตลาด',
    redirect: '/admin',
  },
  {
    id: 'asl_kaija',
    group: 'admin',
    label: '🐔 ทีม ASL ไก่จ๋า (050)',
    badge: 'BROKER TEAM',
    description: 'เข้าหลังบ้านเฉพาะเคสลูกค้าเปิดพอร์ตทีม ASL ไก่จ๋า (050)',
    redirect: '/admin',
  },
  {
    id: 'asl_mira',
    group: 'admin',
    label: '✨ ทีม ASL Mira (050)',
    badge: 'BROKER TEAM',
    description: 'เข้าหลังบ้านเฉพาะเคสลูกค้าเปิดพอร์ตทีม ASL Mira (050)',
    redirect: '/admin',
  },
  {
    id: 'asl_toke',
    group: 'admin',
    label: '🔥 ทีม ASL Toke (050)',
    badge: 'BROKER TEAM',
    description: 'เข้าหลังบ้านเฉพาะเคสลูกค้าเปิดพอร์ตทีม ASL Toke (050)',
    redirect: '/admin',
  },
  {
    id: 'asl_all',
    group: 'admin',
    label: '⚡ บล.เอเอสแอล รวม (050)',
    badge: 'BROKER ADMIN',
    description: 'เข้าหลังบ้านดูเคสลูกค้า บล.เอเอสแอล (050) ทั้งหมด',
    redirect: '/admin',
  },
  {
    id: 'trinity',
    group: 'admin',
    label: '🌟 บล.ทรีนีตี้ (022)',
    badge: 'BROKER ADMIN',
    description: 'เข้าหลังบ้านดูเฉพาะเคสลูกค้า บล.ทรีนีตี้ (022)',
    redirect: '/admin',
  },
  {
    id: 'pi',
    group: 'admin',
    label: '🥧 บล.พาย (003)',
    badge: 'BROKER ADMIN',
    description: 'เข้าหลังบ้านดูเฉพาะเคสลูกค้า บล.พาย (003)',
    redirect: '/admin',
  },
  {
    id: 'affiliate',
    group: 'admin',
    label: '🤝 Affiliate Partner (30%)',
    badge: 'PARTNER 30%',
    description: 'ทดสอบหน้าแดชบอร์ดพันธมิตร เช็กยอดคนแนะนำและค่าคอมมิชชัน 30%',
    redirect: '/admin',
  },
  {
    id: 'customer_vip',
    group: 'customer',
    label: '🔥 ลูกค้าจริง PRO VIP',
    badge: '5 ตลาด + TELEGRAM VIP',
    description: 'บัญชีสมาชิกจริง (ไม่ใช่ Demo) เปิดครบ 5 ตลาด, เสียงเตือน, AI 50 คำถาม/วัน, Community & TFEX',
    redirect: '/markets',
  },
  {
    id: 'customer_trial',
    group: 'customer',
    label: '🎁 ลูกค้าจริง ทดลอง 7 วัน (เต็มสิทธิ์เว็บ)',
    badge: '5 ตลาด · 8 หุ้น · ยกเว้น TG',
    description: 'บัญชีสมาชิกจริงช่วงทดลอง 7 วันเต็มสิทธิ์บนเว็บ (ครบ 5 ตลาด, 8 หุ้น/รอบ, เสียงเตือน, AI 10 ครั้ง/วัน · ยกเว้น Telegram VIP)',
    redirect: '/account',
  },
  {
    id: 'customer_new',
    group: 'customer',
    label: '👤 ลูกค้าจริง สมาชิกใหม่',
    badge: 'ทดสอบ STRIPE & TRIAL',
    description: 'บัญชีใหม่พร้อมกดเริ่มทดลอง 7 วันเต็มสิทธิ์บนเว็บ, กดจ่าย Stripe Test (159฿/399฿), กรอกโค้ดแนะนำ และส่งฟอร์มเปิดพอร์ต',
    redirect: '/account',
  },
  {
    id: 'customer_expired',
    group: 'customer',
    label: '🔒 ลูกค้าจริง สิทธิหมดอายุ',
    badge: 'ทดสอบต่ออายุ',
    description: 'จำลองบัญชีสมาชิกจริงที่หมดอายุแล้ว เพื่อดูหน้าจอเตือนต่ออายุและการจ่ายเงิน',
    redirect: '/account',
  },
];
