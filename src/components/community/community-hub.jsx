'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAdminResource } from '../admin/use-admin-resource.mjs';
import { advanceIncomingCursor } from '../../community/updates.mjs';
import { createCommunityWriter, sendCommunityMutation } from '../../community/writer.mjs';

const TEAMS = { marketing: 'บัญชีและแพ็กเกจ', analyst: 'ข้อมูลและแผน' };
const STATUS = { pending: 'รับเรื่องแล้ว', review: 'กำลังตรวจ', answered: 'ตอบแล้ว', closed: 'ปิดเรื่อง' };
const ROOM_LABELS = {
  all: 'ทุกห้อง',
  tfex: 'TFEX',
  thai: 'หุ้นไทย',
  dr: 'DR80',
  us: 'US & ETF',
  forex: 'Forex',
  lounge: 'ห้องนักออม',
};
const IDEA_STATUS_LABELS = {
  active: 'กำลังติดตาม',
  hit_tp: '🎯 ถึงเป้า TP',
  hit_sl: '🛑 แตะ SL',
  closed: 'ปิดแผนแล้ว',
};
const ERRORS = {
  LOGIN_REQUIRED: 'กรุณาเข้าสู่ระบบด้วย LINE อีกครั้ง',
  MEMBERSHIP_REQUIRED: 'สิทธิห้องสมาชิกและฟีดเต็มรูปแบบเปิดให้สมาชิก PRO VIP / พอร์ตพันธมิตร',
  FORBIDDEN: 'บัญชีนี้ไม่มีสิทธิทำรายการนี้',
  CHANNEL_NOT_FOUND: 'ไม่พบหัวข้อ หรือสิทธิการเข้าถึงเปลี่ยนแล้ว',
  THREAD_CLOSED: 'หัวข้อนี้ปิดแล้ว เปิดหัวข้อใหม่หากต้องการคุยต่อ',
  ROOM_LOCKED: 'ห้องนี้พักการส่งข้อความชั่วคราว',
  COMMUNITY_CHANGED: 'ข้อมูลเปลี่ยนแล้ว กรุณารีเฟรชก่อนทำรายการ',
  OPERATION_CONFLICT: 'รายการนี้เคยส่งด้วยข้อมูลอื่น กรุณารีเฟรชตรวจข้อความ',
  INVALID_COMMUNITY_INPUT: 'ตรวจข้อความและความยาวอีกครั้ง',
  INVALID_CURSOR: 'อ่านสถานะไม่สำเร็จ กรุณารีเฟรช',
  RATE_LIMITED: 'ทำรายการถี่เกินไป กรุณารอสักครู่',
  DEMO_READ_ONLY: 'โหมด Demo อ่านได้อย่างเดียว กรุณาเข้าสู่ระบบด้วย LINE',
  IDEA_NOT_FOUND: 'ไม่พบแผนเทรดนี้ หรือถูกลบไปแล้ว',
  INVALID_STATUS: 'สถานะไม่ถูกต้อง',
};

const time = value => new Date(value).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' });
const symbolHref = (market, symbol) => {
  if (market === 'tfex') return `/tfex?symbol=${encodeURIComponent(symbol)}`;
  if (market === 'thai') return `/thai?symbol=${encodeURIComponent(symbol)}`;
  if (market === 'dr') return `/dr?symbol=${encodeURIComponent(symbol)}`;
  if (market === 'us') return `/us?symbol=${encodeURIComponent(symbol)}`;
  return `/markets`;
};

function Pager({ data, pageSize = 7, onPage }) {
  const count = Math.ceil((data?.total || 0) / pageSize) || 1;
  return (
    <div className="community-pager">
      <button className="account-secondary" disabled={!data || data.page <= 1} onClick={() => onPage(data.page - 1)}>ก่อนหน้า</button>
      <span>หน้า {data?.page || 1} / {count}</span>
      <button className="account-secondary" disabled={!data || data.page >= count} onClick={() => onPage(data.page + 1)}>ถัดไป</button>
    </div>
  );
}

function Notice({ resource }) {
  return resource.error
    ? <p className="account-alert error" role="alert">{ERRORS[resource.error] || 'โหลดข้อมูลไม่สำเร็จ'} <button className="account-secondary" onClick={resource.reload}>ลองใหม่</button></p>
    : resource.loading && !resource.data
      ? <p role="status">กำลังโหลด…</p>
      : null;
}

function usePolling(resource) {
  useEffect(() => {
    const poll = () => { if (document.visibilityState === 'visible') resource.reload(); };
    const timer = setInterval(poll, 30000);
    document.addEventListener('visibilitychange', poll);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', poll); };
  }, [resource.reload]);
}

function RetryPending({ busy, retryAt, retry }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    if (!retryAt) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [retryAt]);
  const seconds = Math.max(0, Math.ceil((retryAt - now) / 1000));
  return <button className="account-secondary" disabled={busy || seconds > 0} onClick={retry}>{seconds > 0 ? `ลองรายการเดิมได้ใน ${seconds} วินาที` : 'ลองรายการเดิมอีกครั้ง'}</button>;
}

export default function CommunityHub({ team = false }) {
  const [mode, setMode] = useState(team ? 'support' : 'ideas'); // 'ideas' | 'rooms' | 'support'
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [notice, setNotice] = useState('');
  const [revision, setRevision] = useState(0);
  const [{ busy, uncertain, error, retryAt }, setWriteState] = useState({ busy: false, uncertain: false, error: '', retryAt: 0 });
  const writer = useRef(null);
  const incoming = useRef(null);

  const overview = useAdminResource(`/api/community?team=${team ? '1' : '0'}&page=${page}`);
  usePolling(overview);

  useEffect(() => {
    if (!overview.data) return;
    const update = advanceIncomingCursor(incoming.current, overview.data.incomingCursor);
    if (update.hasNew) setNotice('มีข้อความใหม่ในพื้นที่ของคุณ');
    incoming.current = update.cursor;
  }, [overview.data]);

  if (!writer.current) {
    writer.current = createCommunityWriter({
      onChange: state => {
        setWriteState(state);
        if (state.busy) setNotice('');
        else if (state.error) { overview.reload(); setRevision(n => n + 1); }
      },
      onConfirmed: (_payload, body) => {
        overview.reload();
        setRevision(n => n + 1);
        setNotice(body.action === 'send' || body.action === 'create-thread' ? 'บันทึกข้อความแล้ว' : 'บันทึกรายการแล้ว');
      },
    });
  }

  const write = (body, onSuccess) => writer.current.write(body, onSuccess);
  const disabled = busy || uncertain;
  const data = overview.data;

  return (
    <div className="community-hub">
      {notice && (
        <div className="community-notice" role="status">
          <span>{notice}</span>
          <button className="account-secondary" onClick={() => setNotice('')}>ปิด</button>
        </div>
      )}
      {error && (
        <div className="account-alert error" role="alert">
          {ERRORS[error] || (uncertain ? 'ยังไม่ได้รับคำยืนยันจากเซิร์ฟเวอร์' : 'ทำรายการไม่สำเร็จ กรุณาตรวจข้อมูลอีกครั้ง')}
          {uncertain && (
            <>
              <p>เก็บรายการเดิมไว้แล้ว กดลองอีกครั้งเพื่อยืนยันผลก่อนส่งรายการใหม่</p>
              <RetryPending busy={busy} retryAt={retryAt} retry={() => writer.current.retry()} />
            </>
          )}
        </div>
      )}
      <Notice resource={overview} />

      {data && (
        <>
          {data.access.team && (
            <p>
              <Link className="account-secondary" href={team ? '/community' : '/team'}>
                {team ? 'กลับพื้นที่ของฉัน' : 'เปิดกล่องงานทีม'}
              </Link>
            </p>
          )}

          {!team && (
            <div className="community-mode-tabs" role="tablist" aria-label="โหมดการใช้งานชุมชน">
              <button type="button" role="tab" aria-selected={mode === 'ideas'} className={`community-mode-tab${mode === 'ideas' ? ' active' : ''}`} onClick={() => setMode('ideas')}>
                💡 ฟีดไอเดียเทรด &amp; TFEX
              </button>
              <button type="button" role="tab" aria-selected={mode === 'rooms'} className={`community-mode-tab${mode === 'rooms' ? ' active' : ''}`} onClick={() => setMode('rooms')}>
                💬 ห้องแชทสดตามตลาด ({data.rooms.reduce((s, r) => s + (r.unread || 0), 0)} ใหม่)
              </button>
              <button type="button" role="tab" aria-selected={mode === 'support'} className={`community-mode-tab${mode === 'support' ? ' active' : ''}`} onClick={() => setMode('support')}>
                🎧 คุยส่วนตัวกับทีม ({data.threads.length})
              </button>
            </div>
          )}

          {!team && mode === 'ideas' && (
            <TradeIdeasFeed access={data.access} onNotice={setNotice} />
          )}

          {(team || mode === 'rooms' || mode === 'support') && (
            <div className="community-layout">
              <aside className="community-sidebar">
                {!team && mode === 'rooms' && (
                  <section className="account-card">
                    <h2>ห้องสมาชิก</h2>
                    <p className="community-help">แลกเปลี่ยนอย่างสุภาพ ไม่แชร์คีย์หรือข้อมูลบัญชีส่วนตัว</p>
                    {data.access.rooms ? data.rooms.map(room => (
                      <button
                        className={`community-channel${selected?.kind === 'room' && selected.id === room.id ? ' selected' : ''}`}
                        key={room.id}
                        onClick={() => setSelected({ kind: 'room', id: room.id })}
                        aria-pressed={selected?.kind === 'room' && selected.id === room.id}
                      >
                        <strong>{room.name}{room.locked ? ' · พักการส่ง' : ''}</strong>
                        <small>{room.description}</small>
                        {room.unread > 0 && <span className="community-unread">ยังไม่อ่าน {room.unread}</span>}
                      </button>
                    )) : (
                      <p>ห้องเปิดให้สมาชิก PRO VIP / พอร์ตพันธมิตร <Link href="/account">ตรวจสิทธิของฉัน</Link></p>
                    )}
                  </section>
                )}

                {(team || mode === 'support') && (
                  <>
                    <section className="account-card">
                      <h2>{team ? 'กล่องงานที่รับผิดชอบ' : 'คุยส่วนตัวกับทีม'}</h2>
                      <p className="community-help">
                        {team ? 'เฉพาะหัวข้อในทีมที่มีสิทธิ เข้าดูและตอบได้จากรายการนี้' : 'มีเพียงคุณ ทีมที่รับเรื่อง และแอดมินที่อ่านได้'}
                      </p>
                      {data.threads.map(thread => (
                        <button
                          key={thread.id}
                          className={`community-channel${selected?.kind === 'thread' && selected.id === thread.id ? ' selected' : ''}`}
                          onClick={() => setSelected({ kind: 'thread', id: thread.id })}
                          aria-pressed={selected?.kind === 'thread' && selected.id === thread.id}
                        >
                          <strong>{thread.subject}</strong>
                          <small>{team ? `${thread.memberName} · ` : ''}{TEAMS[thread.team]} · {STATUS[thread.status]}</small>
                          {thread.unread > 0 && <span className="community-unread">ยังไม่อ่าน {thread.unread}</span>}
                        </button>
                      ))}
                      {!data.threads.length && <p className="account-empty">ยังไม่มีหัวข้อ</p>}
                      <Pager data={data} onPage={setPage} />
                    </section>
                    {!team && <NewThread disabled={disabled} write={write} onCreated={id => setSelected({ kind: 'thread', id })} />}
                  </>
                )}
              </aside>

              <section className="community-conversation">
                {selected ? (
                  <Channel
                    key={`${selected.kind}:${selected.id}`}
                    selected={selected}
                    revision={revision}
                    write={write}
                    disabled={disabled}
                    onRead={overview.reload}
                  />
                ) : (
                  <div className="account-card community-welcome">
                    <h2>{team ? 'เลือกหัวข้อเพื่อดูแลสมาชิก' : mode === 'rooms' ? 'เลือกห้องตลาดที่ต้องการคุย' : 'เลือกหัวข้อ หรือเปิดหัวข้อกับทีม'}</h2>
                    <p>ข้อความเก็บในระบบเดียวกับบัญชี LINE ของคุณ การแจ้งข้อความใหม่ทำงานขณะเปิดหน้านี้</p>
                    <p>ความเห็นในห้องสมาชิกไม่ได้เป็นคำสั่งซื้อขายหรือผลสแกนของ AutoPick</p>
                  </div>
                )}
              </section>
            </div>
          )}

          {team && data.access.admin && <CommunityAdmin revision={revision} write={write} disabled={disabled} />}
        </>
      )}
    </div>
  );
}

function TradeIdeasFeed({ access, onNotice }) {
  const [roomFilter, setRoomFilter] = useState('all');
  const [sort, setSort] = useState('pinned');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showComposer, setShowComposer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [commentBody, setCommentBody] = useState('');

  const [form, setForm] = useState({
    roomId: 'tfex',
    market: 'tfex',
    symbol: 'S50Z26',
    direction: 'LONG',
    timeframe: '1d',
    entryPrice: '',
    stopLoss: '',
    targetPrice: '',
    title: '',
    thesis: '',
  });

  // Auto-open & prefill composer when navigated from TFEX Terminal (?compose=1&...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('compose') === '1') {
      setShowComposer(true);
      const r = params.get('roomId') || params.get('market') || 'tfex';
      setForm({
        roomId: ROOM_LABELS[r] ? r : 'tfex',
        market: params.get('market') || 'tfex',
        symbol: (params.get('symbol') || 'S50Z26').toUpperCase(),
        direction: ['LONG', 'SHORT', 'NEUTRAL'].includes(params.get('direction')) ? params.get('direction') : 'LONG',
        timeframe: params.get('timeframe') || '1d',
        entryPrice: params.get('entry') || '',
        stopLoss: params.get('sl') || '',
        targetPrice: params.get('tp') || '',
        title: params.get('title') || '',
        thesis: params.get('thesis') || '',
      });
    }
  }, []);

  const queryParams = new URLSearchParams({
    roomId: roomFilter,
    sort,
    q: search,
    bookmarked: bookmarkedOnly ? '1' : '0',
    page: String(page),
  });
  const feed = useAdminResource(`/api/community/ideas?${queryParams.toString()}`);

  async function postIdeaAction(body, successMsg) {
    setBusy(true);
    setFormError('');
    try {
      const response = await fetch('/api/community/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        cache: 'no-store',
      });
      const payload = await response.json();
      if (!response.ok) {
        setFormError(ERRORS[payload.error] || payload.error || 'ทำรายการไม่สำเร็จ');
        return false;
      }
      if (successMsg) onNotice(successMsg);
      feed.reload();
      if (expandedId) loadDetail(expandedId);
      return true;
    } catch {
      setFormError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function loadDetail(ideaId) {
    try {
      const res = await fetch(`/api/community/ideas?id=${encodeURIComponent(ideaId)}`, { cache: 'no-store' });
      if (res.ok) setDetailData(await res.json());
    } catch {}
  }

  const ideas = feed.data?.ideas || [];
  const stats = feed.data?.stats;

  return (
    <div className="community-ideas-layout">
      <div>
        <div className="account-card" style={{ marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <div>
              <h2 style={{ margin: 0 }}>💡 ฟีดไอเดียเทรด &amp; แผน TFEX / หุ้น</h2>
              <small style={{ color: '#94a3b8' }}>แชร์จุด Entry / SL / TP วิเคราะห์กราฟ และแลกเปลี่ยนมุมมองแบบมีโครงสร้าง</small>
            </div>
            {access.rooms ? (
              <button type="button" className="account-primary" onClick={() => setShowComposer(v => !v)}>
                {showComposer ? '✕ ปิดฟอร์ม' : '➕ แชร์แผนเทรดใหม่'}
              </button>
            ) : (
              <Link href="/account#membership-plans" className="account-primary">อัปเกรด PRO VIP เพื่อโพสต์ &amp; เข้า TFEX ↗</Link>
            )}
          </div>

          {formError && <p className="account-alert error" role="alert">{formError}</p>}

          {showComposer && access.rooms && (
            <form
              className="community-form"
              style={{ marginBottom: '18px', padding: '16px', borderRadius: '14px', background: 'rgba(2,6,23,0.45)' }}
              onSubmit={async e => {
                e.preventDefault();
                const ok = await postIdeaAction(
                  {
                    action: 'create-idea',
                    operationId: crypto.randomUUID(),
                    roomId: form.roomId,
                    market: form.market,
                    symbol: form.symbol,
                    direction: form.direction,
                    timeframe: form.timeframe,
                    entryPrice: form.entryPrice ? Number(form.entryPrice) : null,
                    stopLoss: form.stopLoss ? Number(form.stopLoss) : null,
                    targetPrice: form.targetPrice ? Number(form.targetPrice) : null,
                    title: form.title,
                    thesis: form.thesis,
                  },
                  'เผยแพร่ไอเดียเทรดลงฟีดแล้ว ✓'
                );
                if (ok) {
                  setShowComposer(false);
                  setForm(p => ({ ...p, title: '', thesis: '', entryPrice: '', stopLoss: '', targetPrice: '' }));
                }
              }}
            >
              <div className="community-form-row2">
                <label>ห้อง / ตลาด
                  <select value={form.roomId} onChange={e => {
                    const r = e.target.value;
                    setForm(p => ({ ...p, roomId: r, market: r === 'lounge' ? 'general' : r }));
                  }}>
                    <option value="tfex">TFEX (S50 / GO / SVF / USD)</option>
                    <option value="thai">หุ้นไทย (SET / mai)</option>
                    <option value="dr">DR80</option>
                    <option value="us">หุ้นสหรัฐฯ &amp; ETF</option>
                    <option value="forex">Forex &amp; Gold</option>
                    <option value="lounge">ห้องนักออม (ทั่วไป)</option>
                  </select>
                </label>
                <label>สัญลักษณ์ (Symbol / Contract)
                  <input required maxLength={20} placeholder="เช่น S50Z26, PTT, NVDA80" value={form.symbol} onChange={e => setForm(p => ({ ...p, symbol: e.target.value.toUpperCase() }))} />
                </label>
              </div>

              <div className="community-form-row2">
                <label>มุมมอง (Direction)
                  <select value={form.direction} onChange={e => setForm(p => ({ ...p, direction: e.target.value }))}>
                    <option value="LONG">🟢 LONG (ขาขึ้น)</option>
                    <option value="SHORT">🔴 SHORT (ขาลง)</option>
                    <option value="NEUTRAL">⚪ NEUTRAL (รอดู / กลยุทธ์กลาง)</option>
                  </select>
                </label>
                <label>Timeframe
                  <select value={form.timeframe} onChange={e => setForm(p => ({ ...p, timeframe: e.target.value }))}>
                    <option value="15m">15m</option>
                    <option value="1h">1H</option>
                    <option value="4h">4H</option>
                    <option value="1d">1D</option>
                    <option value="1w">1W</option>
                  </select>
                </label>
              </div>

              <div className="community-form-row3">
                <label>Entry Price (ไม่บังคับ)<input type="number" step="0.01" value={form.entryPrice} onChange={e => setForm(p => ({ ...p, entryPrice: e.target.value }))} /></label>
                <label>Stop Loss (ไม่บังคับ)<input type="number" step="0.01" value={form.stopLoss} onChange={e => setForm(p => ({ ...p, stopLoss: e.target.value }))} /></label>
                <label>Target Price (ไม่บังคับ)<input type="number" step="0.01" value={form.targetPrice} onChange={e => setForm(p => ({ ...p, targetPrice: e.target.value }))} /></label>
              </div>

              <label>หัวข้อแผนเทรด / ไอเดีย<input required minLength={3} maxLength={120} placeholder="เช่น S50Z26 รอย่อรับ EMA20 ลุ้นเบรก 900" value={form.title} onChange={e => setForm(p => ({ ...p, title: e.target.value }))} /></label>
              <label>เหตุผลประกอบ &amp; การคุมความเสี่ยง<textarea required minLength={5} maxLength={2000} placeholder="อธิบายโครงสร้างราคา ปริมาณซื้อขาย หรือแผน Position Sizing..." value={form.thesis} onChange={e => setForm(p => ({ ...p, thesis: e.target.value }))} /></label>

              <button type="submit" className="account-primary" disabled={busy}>
                {busy ? 'กำลังเผยแพร่…' : '🚀 เผยแพร่ไอเดีย'}
              </button>
            </form>
          )}

          <div className="community-filter-bar">
            <div className="community-pill-row">
              {Object.entries(ROOM_LABELS).map(([id, label]) => {
                const locked = !access.rooms && ['tfex', 'us', 'forex'].includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={locked}
                    title={locked ? 'เฉพาะสมาชิก PRO VIP' : undefined}
                    className={`community-pill${roomFilter === id ? ' active' : ''}`}
                    onClick={() => { setRoomFilter(id); setPage(1); }}
                  >
                    {label}{locked ? ' 🔒' : ''}
                  </button>
                );
              })}
            </div>

            <form className="community-search-row" onSubmit={e => { e.preventDefault(); setSearch(query.trim()); setPage(1); }}>
              <input value={query} maxLength={60} placeholder="ค้นหา Symbol หรือหัวข้อ เช่น S50Z26, PTT..." onChange={e => setQuery(e.target.value)} />
              <select value={sort} onChange={e => { setSort(e.target.value); setPage(1); }}>
                <option value="pinned">ปักหมุด &amp; ล่าสุด</option>
                <option value="top">ยอดนิยม</option>
                <option value="latest">ล่าสุด</option>
              </select>
              <button type="button" className={`community-pill${bookmarkedOnly ? ' active' : ''}`} onClick={() => { setBookmarkedOnly(v => !v); setPage(1); }}>
                🔖 ที่บันทึกไว้
              </button>
              <button type="submit" className="account-secondary">ค้นหา</button>
            </form>
          </div>
        </div>

        <Notice resource={feed} />

        <div className="community-idea-grid">
          {ideas.map(idea => {
            const isExpanded = expandedId === idea.id;
            return (
              <article key={idea.id} className={`community-idea-card${idea.pinned ? ' pinned' : ''}`}>
                <div className="community-idea-head">
                  <div className="community-author">
                    <div className="community-avatar">
                      {idea.authorPicture ? <img src={idea.authorPicture} alt="" /> : (idea.authorName || 'N')[0].toUpperCase()}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <strong>{idea.authorName}</strong>
                        <span className={`community-badge${idea.authorBadge === 'TEAM' ? ' team' : ''}`}>{idea.authorBadge}</span>
                        {idea.pinned && <span className="community-badge pinned">📌 ปักหมุด</span>}
                      </div>
                      <small style={{ color: '#94a3b8', fontSize: '11px' }}>
                        {ROOM_LABELS[idea.roomId] || idea.roomId} · TF {idea.timeframe} · {time(idea.createdAt)}
                      </small>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <Link href={symbolHref(idea.market, idea.symbol)} className="community-symbol-link" title="เปิดดูกราฟและโต๊ะวิเคราะห์">
                      {idea.symbol} ↗
                    </Link>
                    <span className={`community-dir-pill ${idea.direction.toLowerCase()}`}>{idea.direction}</span>
                    <span className="community-badge">{IDEA_STATUS_LABELS[idea.status] || idea.status}</span>
                  </div>
                </div>

                <h3 style={{ margin: 0, fontSize: '16px', color: '#f8fafc' }}>{idea.title}</h3>

                {(idea.entryPrice || idea.stopLoss || idea.targetPrice) && (
                  <div className="community-levels-strip">
                    {idea.entryPrice && <span>Entry: <b>{idea.entryPrice}</b></span>}
                    {idea.stopLoss && <span>SL: <b style={{ color: '#fb7185' }}>{idea.stopLoss}</b></span>}
                    {idea.targetPrice && <span>TP: <b style={{ color: '#34d399' }}>{idea.targetPrice}</b></span>}
                    {idea.rrRatio && <span>R:R <b style={{ color: '#22d3ee' }}>1 : {idea.rrRatio}</b></span>}
                  </div>
                )}

                <p className="community-idea-thesis">{idea.thesis}</p>

                <div className="community-react-bar">
                  <div className="community-react-group">
                    {[
                      ['like', '👍'],
                      ['bullish', '🐂'],
                      ['bearish', '🐻'],
                      ['helpful', '💡'],
                    ].map(([key, icon]) => (
                      <button
                        key={key}
                        type="button"
                        disabled={busy}
                        className={`community-react-btn${idea.ownReactions.includes(key) ? ' active' : ''}`}
                        onClick={() => postIdeaAction({ action: 'react-idea', ideaId: idea.id, reaction: key })}
                      >
                        {icon} {idea.reactions[key] || 0}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busy}
                      className={`community-react-btn${idea.bookmarked ? ' active' : ''}`}
                      onClick={() => postIdeaAction({ action: 'bookmark-idea', ideaId: idea.id })}
                    >
                      🔖 {idea.bookmarked ? 'บันทึกแล้ว' : 'บันทึก'}
                    </button>
                    <button
                      type="button"
                      className="community-react-btn"
                      onClick={() => {
                        setCommentBody('');
                        if (isExpanded) { setExpandedId(null); setDetailData(null); }
                        else { setExpandedId(idea.id); loadDetail(idea.id); }
                      }}
                    >
                      💬 ความเห็น ({idea.commentCount})
                    </button>
                  </div>

                  {(idea.own || access.admin || access.team) && (
                    <div className="community-react-group">
                      {(idea.own || access.admin) && idea.status === 'active' && (
                        <>
                          <button type="button" className="community-react-btn" onClick={() => postIdeaAction({ action: 'update-idea-status', ideaId: idea.id, status: 'hit_tp' }, 'อัปเดตสถานะ: ถึงเป้า TP 🎯')}>🎯 TP</button>
                          <button type="button" className="community-react-btn" onClick={() => postIdeaAction({ action: 'update-idea-status', ideaId: idea.id, status: 'hit_sl' }, 'อัปเดตสถานะ: แตะ SL')}>🛑 SL</button>
                        </>
                      )}
                      {(access.admin || access.team) && (
                        <button type="button" className="community-react-btn" onClick={() => postIdeaAction({ action: 'pin-idea', ideaId: idea.id, pinned: !idea.pinned }, idea.pinned ? 'ถอนปักหมุดแล้ว' : 'ปักหมุดไอเดียแล้ว 📌')}>
                          {idea.pinned ? 'ถอนหมุด' : '📌 ปักหมุด'}
                        </button>
                      )}
                      {(idea.own || access.admin) && (
                        <button type="button" className="community-react-btn" onClick={() => postIdeaAction({ action: 'delete-idea', ideaId: idea.id }, 'ลบไอเดียแล้ว')}>
                          ลบ
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isExpanded && (
                  <div className="community-comments-box">
                    {(detailData?.idea?.id === idea.id ? detailData.comments : []).map(c => (
                      <div key={c.id} className="community-comment-item">
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8', marginBottom: '4px' }}>
                          <span><b style={{ color: '#e2e8f0' }}>{c.authorName}</b> · {c.authorBadge}</span>
                          <span>{time(c.createdAt)}</span>
                        </div>
                        <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{c.body}</p>
                      </div>
                    ))}
                    {access.rooms ? (
                      <form
                        style={{ display: 'flex', gap: '8px' }}
                        onSubmit={async e => {
                          e.preventDefault();
                          if (!commentBody.trim()) return;
                          const ok = await postIdeaAction(
                            { action: 'comment-idea', operationId: crypto.randomUUID(), ideaId: idea.id, body: commentBody },
                            'เพิ่มความเห็นแล้ว'
                          );
                          if (ok) setCommentBody('');
                        }}
                      >
                        <input
                          value={commentBody}
                          maxLength={1000}
                          placeholder="แลกเปลี่ยนมุมมองต่อแผนนี้..."
                          onChange={e => setCommentBody(e.target.value)}
                          style={{ flex: 1, border: '1px solid rgba(148,163,184,0.22)', borderRadius: '8px', background: '#0f172a', color: '#e2e8f0', padding: '8px 12px' }}
                        />
                        <button type="submit" className="account-primary" disabled={busy || !commentBody.trim()}>ส่ง</button>
                      </form>
                    ) : (
                      <small style={{ color: '#94a3b8' }}>ต้องมีสิทธิ์ PRO VIP เพื่อแสดงความเห็น</small>
                    )}
                  </div>
                )}
              </article>
            );
          })}

          {!ideas.length && !feed.loading && (
            <div className="account-card">
              <p className="account-empty">ยังไม่มีไอเดียเทรดในตัวกรองนี้ {access.rooms ? 'กด "แชร์แผนเทรดใหม่" เพื่อเริ่มโพสต์แรก!' : ''}</p>
            </div>
          )}

          <Pager data={feed.data} pageSize={10} onPage={setPage} />
        </div>
      </div>

      {/* Right Sidebar: Community Pulse */}
      <aside className="community-sidebar">
        <section className="account-card">
          <h3>🔥 สัญลักษณ์ยอดนิยม</h3>
          <p className="community-help">คลิกเพื่อกรองไอเดียหรือเปิดกราฟ</p>
          <div className="community-pulse-list">
            {(stats?.hotSymbols || []).map(item => (
              <div key={`${item.market}:${item.symbol}`} className="community-pulse-row">
                <button type="button" onClick={() => { setQuery(item.symbol); setSearch(item.symbol); setPage(1); }} style={{ background: 'transparent', border: 0, color: '#22d3ee', fontWeight: 700, cursor: 'pointer', padding: 0 }}>
                  {item.symbol} <small style={{ color: '#94a3b8' }}>({item.market})</small>
                </button>
                <span>{item.count} แผน</span>
              </div>
            ))}
            {!(stats?.hotSymbols?.length) && <small style={{ color: '#94a3b8' }}>ยังไม่มีข้อมูล</small>}
          </div>
        </section>

        <section className="account-card">
          <h3>🏆 สมาชิกแชร์ไอเดียเด่น</h3>
          <div className="community-pulse-list">
            {(stats?.topContributors || []).map((person, idx) => (
              <div key={person.name + idx} className="community-pulse-row">
                <span>#{idx + 1} <b>{person.name}</b></span>
                <small style={{ color: '#34d399' }}>{person.ideas} แผน · {person.reactions} ❤️‍🔥</small>
              </div>
            ))}
            {!(stats?.topContributors?.length) && <small style={{ color: '#94a3b8' }}>ยังไม่มีผู้โพสต์</small>}
          </div>
        </section>

        <section className="account-card">
          <h3>📊 สถิติชุมชน</h3>
          <p className="community-help" style={{ margin: 0 }}>
            แผนเทรดทั้งหมด: <b>{stats?.totalIdeas ?? 0}</b><br />
            ความเห็นแลกเปลี่ยน: <b>{stats?.totalComments ?? 0}</b><br />
            เชื่อมตรงกับ <Link href="/tfex" style={{ color: '#22d3ee' }}>TFEX Pro Terminal</Link>
          </p>
        </section>
      </aside>
    </div>
  );
}

function NewThread({ disabled, write, onCreated }) {
  const [team, setTeam] = useState('marketing');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  return (
    <form
      className="account-card community-form"
      onSubmit={event => {
        event.preventDefault();
        write({ action: 'create-thread', team, subject, body }, payload => {
          setSubject('');
          setBody('');
          onCreated(payload.threadId);
        });
      }}
    >
      <h2>เปิดหัวข้อใหม่</h2>
      <label>คุยเรื่อง
        <select value={team} disabled={disabled} onChange={e => setTeam(e.target.value)}>
          {Object.entries(TEAMS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label>หัวข้อ<input value={subject} maxLength={100} required disabled={disabled} onChange={e => setSubject(e.target.value)} /></label>
      <label>ข้อความ<textarea value={body} maxLength={2000} required disabled={disabled} onChange={e => setBody(e.target.value)} /></label>
      <p className="community-help">ไม่ส่งเลขพอร์ตเต็ม รหัสผ่าน หรือคีย์ API เลขยาวจะถูกปิดบางส่วนก่อนบันทึก</p>
      <button className="account-primary" disabled={disabled || !body.trim() || !subject.trim()}>ส่งหัวข้อให้ทีม</button>
    </form>
  );
}

function Channel({ selected, revision, write, disabled, onRead }) {
  const [page, setPage] = useState(1);
  const [body, setBody] = useState('');
  const [report, setReport] = useState(null);
  const [reason, setReason] = useState('');
  const [readError, setReadError] = useState('');
  const resource = useAdminResource(`/api/community?view=channel&kind=${selected.kind}&id=${encodeURIComponent(selected.id)}&page=${page}&revision=${revision}`);
  const acknowledged = useRef(0);
  const data = resource.data;
  usePolling(resource);

  useEffect(() => {
    if (!data || document.hidden) return;
    const lastSeq = Math.max(0, ...data.messages.map(m => m.seq));
    if (lastSeq <= acknowledged.current) return;
    let cancelled = false;
    acknowledged.current = lastSeq;
    sendCommunityMutation({ action: 'read', kind: selected.kind, channelId: selected.id, lastSeq, operationId: crypto.randomUUID() }).then(outcome => {
      if (outcome.status === 'confirmed') {
        if (!cancelled) { setReadError(''); onRead(); }
      } else {
        if (acknowledged.current === lastSeq) acknowledged.current = 0;
        if (!cancelled) setReadError('บันทึกสถานะอ่านไม่สำเร็จ จะลองใหม่เมื่อรีเฟรช');
      }
    });
    return () => { cancelled = true; };
  }, [data, selected.kind, selected.id, onRead]);

  const closed = selected.kind === 'thread' ? data?.channel.status === 'closed' : data?.channel.locked && !data.admin;

  return (
    <div className="account-card">
      <Notice resource={resource} />
      {data && (
        <>
          <header className="community-heading">
            <div>
              <h2>{data.channel.name || data.channel.subject}</h2>
              {selected.kind === 'thread' && <p>{TEAMS[data.channel.team]} · {STATUS[data.channel.status]}</p>}
            </div>
            <button className="account-secondary" disabled={resource.loading} onClick={resource.reload}>รีเฟรช</button>
          </header>
          {readError && <p role="status" className="community-help">{readError}</p>}
          {data.canManage && (
            <div className="community-controls">
              <label>สถานะ
                <select disabled={disabled} value={data.channel.status} onChange={e => write({ action: 'thread-state', threadId: selected.id, version: data.channel.version, status: e.target.value })}>
                  {Object.entries(STATUS).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                </select>
              </label>
              <label>ส่งต่อทีม
                <select disabled={disabled} value={data.channel.team} onChange={e => write({ action: 'transfer', threadId: selected.id, version: data.channel.version, team: e.target.value })}>
                  {Object.entries(TEAMS).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                </select>
              </label>
            </div>
          )}
          {selected.kind === 'room' && data.admin && (
            <button className="account-secondary" disabled={disabled} onClick={() => write({ action: 'lock-room', roomId: selected.id, locked: !data.channel.locked })}>
              {data.channel.locked ? 'เปิดให้ส่งข้อความ' : 'พักการส่งในห้องนี้'}
            </button>
          )}
          <div className="community-messages">
            {[...data.messages].reverse().map(message => (
              <article key={message.id} className={message.own ? 'own' : ''}>
                <div className="community-message-meta">
                  <strong>{message.author}{message.fromTeam && !message.hidden ? ' · ทีมงาน' : ''}</strong>
                  <time dateTime={message.createdAt}>{time(message.createdAt)}</time>
                </div>
                <p>{message.hidden ? 'ข้อความนี้ถูกผู้ดูแลซ่อน' : message.body}</p>
                {!message.hidden && (
                  <div className="community-message-actions">
                    <button
                      type="button"
                      className="account-secondary"
                      disabled={disabled}
                      onClick={() => write({ action: 'react-message', messageId: message.id })}
                    >
                      {message.liked ? '❤️' : '👍'} {message.likes || 0}
                    </button>
                    <button className="account-secondary" disabled={disabled} onClick={() => { setReport(message.id); setReason(''); }}>รายงาน</button>
                    {data.admin && <button className="account-secondary" disabled={disabled} onClick={() => write({ action: 'moderate', messageId: message.id, hidden: true })}>ซ่อนข้อความ</button>}
                  </div>
                )}
                {message.hidden && data.admin && <button className="account-secondary" disabled={disabled} onClick={() => write({ action: 'moderate', messageId: message.id, hidden: false })}>คืนข้อความ</button>}
              </article>
            ))}
          </div>
          {!data.messages.length && <p className="account-empty">ยังไม่มีข้อความ เริ่มแลกเปลี่ยนได้ที่นี่</p>}
          <Pager data={data} onPage={setPage} />
          {report && (
            <form
              className="community-form community-report"
              onSubmit={e => {
                e.preventDefault();
                write({ action: 'report', messageId: report, reason }, () => { setReport(null); setReason(''); });
              }}
            >
              <label>เหตุผลที่รายงาน<textarea required maxLength={300} value={reason} disabled={disabled} onChange={e => setReason(e.target.value)} /></label>
              <div>
                <button className="account-primary" disabled={disabled || !reason.trim()}>ส่งรายงานให้แอดมิน</button>{' '}
                <button className="account-secondary" type="button" onClick={() => setReport(null)}>ยกเลิก</button>
              </div>
            </form>
          )}
          <form
            className="community-form community-compose"
            onSubmit={e => {
              e.preventDefault();
              write({ action: 'send', kind: selected.kind, channelId: selected.id, body }, () => { setBody(''); setPage(1); });
            }}
          >
            <label>
              {closed ? 'ช่องนี้พักการส่งข้อความ' : 'ข้อความใหม่'}
              <textarea maxLength={2000} required disabled={disabled || closed} value={body} onChange={e => setBody(e.target.value)} placeholder="พิมพ์ข้อความ ไม่แชร์เลขพอร์ตหรือคีย์" />
            </label>
            <div className="community-compose-foot">
              <small>{body.length}/2000 · ไม่รองรับไฟล์แนบ</small>
              <button className="account-primary" disabled={disabled || closed || !body.trim()}>ส่งข้อความ</button>
            </div>
          </form>
        </>
      )}
    </div>
  );
}

function CommunityAdmin({ revision, write, disabled }) {
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [member, setMember] = useState('');
  const [role, setRole] = useState('marketing');
  const resource = useAdminResource(`/api/community?view=admin&page=${page}&revision=${revision}`);
  const members = useAdminResource(`/api/admin/memberships?q=${encodeURIComponent(search)}`, !!search);
  usePolling(resource);

  return (
    <section className="account-card community-admin">
      <h2>ดูแลชุมชนและสิทธิทีม</h2>
      <Notice resource={resource} />
      {resource.data && (
        <div className="community-admin-grid">
          <div>
            <h3>รายงานรอตรวจ</h3>
            {resource.data.reports.map(report => (
              <article className="community-report-item" key={report.id}>
                <p>{report.body}</p>
                <small>{report.reason} · ผู้รายงาน {report.reporter}</small>
                <div>
                  <button className="account-secondary" disabled={disabled} onClick={() => write({ action: 'moderate', messageId: report.messageId, hidden: !report.hidden })}>
                    {report.hidden ? 'คืนข้อความ' : 'ซ่อนข้อความ'}
                  </button>{' '}
                  <button className="account-secondary" disabled={disabled} onClick={() => write({ action: 'resolve-report', reportId: report.id })}>
                    ตรวจเสร็จแล้ว
                  </button>
                </div>
              </article>
            ))}
            {!resource.data.reports.length && <p className="account-empty">ไม่มีรายงานรอตรวจ</p>}
            <Pager data={resource.data} onPage={setPage} />
          </div>
          <div>
            <h3>ผู้รับผิดชอบทีม</h3>
            <p className="community-help">บทบาททีมให้อ่านและตอบ inbox ของฝ่ายนั้น ไม่ให้สิทธิหลังบ้านสมาชิก</p>
            {resource.data.staff.map(person => (
              <div className="community-staff" key={`${person.memberId}:${person.role}`}>
                <span>{person.name} · {TEAMS[person.role]}</span>
                <button className="account-secondary" disabled={disabled} onClick={() => write({ action: 'role', memberId: person.memberId, role: person.role, enabled: false })}>
                  ถอนบทบาท
                </button>
              </div>
            ))}
            <form className="community-form" onSubmit={e => { e.preventDefault(); setSearch(query.trim()); setMember(''); }}>
              <label>ค้นหาสมาชิก LINE<input maxLength={80} value={query} onChange={e => setQuery(e.target.value)} required /></label>
              <button className="account-secondary">ค้นหา</button>
            </form>
            {search && (
              <>
                <Notice resource={members} />
                <form
                  className="community-form"
                  onSubmit={e => {
                    e.preventDefault();
                    write({ action: 'role', memberId: member, role, enabled: true }, () => setMember(''));
                  }}
                >
                  <label>สมาชิก
                    <select value={member} disabled={disabled} onChange={e => setMember(e.target.value)} required>
                      <option value="">เลือกสมาชิก</option>
                      {members.data?.members.map(person => <option key={person.id} value={person.id}>{person.display_name}</option>)}
                    </select>
                  </label>
                  <label>ฝ่าย
                    <select value={role} disabled={disabled} onChange={e => setRole(e.target.value)}>
                      {Object.entries(TEAMS).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                    </select>
                  </label>
                  <button className="account-primary" disabled={disabled || !member}>เพิ่มบทบาท</button>
                </form>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
