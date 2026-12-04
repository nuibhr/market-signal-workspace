'use client';
import {browserId} from '../../security/browser-id.mjs';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAdminResource } from '../admin/use-admin-resource.mjs';
import { defaultAppearance, spritePath } from '../../community/appearance.mjs';
import styles from './plaza.module.css';

const ROOM_LABELS = {
  all: 'ทุกตลาด',
  thai: 'หุ้นไทย',
  dr: 'DR โลก',
  tfex: 'TFEX',
  us: 'US & ETF',
  lounge: 'ศาลาหนุ่มนักออม',
};

const IDEA_STATUS_LABELS = {
  active: 'กำลังติดตาม',
  hit_tp: '🎯 ถึงเป้า TP',
  hit_sl: '🛑 แตะ SL',
  closed: 'ปิดแผน',
};

const fmtTime = v => new Date(v).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' });
const symbolHref = (market, symbol) => {
  if (market === 'tfex') return `/tfex?symbol=${encodeURIComponent(symbol)}`;
  if (market === 'thai') return `/thai?symbol=${encodeURIComponent(symbol)}`;
  if (market === 'dr') return `/dr?symbol=${encodeURIComponent(symbol)}`;
  if (market === 'us') return `/us?symbol=${encodeURIComponent(symbol)}`;
  return '/markets';
};

export default function IdeasBoard({ viewer, guestIdeas = [], onNotice, initialSearch = '' }) {
  const [roomFilter, setRoomFilter] = useState('all');
  const [sort, setSort] = useState('pinned');
  const [query, setQuery] = useState(initialSearch);
  const [search, setSearch] = useState(initialSearch);
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [showComposer, setShowComposer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expandedId, setExpandedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [commentBody, setCommentBody] = useState('');

  const [form, setForm] = useState({
    roomId: 'thai',
    market: 'thai',
    symbol: 'PTT',
    direction: 'LONG',
    timeframe: '1d',
    rpgReview: false,
    entryPrice: '',
    stopLoss: '',
    targetPrice: '',
    title: '',
    thesis: '',
  });

  useEffect(() => {
    if (initialSearch) {
      setQuery(initialSearch);
      setSearch(initialSearch);
      setPage(1);
    }
  }, [initialSearch]);

  // Preserve deep-link ?compose=1 from TFEX Terminal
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
        rpgReview: params.get('rpgReview') === 'fundamental',
        entryPrice: params.get('entry') || '',
        stopLoss: params.get('sl') || '',
        targetPrice: params.get('tp') || '',
        title: params.get('title') || '',
        thesis: params.get('thesis') || '',
      });
    }
  }, []);

  const qs = new URLSearchParams({
    roomId: roomFilter,
    sort,
    q: search,
    bookmarked: bookmarkedOnly ? '1' : '0',
    page: String(page),
  }).toString();

  const feed = useAdminResource(`/api/community/ideas?${qs}`, Boolean(viewer.authenticated));

  async function loadDetail(ideaId) {
    try {
      const res = await fetch(`/api/community/ideas?id=${encodeURIComponent(ideaId)}`, { cache: 'no-store' });
      if (res.ok) setDetail(await res.json());
    } catch {}
  }

  async function postAction(body, okMsg) {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/community/ideas', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = await res.json();
      if (!res.ok) {
        setError(payload.error === 'DEMO_READ_ONLY' ? 'โหมด Demo ไม่สามารถโพสต์ได้' : 'ทำรายการไม่สำเร็จ กรุณาตรวจข้อมูล');
        return false;
      }
      if (okMsg) onNotice?.(okMsg);
      feed.reload();
      if (expandedId) loadDetail(expandedId);
      return true;
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
      return false;
    } finally {
      setBusy(false);
    }
  }

  const ideas = viewer.authenticated
    ? feed.data?.ideas || []
    : guestIdeas.filter(item => {
        if (roomFilter !== 'all' && item.roomId !== roomFilter) return false;
        if (search && !`${item.symbol} ${item.title}`.toLowerCase().includes(search.toLowerCase())) return false;
        return true;
      });

  const totalPages = viewer.authenticated ? Math.ceil((feed.data?.total || 0) / 10) || 1 : 1;

  return (
    <section className={styles.sectionCard} aria-label="กระดานแผนเทรดประจำลาน">
      <div className={styles.sectionHeader}>
        <div>
          <h3>📜 กระดานแผนเทรด &amp; ไอเดียจากนักเทรดในลาน</h3>
          <p className={styles.sectionSub}>
            แชร์จุด Entry / SL / TP พร้อมมุมมองกราฟ · กดที่ชื่อหุ้นเพื่อกระโดดไปดูกราฟจริงได้ทันที
          </p>
        </div>
        {viewer.canPost ? (
          <button type="button" className={styles.btnPrimary} onClick={() => setShowComposer(v => !v)}>
            {showComposer ? '✕ ปิดฟอร์ม' : '➕ แชร์แผนเทรดลงกระดาน'}
          </button>
        ) : !viewer.authenticated ? (
          <a href="/api/auth/line/start" className={styles.btnLine}>
            💚 เข้า LINE แชร์แผน &amp; ดูจุดเข้า-ออก (ฟรี 7 วัน)
          </a>
        ) : (
          <Link href="/open-account" className={styles.btnVip}>
            🎁 เปิดพอร์ตฟรีปลดล็อกสิทธิ์โพสต์ VIP →
          </Link>
        )}
      </div>

      {error && <div className={styles.errorBanner}>{error}</div>}

      {showComposer && viewer.canPost && (
        <form
          className={styles.formGrid}
          style={{ padding: 16, borderRadius: 16, background: 'rgba(7, 12, 20, 0.68)', border: '1px solid rgba(245, 194, 107, 0.25)' }}
          onSubmit={async e => {
            e.preventDefault();
            const ok = await postAction(
              {
                action: 'create-idea',
                operationId: browserId(),
                roomId: form.roomId,
                market: form.market,
                symbol: form.symbol,
                direction: form.direction,
                timeframe: form.timeframe,
                ...(form.rpgReview && form.roomId === 'thai' && ['1d', '1w'].includes(form.timeframe)
                  ? { rpgReview: 'fundamental' } : {}),
                entryPrice: form.entryPrice ? Number(form.entryPrice) : null,
                stopLoss: form.stopLoss ? Number(form.stopLoss) : null,
                targetPrice: form.targetPrice ? Number(form.targetPrice) : null,
                title: form.title,
                thesis: form.thesis,
              },
              'เผยแพร่แผนเทรดขึ้นกระดานลานแล้ว ✓'
            );
            if (ok) {
              setShowComposer(false);
              setForm(f => ({ ...f, title: '', thesis: '', entryPrice: '', stopLoss: '', targetPrice: '' }));
            }
          }}
        >
          <div className={styles.formRow2}>
            <label className={styles.field}>
              ซุ้ม / ตลาด
              <select
                value={form.roomId}
                onChange={e => {
                  const r = e.target.value;
                  setForm(f => ({ ...f, roomId: r, market: r === 'lounge' ? 'general' : r }));
                }}
              >
                <option value="thai">หุ้นไทย (SET / mai)</option>
                <option value="dr">DR โลก (DR80 / DR23)</option>
                <option value="tfex">TFEX (S50 / GO / SVF)</option>
                <option value="us">หุ้นสหรัฐฯ &amp; ETF</option>
                <option value="lounge">ศาลาหนุ่มนักออม</option>
              </select>
            </label>
            <label className={styles.field}>
              สัญลักษณ์ (Symbol)
              <input required maxLength={20} value={form.symbol} onChange={e => setForm(f => ({ ...f, symbol: e.target.value.toUpperCase() }))} placeholder="เช่น PTT, NVDA80, S50Z26" />
            </label>
          </div>
          <div className={styles.formRow2}>
            <label className={styles.field}>
              มุมมอง
              <select value={form.direction} onChange={e => setForm(f => ({ ...f, direction: e.target.value }))}>
                <option value="LONG">🟢 LONG (ขาขึ้น)</option>
                <option value="SHORT">🔴 SHORT (ขาลง)</option>
                <option value="NEUTRAL">⚪ NEUTRAL (รอดู)</option>
              </select>
            </label>
            <label className={styles.field}>
              Timeframe
              <select value={form.timeframe} onChange={e => setForm(f => ({ ...f, timeframe: e.target.value }))}>
                <option value="15m">15m</option>
                <option value="1h">1H</option>
                <option value="4h">4H</option>
                <option value="1d">1D</option>
                <option value="1w">1W</option>
              </select>
            </label>
          </div>
          <div className={styles.formRow3}>
            <label className={styles.field}>Entry Price<input type="number" step="0.01" value={form.entryPrice} onChange={e => setForm(f => ({ ...f, entryPrice: e.target.value }))} /></label>
            <label className={styles.field}>Stop Loss<input type="number" step="0.01" value={form.stopLoss} onChange={e => setForm(f => ({ ...f, stopLoss: e.target.value }))} /></label>
            <label className={styles.field}>Target Price<input type="number" step="0.01" value={form.targetPrice} onChange={e => setForm(f => ({ ...f, targetPrice: e.target.value }))} /></label>
          </div>
          <label className={styles.field}>
            หัวข้อแผนเทรด
            <input required minLength={3} maxLength={120} value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="เช่น PTT ย่อรับ EMA20 ลุ้นเบรกต้าน" />
          </label>
          <label className={styles.field}>
            เหตุผล &amp; การคุมความเสี่ยง
            <textarea required minLength={5} maxLength={2000} value={form.thesis} onChange={e => setForm(f => ({ ...f, thesis: e.target.value }))} placeholder="อธิบายโครงสร้างราคา ปริมาณซื้อขาย และจุดตัดขาดทุน..." />
          </label>
          {form.roomId === 'thai' && ['1d', '1w'].includes(form.timeframe) && (
            <label><input type="checkbox" checked={form.rpgReview} onChange={e => setForm(f => ({ ...f, rpgReview: e.target.checked }))}/>
              {' '}บทวิเคราะห์พื้นฐานสำหรับคลาส Value Investor
            </label>
          )}
          <button type="submit" className={styles.btnPrimary} disabled={busy} style={{ justifySelf: 'start' }}>
            {busy ? 'กำลังเผยแพร่…' : '🚀 โพสต์ขึ้นกระดานลาน'}
          </button>
        </form>
      )}

      {/* Filters */}
      <div className={styles.filterRow}>
        <div className={styles.pillRow}>
          {Object.entries(ROOM_LABELS).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`${styles.pill} ${roomFilter === id ? styles.pillActive : ''}`}
              onClick={() => { setRoomFilter(id); setPage(1); }}
            >
              {label}
            </button>
          ))}
        </div>

        <form
          style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}
          onSubmit={e => { e.preventDefault(); setSearch(query.trim()); setPage(1); }}
        >
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="ค้นหาหุ้น เช่น PTT, S50Z26..."
            style={{ padding: '7px 12px', borderRadius: 10, border: '1px solid rgba(148,163,184,0.28)', background: '#070c14', color: '#f8fafc', fontSize: 13 }}
          />
          {viewer.authenticated && (
            <>
              <select
                value={sort}
                onChange={e => { setSort(e.target.value); setPage(1); }}
                style={{ padding: '7px 10px', borderRadius: 10, border: '1px solid rgba(148,163,184,0.28)', background: '#070c14', color: '#f8fafc', fontSize: 13 }}
              >
                <option value="pinned">ปักหมุด &amp; ล่าสุด</option>
                <option value="top">ยอดนิยม</option>
                <option value="latest">ล่าสุด</option>
              </select>
              <button
                type="button"
                className={`${styles.pill} ${bookmarkedOnly ? styles.pillActive : ''}`}
                onClick={() => { setBookmarkedOnly(v => !v); setPage(1); }}
              >
                🔖 ที่บันทึกไว้
              </button>
            </>
          )}
          <button type="submit" className={styles.btnGhost}>ค้นหา</button>
        </form>
      </div>

      {/* Idea Cards */}
      <div className={styles.ideasGrid}>
        {ideas.map(idea => {
          const isExpanded = expandedId === idea.id;
          const dirClass = idea.direction === 'LONG' ? styles.dirLong : idea.direction === 'SHORT' ? styles.dirShort : styles.dirNeutral;
          return (
            <article key={idea.id} className={`${styles.ideaCard} ${idea.pinned ? styles.ideaCardPinned : ''}`}>
              <div className={styles.ideaAuthorRow}>
                <div className={styles.ideaAuthorLeft}>
                  <div className={`${styles.miniAvatar} ${idea.authorIsVip || idea.authorCostume === 'commander' ? styles.miniAvatarVip : ''}`}>
                    <img src={idea.authorSprite || spritePath(defaultAppearance)} alt="" />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 14 }}>{idea.authorName}</strong>
                      <span className={styles.lvTag}>Lv.{idea.authorLevel || 1}</span>
                      {idea.pinned && <span className={styles.optionBadge}>📌 ปักหมุด</span>}
                    </div>
                    <small style={{ color: '#94a3b8', fontSize: 11.5 }}>
                      {ROOM_LABELS[idea.roomId] || idea.roomId} · TF {idea.timeframe} · {fmtTime(idea.createdAt)}
                    </small>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Link href={symbolHref(idea.market, idea.symbol)} className={styles.symbolChip}>
                    {idea.symbol} ↗
                  </Link>
                  <span className={`${styles.dirPill} ${dirClass}`}>{idea.direction}</span>
                </div>
              </div>

              <h4 style={{ margin: 0, fontSize: 15.5, color: '#f8fafc', lineHeight: 1.4 }}>{idea.title}</h4>

              {idea.lockedLevels ? (
                <div className={styles.levelsLocked}>
                  <span>🔒 จุด Entry / Stop Loss / TP สำหรับสมาชิก</span>
                  <a href="/api/auth/line/start" style={{ color: '#34d399', fontWeight: 700, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                    ปลดล็อกฟรี 7 วัน →
                  </a>
                </div>
              ) : (idea.entryPrice || idea.stopLoss || idea.targetPrice) ? (
                <div className={styles.levelsStrip}>
                  {idea.entryPrice && <span>Entry: <b>{idea.entryPrice}</b></span>}
                  {idea.stopLoss && <span>SL: <b style={{ color: '#fb7185' }}>{idea.stopLoss}</b></span>}
                  {idea.targetPrice && <span>TP: <b style={{ color: '#34d399' }}>{idea.targetPrice}</b></span>}
                  {idea.rrRatio && <span>R:R <b style={{ color: '#38bdf8' }}>1:{idea.rrRatio}</b></span>}
                  <span style={{ marginLeft: 'auto', color: '#94a3b8' }}>{IDEA_STATUS_LABELS[idea.status] || idea.status}</span>
                </div>
              ) : null}

              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, color: '#cbd5e1', whiteSpace: 'pre-wrap' }}>
                {idea.thesis}
              </p>

              <div className={styles.reactBar}>
                {viewer.authenticated ? (
                  <>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {[['like', '👍'], ['bullish', '🐂'], ['bearish', '🐻'], ['helpful', '💡']].map(([k, icon]) => (
                        <button
                          key={k}
                          type="button"
                          disabled={busy}
                          className={`${styles.reactBtn} ${(idea.ownReactions || []).includes(k) ? styles.reactBtnActive : ''}`}
                          onClick={() => postAction({ action: 'react-idea', ideaId: idea.id, reaction: k })}
                        >
                          {icon} {idea.reactions?.[k] || 0}
                        </button>
                      ))}
                      <button
                        type="button"
                        disabled={busy}
                        className={`${styles.reactBtn} ${idea.bookmarked ? styles.reactBtnActive : ''}`}
                        onClick={() => postAction({ action: 'bookmark-idea', ideaId: idea.id })}
                      >
                        🔖
                      </button>
                      <button
                        type="button"
                        className={styles.reactBtn}
                        onClick={() => {
                          setCommentBody('');
                          if (isExpanded) { setExpandedId(null); setDetail(null); }
                          else { setExpandedId(idea.id); loadDetail(idea.id); }
                        }}
                      >
                        💬 {idea.commentCount || 0}
                      </button>
                    </div>
                    {(idea.own || viewer.isAdmin) && idea.status === 'active' && !idea.autoSettlement && (
                      <div style={{ display: 'flex', gap: 5 }}>
                        <button type="button" className={styles.reactBtn} onClick={() => postAction({ action: 'update-idea-status', ideaId: idea.id, status: 'hit_tp' }, 'อัปเดตถึงเป้า TP 🎯')}>🎯</button>
                        <button type="button" className={styles.reactBtn} onClick={() => postAction({ action: 'update-idea-status', ideaId: idea.id, status: 'hit_sl' }, 'อัปเดตแตะ SL')}>🛑</button>
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', fontSize: 12, color: '#94a3b8' }}>
                    <span>❤️ {idea.reactionCount || 0} · 💬 {idea.commentCount || 0} ความเห็น</span>
                    <a href="/api/auth/line/start" style={{ color: '#6ee7b7', fontWeight: 700, textDecoration: 'none' }}>
                      เข้า LINE เพื่อคุยแผนนี้ →
                    </a>
                  </div>
                )}
              </div>

              {isExpanded && viewer.authenticated && (
                <div style={{ display: 'grid', gap: 8, paddingTop: 10, borderTop: '1px solid rgba(148,163,184,0.14)' }}>
                  {(detail?.idea?.id === idea.id ? detail.comments : []).map(c => (
                    <div key={c.id} style={{ padding: 10, borderRadius: 10, background: 'rgba(7,12,20,0.65)', fontSize: 13 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#94a3b8', marginBottom: 4 }}>
                        <strong style={{ color: '#e2e8f0' }}>{c.authorName}</strong>
                        <span>{fmtTime(c.createdAt)}</span>
                      </div>
                      <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{c.body}</p>
                    </div>
                  ))}
                  {viewer.canPost && (
                    <form
                      style={{ display: 'flex', gap: 8 }}
                      onSubmit={async e => {
                        e.preventDefault();
                        if (!commentBody.trim()) return;
                        const ok = await postAction(
                          { action: 'comment-idea', operationId: browserId(), ideaId: idea.id, body: commentBody },
                          'เพิ่มความเห็นแล้ว ✓'
                        );
                        if (ok) setCommentBody('');
                      }}
                    >
                      <input
                        value={commentBody}
                        onChange={e => setCommentBody(e.target.value)}
                        maxLength={1000}
                        placeholder="แลกเปลี่ยนมุมมองต่อแผนนี้..."
                        style={{ flex: 1, padding: '8px 12px', borderRadius: 10, border: '1px solid rgba(148,163,184,0.25)', background: '#070c14', color: '#f8fafc', fontSize: 13 }}
                      />
                      <button type="submit" className={styles.btnPrimary} disabled={busy || !commentBody.trim()}>ส่ง</button>
                    </form>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>

      {!ideas.length && (
        <div style={{ textAlign: 'center', padding: '24px 12px', color: '#94a3b8' }}>
          ยังไม่มีแผนเทรดในตัวกรองนี้ {viewer.canPost ? '— กดปุ่ม "แชร์แผนเทรดลงกระดาน" เป็นคนแรกของวันนี้ได้เลยครับ!' : ''}
        </div>
      )}

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button type="button" className={styles.btnGhost} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← ก่อนหน้า</button>
          <span className={styles.sectionSub}>หน้า {page} / {totalPages}</span>
          <button type="button" className={styles.btnGhost} disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>ถัดไป →</button>
        </div>
      )}
    </section>
  );
}
