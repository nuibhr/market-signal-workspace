import { randomUUID } from 'node:crypto';
import { storage } from '../storage/database.mjs';
import { RequestError } from '../security/request-guard.mjs';
import { TFEX_SYMBOLS } from '../markets/tfex-contracts.mjs';
import { calculateTfexPlanPnl, inferTfexProduct, summarizeTfexPlans } from './engine.mjs';

const fail = (code, status = 400) => {
  throw new RequestError(code, status);
};

const VALID_PLAN_ID = value => typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value);
const VALID_TFEX_SYMBOL = value => {
  const clean = String(value || '').trim().toUpperCase();
  if (TFEX_SYMBOLS.includes(clean)) return true;
  if (/^(?:S50|GO|SVF|USD)[FGHJKMNQUVXZ]\d{2}$/.test(clean)) return true;
  if (/^S50[FGHJKMNQUVXZ]\d{2}[CP]\d{3,4}$/.test(clean)) return true;
  return false;
};

const DEFAULT_RISK_PROFILE = Object.freeze({
  equityThb: 300000,
  riskPct: 2,
  defaultProduct: 'S50',
  slPoints: 5,
  whatIf: {
    equityThb: 300000,
    s50Side: 'LONG',
    s50Contracts: 5,
    goSide: 'LONG',
    goContracts: 2,
    svfSide: 'LONG',
    svfContracts: 0,
    usdSide: 'LONG',
    usdContracts: 0,
    s50Shock: -15,
    goShock: -20,
    svfShock: 0,
    usdShock: 0,
  },
});

function sanitizeText(value, max = 400) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string' || value.length > max || /[\u0000-\u0008\u000b-\u001f\u007f]/.test(value)) {
    fail('INVALID_TFEX_INPUT');
  }
  return value.trim();
}

function serializePlan(row) {
  if (!row) return null;
  return {
    id: row.id,
    symbol: row.symbol,
    product: row.product,
    side: row.side,
    contracts: row.contracts,
    entryPrice: row.entry_price,
    stopLoss: row.stop_loss,
    targetPrice: row.target_price,
    exitPrice: row.exit_price,
    status: row.status,
    strategyTag: row.strategy_tag,
    notes: row.notes,
    realizedPnlThb: row.realized_pnl_thb,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    closedAt: row.closed_at,
  };
}

function parseRiskProfile(row) {
  if (!row) return { ...DEFAULT_RISK_PROFILE, updatedAt: null };
  let whatIf = { ...DEFAULT_RISK_PROFILE.whatIf };
  try {
    const parsed = JSON.parse(row.whatif_json || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      whatIf = { ...DEFAULT_RISK_PROFILE.whatIf, ...parsed };
    }
  } catch {}
  return {
    equityThb: Number(row.equity_thb) || DEFAULT_RISK_PROFILE.equityThb,
    riskPct: Number(row.risk_pct) || DEFAULT_RISK_PROFILE.riskPct,
    defaultProduct: ['S50', 'GO', 'SVF', 'USD'].includes(row.default_product) ? row.default_product : 'S50',
    slPoints: Number(row.sl_points) || DEFAULT_RISK_PROFILE.slPoints,
    whatIf,
    updatedAt: row.updated_at || null,
  };
}

export async function getTfexWorkspace(memberId) {
  if (!memberId) fail('LOGIN_REQUIRED', 401);
  const [rows, profileRow] = await Promise.all([
    storage.all(
      'SELECT * FROM tfex_trade_plans WHERE member_id=? ORDER BY updated_at DESC, created_at DESC LIMIT 100',
      memberId
    ),
    storage.first('SELECT * FROM tfex_risk_profiles WHERE member_id=?', memberId),
  ]);
  const plans = rows.map(serializePlan);
  return {
    plans,
    riskProfile: parseRiskProfile(profileRow),
    summary: summarizeTfexPlans(plans),
  };
}

export async function createTfexPlan(memberId, input = {}) {
  if (!memberId) fail('LOGIN_REQUIRED', 401);
  const symbol = String(input.symbol || '').trim().toUpperCase();
  if (!VALID_TFEX_SYMBOL(symbol)) fail('INVALID_TFEX_SYMBOL');
  const product = inferTfexProduct(symbol);
  if (!product) fail('INVALID_TFEX_SYMBOL');

  const side = String(input.side || 'LONG').trim().toUpperCase();
  if (!['LONG', 'SHORT'].includes(side)) fail('INVALID_TFEX_SIDE');

  const contracts = Math.floor(Number(input.contracts));
  if (!Number.isSafeInteger(contracts) || contracts < 1 || contracts > 1000) fail('INVALID_CONTRACTS');

  const entryPrice = Number(input.entryPrice);
  if (!Number.isFinite(entryPrice) || entryPrice <= 0) fail('INVALID_ENTRY_PRICE');

  const stopLoss = input.stopLoss === null || input.stopLoss === undefined || input.stopLoss === ''
    ? null
    : Number(input.stopLoss);
  if (stopLoss !== null && (!Number.isFinite(stopLoss) || stopLoss <= 0)) fail('INVALID_STOP_LOSS');

  const targetPrice = input.targetPrice === null || input.targetPrice === undefined || input.targetPrice === ''
    ? null
    : Number(input.targetPrice);
  if (targetPrice !== null && (!Number.isFinite(targetPrice) || targetPrice <= 0)) fail('INVALID_TARGET_PRICE');

  const status = input.status === 'open' ? 'open' : 'planned';
  const strategyTag = sanitizeText(input.strategyTag || '2R_PLAN', 40) || '2R_PLAN';
  const notes = sanitizeText(input.notes || '', 400);

  const id = randomUUID();
  const now = new Date().toISOString();

  await storage.run(
    `INSERT INTO tfex_trade_plans(
      id, member_id, symbol, product, side, contracts, entry_price,
      stop_loss, target_price, exit_price, status, strategy_tag, notes,
      realized_pnl_thb, created_at, updated_at, closed_at
    ) VALUES(?,?,?,?,?,?,?,?,?,NULL,?,?,?,NULL,?,?,NULL)`,
    id, memberId, symbol, product, side, contracts, entryPrice,
    stopLoss, targetPrice, status, strategyTag, notes, now, now
  );

  const row = await storage.first('SELECT * FROM tfex_trade_plans WHERE id=? AND member_id=?', id, memberId);
  return serializePlan(row);
}

export async function updateTfexPlan(memberId, planId, input = {}) {
  if (!memberId) fail('LOGIN_REQUIRED', 401);
  if (!VALID_PLAN_ID(planId)) fail('PLAN_NOT_FOUND', 404);

  const existing = await storage.first('SELECT * FROM tfex_trade_plans WHERE id=? AND member_id=?', planId, memberId);
  if (!existing) fail('PLAN_NOT_FOUND', 404);

  const now = new Date().toISOString();
  const nextStatus = input.status ? String(input.status).trim().toLowerCase() : existing.status;
  if (!['planned', 'open', 'closed', 'cancelled'].includes(nextStatus)) fail('INVALID_STATUS');

  let exitPrice = existing.exit_price;
  let realizedPnlThb = existing.realized_pnl_thb;
  let closedAt = existing.closed_at;

  if (nextStatus === 'closed') {
    const parsedExit = input.exitPrice !== undefined ? Number(input.exitPrice) : Number(existing.exit_price);
    if (!Number.isFinite(parsedExit) || parsedExit <= 0) fail('EXIT_PRICE_REQUIRED');
    exitPrice = parsedExit;
    const pnl = calculateTfexPlanPnl({
      product: existing.product,
      symbol: existing.symbol,
      side: existing.side,
      contracts: existing.contracts,
      entryPrice: existing.entry_price,
      exitPrice,
      stopLoss: existing.stop_loss,
      includeFees: input.includeFees !== false,
    });
    realizedPnlThb = pnl ? pnl.netPnlThb : 0;
    closedAt = existing.closed_at || now;
  }

  const stopLoss = input.stopLoss !== undefined
    ? (input.stopLoss === null || input.stopLoss === '' ? null : Number(input.stopLoss))
    : existing.stop_loss;
  if (stopLoss !== null && (!Number.isFinite(stopLoss) || stopLoss <= 0)) fail('INVALID_STOP_LOSS');

  const targetPrice = input.targetPrice !== undefined
    ? (input.targetPrice === null || input.targetPrice === '' ? null : Number(input.targetPrice))
    : existing.target_price;
  if (targetPrice !== null && (!Number.isFinite(targetPrice) || targetPrice <= 0)) fail('INVALID_TARGET_PRICE');

  const notes = input.notes !== undefined ? sanitizeText(input.notes, 400) : existing.notes;

  await storage.run(
    `UPDATE tfex_trade_plans
     SET status=?, stop_loss=?, target_price=?, exit_price=?, realized_pnl_thb=?, notes=?, updated_at=?, closed_at=?
     WHERE id=? AND member_id=?`,
    nextStatus, stopLoss, targetPrice, exitPrice, realizedPnlThb, notes, now, closedAt, planId, memberId
  );

  const updated = await storage.first('SELECT * FROM tfex_trade_plans WHERE id=? AND member_id=?', planId, memberId);
  return serializePlan(updated);
}

export async function deleteTfexPlan(memberId, planId) {
  if (!memberId) fail('LOGIN_REQUIRED', 401);
  if (!VALID_PLAN_ID(planId)) fail('PLAN_NOT_FOUND', 404);
  const res = await storage.run('DELETE FROM tfex_trade_plans WHERE id=? AND member_id=?', planId, memberId);
  if (!res?.changes) fail('PLAN_NOT_FOUND', 404);
  return { deleted: true, id: planId };
}

function appendAutoTag(notes, tag) {
  const base = String(notes || '').trim();
  if (base.includes(tag)) return base.slice(0, 400);
  const joined = base ? `${base} · ${tag}` : tag;
  return joined.slice(0, 400);
}

/**
 * Automatically advance TFEX Trade Journal plans when live market price touches
 * planned entry zones (planned -> open) or hits TP / SL (open -> closed WIN/LOSS).
 */
export async function syncTfexPlansWithLivePrices(priceMap = {}, { memberId = null, nowIso = new Date().toISOString() } = {}) {
  const summary = { checked: 0, activated: 0, closedWin: 0, closedLoss: 0, transitions: [] };
  if (!priceMap || typeof priceMap !== 'object' || !Object.keys(priceMap).length) return summary;

  const rows = memberId
    ? await storage.all(
        `SELECT * FROM tfex_trade_plans WHERE member_id=? AND status IN ('planned','open') ORDER BY created_at ASC LIMIT 120`,
        memberId,
      )
    : await storage.all(
        `SELECT * FROM tfex_trade_plans WHERE status IN ('planned','open') ORDER BY created_at ASC LIMIT 200`,
      );

  for (const row of rows) {
    // Only auto-track futures contracts (options contracts have option premiums, not underlying index level)
    if (row.product === 'OPT') continue;
    const rawPrice = priceMap[row.symbol] ?? priceMap[row.product];
    const livePrice = Number(rawPrice?.price ?? rawPrice);
    if (!Number.isFinite(livePrice) || livePrice <= 0) continue;

    summary.checked += 1;
    const isLong = row.side === 'LONG';
    const entry = Number(row.entry_price);
    const sl = row.stop_loss != null ? Number(row.stop_loss) : null;
    const tp = row.target_price != null ? Number(row.target_price) : null;

    if (row.status === 'planned') {
      const touchedEntry = isLong
        ? livePrice <= entry * 1.0012 && (sl === null || livePrice > sl)
        : livePrice >= entry * 0.9988 && (sl === null || livePrice < sl);
      if (touchedEntry) {
        const nextNotes = appendAutoTag(row.notes, `[Auto-Open @ ${livePrice}]`);
        await storage.run(
          `UPDATE tfex_trade_plans SET status='open', notes=?, updated_at=? WHERE id=? AND status='planned'`,
          nextNotes,
          nowIso,
          row.id,
        );
        summary.activated += 1;
        summary.transitions.push({ id: row.id, symbol: row.symbol, from: 'planned', to: 'open', price: livePrice });
      }
      continue;
    }

    if (row.status === 'open') {
      const hitTp = tp !== null && (isLong ? livePrice >= tp : livePrice <= tp);
      const hitSl = !hitTp && sl !== null && (isLong ? livePrice <= sl : livePrice >= sl);
      if (hitTp || hitSl) {
        const exitPrice = hitTp ? tp : sl;
        const pnl = calculateTfexPlanPnl({
          product: row.product,
          symbol: row.symbol,
          side: row.side,
          contracts: row.contracts,
          entryPrice: entry,
          exitPrice,
          stopLoss: sl,
          includeFees: true,
        });
        const realized = pnl ? pnl.netPnlThb : 0;
        const outcomeTag = hitTp ? `[Auto-TP WIN @ ${exitPrice}]` : `[Auto-SL CUT @ ${exitPrice}]`;
        const nextNotes = appendAutoTag(row.notes, outcomeTag);
        await storage.run(
          `UPDATE tfex_trade_plans
           SET status='closed', exit_price=?, realized_pnl_thb=?, notes=?, updated_at=?, closed_at=?
           WHERE id=? AND status='open'`,
          exitPrice,
          realized,
          nextNotes,
          nowIso,
          nowIso,
          row.id,
        );
        if (realized >= 0 && hitTp) summary.closedWin += 1;
        else summary.closedLoss += 1;
        summary.transitions.push({
          id: row.id,
          symbol: row.symbol,
          from: 'open',
          to: hitTp ? 'closed_win' : 'closed_loss',
          price: exitPrice,
          realizedPnlThb: realized,
        });
      }
    }
  }

  return summary;
}

export async function saveTfexRiskProfile(memberId, input = {}) {
  if (!memberId) fail('LOGIN_REQUIRED', 401);
  const equityThb = Number(input.equityThb);
  if (!Number.isFinite(equityThb) || equityThb < 0 || equityThb > 1_000_000_000) fail('INVALID_EQUITY');

  const riskPct = Number(input.riskPct);
  if (!Number.isFinite(riskPct) || riskPct <= 0 || riskPct > 20) fail('INVALID_RISK_PCT');

  const defaultProduct = String(input.defaultProduct || 'S50').toUpperCase();
  if (!['S50', 'GO', 'SVF', 'USD'].includes(defaultProduct)) fail('INVALID_PRODUCT');

  const slPoints = Number(input.slPoints);
  if (!Number.isFinite(slPoints) || slPoints <= 0 || slPoints > 1000) fail('INVALID_SL_POINTS');

  const rawWhatIf = input.whatIf && typeof input.whatIf === 'object' && !Array.isArray(input.whatIf)
    ? input.whatIf
    : DEFAULT_RISK_PROFILE.whatIf;

  const normalizedWhatIf = {
    equityThb: Math.max(0, Number(rawWhatIf.equityThb) || equityThb),
    s50Side: rawWhatIf.s50Side === 'SHORT' ? 'SHORT' : 'LONG',
    s50Contracts: Math.max(0, Math.min(200, Math.floor(Number(rawWhatIf.s50Contracts) || 0))),
    goSide: rawWhatIf.goSide === 'SHORT' ? 'SHORT' : 'LONG',
    goContracts: Math.max(0, Math.min(200, Math.floor(Number(rawWhatIf.goContracts) || 0))),
    svfSide: rawWhatIf.svfSide === 'SHORT' ? 'SHORT' : 'LONG',
    svfContracts: Math.max(0, Math.min(200, Math.floor(Number(rawWhatIf.svfContracts) || 0))),
    usdSide: rawWhatIf.usdSide === 'SHORT' ? 'SHORT' : 'LONG',
    usdContracts: Math.max(0, Math.min(500, Math.floor(Number(rawWhatIf.usdContracts) || 0))),
    s50Shock: Math.max(-200, Math.min(200, Number(rawWhatIf.s50Shock) || 0)),
    goShock: Math.max(-500, Math.min(500, Number(rawWhatIf.goShock) || 0)),
    svfShock: Math.max(-20, Math.min(20, Number(rawWhatIf.svfShock) || 0)),
    usdShock: Math.max(-10, Math.min(10, Number(rawWhatIf.usdShock) || 0)),
  };

  const now = new Date().toISOString();
  await storage.run(
    `INSERT INTO tfex_risk_profiles(member_id, equity_thb, risk_pct, default_product, sl_points, whatif_json, updated_at)
     VALUES(?,?,?,?,?,?,?)
     ON CONFLICT(member_id) DO UPDATE SET
       equity_thb=excluded.equity_thb,
       risk_pct=excluded.risk_pct,
       default_product=excluded.default_product,
       sl_points=excluded.sl_points,
       whatif_json=excluded.whatif_json,
       updated_at=excluded.updated_at`,
    memberId, equityThb, riskPct, defaultProduct, slPoints, JSON.stringify(normalizedWhatIf), now
  );

  const row = await storage.first('SELECT * FROM tfex_risk_profiles WHERE member_id=?', memberId);
  return parseRiskProfile(row);
}
