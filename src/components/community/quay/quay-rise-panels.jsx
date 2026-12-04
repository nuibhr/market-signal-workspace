'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight, Building2, ChartCandlestick, Check, Coins, Crown, Gift, Heart, LockKeyhole,
  PawPrint, RefreshCw, ShieldAlert, Sparkles, Trash2, Trophy, Zap,
} from 'lucide-react';
import { RISE_LANDMARKS } from '../../../community/quay/rise-catalog.mjs';
import { isPetUnlocked } from '../../../community/appearance.mjs';
import { companionSpecies } from '../../../community/progression.mjs';
import { atlasRoot } from '../../../community/quay/terrain.mjs';
import { playGameSfx } from './quay-sfx.js';
import s from './quay.module.css';

const RISE_URL = '/api/community/quay/rise';
const RISE_ERRORS = {
  RISE_NO_COINS: 'NUGA Coin ยังไม่พอ ลองเก็บรายได้จากกิจการ Idle หรือทำเควส 1 คลิกเพิ่ม!',
  RISE_ALREADY_OWNED: 'คุณเปิดกิจการนี้ไปแล้ว',
  RISE_NOT_OWNED: 'ต้องเปิดกิจการนี้ก่อน',
  RISE_MAX_LEVEL: 'กิจการนี้อัปเกรดถึงเลเวลสูงสุดแล้ว',
  RISE_MANAGER_HIRED: 'จ้างผู้จัดการประจำกิจการนี้แล้ว',
  RISE_NOTHING_TO_COLLECT: 'กำลังสะสมรายได้อยู่ รอสักครู่แล้วค่อยมากดเก็บนะ',
  RISE_ALREADY_CLAIMED: 'รับรางวัลรายการนี้ไปแล้ว',
  RISE_QUEST_INCOMPLETE: 'ทำกิจกรรมของเควสให้ครบก่อนรับรางวัล',
  RISE_REROLL_USED: 'วันนี้ใช้สิทธิ์สุ่มเปลี่ยนเควสฟรีครบแล้ว (พรุ่งนี้รีเซ็ตใหม่)',
  RISE_COMBO_LOCKED: 'ทำเควสให้ครบตามเป้าก่อนเปิดกล่องคอมโบ',
  RISE_ALREADY_ANSWERED: 'คุณตอบมินิเควสรอบนี้ไปแล้ว',
  RISE_LOGIN_REQUIRED: 'เข้าสู่ระบบ LINE เพื่อรับสิทธิ์สมาชิกและบันทึกข้อมูลถาวร',
  RISE_SUBSCRIPTION_REQUIRED: 'กล่องรายเดือนสงวนไว้สำหรับสมาชิกแพ็กเกจ Starter 159฿ / Pro 399฿',
  RISE_MONTHLY_ALREADY_CLAIMED: 'คุณเปิดกล่องสมาชิกรอบเดือนนี้ไปแล้ว',
  RISE_INVALID_SYMBOL: 'กรุณาระบุชื่อย่อหุ้นให้ถูกต้อง (เช่น PTT, ADVANC, NVDA)',
  RISE_INVALID_HOLDING: 'กรุณากรอกราคาทุนและจำนวนหุ้นให้ถูกต้อง (> 0)',
  RISE_PORTFOLIO_LIMIT: 'ครบจำนวนหุ้นสูงสุดของแพ็กเกจปัจจุบันแล้ว (อัปเกรด Pro 399 เพิ่มได้ถึง 20 ตัว)',
  RISE_SYMBOL_NO_DATA: 'ยังไม่พบข้อมูลแท่งเทียนของหุ้นนี้ในฐานข้อมูล ลองกรอกจุดคัทเองได้ทันที',
  RISE_MOUNT_LOCKED: 'ปลดล็อกร่างสัตว์ขี่เมื่อคู่หูถึง Lv.10 หรือเป็นสมาชิก Pro 399 ครบ 3 เดือน',
};

export function useQuayRise(ready) {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const pending = useRef(false);

  const load = useCallback(async (signal) => {
    try {
      const res = await fetch(RISE_URL, { cache: 'no-store', signal });
      if (!res.ok) return;
      const json = await res.json();
      if (!signal?.aborted) setData(json);
    } catch {}
  }, []);

  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    void load(ctrl.signal);
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 60_000);
    return () => {
      ctrl.abort();
      clearInterval(timer);
    };
  }, [ready, load]);

  const act = useCallback(async (payload) => {
    if (pending.current || !ready) return null;
    pending.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch(RISE_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw Error(json.error || 'RISE_FAILED');
      if (json.state) setData(json.state);
      if (json.message) setNotice(json.message);
      return json;
    } catch (e) {
      setError(RISE_ERRORS[e.message] || 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง');
      return null;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }, [ready]);

  return { data, busy, error, notice, act, reload: () => load(), clearNotice: () => setNotice('') };
}

export function RiseQuestHub({ rise, onGuide, onOpenArena, onOpenBusiness, onOpenScanner, onOpenForge, onOpenPortfolio, onCoinsChanged }) {
  const state = rise.data;
  if (!state) return <div className={s.panelBody}><p role="status">กำลังโหลดภารกิจประจำวัน…</p></div>;

  async function runAndSync(payload) {
    const res = await rise.act(payload);
    if (res && onCoinsChanged) onCoinsChanged();
    return res;
  }

  function jumpToQuest(q) {
    if (q.landmark === 'business') { onGuide(RISE_LANDMARKS.business); onOpenBusiness(); return; }
    if (q.landmark === 'scanner') { onOpenScanner('thai'); void rise.act({ action: 'trackQuest', questId: 'scanner_open' }); return; }
    if (q.landmark === 'forge') { onOpenForge(); return; }
    if (q.id === 'portfolio_guard') { onOpenPortfolio(); return; }
    if (q.id === 'pet_bond') { onOpenPortfolio(); return; }
    onOpenArena();
  }

  const mem = state.membership;
  const flash = state.flash;

  return (
    <div className={s.panelBody}>
      {rise.error && <p role="alert" className={s.cityError}>{rise.error}</p>}
      {rise.notice && <p role="status" className={s.success}>{rise.notice}</p>}

      {/* Monthly Member Chest (Pro 399 / Starter 159 / Free Preview) */}
      <section className={s.riseBannerCard}>
        <div className={s.riseBannerHead}>
          <Crown size={18} />
          <div>
            <strong>กล่องสมาชิกประจำเดือน · {mem.label}</strong>
            <small>{mem.paidMonths > 0 ? `สะสมแล้ว ${mem.paidMonths} เดือน (ครบ 3 เดือนปลดล็อกร่างสัตว์ขี่ไวขึ้น!)` : mem.perkSummary}</small>
          </div>
        </div>
        {mem.canClaim ? (
          <button type="button" className={s.primary} disabled={rise.busy} onClick={() => runAndSync({ action: 'claimMonthlyChest' })}>
            <Gift size={16} /> เปิดกล่องรับ +{mem.coins} NUGA Coin + {mem.scrolls} ใบกันแตก
          </button>
        ) : mem.claimedThisMonth ? (
          <span className={s.risePillDone}><Check size={14} /> รับกล่องเดือน {state.month} แล้ว</span>
        ) : (
          <a className={s.secondary} href="/account">สมัคร PRO VIP 399฿ (คุ้ม 2 เด้ง: สแกนจริง + 500 🪙/ด.) <ArrowRight size={14} /></a>
        )}
      </section>

      {/* Combo Progress Bar */}
      <section className={s.riseComboBar}>
        <div>
          <strong>คอมโบเควสรายวัน ({state.claimedCount}/4)</strong>
          <small>ยิ่งทำครบยิ่งได้เหรียญก้อนโต + ใบกันแตกตีบวก</small>
        </div>
        <div className={s.row}>
          {state.combos.map((c) => (
            <button
              key={c.tier}
              type="button"
              className={c.ready ? s.primary : s.secondary}
              disabled={!c.ready || rise.busy}
              onClick={() => runAndSync({ action: 'claimCombo', tier: c.tier })}
            >
              <Gift size={14} />
              {c.claimed ? `รับ ${c.label} แล้ว` : `${c.label} (+${c.coins}🪙${c.scrolls ? '+ใบกันแตก' : ''})`}
            </button>
          ))}
        </div>
      </section>

      {/* Endless Rotating Daily Quests */}
      <div className={s.questJourney}>
        {state.quests.map((q) => (
          <article key={q.slot} className={s.questStep} data-highlight={q.ready ? 'true' : undefined}>
            <div className={s.questStepHead}>
              <span className={s.questBadge}>{q.slot + 1}</span>
              <h3>{q.title}</h3>
              <span className={s.questRewardPill}>+{q.coins} 🪙 · +{q.petExp} XP</span>
            </div>
            <p className={s.questWhy}>{q.actionHint}</p>
            <div className={s.row}>
              {q.claimed ? (
                <span className={s.risePillDone}><Check size={14} /> รับรางวัลแล้ว</span>
              ) : q.ready ? (
                <button type="button" className={s.primary} disabled={rise.busy} onClick={() => runAndSync({ action: 'claimQuest', slot: q.slot })}>
                  <Coins size={15} /> กดรับ +{q.coins} NUGA Coin
                </button>
              ) : (
                <>
                  <button type="button" className={s.primary} onClick={() => jumpToQuest(q)}>
                    ไปทำเควสนี้ <ArrowRight size={14} />
                  </button>
                  <button
                    type="button"
                    className={s.secondary}
                    onClick={() => onGuide(RISE_LANDMARKS[q.landmark] || RISE_LANDMARKS.arena)}
                    title="เปิดเส้นนำทางเรืองแสงบนพื้นแผนที่"
                  >
                    นำทางบนแมพ
                  </button>
                  {state.canReroll && (
                    <button
                      type="button"
                      className={s.secondary}
                      disabled={rise.busy}
                      onClick={() => rise.act({ action: 'rerollQuest', slot: q.slot })}
                      title="สุ่มเปลี่ยนเควสนี้ฟรี (วันละ 1 ครั้ง)"
                    >
                      <RefreshCw size={14} /> สุ่มใหม่
                    </button>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
      </div>

      {/* Live Flash Mini-Quest (1-click dopamine + investing knowledge!) */}
      {flash && (
        <section className={s.riseFlashCard}>
          <div className={s.questStepHead}>
            <Zap size={17} />
            <h3>มินิเควสทายสัญญาณสด {flash.isGmEvent ? '(โจทย์พิเศษจาก GM หนุ่ย!)' : ''}</h3>
            <span className={s.questRewardPill}>+{flash.rewardCoins} 🪙</span>
          </div>
          <p>{flash.question}</p>
          {flash.answered ? (
            <p className={s.success}>
              <Check size={15} /> {flash.answered.correct ? 'ตอบถูกต้อง!' : 'บันทึกคำตอบแล้ว'} · {flash.answered.explain}
            </p>
          ) : (
            <div className={s.answers}>
              {flash.options.map((opt, idx) => (
                <button key={opt} type="button" disabled={rise.busy} onClick={() => runAndSync({ action: 'answerFlash', choice: idx })}>
                  {opt} <ArrowRight size={15} />
                </button>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export function RiseBusinessHub({ rise, onCoinsChanged }) {
  const state = rise.data;
  if (!state) return <div className={s.panelBody}><p role="status">กำลังโหลดย่านกิจการ…</p></div>;

  async function runAndSync(payload) {
    const res = await rise.act(payload);
    if (res && onCoinsChanged) onCoinsChanged();
  }

  return (
    <div className={s.panelBody}>
      {rise.error && <p role="alert" className={s.cityError}>{rise.error}</p>}
      {rise.notice && <p role="status" className={s.success}>{rise.notice}</p>}

      <section className={s.riseBannerCard}>
        <div className={s.riseBannerHead}>
          <Building2 size={20} />
          <div>
            <strong>ย่านกิจการ Idle · รายได้ +{state.idleSummary.totalRatePerHour.toLocaleString('th-TH')} 🪙/ชม.</strong>
            <small>คำนวณรายได้อัตโนมัติด้วย Timestamp แม้ปิดจอ (สะสมสูงสุด 8 ชม.{state.idleSummary.bonusPct ? ` · โบนัสสมาชิก +${state.idleSummary.bonusPct}%` : ''})</small>
          </div>
        </div>
        <button
          type="button"
          className={s.primary}
          disabled={rise.busy}
          onClick={() => runAndSync({ action: 'collectBusinesses' })}
        >
          <Coins size={16} />
          {state.idleSummary.totalPending > 0
            ? `เก็บรายได้ทั้งหมด +${state.idleSummary.totalPending.toLocaleString('th-TH')} NUGA Coin`
            : 'เช็กและเก็บรายได้กิจการ'}
        </button>
      </section>

      <div className={s.questJourney}>
        {state.businesses.map((b) => (
          <article key={b.id} className={s.questStep} data-highlight={b.owned && b.pending > 0 ? 'true' : undefined}>
            <div className={s.questStepHead}>
              <span className={s.bizEmoji} aria-hidden="true">{b.icon}</span>
              <div>
                <h3>{b.name} {b.owned ? `· Lv.${b.level}` : ''}{b.prestige > 0 ? ` · ★${b.prestige}` : ''}</h3>
                <small>{b.sector}{b.prestige > 0 ? ` · ตัวคูณ Prestige ×${Math.pow(2, b.prestige)}` : ''}</small>
              </div>
              <span className={s.questRewardPill}>+{b.incomePerHour} 🪙/ชม.</span>
            </div>
            <p className={s.questWhy}><strong>ความรู้ธุรกิจ:</strong> {b.lesson}</p>
            <div className={s.row}>
              {!b.owned ? (
                <button
                  type="button"
                  className={s.primary}
                  disabled={rise.busy || state.coins < b.unlockCost}
                  onClick={() => runAndSync({ action: 'buyBusiness', businessId: b.id })}
                >
                  เปิดกิจการ ({b.unlockCost.toLocaleString('th-TH')} 🪙)
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className={s.primary}
                    disabled={rise.busy || b.maxed || state.coins < b.upgradeCost}
                    onClick={() => runAndSync({ action: 'upgradeBusiness', businessId: b.id })}
                  >
                    {b.maxed ? 'เลเวลสูงสุดแล้ว' : `อัปเกรด Lv.${b.level + 1} (${b.upgradeCost.toLocaleString('th-TH')} 🪙)`}
                  </button>
                  {!b.hasManager ? (
                    <button
                      type="button"
                      className={s.secondary}
                      disabled={rise.busy || state.coins < b.managerCost}
                      onClick={() => runAndSync({ action: 'hireManager', businessId: b.id })}
                    >
                      จ้างผู้จัดการ +{Math.round((b.managerBonus - 1) * 100)}% ({b.managerCost} 🪙)
                    </button>
                  ) : (
                    <span className={s.risePillDone}><Check size={14} /> มีผู้จัดการดูแล</span>
                  )}
                  {b.canPrestige && (
                    <button
                      type="button"
                      className={s.secondary}
                      disabled={rise.busy || state.coins < b.prestigeCost}
                      onClick={() => runAndSync({ action: 'prestigeBusiness', businessId: b.id })}
                      title="เบิร์นเหรียญรีแบรนด์เป็น Prestige เพื่อคูณรายได้พื้นฐาน ×2 ถาวร!"
                    >
                      ⭐ รีแบรนด์ Prestige ★{b.prestige + 1} ({b.prestigeCost.toLocaleString('th-TH')} 🪙)
                    </button>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

const QUICK_TICKERS = {
  thai: ['PTT', 'ADVANC', 'BDMS', 'KBANK', 'CPALL', 'DELTA'],
  dr: ['AAPL80', 'NVDA80', 'TSLA80', 'MSFT80', 'E1VFVN3001'],
  us: ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'META', 'AMZN'],
  tfex: ['S50', 'GO', 'USD', 'SVF'],
};

const RISK_PRESETS = [
  { label: 'ปลอดภัย (-3% / +6%)', sl: 0.97, tp: 1.06 },
  { label: 'มาตรฐาน 2R (-5% / +10%)', sl: 0.95, tp: 1.10 },
  { label: 'สวิงกว้าง (-8% / +16%)', sl: 0.92, tp: 1.16 },
];

export function RisePortfolioPetHub({
  rise,
  viewer,
  look,
  petCompanion,
  progress,
  busy = false,
  guest = false,
  muted = false,
  onOpenScanner,
  onCoinsChanged,
  onCare,
  onBuy,
  onSelectPetSpecies,
  onFloat,
}) {
  const state = rise.data;
  const [subTab, setSubTab] = useState('companion'); // 'companion' | 'watcher'
  const [petName, setPetName] = useState(petCompanion?.petName || '');
  const [form, setForm] = useState({ symbol: '', market: 'thai', avgCost: '', shares: '100', stopLoss: '', takeProfit: '', planSource: 'manual' });

  if (!state) return <div className={s.panelBody}><p role="status">กำลังโหลดคู่หูและพอร์ตเฝ้าสัญญาณ…</p></div>;
  const pet = state.pet;
  const currentSpecies = look?.pet && look.pet !== 'none' ? look.pet : 'cat';
  const petArtForm = pet.mountActive ? 2 : (progress?.form || (pet.level >= 10 ? 2 : pet.level >= 5 ? 1 : 0));
  const petSprite = `${atlasRoot}pet-${currentSpecies}${petArtForm ? `-form-${petArtForm}` : '-idle'}.webp`;
  const access = { ...(viewer || {}), tpHits: viewer?.metrics?.tpHits || 0 };

  async function runAndSync(payload, floatText = '') {
    const res = await rise.act(payload);
    if (res) {
      playGameSfx('coin', '', muted);
      if (floatText) onFloat?.(floatText);
      onCoinsChanged?.();
    }
    return res;
  }

  async function autoSyncPlan(symbolOverride, marketOverride) {
    const sym = (symbolOverride || form.symbol).trim().toUpperCase();
    const mkt = marketOverride || form.market;
    if (!sym) return;
    const res = await rise.act({ action: 'syncPlan', symbol: sym, market: mkt });
    if (res?.suggestion) {
      setForm((old) => ({
        ...old,
        symbol: sym,
        market: mkt,
        avgCost: String(res.suggestion.price),
        stopLoss: String(res.suggestion.suggestedStop),
        takeProfit: String(res.suggestion.suggestedTarget),
        planSource: 'scanner',
      }));
    }
  }

  function applyRiskPreset(preset) {
    const base = Number(form.avgCost);
    if (!Number.isFinite(base) || base <= 0) return;
    setForm((old) => ({
      ...old,
      stopLoss: (base * preset.sl).toFixed(2),
      takeProfit: (base * preset.tp).toFixed(2),
    }));
  }

  async function submitHolding(e) {
    e.preventDefault();
    const res = await runAndSync({ action: 'saveHolding', ...form }, `📈 เฝ้า ${form.symbol} แล้ว!`);
    if (res) setForm({ symbol: '', market: form.market, avgCost: '', shares: '100', stopLoss: '', takeProfit: '', planSource: 'manual' });
  }

  return (
    <div className={s.panelBody}>
      {rise.error && <p role="alert" className={s.cityError}>{rise.error}</p>}
      {rise.notice && <p role="status" className={s.success}>{rise.notice}</p>}

      {/* Active Stop-Loss / TP Alerts Pinned at Top */}
      {state.alerts.length > 0 && (
        <section className={s.riseAlertList}>
          {state.alerts.map((a) => (
            <div key={a.symbol + a.severity} className={s.riseAlertItem} data-severity={a.severity}>
              <ShieldAlert size={16} />
              <span>{a.message}</span>
              <button type="button" className={s.secondary} onClick={() => onOpenScanner(a.market, a.symbol)}>เปิดกราฟ</button>
            </div>
          ))}
        </section>
      )}

      {/* Clean Magic UI Segmented Switch: Unified Companion vs Smart Stock Watcher */}
      <div className={s.cityTabs} role="tablist" aria-label="สลับโหมดคู่หูและพอร์ตเฝ้าหุ้น" style={{ margin: '-4px -4px 14px', borderRadius: 12 }}>
        <button type="button" aria-pressed={subTab === 'companion'} onClick={() => setSubTab('companion')}>
          <PawPrint size={15} /> คู่หู · ให้อาหาร · สัตว์ขี่
        </button>
        <button type="button" aria-pressed={subTab === 'watcher'} onClick={() => setSubTab('watcher')}>
          <ChartCandlestick size={15} /> คู่หูเฝ้าหุ้น ({state.portfolio.length}/{state.membership.maxHoldings})
        </button>
      </div>

      {subTab === 'companion' ? (
        <>
          {/* Unified Companion Hero: Visual Sprite + Evolution Stepper + Feed/Care + Rideable Mount */}
          <section className={s.riseBannerCard}>
            <div className={s.petHeroBox}>
              <div className={s.petHeroArt}>
                <img src={petSprite} alt={petCompanion?.petName || 'คู่หูนักลงทุน'} />
                <span className={s.petStagePill}>Lv.{pet.level}</span>
              </div>
              <div style={{ display: 'grid', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: 16, color: '#fff' }}>
                    {petCompanion?.petName || 'คู่หูเฝ้าพอร์ต'} · {pet.stageTitle}
                  </strong>
                  <span className={s.questRewardPill + ' ' + s.tabular}>EXP {pet.exp}/{pet.nextExp}</span>
                </div>
                <small style={{ color: '#b7d4e2' }}>{pet.stagePerk}</small>
                <progress className={s.riseProgress} max={pet.nextExp} value={Math.min(pet.exp, pet.nextExp)} />
              </div>
            </div>

            {/* 3-Stage Evolution Roadmap */}
            <div className={s.evoStepper} aria-label="เส้นทางวิวัฒนาการสู่สัตว์ขี่">
              <div className={s.evoStep} data-done="true" data-active={pet.level < 5 ? 'true' : undefined}>
                <strong>1. คู่หูน้อย</strong>
                <small>Lv.1 · เดินตาม</small>
              </div>
              <div className={s.evoStep} data-done={pet.level >= 5 ? 'true' : undefined} data-active={pet.level >= 5 && !pet.mountUnlocked ? 'true' : undefined}>
                <strong>2. ร่างตื่นรู้</strong>
                <small>Lv.5 · พูดเตือนหุ้น</small>
              </div>
              <div className={s.evoStep} data-done={pet.mountUnlocked ? 'true' : undefined} data-active={pet.mountUnlocked ? 'true' : undefined}>
                <strong>3. สัตว์ขี่ +35%</strong>
                <small>{pet.mountUnlocked ? 'ปลดล็อกแล้ว!' : 'Lv.10 / Pro 3 ด.'}</small>
              </div>
            </div>

            {pet.bubble && (
              <div className={s.petSpeechCard}>
                <Sparkles size={16} style={{ color: '#7ce5d2', flex: 'none' }} />
                <span><strong>คู่หูพูดกับคุณ:</strong> {pet.bubble.text}</span>
              </div>
            )}

            {/* All Care, Feeding & Mount Actions Together */}
            <div className={s.row}>
              {!guest && petCompanion && (
                <button type="button" className={s.secondary} disabled={busy || !petCompanion.petReady} onClick={() => onCare?.('pet')}>
                  <Heart size={14} /> ลูบหัว {petCompanion.petReady ? '(ฟรี)' : '(พักอยู่)'}
                </button>
              )}
              <button
                type="button"
                className={s.primary}
                disabled={rise.busy || state.coins < 15}
                onClick={() => runAndSync({ action: 'feedPet' }, '🍖 +45 Pet XP!')}
              >
                <Sparkles size={15} /> ให้อาหารคู่หู +45 XP (15 🪙)
              </button>
              {!guest && petCompanion && (
                <button
                  type="button"
                  className={s.secondary}
                  disabled={busy || !petCompanion.trainReady || (viewer?.coins || 0) < 20}
                  onClick={() => onCare?.('train')}
                >
                  <Zap size={14} /> ฝึกพิเศษ (20 🪙)
                </button>
              )}
            </div>

            <button
              type="button"
              className={pet.mountActive ? s.primary : s.secondary}
              style={{ width: '100%' }}
              disabled={rise.busy || !pet.mountUnlocked}
              onClick={() => runAndSync({ action: 'toggleMount' }, pet.mountActive ? 'ลงจากสัตว์ขี่แล้ว' : '🐎 ขึ้นขี่ +35% ความเร็ว!')}
            >
              {pet.mountUnlocked
                ? (pet.mountActive ? '🐎 กำลังขี่สัตว์เลี้ยง (+35% ความเร็วบนลาน) · แตะเพื่อลงเดิน' : '🐎 วิวัฒนาการพร้อมแล้ว! กดขึ้นขี่สัตว์เลี้ยง (+35% ความเร็ว)')
                : `🔒 วิวัฒนาการเป็นสัตว์ขี่ที่ Lv.10 (ตอนนี้ Lv.${pet.level}) หรือสมาชิก Pro 399 ครบ 3 เดือน`}
            </button>
          </section>

          {/* Species Switcher + Inline Rename right on the same page */}
          <section className={s.detail}>
            <span className={s.kicker}>เลือกสายพันธุ์คู่หู &amp; ตั้งชื่อ (เปลี่ยนแล้วเห็นบนลานทันที)</span>
            <div className={s.speciesGrid}>
              {companionSpecies.map((sp) => {
                const unlocked = isPetUnlocked(sp.id, access);
                const active = look?.pet === sp.id;
                return (
                  <div key={sp.id} className={s.speciesCard} data-active={active ? 'true' : undefined}>
                    <img src={`${atlasRoot}pet-${sp.id}${petArtForm ? `-form-${petArtForm}` : '-idle'}.webp`} alt={sp.name} />
                    <strong>{sp.name}</strong>
                    <small>{unlocked ? (active ? 'เดินอยู่ด้วยกัน ✓' : 'พร้อมเรียกใช้') : sp.badge}</small>
                    {unlocked ? (
                      <button
                        type="button"
                        className={active ? s.secondary : s.primary}
                        style={{ width: '100%', minHeight: 34, padding: '4px 8px', fontSize: 12 }}
                        disabled={busy || active}
                        onClick={() => onSelectPetSpecies?.(sp.id)}
                      >
                        {active ? 'กำลังใช้อยู่' : 'เลือกคู่หูนี้'}
                      </button>
                    ) : !guest && !viewer?.gmKind && sp.coinPrice > 0 ? (
                      <button
                        type="button"
                        className={s.secondary}
                        style={{ width: '100%', minHeight: 34, padding: '4px 8px', fontSize: 12 }}
                        disabled={busy || (viewer?.coins || 0) < sp.coinPrice}
                        onClick={() => onBuy?.('pet', sp.id)}
                      >
                        ปลดล็อก {sp.coinPrice} 🪙
                      </button>
                    ) : (
                      <small><LockKeyhole size={12} /> ล็อกอยู่</small>
                    )}
                  </div>
                );
              })}
            </div>

            {!guest && petCompanion && (
              <div className={s.row} style={{ marginTop: 12, alignItems: 'center' }}>
                <input
                  value={petName}
                  maxLength={24}
                  placeholder="ตั้งชื่อคู่หูของคุณ..."
                  style={{ flex: 1, minWidth: 160 }}
                  onChange={(e) => setPetName(e.target.value)}
                />
                <button
                  type="button"
                  className={s.secondary}
                  disabled={busy || petName.trim().length < 2 || petName === petCompanion.petName}
                  onClick={() => onCare?.('rename', petName)}
                >
                  เปลี่ยนชื่อคู่หู
                </button>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          {/* Magic UI Smart Stock Watcher Composer */}
          <form className={s.detail} style={{ marginTop: 0 }} onSubmit={submitHolding}>
            <span className={s.kicker}>Smart Stock Watcher · ซิงก์พอร์ตจริงให้คู่หูเฝ้าจุดคัท ({state.portfolio.length}/{state.membership.maxHoldings})</span>
            <h3>เลือกตลาด &amp; แตะชื่อหุ้นเพื่อดึงแผน 2R อัตโนมัติ</h3>

            <div className={s.magicSegments} role="group" aria-label="เลือกตลาด">
              {[['thai', '🇹🇭 หุ้นไทย'], ['dr', '🌐 DR'], ['us', '🇺🇸 สหรัฐฯ'], ['tfex', '⚡ TFEX']].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={form.market === id}
                  onClick={() => setForm((f) => ({ ...f, market: id }))}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className={s.tickerChips} aria-label="หุ้นยอดนิยม">
              {(QUICK_TICKERS[form.market] || []).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  className={s.tickerChip}
                  aria-pressed={form.symbol === sym}
                  onClick={() => {
                    setForm((f) => ({ ...f, symbol: sym }));
                    void autoSyncPlan(sym, form.market);
                  }}
                >
                  {sym}
                </button>
              ))}
            </div>

            <div className={s.row} style={{ alignItems: 'stretch' }}>
              <input
                required
                value={form.symbol}
                maxLength={16}
                placeholder="พิมพ์ชื่อหุ้น เช่น PTT, ADVANC, NVDA"
                style={{ flex: 1, minWidth: 150, fontWeight: 800, textTransform: 'uppercase' }}
                onChange={(e) => setForm((f) => ({ ...f, symbol: e.target.value.toUpperCase() }))}
              />
              <button
                type="button"
                className={s.secondary}
                disabled={rise.busy || !form.symbol.trim()}
                onClick={() => autoSyncPlan()}
              >
                <Sparkles size={15} /> ดึงราคา &amp; แผน 2R
              </button>
            </div>

            <div className={s.watcherGrid}>
              <label className={s.watcherInputCard}>
                <span>ราคาทุนเฉลี่ย</span>
                <input required type="number" step="0.01" min="0.01" placeholder="0.00" value={form.avgCost} onChange={(e) => setForm((f) => ({ ...f, avgCost: e.target.value }))} />
              </label>
              <label className={s.watcherInputCard}>
                <span>จำนวนหุ้น</span>
                <input required type="number" step="1" min="1" placeholder="100" value={form.shares} onChange={(e) => setForm((f) => ({ ...f, shares: e.target.value }))} />
              </label>
              <label className={s.watcherInputCard}>
                <span style={{ color: '#fda4af' }}>🔴 จุดตัดขาดทุน (Stop-Loss)</span>
                <input type="number" step="0.01" min="0.01" placeholder="คู่หูจะเตือนเมื่อแตะจุดนี้" value={form.stopLoss} onChange={(e) => setForm((f) => ({ ...f, stopLoss: e.target.value }))} />
              </label>
              <label className={s.watcherInputCard}>
                <span style={{ color: '#86efac' }}>🟢 เป้าทำกำไร (Take-Profit)</span>
                <input type="number" step="0.01" min="0.01" placeholder="เป้า 2R อัตโนมัติ" value={form.takeProfit} onChange={(e) => setForm((f) => ({ ...f, takeProfit: e.target.value }))} />
              </label>
            </div>

            {Number(form.avgCost) > 0 && (
              <div className={s.tickerChips} style={{ marginTop: 10 }}>
                {RISK_PRESETS.map((p) => (
                  <button key={p.label} type="button" className={s.tickerChip} onClick={() => applyRiskPreset(p)}>
                    ⚡ {p.label}
                  </button>
                ))}
              </div>
            )}

            <button type="submit" className={s.primary} style={{ width: '100%', marginTop: 10 }} disabled={rise.busy}>
              <PawPrint size={16} /> บันทึกให้คู่หูเฝ้าสัญญาณให้ทันที
            </button>
          </form>

          {/* Fintech Visual Risk-to-Reward Gauge Cards */}
          {state.portfolio.length > 0 ? (
            <div className={s.questJourney} style={{ marginTop: 14 }}>
              {state.portfolio.map((h) => {
                const sl = Number(h.stopLoss || 0);
                const tp = Number(h.takeProfit || 0);
                const cur = Number(h.livePrice ?? h.avgCost);
                const hasBand = sl > 0 && tp > sl;
                const pct = hasBand ? Math.max(4, Math.min(96, ((cur - sl) / (tp - sl)) * 100)) : 50;
                const rr = sl > 0 && tp > h.avgCost && h.avgCost > sl ? ((tp - h.avgCost) / (h.avgCost - sl)).toFixed(1) : null;
                return (
                  <article key={h.id} className={s.stockGaugeCard} data-status={h.status}>
                    <div className={s.stockGaugeHead}>
                      <div className={s.stockTickerBadge}>
                        <strong>{h.symbol}</strong>
                        <span className={s.stockMarketPill}>{h.market.toUpperCase()}</span>
                        {rr && <span className={s.stockMarketPill}>R:R 1:{rr}</span>}
                      </div>
                      {h.livePrice != null ? (
                        <span className={s.pnlBadge} data-up={h.pnlPct >= 0 ? 'true' : 'false'}>
                          {h.livePrice.toLocaleString('th-TH')} ({h.pnlPct >= 0 ? '+' : ''}{h.pnlPct}%)
                        </span>
                      ) : (
                        <span className={s.questRewardPill + ' ' + s.tabular}>ทุน {h.avgCost} × {h.shares}</span>
                      )}
                    </div>

                    {hasBand && (
                      <div>
                        <div className={s.stockGaugeTrack}>
                          <span className={s.stockGaugeDot} style={{ left: `${pct}%` }} title={`ราคาปัจจุบัน ${cur}`} />
                        </div>
                        <div className={s.stockGaugeLegend}>
                          <b data-role="sl">SL {sl}</b>
                          <span>ทุน {h.avgCost} · {h.shares.toLocaleString('th-TH')} หุ้น</span>
                          <b data-role="tp">TP {tp}</b>
                        </div>
                      </div>
                    )}

                    <div className={s.row}>
                      <button type="button" className={s.primary} style={{ flex: 1 }} onClick={() => onOpenScanner(h.market, h.symbol)}>
                        <ChartCandlestick size={14} /> เปิดกราฟในเกม
                      </button>
                      <button type="button" className={s.secondary} disabled={rise.busy} onClick={() => rise.act({ action: 'deleteHolding', id: h.id })}>
                        <Trash2 size={14} /> ลบ
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className={s.empty}>
              <PawPrint size={30} />
              <h3>ยังไม่ได้เพิ่มหุ้นให้คู่หูช่วยเฝ้า</h3>
              <p>แตะชิปหุ้นยอดนิยมด้านบนเพื่อดึงราคาและแผน 2R อัตโนมัติได้เลยครับ เมื่อราคาแตะจุดคัทหรือเป้ากำไร คู่หูจะขึ้นกล่องข้อความเตือนบนลานทันที!</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}
