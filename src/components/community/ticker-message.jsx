'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';

const TICKER_RE = /(?:^|[\s(])[$#]([A-Za-z][A-Za-z0-9._-]{1,14})\b/g;
const CLIENT_CACHE = new Map();

export function parseTickersClient(text) {
  if (typeof text !== 'string' || !text) return [];
  const out = [];
  const seen = new Set();
  for (const m of text.matchAll(TICKER_RE)) {
    const s = m[1].toUpperCase();
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= 4) break;
  }
  return out;
}

export default function TickerMessageBody({ text, compact = false }) {
  const symbols = useMemo(() => parseTickersClient(text), [text]);
  const [meta, setMeta] = useState(() => {
    const init = {};
    for (const s of symbols) {
      if (CLIENT_CACHE.has(s)) init[s] = CLIENT_CACHE.get(s);
    }
    return init;
  });

  useEffect(() => {
    const missing = symbols.filter(s => !CLIENT_CACHE.has(s));
    if (!missing.length) return;
    let alive = true;
    fetch(`/api/community/ticker?symbols=${encodeURIComponent(missing.join(','))}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(data => {
        if (!alive || !data?.tickers) return;
        for (const [k, v] of Object.entries(data.tickers)) {
          CLIENT_CACHE.set(k, v);
        }
        setMeta(prev => ({ ...prev, ...data.tickers }));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [symbols]);

  return (
    <div>
      <span>{text}</span>
      {symbols.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: compact ? 4 : 6 }}>
          {symbols.map(sym => {
            const info = meta[sym];
            const href = info?.href || (/(?:80|23|19|01)$/.test(sym) ? `/dr?symbol=${sym}` : `/thai?symbol=${sym}`);
            return (
              <Link
                key={sym}
                href={href}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: compact ? '2px 7px' : '4px 9px',
                  borderRadius: 999,
                  background: 'rgba(14, 165, 233, 0.16)',
                  border: '1px solid rgba(56, 189, 248, 0.48)',
                  color: '#bae6fd',
                  fontSize: compact ? 10.5 : 11.5,
                  fontWeight: 700,
                  textDecoration: 'none',
                }}
              >
                <span>📈 ${sym}</span>
                {info?.metric && <span style={{ color: '#6ee7b7' }}>· {info.metric}</span>}
                <span style={{ color: '#38bdf8' }}>กราฟ ↗</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
