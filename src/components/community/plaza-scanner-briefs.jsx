'use client';

import { useEffect, useRef } from 'react';
import {
  buildDrEveningHomeworkSpeech,
  buildDrMorningBriefSpeech,
  buildEveningHomeworkSpeech,
  buildMorningBriefSpeech,
  claimScheduledBriefSlot,
  morningBriefPicks,
  unclaimedBriefSlot,
} from '../../auto-pick/speech.mjs';
import { requestStrategyFeed } from '../../dr/strategy-client.mjs';
import { pollAfterCompletion } from '../../monitor/poll.mjs';
import { useMonitor } from '../monitor/monitor-provider.jsx';

async function loadBrief(market, slot, signal) {
  if (market === 'thai') {
    const response = await fetch('/api/thai-screener', { cache: 'no-store', signal });
    if (!response.ok) return '';
    const { rows = [] } = await response.json();
    const morningPicks = morningBriefPicks(rows);
    if (!morningPicks.length) return '';
    return slot === 'morning' ? buildMorningBriefSpeech(rows)
      : buildEveningHomeworkSpeech(rows, undefined, { morningPicks });
  }

  const data = await requestStrategyFeed({ market, signal });
  const rows = (data.scoredDRs ?? []).filter(row =>
    row?.symbol && !['stale', 'unavailable'].includes(row.status) &&
    [row.plan?.entry, row.plan?.minimumTarget, row.plan?.stopLoss].every(value => Number.isFinite(value) && value > 0));
  if (!rows.length) return '';
  return slot === 'morning' ? buildDrMorningBriefSpeech(rows)
    : buildDrEveningHomeworkSpeech(rows, { drMorningPicks: rows.slice(0, 3) });
}

export default function PlazaScannerBriefs({ allowed }) {
  const monitor = useMonitor();
  const speakRef = useRef(null);
  speakRef.current = monitor?.speak;
  const ready = allowed && monitor?.enabled && monitor.gestureReady;
  useEffect(() => {
    if (!ready) return;
    let storage;
    try { storage = window.localStorage; } catch { return; }
    const controller = new AbortController();
    const visible = () => document.visibilityState === 'visible';
    const check = async () => {
      if (!visible()) return;
      for (const market of ['thai', 'dr']) {
        const slot = unclaimedBriefSlot(market, new Date(), storage);
        if (!slot) continue;
        try {
          const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20_000)]);
          const text = await loadBrief(market, slot.slot, signal);
          if (!text || signal.aborted || !visible()) continue;
          // The scanner and the plaza share the claim so navigation cannot replay a briefing.
          const stillDue = unclaimedBriefSlot(market, new Date(), storage);
          if (stillDue?.slot === slot.slot && stillDue.dateKey === slot.dateKey &&
              claimScheduledBriefSlot(market, new Date(), storage)) {
            speakRef.current?.(text);
          }
        } catch { /* Retry the next minute if the feed is temporarily unavailable. */ }
      }
    };
    const stop = pollAfterCompletion(check, { intervalMs: 60_000 });
    return () => { controller.abort(); stop(); };
  }, [ready]);
  return null;
}
