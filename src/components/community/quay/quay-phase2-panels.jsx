'use client';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, ChartCandlestick, Check, Clock, Coins, Crown, Flame, Gift,
  HelpCircle, LockKeyhole, Shield, Sparkles, Star, Trophy,
} from 'lucide-react';
import { playGameSfx } from './quay-sfx.js';
import s from './quay.module.css';

function formatCountdown(sec = 0) {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const r = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function RiseTimedQuizPanel({ rise, muted = false, onCoinsChanged, onFloat }) {
  const state = rise.data;
  const quiz = state?.timedQuiz;
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick((v) => v + 1), 1000);
    return () => clearInterval(t);
  }, []);

  if (!quiz) return <div className={s.panelBody}><p role="status">กำลังโหลดรอบคำถามการลงทุน…</p></div>;

  const remaining = Math.max(0, (quiz.remainingSec || 0) - tick);

  async function answer(choice) {
    const res = await rise.act({ action: 'answerTimedQuiz', choice });
    if (res) {
      playGameSfx(res.correct ? 'coin' : 'forge_fail', '', muted);
      onFloat?.(res.correct ? `+${res.coinsEarned} 🪙 Streak ${res.streak}!` : `+${res.coinsEarned} 🪙`);
      onCoinsChanged?.();
    }
  }

  return (
    <div className={s.panelBody}>
      {rise.error && <p role="alert" className={s.cityError}>{rise.error}</p>}
      {rise.notice && <p role="status" className={s.success}>{rise.notice}</p>}

      <section className={s.riseBannerCard}>
        <div className={s.riseBannerHead}>
          <HelpCircle size={20} />
          <div>
            <strong>ปราชญ์คำถามการลงทุน · วันละ 10 รอบ (09:00–18:59 น.)</strong>
            <small>เปิดรอบละ 35 นาทีแรกของทุกชั่วโมง — มาไม่ทันถือว่าพลาดรอบนั้น! ยิ่งตอบถูกต่อเนื่อง Streak ยิ่งได้เหรียญสูง</small>
          </div>
          <span className={s.questRewardPill}>
            <Flame size={12} /> Streak {quiz.currentStreak}
          </span>
        </div>
        <div className={s.row} style={{ justifyContent: 'space-between' }}>
          <small><Clock size={13} style={{ verticalAlign: 'middle' }} /> {quiz.nextRoundLabel}{remaining > 0 ? ` · ${formatCountdown(remaining)}` : ''}</small>
          <small>รอบถัดไปถ้าถูก: <strong>+{quiz.nextRewardCoins} 🪙</strong> (สูงสุด +50 🪙)</small>
        </div>
        <div className={s.quizStrip} aria-label="สถานะ 10 รอบวันนี้">
          {quiz.rounds.map((r) => (
            <span key={r.slot} className={s.quizDot} data-status={r.status} title={`รอบ ${r.slot + 1} (${String(r.hour).padStart(2, '0')}:00)`}>
              {String(r.hour).padStart(2, '0')}
            </span>
          ))}
        </div>
      </section>

      {quiz.question ? (
        <section className={s.riseFlashCard}>
          <div className={s.questStepHead}>
            <span className={s.questBadge}>{quiz.question.topic}</span>
            <h3>รอบที่ {quiz.roundNumber}/10 · {quiz.question.q}</h3>
          </div>
          {quiz.question.answered ? (
            <div className={s.detail}>
              <p className={s.success}>
                <Check size={15} /> {quiz.question.answered.correct ? `ตอบถูก! รับ +${quiz.question.answered.coins} NUGA Coin` : `ตอบไปแล้ว (รับ +${quiz.question.answered.coins} 🪙)`}
              </p>
              <p className={s.questWhy}><strong>บทเรียนสั้น:</strong> {quiz.question.answered.tip}</p>
            </div>
          ) : (
            <div className={s.answers}>
              {quiz.question.opts.map((opt, idx) => (
                <button key={opt} type="button" disabled={rise.busy} onClick={() => answer(idx)}>
                  {opt} <ArrowRight size={15} />
                </button>
              ))}
            </div>
          )}
        </section>
      ) : (
        <div className={s.empty}>
          <Clock size={32} />
          <h3>ขณะนี้ยังไม่ถึงเวลารอบถัดไป</h3>
          <p>{quiz.nextRoundLabel}</p>
          <small>ตอบถูกสะสมแล้ว {quiz.totalCorrect} ข้อ · สถิติต่อเนื่องสูงสุด {quiz.bestStreak} รอบ</small>
        </div>
      )}
    </div>
  );
}

export function RiseChristmasGachaPanel({ rise, look, muted = false, onCoinsChanged, onReloadAccount, onEquipWearable, onFloat }) {
  const state = rise.data;
  const gacha = state?.gacha;
  const [tab, setTab] = useState('pull'); // 'pull' | 'burn'
  const [lastPulls, setLastPulls] = useState([]);
  const [revealState, setRevealState] = useState(null); // { rarity, pulls, count }
  const revealTimer = useRef(null);

  useEffect(() => () => clearTimeout(revealTimer.current), []);

  if (!gacha) return <div className={s.panelBody}><p role="status">กำลังเปิดตู้กาชาคริสต์มาส…</p></div>;

  const invById = new Map((gacha.inventory || []).map((i) => [i.itemId, i]));
  const duplicateItems = (gacha.inventory || []).filter((i) => (i.count || 0) > 1);
  const spareByRank = {};
  for (const row of duplicateItems) {
    spareByRank[row.rarity] = (spareByRank[row.rarity] || 0) + (row.count - 1);
  }
  const totalDuplicates = duplicateItems.reduce((sum, i) => sum + (i.count - 1), 0);

  function finishReveal(pulls, rarity) {
    clearTimeout(revealTimer.current);
    setRevealState(null);
    setLastPulls(pulls);
    playGameSfx('gacha_reveal', rarity, muted);
    if (rarity === 'SSR' || rarity === 'SR') onFloat?.(`👑 [${rarity}] JACKPOT!`);
  }

  async function pull(count) {
    playGameSfx('gacha_shake', '', muted);
    const res = await rise.act({ action: 'pullGacha', count });
    if (res?.pulls) {
      const bestRarity = res.bestRarity || 'E';
      setRevealState({ rarity: bestRarity, pulls: res.pulls, count });
      clearTimeout(revealTimer.current);
      revealTimer.current = setTimeout(() => finishReveal(res.pulls, bestRarity), 1050);
    }
    if (res) {
      onCoinsChanged?.();
      onReloadAccount?.();
    }
  }

  async function exchange(itemId) {
    const res = await rise.act({ action: 'exchangeGachaDust', itemId });
    if (res) {
      playGameSfx('coin', '', muted);
      onCoinsChanged?.();
      onReloadAccount?.();
    }
  }

  async function burn(itemId) {
    const res = await rise.act({ action: 'burnUtility', itemId });
    if (res) {
      playGameSfx('coin', '', muted);
      onCoinsChanged?.();
    }
  }

  async function fuseRank(fromRarity) {
    const res = await rise.act({ action: 'fuseDuplicates', fromRarity });
    if (res) {
      playGameSfx(res.success ? 'forge_ok' : 'forge_fail', '', muted);
      onFloat?.(res.success ? `🔥 หลอมติด [${res.to}]!` : `💥 หลอมพลาด +${res.failDust} MUST`);
      onCoinsChanged?.();
      onReloadAccount?.();
    }
  }

  async function salvageItem(itemId) {
    const res = await rise.act({ action: 'salvageDuplicate', itemId });
    if (res) {
      playGameSfx('coin', '', muted);
      onFloat?.(res.scrolls ? `+${res.scrolls} ใบกันแตก!` : `+${res.dust} MUST!`);
      onCoinsChanged?.();
    }
  }

  async function limitBreak(itemId) {
    const res = await rise.act({ action: 'limitBreakItem', itemId });
    if (res) {
      playGameSfx('forge_ok', '', muted);
      onFloat?.(`★ ปลุกพลัง ★${res.stars}!`);
      onCoinsChanged?.();
    }
  }

  return (
    <div className={s.panelBody}>
      {rise.error && <p role="alert" className={s.cityError}>{rise.error}</p>}
      {rise.notice && <p role="status" className={s.success}>{rise.notice}</p>}

      {revealState && (
        <div className={s.gachaRevealOverlay} data-rarity={revealState.rarity} onClick={() => finishReveal(revealState.pulls, revealState.rarity)}>
          <div className={s.gachaRevealBox} data-rarity={revealState.rarity}>
            <span className={s.gachaRevealGlow} />
            <Gift size={46} />
            <strong>กำลังเปิดกล่อง {revealState.count} โรล…</strong>
            <small>แสงแรงค์สูงสุด: <b>{revealState.rarity}</b> (แตะเพื่อข้าม)</small>
          </div>
        </div>
      )}

      <div className={s.cityTabs} role="tablist" aria-label="สลับโหมดกาชาและเตาเผาของซ้ำ">
        <button type="button" aria-pressed={tab === 'pull'} onClick={() => setTab('pull')}>
          <Gift size={14} /> ตู้สุ่ม &amp; แลก MUST
        </button>
        <button type="button" aria-pressed={tab === 'burn'} onClick={() => setTab('burn')}>
          <Flame size={14} /> เตาเผาของซ้ำ {totalDuplicates > 0 ? `(${totalDuplicates})` : ''}
        </button>
      </div>

      {tab === 'burn' ? (
        <>
          <section className={s.riseBannerCard}>
            <div className={s.riseBannerHead}>
              <Flame size={22} />
              <div>
                <strong>🔥 เตาเผาของซ้ำ (Double Burn · ลดของเกลือ &amp; ปั้นบารมี ★5)</strong>
                <small>ของซ้ำชิ้นที่ 2 ขึ้นไป (ชิ้นหลักปลอดภัยไม่หาย!) เลือกหลอมขึ้นแรงค์, ย่อยเป็นใบกันแตก, หรือปลุกพลัง ★1–★5 ได้ทันที</small>
              </div>
              <span className={s.questRewardPill}>โบนัส ★ Idle +{gacha.starIdleBonusPct || 0}%</span>
            </div>
            <small>มีของซ้ำพร้อมเผาตอนนี้: <strong>{totalDuplicates} ชิ้น</strong> · ดาวปลุกพลังสะสมรวม: <strong>★{gacha.totalStars || 0}</strong> (โบนัสรายได้กิจการ +2%/ดาว สูงสุด +20%)</small>
          </section>

          <section className={s.detail}>
            <span className={s.kicker}>1. เตาหลอมอัปแรงค์ (ใช้ของซ้ำแรงค์เดียวกัน 3 ชิ้น + NUGA Coin)</span>
            <div className={s.fusionGrid}>
              {(gacha.fusionRecipes || []).map((rec) => {
                const have = spareByRank[rec.from] || 0;
                const canFuse = have >= rec.need && state.coins >= rec.coinCost;
                return (
                  <article key={rec.from} className={s.fusionCard} data-ready={canFuse ? 'true' : undefined}>
                    <div className={s.questStepHead}>
                      <strong>3× {rec.from} → {rec.to}</strong>
                      <span className={s.questRewardPill}>ติด {rec.rate}%</span>
                    </div>
                    <small>ของซ้ำ {rec.from}: <b>{have}/{rec.need}</b> · ค่าหลอม {rec.coinCost} 🪙</small>
                    <small>ถ้าพลาดคืน +{rec.failDust} MUST{rec.failScrolls ? ` +${rec.failScrolls} ใบกันแตก` : ''}</small>
                    <button
                      type="button"
                      className={canFuse ? s.primary : s.secondary}
                      disabled={rise.busy || !canFuse}
                      onClick={() => fuseRank(rec.from)}
                    >
                      <Flame size={13} /> หลอมขึ้น {rec.to}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <section className={s.detail}>
            <span className={s.kicker}>2. ปลุกพลังชิ้นหลัก (★0 → ★5 MAX) หรือ ย่อยสลายเป็นใบกันแตกตีบวก</span>
            {duplicateItems.length === 0 ? (
              <p className={s.questWhy}>ยังไม่มีของซ้ำในคลังตอนนี้ — เมื่อสุ่มกาชาได้ชิ้นเดิมซ้ำตั้งแต่ชิ้นที่ 2 ขึ้นไป จะมาโผล่ที่เตาเผานี้ทันทีครับ!</p>
            ) : (
              <div className={s.questJourney}>
                {duplicateItems.map((row) => {
                  const meta = gacha.pool.find((p) => p.id === row.itemId);
                  const spare = row.count - 1;
                  const salvage = gacha.salvageValues?.[row.rarity];
                  const maxStar = (row.stars || 0) >= (gacha.limitBreakMaxStars || 5);
                  return (
                    <article key={row.itemId} className={s.questStep}>
                      <div className={s.questStepHead}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {meta?.image && <img src={meta.image} alt="" style={{ width: 42, height: 42, objectFit: 'contain' }} />}
                          <div>
                            <strong>[{row.rarity}] {meta?.name || row.itemId} {row.stars > 0 ? `★${row.stars}` : ''}</strong>
                            <small style={{ display: 'block', color: '#b4cdd9' }}>มีของซ้ำพร้อมเผา: <b>{spare} ชิ้น</b> (ชิ้นหลักเก็บไว้ปลอดภัย)</small>
                          </div>
                        </div>
                      </div>
                      <div className={s.row}>
                        <button
                          type="button"
                          className={s.primary}
                          disabled={rise.busy || maxStar || state.coins < (gacha.limitBreakCost || 50)}
                          onClick={() => limitBreak(row.itemId)}
                        >
                          <Star size={14} /> {maxStar ? 'ปลุกพลังเต็ม ★5 MAX' : `ปลุกพลัง ★${(row.stars || 0) + 1} (${gacha.limitBreakCost || 50} 🪙)`}
                        </button>
                        <button
                          type="button"
                          className={s.secondary}
                          disabled={rise.busy}
                          onClick={() => salvageItem(row.itemId)}
                        >
                          <Flame size={14} /> ย่อย 1 ชิ้น ({salvage?.label || '+15 MUST'})
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        <>
      <section className={s.gachaHero}>
        <div className={s.riseBannerHead}>
          <Gift size={22} />
          <div>
            <strong>🎄 {gacha.season.name}</strong>
            <small>{gacha.season.subtitle}</small>
          </div>
          <span className={s.questRewardPill}><Coins size={12} /> {state.coins.toLocaleString('th-TH')} 🪙</span>
        </div>
        <div className={s.gachaOdds}>
          {gacha.rarities.map((r) => (
            <span key={r.id} style={{ borderColor: r.color, color: r.color }}>
              <strong>{r.label}</strong> {r.rate}%
            </span>
          ))}
          <span style={{ borderColor: '#7ce5d2', color: '#9cf9e8' }}>
            <strong>MUST 100%</strong> +{gacha.season.mustTokenPerPull || 10} เหรียญเทศกาล/โรล
          </span>
        </div>
        <div className={s.row} style={{ justifyContent: 'space-between' }}>
          <small>การันตี R / SR / SSR: <strong>{gacha.pitySsr}/{gacha.season.pityThreshold}</strong> โรล</small>
          <small><Star size={12} style={{ verticalAlign: 'middle' }} /> เหรียญเทศกาล (MUST): <strong>{gacha.starDust}</strong> ชิ้น (สะสมแลกตรงได้)</small>
        </div>
        <div className={s.row}>
          <button type="button" className={s.primary} disabled={rise.busy || state.coins < gacha.season.pullCost} onClick={() => pull(1)}>
            <Sparkles size={15} /> สุ่ม 1 ครั้ง ({gacha.season.pullCost} 🪙 · MUST +10)
          </button>
          <button type="button" className={s.primary} disabled={rise.busy || state.coins < gacha.season.pullCost * 9} onClick={() => pull(10)}>
            <Crown size={15} /> สุ่ม 10 ครั้ง ({gacha.season.pullCost * 9} 🪙 · MUST +100!)
          </button>
        </div>
      </section>

      {lastPulls.length > 0 && (
        <section className={s.detail}>
          <span className={s.kicker}>ผลการสุ่มล่าสุด</span>
          <div className={s.gachaGrid}>
            {lastPulls.map((p, idx) => (
              <article key={p.id + idx} className={s.gachaCard} data-rarity={p.rarity}>
                <span className={s.gachaRarity}>{p.rarity}</span>
                <img src={p.image} alt={p.name} />
                <strong>{p.name}</strong>
                {p.isDuplicate && <small>เก็บเข้าเตาเผาของซ้ำ (+1 ชิ้น)</small>}
              </article>
            ))}
          </div>
        </section>
      )}

      <details className={s.questSub} open>
        <summary><span>คลังของคริสต์มาส &amp; แลกตรงด้วยเหรียญเทศกาล MUST ({invById.size}/{gacha.pool.filter(i=>i.slot!=='consumable').length} ชิ้นถาวร)</span><small>ไม่ต้องพึ่งดวงอย่างเดียว</small></summary>
        <div className={s.gachaGrid} style={{ marginTop: 10 }}>
          {gacha.pool.filter((i) => i.slot !== 'consumable').map((item) => {
            const ownedRow = invById.get(item.id);
            const has = Boolean(ownedRow);
            const isWearing =
              (item.wearSlot === 'mantle' && gacha.mantleEquipped) ||
              (item.wearSlot === 'hat' && look?.hat === item.wearGearId) ||
              (item.wearSlot === 'hand' && look?.hand === item.wearGearId);
            return (
              <article key={item.id} className={s.gachaCard} data-rarity={item.rarity} data-owned={has ? 'true' : undefined}>
                <span className={s.gachaRarity}>{item.rarity}</span>
                {ownedRow?.stars > 0 && <span className={s.gachaStars}>★{ownedRow.stars}</span>}
                <img src={item.image} alt={item.name} />
                <strong>{item.name}{ownedRow?.count > 1 ? ` ×${ownedRow.count}` : ''}</strong>
                <small>{item.detail}</small>
                {has ? (
                  item.wearSlot ? (
                    <button
                      type="button"
                      className={isWearing ? s.secondary : s.primary}
                      disabled={rise.busy}
                      onClick={() => onEquipWearable?.(item, isWearing)}
                    >
                      {isWearing ? 'สวมใส่อยู่ ✓ (กดถอด)' : 'สวมใส่ทันที'}
                    </button>
                  ) : (
                    <span className={s.risePillDone}><Check size={12} /> มีแล้ว</span>
                  )
                ) : (
                  <button
                    type="button"
                    className={s.secondary}
                    disabled={rise.busy || gacha.starDust < item.dustCost}
                    onClick={() => exchange(item.id)}
                  >
                    แลก {item.dustCost} เหรียญเทศกาล
                  </button>
                )}
              </article>
            );
          })}
        </div>
      </details>

      {/* 3-Year Anti-Inflation Utility Coin Burn Store */}
      <section className={s.detail}>
        <span className={s.kicker}>ร้านเบิร์น NUGA Coin แลกสิทธิประโยชน์จริง (Anti-Inflation)</span>
        <h3>ใช้เหรียญที่ฟาร์มได้ แลกเครื่องมือลงทุนจริง</h3>
        <div className={s.questJourney}>
          {(state.burnStore || []).map((item) => (
            <article key={item.id} className={s.questStep}>
              <div className={s.questStepHead}>
                <h3>{item.name}</h3>
                <span className={s.questRewardPill}>{item.cost} 🪙</span>
              </div>
              <p className={s.questWhy}>{item.detail}</p>
              <button
                type="button"
                className={s.primary}
                disabled={rise.busy || state.coins < item.cost}
                onClick={() => burn(item.id)}
              >
                แลกด้วย {item.cost} NUGA Coin
              </button>
            </article>
          ))}
        </div>
      </section>
        </>
      )}
    </div>
  );
}

export function RiseWhaleBoothPanel({ rise, rpg, onOpenForge, onOpenScanner }) {
  const [scans, setScans] = useState(null);
  const [err, setErr] = useState('');
  const refine = rpg.data?.profile?.refine ?? rise.data?.refine ?? 0;
  const unlocked = refine >= 7;

  useEffect(() => {
    if (!unlocked) return;
    let active = true;
    fetch('/api/community/quay/rpg?view=whale', { cache: 'no-store' })
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw Error(json.error || 'WHALE_LOCKED');
        if (active) setScans(json.scans || []);
      })
      .catch((e) => { if (active) setErr(e.message); });
    return () => { active = false; };
  }, [unlocked]);

  return (
    <div className={s.panelBody}>
      <section className={s.riseBannerCard}>
        <div className={s.riseBannerHead}>
          <Crown size={22} />
          <div>
            <strong>VIP ห้องวาฬ (+7) · เรดาร์สแกนกลุ่มนักลงทุนระดับสูง</strong>
            <small>ดูรายชื่อหุ้นที่สมาชิกตีบวก +7 ขึ้นไปกำลังสแกนและแชร์แบบเรียลไทม์ (24 ชม. ล่าสุด)</small>
          </div>
          <span className={s.questRewardPill}>ของคุณ +{refine}</span>
        </div>
      </section>

      {!unlocked ? (
        <div className={s.detail}>
          <span className={s.kicker}>ยังไม่ปลดล็อก (ต้องการระดับตีบวก +7)</span>
          <h3>วิธีเข้า VIP ห้องวาฬใน 3 ขั้นง่ายๆ</h3>
          <p className={s.questWhy}>
            1. ฟาร์ม NUGA Coin จากย่านกิจการ Idle, เควสรายวัน และคำถาม 10 รอบ<br />
            2. เข้า <strong>โรงตีบวก &amp; สไตล์</strong> กดตีบวกครั้งละ 50 🪙 (+1 ถึง +4 โซนปลอดภัยไม่แตก, +5 ขึ้นไปเริ่มลุ้นลดขั้น/แตก)<br />
            3. ช่วง +6 → +7 ใส่ <strong>ใบกันแตก</strong> เพื่อกันลดขั้น พอถึง +7 ปุ๊บซุ้มห้องวาฬจะเปิดทันทีพร้อมออร่าเพลิงทองใต้เท้า!
          </p>
          <progress className={s.riseProgress} max={7} value={Math.min(7, refine)} />
          <button type="button" className={s.primary} onClick={onOpenForge}>
            <Shield size={16} /> ไปโรงตีบวกเลย (เหลืออีก {7 - refine} ขั้น) <ArrowRight size={15} />
          </button>
        </div>
      ) : err ? (
        <div className={s.empty}>
          <LockKeyhole size={32} />
          <h3>ต้องมีสิทธิ์สมาชิกสแกนหุ้นไทย</h3>
          <p>เข้าสู่ระบบด้วยบัญชี LINE ที่มีสิทธิ์สแกนหุ้นไทยเพื่อดูเรดาร์ห้องวาฬ</p>
          <a className={s.primary} href="/account">ตรวจสิทธิ์สมาชิก</a>
        </div>
      ) : !scans ? (
        <p role="status">กำลังดึงเรดาร์หุ้นจากห้องวาฬ…</p>
      ) : scans.length === 0 ? (
        <div className={s.empty}>
          <Trophy size={32} />
          <h3>คุณเข้ามาในห้องวาฬ +7 แล้ว!</h3>
          <p>ยังไม่มีรายการแชร์สแกนใหม่ใน 24 ชม. ล่าสุด ลองกดเปิดสแกนด้วยอาวุธและเปิดปุ่มแชร์เข้าห้องวาฬได้เลย</p>
          <button type="button" className={s.primary} onClick={onOpenForge}>ไปกดสแกนด้วยอาวุธ</button>
        </div>
      ) : (
        <div className={s.questJourney}>
          {scans.map((row) => (
            <article key={row.symbol + row.shared} className={s.questStep} data-highlight="true">
              <div className={s.questStepHead}>
                <strong>{row.symbol}</strong>
                <small>อาวุธที่ใช้: {row.item}</small>
                <button type="button" className={s.primary} onClick={() => onOpenScanner('thai', row.symbol)}>
                  <ChartCandlestick size={14} /> ดูกราฟในเกม
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
