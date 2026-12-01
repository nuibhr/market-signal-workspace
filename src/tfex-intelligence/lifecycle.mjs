export const TERMINAL = new Set(['TP2', 'STOP_LOSS', 'EXPIRED', 'INVALIDATED']);
export const START = { status: 'WAITING', lastBar: null, modeledEntry: null };
const ACTIVE = new Set(['ACTIVE', 'TP1']);

export function advanceSignal(setup, progress, bar) {
  const events = [];
  const closedAt = bar.closedAt ?? bar.time + 300;
  if (TERMINAL.has(progress.status) || bar.time < setup.createdAt ||
      (progress.lastBar !== null && bar.time <= progress.lastBar)) return { progress, events };
  const next = { ...progress, lastBar: bar.time };
  const move = (status, detail, price = null) => {
    next.status = status;
    events.push({ status, at: closedAt, barTime: bar.time, detail, price });
  };
  const long = setup.side === 'LONG';
  const failure = long ? bar.low <= setup.stop : bar.high >= setup.stop;
  const [lo, hi] = setup.zone;
  if (!ACTIVE.has(next.status)) {
    if (bar.time >= setup.expiresAt) move('EXPIRED', 'ENTRY_WINDOW_ENDED');
    else if (next.status === 'CONFIRMED' && bar.open >= lo && bar.open <= hi) {
      next.modeledEntry = bar.open;
      move('ACTIVE', 'NEXT_BAR_OPEN_IN_ZONE_SIMULATED', bar.open);
    } else if (failure) move('INVALIDATED', 'INVALIDATION_BEFORE_ENTRY');
    else if (next.status === 'WAITING' && bar.low <= hi && bar.high >= lo) move('ENTRY_TOUCHED', 'BAR_RANGE_OVERLAPS_ZONE');
    else if (next.status === 'ENTRY_TOUCHED' && (long ? bar.close > setup.trigger : bar.close < setup.trigger)) {
      move('CONFIRMED', 'LATER_BAR_CLOSED_BEYOND_TRIGGER', bar.close);
    }
  }
  if (ACTIVE.has(next.status)) {
    const atTP1 = long ? bar.high >= setup.tp1 : bar.low <= setup.tp1;
    const atTP2 = long ? bar.high >= setup.tp2 : bar.low <= setup.tp2;
    const adverseGap = long ? Math.min(bar.open, setup.stop) : Math.max(bar.open, setup.stop);
    if (failure) move('STOP_LOSS', atTP1 ? 'STOP_FIRST_CONSERVATIVE_OHLC_ORDER_UNKNOWN' : 'STOP_TOUCHED', adverseGap);
    else {
      if (atTP1 && next.status === 'ACTIVE') move('TP1', 'FIRST_TARGET_TOUCHED', setup.tp1);
      if (atTP2) move('TP2', 'SECOND_TARGET_TOUCHED', setup.tp2);
      else if (closedAt >= setup.manageUntil) move('EXPIRED', 'SESSION_ENDED_MARKED_AT_CLOSE', bar.close);
    }
  }
  return { progress: next, events };
}

// Only a verified closed-bar horizon may expire an unresolved signal.
export function expireSignal(setup, progress, asOf, lastBar) {
  if (TERMINAL.has(progress.status)) return { progress, events: [] };
  const active = ACTIVE.has(progress.status);
  const deadline = active ? setup.manageUntil : setup.expiresAt;
  if (deadline > asOf || !lastBar || (lastBar.closedAt ?? lastBar.time + 300) < deadline) return { progress, events: [] };
  return { progress: { ...progress, status: 'EXPIRED' }, events: [{
    status: 'EXPIRED', at: lastBar.closedAt ?? lastBar.time + 300, barTime: lastBar.time,
    detail: active ? 'SESSION_ENDED_MARKED_AT_CLOSE' : 'ENTRY_WINDOW_ENDED', price: active ? lastBar.close : null,
  }] };
}
