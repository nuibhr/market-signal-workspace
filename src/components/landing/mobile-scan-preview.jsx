'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bookmark, ScanLine } from 'lucide-react';
import { lineLoginHref } from '../../membership/return-path.mjs';
import { isLineBrowser } from '../../membership/liff-client.mjs';
import { readPublicScanSample } from '../../market-data/public-scan-client.mjs';
import { scanDeskHref } from '../../markets/market-pages.mjs';
import InstrumentLogo from '../monitor/instrument-logo.jsx';

const markets = { thai: 'หุ้นไทย', dr: 'DR', us: 'หุ้นสหรัฐฯ' };
const dateFormat = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric', month: 'short', year: '2-digit', timeZone: 'Asia/Bangkok',
});
const changeFormat = new Intl.NumberFormat('th-TH', {
  signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2,
});

function ScanCard({ market, active }) {
  const [sample, setSample] = useState(undefined);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    async function read() {
      try {
        const row = await readPublicScanSample(market, controller.signal);
        if (!controller.signal.aborted) setSample(row);
      } catch {
        if (!controller.signal.aborted) setSample(null);
      }
    }
    read();
    return () => controller.abort();
  }, [active, market, attempt]);

  const change = sample?.data?.changePct;
  const asOf = Date.parse(sample?.timestamps?.dataAsOf);
  const freshness = { FRESH: 'ข้อมูลรอบล่าสุด', STALE: 'ข้อมูลย้อนหลัง' }[sample?.status?.freshness] ?? 'ยังไม่ยืนยันความสดของข้อมูล';
  return (
    <div className="ng-scan-result" aria-live="polite" aria-busy={sample === undefined}>
      {sample ? <>
        <div className="ng-scan-quote" data-scan-sample>
          <InstrumentLogo asset={{ market, symbol: sample.instrument.symbol }} />
          <strong>{sample.instrument.symbol}</strong>
          <div className="ng-scan-change" data-direction={change > 0 ? 'up' : change < 0 ? 'down' : undefined}>
            <b>{Number.isFinite(change) ? changeFormat.format(change) + '%' : '—'}</b>
            <small>เทียบปิดก่อนหน้า</small>
          </div>
        </div>
        <p>{freshness}{Number.isFinite(asOf) && <> · ณ {dateFormat.format(asOf)}</>}</p>
      </> : sample === undefined ? <p>กำลังโหลดตัวอย่าง{markets[market]}…</p> : <>
        <p>ยังไม่มีผลสแกน{markets[market]}ให้แสดง</p>
        <button type="button" className="ng-scan-retry" onClick={() => { setSample(undefined); retry(n => n + 1); }}>ลองโหลดอีกครั้ง</button>
      </>}
    </div>
  );
}

function MarketPreview({ active }) {
  const [market, setMarket] = useState('thai');
  const [session, setSession] = useState(null);
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    fetch('/api/auth/line/liff', { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(data => { if (!controller.signal.aborted) setSession(data); })
      .catch(() => {});
    return () => controller.abort();
  }, [active]);
  const desk = scanDeskHref(market);
  return <>
    <div className="ng-scan-sheet">
      <h2><ScanLine size={17} aria-hidden="true" /> ตัวอย่างผลสแกน</h2>
      <div role="group" aria-label="เลือกตลาดสำหรับตัวอย่าง" className="ng-scan-markets">
        {Object.entries(markets).map(([id, label]) =>
          <button key={id} type="button" aria-pressed={market === id} onClick={() => setMarket(id)}>{label}</button>)}
      </div>
      <ScanCard key={market} market={market} active={active} />
      <Link className="ng-scan-desk" href={desk}>{market === 'us' && session?.authenticated === false ? 'ดูสิทธิ์หน้าสแกนหุ้นสหรัฐฯ' : 'ดูหน้าสแกน' + markets[market]} <ArrowRight size={17} /></Link>
    </div>
    {session?.authenticated ?
      <Link className="ng-scan-member" href="/account">ดูบัญชีและสิทธิ์สมาชิก <ArrowRight size={15} /></Link> :
      <div className="ng-scan-consent">
        <h2><Bookmark size={16} aria-hidden="true" /> อยากเก็บหุ้นไว้ดูครั้งหน้า?</h2>
        <p>ใช้รหัสผู้ใช้ ชื่อ และรูปโปรไฟล์จาก LINE เพื่อเก็บหุ้นโปรดตามบัญชี</p>
        {session?.configured === false ? <small>เข้าสู่ระบบ LINE ยังไม่พร้อม · ดูตัวอย่างได้ตามปกติ</small> :
          <a href={lineLoginHref(desk)} onClick={event => {
            if (session?.enabled && isLineBrowser(navigator.userAgent, window.location.search)) {
              event.preventDefault();
              window.location.assign('/' + market + '?lineLogin=1');
            }
          }}>เข้าสู่ระบบด้วย LINE <ArrowRight size={16} /></a>}
      </div>}
  </>;
}

export default function MobileScanPreview() {
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 768px)');
    const update = () => setMobile(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return <section id="scan-preview" className="ng-scan-preview" aria-labelledby="scan-title">
    <h1 id="scan-title">สแกนหุ้น<span>ก่อนเปิดกราฟ</span></h1>
    <p className="ng-scan-intro">เลือกตลาดที่สนใจ ดูตัวอย่างได้ก่อนสมัคร</p>
    <MarketPreview active={mobile} />
  </section>;
}
