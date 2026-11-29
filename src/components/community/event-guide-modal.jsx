'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  costumes,
  earnedTitles,
  isCostumeUnlocked,
  isJobUnlocked,
  isPetUnlocked,
  isTitleUnlocked,
  jobs,
  petSpritePath,
  pets,
  prestigeRanks,
  spritePath,
} from '../../community/appearance.mjs';
import styles from './plaza.module.css';

const TABS = [
  { id: 'quests', label: '🎁 ภารกิจ & รับเหรียญ' },
  { id: 'battle2r', label: '⚔️ ศึก 2R ประจำสัปดาห์' },
  { id: 'shop', label: '🪙 ร้านแลกเหรียญ' },
  { id: 'guide', label: '📖 คู่มือ & ยศ' },
];

const MARKETS = [
  ['thai', '🇹🇭 หุ้นไทย (SET/mai)'],
  ['dr', '🌐 DR หุ้นโลก'],
  ['tfex', '📈 TFEX (S50/GO)'],
  ['us', '🇺🇸 หุ้นสหรัฐฯ & ETF'],
];

export default function EventGuideModal({
  initialTab = 'quests',
  viewer,
  economy,
  weekly2R = [],
  shopPerks = [],
  onClose,
  onEconomyUpdated,
  onNotice,
}) {
  const [tab, setTab] = useState(initialTab);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');

  // 2R Battle Form
  const [market, setMarket] = useState('thai');
  const [symbol, setSymbol] = useState('');
  const [direction, setDirection] = useState('LONG');
  const [entryPrice, setEntryPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [thesis, setThesis] = useState('');
  const [board, setBoard] = useState(weekly2R);

  const ownedItems = viewer.ownedItems || [];
  const metrics = viewer.metrics || { days: viewer.days || 0, ideasCount: 0, tpHits: 0, reactionsCount: 0 };
  const balance = economy?.balance ?? viewer.coins ?? 0;
  const priorityPasses = economy?.priorityPasses ?? 0;

  const rrCalc = useMemo(() => {
    const e = Number(entryPrice);
    const s = Number(stopLoss);
    const t = Number(targetPrice);
    if (!Number.isFinite(e) || !Number.isFinite(s) || !Number.isFinite(t) || e <= 0 || s <= 0 || t <= 0) {
      return null;
    }
    const risk = direction === 'SHORT' ? s - e : e - s;
    const reward = direction === 'SHORT' ? e - t : t - e;
    if (risk <= 0 || reward <= 0) return { valid: false, rr: 0, reason: direction === 'LONG' ? 'LONG ต้องตั้ง SL ต่ำกว่า Entry และ TP สูงกว่า Entry' : 'SHORT ต้องตั้ง SL สูงกว่า Entry และ TP ต่ำกว่า Entry' };
    const rr = Number((reward / risk).toFixed(2));
    return { valid: rr >= 2, rr, reason: rr < 2 ? `ตอนนี้ R:R = 1:${rr} (ต้อง ≥ 1:2.0 เพื่อเข้าศึก 2R)` : '' };
  }, [entryPrice, stopLoss, targetPrice, direction]);

  async function handleClaim(rewardId) {
    if (!viewer.authenticated || busyId) return;
    setBusyId(rewardId);
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'claim', rewardId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error === 'REWARD_NOT_READY' ? 'ทำเงื่อนไขภารกิจให้ครบก่อนกดรับครับ' : 'กดรับเหรียญไม่สำเร็จ');
        return;
      }
      const msg = data.alreadyClaimed
        ? 'คุณรับรางวัลนี้ไปแล้ว'
        : `รับ +${data.earnedCoins} 🪙 สำเร็จ!${data.bonusCoins ? ` (รวมโบนัสครบ 7 วัน +${data.bonusCoins} 🪙!)` : ''}${data.aiGranted ? ` +${data.aiGranted} เครดิตถามน้องออม AI!` : ''}`;
      setOkMsg(msg);
      onNotice?.(msg);
      onEconomyUpdated?.({ economy: data.economy, balance: data.balance });
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusyId('');
    }
  }

  async function handleBuy(itemType, itemId, label) {
    if (!viewer.authenticated || busyId) return;
    setBusyId(`${itemType}:${itemId}`);
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'buy', itemType, itemId }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.error === 'INSUFFICIENT_COINS'
            ? 'เหรียญนักออมยังไม่พอครับ — กดรับเหรียญจากแท็บภารกิจก่อนได้เลย'
            : data.error === 'ALREADY_OWNED'
              ? 'คุณมีไอเทมชิ้นนี้อยู่ในตู้เสื้อผ้าแล้วครับ'
              : data.error === 'WEEKLY_PERK_LIMIT_REACHED'
                ? 'สิทธิ์แลกเครดิต AI สัปดาห์นี้ครบ 1 ครั้งแล้ว (รีเซ็ตทุกวันจันทร์)'
                : 'แลกซื้อไม่สำเร็จ กรุณาลองใหม่';
        setError(msg);
        return;
      }
      const msg =
        itemId === 'ai_credits_3'
          ? `แลก ${label} สำเร็จ! เครดิตถามน้องออม AI คงเหลือ ${data.aiBalance} ครั้ง`
          : itemId === 'priority_gm_pass'
            ? `แลก ${label} สำเร็จ! เปิดใช้งานได้ทันทีตอนกด "ตั้งห้องถามบนหัว"`
            : `ปลดล็อก ${label} ถาวรแล้ว! เข้าไปสวมใส่ในตู้เสื้อผ้าได้เลย ✨`;
      setOkMsg(msg);
      onNotice?.(msg);
      onEconomyUpdated?.({ economy: data.economy, balance: data.balance, ownedItems: data.ownedItems });
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusyId('');
    }
  }

  async function handleSubmit2R(e) {
    e.preventDefault();
    if (!viewer.authenticated || busyId) return;
    if (!rrCalc?.valid) {
      setError(rrCalc?.reason || 'กรุณากรอก Entry / SL / TP ให้ได้อัตราส่วน R:R ≥ 1:2');
      return;
    }
    setBusyId('submit-2r');
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/community/economy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit-2r',
          market,
          symbol,
          direction,
          entryPrice: Number(entryPrice),
          stopLoss: Number(stopLoss),
          targetPrice: Number(targetPrice),
          thesis,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg =
          data.error === 'RR_BELOW_2R'
            ? 'อัตราส่วน R:R ต้องได้อย่างน้อย 1:2.0 ครับ'
            : data.error === 'MEMBERSHIP_REQUIRED'
              ? 'ต้องเป็นสมาชิกทดลอง 7 วัน หรือ VIP ก่อนส่งแผนเข้าศึก 2R'
              : 'ส่งแผนไม่สำเร็จ กรุณาตรวจสอบสัญลักษณ์และราคา';
        setError(msg);
        return;
      }
      if (Array.isArray(data.leaderboard)) setBoard(data.leaderboard);
      setSymbol('');
      setEntryPrice('');
      setStopLoss('');
      setTargetPrice('');
      setThesis('');
      const msg = `ส่งแผนเข้าศึก 2R (R:R 1:${data.rr}) เรียบร้อย! ไปกดรับ +30 🪙 ที่แท็บภารกิจได้เลย ⚔️`;
      setOkMsg(msg);
      onNotice?.(msg);
      onEconomyUpdated?.({ economy: data.economy, weekly2R: data.leaderboard });
    } catch {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ');
    } finally {
      setBusyId('');
    }
  }

  const buyableCostumes = costumes.filter(c => c.coinPrice > 0);
  const buyablePets = pets.filter(p => p.coinPrice > 0);

  return (
    <div className={styles.modalBackdrop} role="dialog" aria-modal="true" aria-label="บอร์ดกิจกรรมกลางลาน ร้านเหรียญ และคู่มือ">
      <div className={styles.modalCard} style={{ maxWidth: 820 }}>
        <div className={styles.modalHeader}>
          <div>
            <h3>📋 บอร์ดกิจกรรมกลางลาน · ศึก 2R · ร้านแลกเหรียญ</h3>
            <p className={styles.sectionSub}>
              {viewer.rank?.emblem || '🌱'} {viewer.rank?.label || 'นักฝึกหัด'} (Lv.{viewer.level}) · 🪙 เหรียญนักออม: <strong style={{ color: '#fde68a' }}>{balance} 🪙</strong>
              {priorityPasses > 0 ? ` · ⚡ บัตรคิวพิเศษ GM: ${priorityPasses} ใบ` : ''}
            </p>
          </div>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="ปิดบอร์ดกิจกรรม">×</button>
        </div>

        {/* Navigation Tabs */}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {TABS.map(t => (
            <button
              key={t.id}
              type="button"
              className={tab === t.id ? styles.btnPrimary : styles.btnGhost}
              onClick={() => { setTab(t.id); setError(''); setOkMsg(''); }}
            >
              {t.label}
              {t.id === 'quests' && (economy?.readyCount || 0) > 0 && (
                <span style={{ marginLeft: 4, padding: '1px 6px', borderRadius: 999, background: '#ef4444', color: '#fff', fontSize: 11, fontWeight: 800 }}>
                  {economy.readyCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {error && <div className={styles.errorBanner}>{error}</div>}
        {okMsg && (
          <div style={{ padding: '10px 14px', borderRadius: 12, background: 'rgba(16,185,129,0.16)', border: '1px solid rgba(52,211,153,0.45)', color: '#a7f3d0', fontSize: 13.5, fontWeight: 600 }}>
            ✅ {okMsg}
          </div>
        )}

        {/* TAB 1: QUESTS & CLAIM COINS */}
        {tab === 'quests' && (
          <div style={{ display: 'grid', gap: 10 }}>
            {!viewer.authenticated && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: 12, borderRadius: 14, background: 'rgba(6,199,85,0.12)', border: '1px solid rgba(6,199,85,0.35)' }}>
                <span style={{ fontSize: 13, color: '#d1fae5' }}>เข้าสู่ระบบ LINE เพื่อเริ่มเก็บเหรียญรายวัน (สูงสุด 35 🪙/วัน + โบนัสครบ 7 วันอีก +50 🪙)</span>
                <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>💚 เข้า LINE ฟรี 7 วัน</a>
              </div>
            )}

            {(economy?.claimables || []).map(q => (
              <div
                key={q.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  flexWrap: 'wrap',
                  padding: '12px 14px',
                  borderRadius: 14,
                  background: q.ready ? 'rgba(245, 194, 107, 0.12)' : 'rgba(15, 23, 42, 0.72)',
                  border: `1px solid ${q.ready ? 'rgba(245, 194, 107, 0.5)' : 'rgba(148, 163, 184, 0.2)'}`,
                }}
              >
                <div style={{ display: 'grid', gap: 3 }}>
                  <strong style={{ fontSize: 14, color: '#f8fafc' }}>{q.title}</strong>
                  <small style={{ color: '#94a3b8', fontSize: 12 }}>{q.hint}</small>
                </div>
                {q.claimed ? (
                  <span className={styles.optionBadge} style={{ color: '#34d399' }}>✓ รับแล้ว</span>
                ) : q.ready ? (
                  <button
                    type="button"
                    className={styles.btnPrimary}
                    disabled={busyId === q.id}
                    onClick={() => handleClaim(q.id)}
                  >
                    {busyId === q.id ? 'กำลังรับ…' : `🎁 กดรับ +${q.coins} 🪙`}
                  </button>
                ) : q.id === 'weekly_2r_submit' ? (
                  <button type="button" className={styles.btnGhost} onClick={() => setTab('battle2r')}>
                    ไปส่งแผน 2R →
                  </button>
                ) : (
                  <span className={styles.optionBadge}>+{q.coins} 🪙</span>
                )}
              </div>
            ))}

            <div style={{ padding: 12, borderRadius: 12, background: 'rgba(15,23,42,0.65)', border: '1px solid rgba(56,189,248,0.2)', fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.6 }}>
              💡 <b>ความเร็วในการสะสมเหรียญ (สายฟรีเล่นสนุก):</b> เล่นวันละ 2 นาทีได้ 35 🪙/วัน · เล่นครบ 7 วัน + ส่งแผน 2R รับรวม <b>~325 🪙/สัปดาห์</b> → แลก <b>+3 เครดิตถามน้องออม AI (100 🪙)</b> หรือ <b>ชุดนักวิชาการ (120 🪙)</b> ได้ตั้งแต่สัปดาห์แรก!
            </div>
          </div>
        )}

        {/* TAB 2: WEEKLY 2R BATTLE */}
        {tab === 'battle2r' && (
          <div style={{ display: 'grid', gap: 16 }}>
            <div style={{ padding: 14, borderRadius: 14, background: 'rgba(15, 23, 42, 0.78)', border: '1px solid rgba(245, 194, 107, 0.3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <strong style={{ fontSize: 15, color: '#fde68a' }}>⚔️ ส่งแผนเข้าศึก 2R ประจำสัปดาห์ (ง่ายๆ 4 ช่อง)</strong>
                  <p className={styles.sectionSub} style={{ margin: '2px 0 0' }}>
                    ส่งแผนที่มี Risk:Reward ≥ 1:2 รับทันที +30 🪙 · หากแผนถึงเป้า TP รับโบนัส +100 🪙 + 2 เครดิต AI ฟรี + ปลดล็อกฉายา &ldquo;นักแม่นเป้า 2R&rdquo;
                  </p>
                </div>
              </div>

              <form className={styles.formGrid} onSubmit={handleSubmit2R}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 10 }}>
                  <label className={styles.field}>
                    ตลาด
                    <select value={market} onChange={e => setMarket(e.target.value)}>
                      {MARKETS.map(([k, lbl]) => <option key={k} value={k}>{lbl}</option>)}
                    </select>
                  </label>
                  <label className={styles.field}>
                    ชื่อหุ้น / สัญญา
                    <input required maxLength={20} value={symbol} onChange={e => setSymbol(e.target.value.toUpperCase())} placeholder="เช่น PTT, NVDA80, S50M26" />
                  </label>
                  <label className={styles.field}>
                    ฝั่งแผน
                    <select value={direction} onChange={e => setDirection(e.target.value)}>
                      <option value="LONG">🟢 LONG (มองขึ้น)</option>
                      <option value="SHORT">🔴 SHORT (มองลง)</option>
                    </select>
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10 }}>
                  <label className={styles.field}>
                    จุดเข้า (Entry)
                    <input required type="number" step="any" min="0.0001" value={entryPrice} onChange={e => setEntryPrice(e.target.value)} placeholder="100" />
                  </label>
                  <label className={styles.field}>
                    จุดตัดขาดทุน (SL)
                    <input required type="number" step="any" min="0.0001" value={stopLoss} onChange={e => setStopLoss(e.target.value)} placeholder="95" />
                  </label>
                  <label className={styles.field}>
                    เป้าหมายทำกำไร (TP)
                    <input required type="number" step="any" min="0.0001" value={targetPrice} onChange={e => setTargetPrice(e.target.value)} placeholder="112" />
                  </label>
                </div>

                {rrCalc && (
                  <div
                    style={{
                      padding: '8px 12px',
                      borderRadius: 10,
                      fontSize: 13,
                      fontWeight: 700,
                      background: rrCalc.valid ? 'rgba(16,185,129,0.16)' : 'rgba(244,63,94,0.14)',
                      border: `1px solid ${rrCalc.valid ? 'rgba(52,211,153,0.45)' : 'rgba(244,63,94,0.4)'}`,
                      color: rrCalc.valid ? '#6ee7b7' : '#fda4af',
                    }}
                  >
                    {rrCalc.valid ? `✅ ผ่านกฎ 2R! อัตราส่วน Risk : Reward = 1 : ${rrCalc.rr}` : `⚠️ ${rrCalc.reason}`}
                  </div>
                )}

                <label className={styles.field}>
                  เหตุผลสั้นๆ (ไม่บังคับ)
                  <input maxLength={240} value={thesis} onChange={e => setThesis(e.target.value)} placeholder="เช่น ยืนเหนือ EMA200 วอลุ่มเข้า Stage 2..." />
                </label>

                {viewer.authenticated ? (
                  <button type="submit" className={styles.btnPrimary} disabled={busyId === 'submit-2r' || !rrCalc?.valid}>
                    {busyId === 'submit-2r' ? 'กำลังส่งแผน…' : '⚔️ ส่งแผนเข้าศึก 2R ประจำสัปดาห์'}
                  </button>
                ) : (
                  <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>
                    💚 เข้า LINE เพื่อส่งแผนเข้าศึก 2R รับ +30 🪙 ฟรี →
                  </a>
                )}
              </form>
            </div>

            {/* Weekly Leaderboard */}
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 15, color: '#f8fafc' }}>🏆 ตารางอันดับศึก 2R สัปดาห์นี้ ({board.length} แผนผ่านกฎ)</h4>
              {board.length > 0 ? (
                <div style={{ display: 'grid', gap: 8 }}>
                  {board.map((row, idx) => (
                    <div
                      key={row.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 12,
                        background: 'rgba(15, 23, 42, 0.72)',
                        border: '1px solid rgba(148, 163, 184, 0.18)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <strong style={{ color: idx === 0 ? '#fbbf24' : '#94a3b8', width: 22 }}>#{idx + 1}</strong>
                        <img src={row.authorSprite} alt="" style={{ height: 42, width: 'auto', objectFit: 'contain' }} />
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 700, color: '#f8fafc' }}>
                            {row.rank?.emblem || '🌱'} {row.authorName} · <span style={{ color: '#38bdf8' }}>{row.symbol}</span> ({row.direction})
                          </div>
                          <small style={{ color: '#94a3b8', fontSize: 11.5 }}>{row.title}</small>
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={styles.optionBadge} style={{ color: '#6ee7b7' }}>1:{row.rr}</span>
                        <span className={styles.optionBadge}>{row.status === 'hit_tp' ? '🎯 ถึง TP!' : '🟢 Active'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className={styles.sectionSub} style={{ margin: 0 }}>
                  ยังไม่มีผู้ส่งแผนในสัปดาห์นี้ — เป็นคนแรกที่ส่งแผน 2R ขึ้นหัวตารางและรับ +30 🪙 ได้เลยครับ!
                </p>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: COIN SHOP */}
        {tab === 'shop' && (
          <div style={{ display: 'grid', gap: 14 }}>
            {/* Practical Perks */}
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14.5, color: '#fde68a' }}>⚡ สิทธิประโยชน์ใช้งานจริง (แลกด้วยเหรียญนักออม)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
                {shopPerks.map(p => (
                  <div key={p.id} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10, padding: 14, borderRadius: 14, background: 'rgba(15,23,42,0.78)', border: '1px solid rgba(245,194,107,0.3)' }}>
                    <div>
                      <strong style={{ fontSize: 14, color: '#f8fafc' }}>{p.name}</strong>
                      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8', lineHeight: 1.5 }}>{p.detail}</p>
                    </div>
                    <button
                      type="button"
                      className={balance >= p.coinPrice ? styles.btnPrimary : styles.btnGhost}
                      disabled={!viewer.authenticated || busyId === `perk:${p.id}` || balance < p.coinPrice}
                      onClick={() => handleBuy('perk', p.id, p.name)}
                    >
                      {busyId === `perk:${p.id}` ? 'กำลังแลก…' : `🪙 แลกเลย (${p.coinPrice} เหรียญ)`}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Permanent Costumes & Pets */}
            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14.5, color: '#6ee7b7' }}>🧥 ปลดล็อกชุด &amp; สัตว์เลี้ยงถาวร (สวมได้ทันทีกับตัวละครทั้ง 6 สไตล์!)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                {buyableCostumes.map(c => {
                  const unlocked = isCostumeUnlocked(c.id, { level: viewer.level, isVip: viewer.isVip, ownedItems });
                  return (
                    <div key={c.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, borderRadius: 14, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.2)', textAlign: 'center' }}>
                      <img src={spritePath({ character: viewer.appearance?.character || 'short', costume: c.id, pose: 'standing' })} alt="" style={{ height: 76, width: 'auto', objectFit: 'contain' }} />
                      <strong style={{ fontSize: 12.5 }}>{c.name}</strong>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{c.badge}</small>
                      {unlocked ? (
                        <span className={styles.optionBadge} style={{ color: '#34d399' }}>✓ ปลดล็อกแล้ว</span>
                      ) : (
                        <button
                          type="button"
                          className={balance >= c.coinPrice ? styles.btnPrimary : styles.btnGhost}
                          style={{ width: '100%', padding: '6px 8px', fontSize: 12 }}
                          disabled={!viewer.authenticated || busyId === `costume:${c.id}` || balance < c.coinPrice}
                          onClick={() => handleBuy('costume', c.id, c.name)}
                        >
                          🪙 {c.coinPrice} เหรียญ
                        </button>
                      )}
                    </div>
                  );
                })}
                {buyablePets.map(p => {
                  const unlocked = isPetUnlocked(p.id, { level: viewer.level, isVip: viewer.isVip, authenticated: viewer.authenticated, ownedItems });
                  return (
                    <div key={p.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 12, borderRadius: 14, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.2)', textAlign: 'center' }}>
                      <img src={petSpritePath(p.id)} alt="" style={{ height: 64, width: 'auto', objectFit: 'contain', marginTop: 12 }} />
                      <strong style={{ fontSize: 12.5 }}>{p.name}</strong>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{p.badge}</small>
                      {unlocked ? (
                        <span className={styles.optionBadge} style={{ color: '#34d399' }}>✓ ปลดล็อกแล้ว</span>
                      ) : (
                        <button
                          type="button"
                          className={balance >= p.coinPrice ? styles.btnPrimary : styles.btnGhost}
                          style={{ width: '100%', padding: '6px 8px', fontSize: 12 }}
                          disabled={!viewer.authenticated || busyId === `pet:${p.id}` || balance < p.coinPrice}
                          onClick={() => handleBuy('pet', p.id, p.name)}
                        >
                          🪙 {p.coinPrice} เหรียญ
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: GUIDE, RANKS & TITLES */}
        {tab === 'guide' && (
          <div style={{ display: 'grid', gap: 14 }}>
            <div style={{ padding: 14, borderRadius: 14, background: 'rgba(15,23,42,0.72)', border: '1px solid rgba(148,163,184,0.2)', fontSize: 13, color: '#e2e8f0', lineHeight: 1.65 }}>
              <strong style={{ color: '#fde68a', display: 'block', marginBottom: 4 }}>🎮 วิธีเล่นลานนักเทรดแบบเข้าใจใน 30 วินาที</strong>
              1. <b>คลิกพื้นหรือกด WASD / ลูกศร</b> เพื่อเดินเล่นบนลาน · คลิกบน Mini-Map เพื่อวาร์ปไปจุดนั้นทันที<br />
              2. <b>กด &ldquo;💬 ตั้งห้องถามบนหัว&rdquo;</b> เพื่อตั้งหัวข้อถาม ป้ายจะลอยติดหัวคุณและเดินตามไปได้ทุกที่ — ห้องจะเปลี่ยนสีจาก 🟠 รอตอบ → 🔵 GM เคาะคุย → 🟢 มีคนตอบแล้ว<br />
              3. <b>ระบบเปลี่ยนคลาส:</b> ทุกคนเริ่มต้นเป็น <b>🌱 โนวิส (Lv.1)</b> เมื่อเช็กอิน/สแกนครบ 3 วัน (Lv.2) จะเลือกเปลี่ยนคลาสขั้น 1 ได้ 4 สาย และอัปต่อเป็นคลาสขั้นสูง (Lv.4) / คลาสตำนาน (Lv.6)!<br />
              4. <b>เก็บเหรียญ 🪙 ฟรีทุกวัน</b> จากเช็กอิน (+10), โหวตตลาด (+10), คุยซุ้ม/ตั้งห้อง (+15), ครบ 7 วันโบนัส (+50), ส่งแผนศึก 2R (+30) เอาไปแลกเครดิตถามน้องออม AI, บัตรคิวพิเศษ GM หรือชุด/สัตว์เลี้ยงถาวร!
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14, color: '#a78bfa' }}>⚔️ สายเปลี่ยนคลาสอาชีพ (เริ่มต้นโนวิส → อัปเลเวลปลดล็อก)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8 }}>
                {jobs.map(j => {
                  const ok = isJobUnlocked(j.id, { level: viewer.level, tpHits: metrics.tpHits || 0, isVip: viewer.isVip, isGm: viewer.isGm });
                  return (
                    <div key={j.id} style={{ padding: '8px 11px', borderRadius: 10, background: 'rgba(15,23,42,0.68)', border: `1px solid ${ok ? 'rgba(167,139,250,0.45)' : 'rgba(148,163,184,0.16)'}` }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, color: ok ? '#e9d5ff' : '#94a3b8' }}>
                        <span>{ok ? '✅ ' : '🔒 '}{j.icon} {j.name}</span>
                        <small style={{ fontSize: 10, color: '#fbbf24' }}>{j.tierLabel}</small>
                      </div>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{j.requirement}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14, color: '#fde68a' }}>🏅 เส้นทางตราระดับหน้าชื่อ (ตอนนี้คุณ: {viewer.rank?.emblem} {viewer.rank?.label})</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
                {prestigeRanks.map(r => {
                  const active = viewer.rank?.tier === r.tier;
                  return (
                    <div key={r.tier} style={{ padding: 10, borderRadius: 12, background: active ? 'rgba(245,194,107,0.16)' : 'rgba(15,23,42,0.65)', border: `1px solid ${active ? r.color : 'rgba(148,163,184,0.18)'}`, textAlign: 'center' }}>
                      <div style={{ fontSize: 22 }}>{r.emblem}</div>
                      <strong style={{ fontSize: 12.5, color: r.color, display: 'block' }}>{r.label}</strong>
                      <small style={{ fontSize: 10.5, color: '#94a3b8' }}>{r.requirement}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: 14, color: '#6ee7b7' }}>🎖️ ฉายาเกียรติยศทั้งหมด (ปลดล็อกจากผลงานจริง)</h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8 }}>
                {earnedTitles.map(t => {
                  const ok = isTitleUnlocked(t.name, { ...metrics, isVip: viewer.isVip, isGm: viewer.isGm, ownedItems });
                  return (
                    <div key={t.id} style={{ padding: '8px 11px', borderRadius: 10, background: 'rgba(15,23,42,0.65)', border: `1px solid ${ok ? 'rgba(52,211,153,0.4)' : 'rgba(148,163,184,0.16)'}` }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: ok ? '#6ee7b7' : '#cbd5e1' }}>
                        {ok ? '✅ ' : '🔒 '}{t.name}
                      </div>
                      <small style={{ fontSize: 11, color: '#94a3b8' }}>{t.requirement}</small>
                    </div>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <small style={{ color: '#94a3b8', fontSize: 12 }}>อยากปลดล็อกชุดแม่ทัพทองคำ + กระทิงทองทันทีโดยไม่ต้องรอสะสม?</small>
              <Link href="/open-account" className={styles.btnVip}>👑 เปิดพอร์ต 3 โบรก VIP ฟรี →</Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
