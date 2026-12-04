'use client';

import { useState } from 'react';

/**
 * Crisp zero-dependency SVG financial visualizations (Sparkline, Radar, Bar, Normalized Multi-Line, Scatter, Equity Curve)
 * Built for fast rendering and zero extra bundle bloat on VPS/Cloudflare.
 */

export function Sparkline({ data = [], positive = true, width = 54, height = 22 }) {
  if (!data || data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * (width - 2) + 1;
      const y = height - 2 - ((v - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const color = positive ? '#10B981' : '#EF4444';
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" points={pts} />
    </svg>
  );
}

export function ScoreRadarChart({ pillars = [], size = 210, comparisonSeries = null }) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.34;
  const count = pillars.length || 5;

  const pointAt = (idx, ratio) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return [cx + Math.cos(angle) * radius * ratio, cy + Math.sin(angle) * radius * ratio];
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const polyPoints = (scores) =>
    scores.map((s, idx) => pointAt(idx, Math.max(0.05, Math.min(1, s / 100))).map((n) => n.toFixed(1)).join(',')).join(' ');

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ maxWidth: '100%', height: 'auto' }}>
      {rings.map((r) => (
        <polygon
          key={r}
          points={Array.from({ length: count }, (_, idx) => pointAt(idx, r).map((n) => n.toFixed(1)).join(',')).join(' ')}
          fill="none"
          stroke="var(--rs-border)"
          strokeWidth="1"
        />
      ))}
      {pillars.map((p, idx) => {
        const [x, y] = pointAt(idx, 1);
        const [lx, ly] = pointAt(idx, 1.24);
        return (
          <g key={p.id || idx}>
            <line x1={cx} y1={cy} x2={x} y2={y} stroke="var(--rs-border)" strokeWidth="1" />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize="9.5"
              fontWeight="600"
              fill="var(--rs-text-muted)"
            >
              {p.label.split(' ')[0]}
            </text>
          </g>
        );
      })}
      {comparisonSeries
        ? comparisonSeries.map((ser) => (
            <polygon
              key={ser.label}
              points={polyPoints(ser.scores)}
              fill={ser.fill}
              stroke={ser.stroke}
              strokeWidth="1.8"
            />
          ))
        : (
          <polygon
            points={polyPoints(pillars.map((p) => p.score))}
            fill="rgba(37, 99, 235, 0.18)"
            stroke="#2563EB"
            strokeWidth="2"
          />
        )}
    </svg>
  );
}

export function InteractiveBarChart({
  data = [],
  series = [],
  height = 200,
  unit = '',
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!data.length || !series.length) {
    return <div style={{ padding: 24, textAlign: 'center', fontSize: 12, color: 'var(--rs-text-subtle)' }}>ไม่มีข้อมูลสำหรับแสดงกราฟ</div>;
  }

  const allVals = [];
  for (const row of data) {
    for (const s of series) {
      const v = row[s.key];
      if (v != null && Number.isFinite(v)) allVals.push(v);
    }
  }
  const maxVal = Math.max(...allVals, 1);
  const minVal = Math.min(0, ...allVals);
  const span = maxVal - minVal || 1;

  const padL = 44;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const W = 540;
  const plotW = W - padL - padR;
  const plotH = height - padT - padB;
  const zeroY = padT + ((maxVal - 0) / span) * plotH;
  const groupW = plotW / data.length;
  const barW = Math.min(26, (groupW * 0.72) / series.length);

  const activeRow = hoverIdx != null ? data[hoverIdx] : null;

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {series.map((s) => (
            <span key={s.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--rs-text-muted)', fontWeight: 600 }}>
              <span style={{ width: 8, height: 8, borderRadius: 2, background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
        {activeRow && (
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--rs-text)', fontVariantNumeric: 'tabular-nums' }}>
            {activeRow.period}:{' '}
            {series.map((s) => `${s.label} ${activeRow[s.key] != null ? activeRow[s.key].toLocaleString() : 'N/A'}${unit}`).join(' · ')}
          </div>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {[0, 0.5, 1].map((t) => {
          const y = padT + t * plotH;
          const val = maxVal - t * span;
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--rs-border)" strokeDasharray="3 3" />
              <text x={padL - 6} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--rs-text-subtle)">
                {Math.abs(val) >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toFixed(1)}
              </text>
            </g>
          );
        })}

        {data.map((row, idx) => {
          const gx = padL + idx * groupW + (groupW - barW * series.length - (series.length - 1) * 3) / 2;
          return (
            <g
              key={row.period || idx}
              onMouseEnter={() => setHoverIdx(idx)}
              onMouseLeave={() => setHoverIdx(null)}
              style={{ cursor: 'pointer' }}
            >
              <rect
                x={padL + idx * groupW}
                y={padT}
                width={groupW}
                height={plotH}
                fill={hoverIdx === idx ? 'var(--rs-primary-soft)' : 'transparent'}
              />
              {series.map((s, si) => {
                const v = row[s.key];
                if (v == null || !Number.isFinite(v)) return null;
                const yVal = padT + ((maxVal - v) / span) * plotH;
                const y = Math.min(yVal, zeroY);
                const h = Math.max(2, Math.abs(zeroY - yVal));
                return (
                  <rect
                    key={s.key}
                    x={gx + si * (barW + 3)}
                    y={y}
                    width={barW}
                    height={h}
                    rx="3"
                    fill={s.color}
                    opacity={hoverIdx === null || hoverIdx === idx ? 0.92 : 0.45}
                  />
                );
              })}
              <text
                x={padL + idx * groupW + groupW / 2}
                y={height - 8}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill="var(--rs-text-muted)"
              >
                {row.period}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function NormalizedLineChart({ series = [], height = 210 }) {
  if (!series.length) return null;
  const W = 560;
  const padL = 42;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = height - padT - padB;

  const allY = series.flatMap((s) => s.points.map((p) => p.y));
  const minY = Math.min(...allY, 95);
  const maxY = Math.max(...allY, 105);
  const spanY = maxY - minY || 1;
  const maxLen = Math.max(...series.map((s) => s.points.length), 2);

  const toX = (i, len) => padL + (i / Math.max(len - 1, 1)) * plotW;
  const toY = (v) => padT + ((maxY - v) / spanY) * plotH;

  return (
    <div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 6 }}>
        {series.map((s) => {
          const last = s.points[s.points.length - 1]?.y ?? 100;
          const pct = (last - 100).toFixed(1);
          return (
            <span key={s.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              <span style={{ width: 9, height: 3, borderRadius: 2, background: s.color }} />
              {s.label}: <span style={{ color: Number(pct) >= 0 ? '#10B981' : '#EF4444' }}>{Number(pct) >= 0 ? '+' : ''}{pct}%</span>
            </span>
          );
        })}
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {[0, 0.5, 1].map((t) => {
          const y = padT + t * plotH;
          const val = maxY - t * spanY;
          return (
            <g key={t}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--rs-border)" strokeDasharray="3 3" />
              <text x={padL - 5} y={y + 3} textAnchor="end" fontSize="9.5" fill="var(--rs-text-subtle)">
                {(val - 100 >= 0 ? '+' : '') + (val - 100).toFixed(0)}%
              </text>
            </g>
          );
        })}
        <line x1={padL} y1={toY(100)} x2={W - padR} y2={toY(100)} stroke="var(--rs-border-strong)" strokeWidth="1" />
        {series.map((s) => (
          <polyline
            key={s.id}
            fill="none"
            stroke={s.color}
            strokeWidth="2"
            strokeLinejoin="round"
            points={s.points.map((p, i) => `${toX(i, maxLen).toFixed(1)},${toY(p.y).toFixed(1)}`).join(' ')}
          />
        ))}
      </svg>
    </div>
  );
}

export function SimpleScatterPlot({ points = [], xLabel = 'Forward P/E (x)', yLabel = 'ROE (%)', height = 200 }) {
  if (!points.length) return null;
  const W = 520;
  const padL = 44;
  const padR = 20;
  const padT = 18;
  const padB = 32;
  const plotW = W - padL - padR;
  const plotH = height - padT - padB;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.max(0, Math.min(...xs) * 0.8);
  const maxX = Math.max(...xs) * 1.15 || 10;
  const minY = Math.min(0, Math.min(...ys) * 0.8);
  const maxY = Math.max(...ys) * 1.15 || 10;

  return (
    <svg viewBox={`0 0 ${W} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <line x1={padL} y1={height - padB} x2={W - padR} y2={height - padB} stroke="var(--rs-border-strong)" />
      <line x1={padL} y1={padT} x2={padL} y2={height - padB} stroke="var(--rs-border-strong)" />
      <text x={padL + plotW / 2} y={height - 6} textAnchor="middle" fontSize="10" fill="var(--rs-text-subtle)">{xLabel}</text>
      <text x={12} y={padT + plotH / 2} textAnchor="middle" fontSize="10" fill="var(--rs-text-subtle)" transform={`rotate(-90 12 ${padT + plotH / 2})`}>{yLabel}</text>
      {points.map((p) => {
        const cx = padL + ((p.x - minX) / Math.max(maxX - minX, 0.01)) * plotW;
        const cy = padT + ((maxY - p.y) / Math.max(maxY - minY, 0.01)) * plotH;
        return (
          <g key={p.label}>
            <circle cx={cx} cy={cy} r="6.5" fill={p.color} opacity="0.85" />
            <text x={cx + 9} y={cy + 3.5} fontSize="10.5" fontWeight="700" fill="var(--rs-text)">{p.label}</text>
          </g>
        );
      })}
    </svg>
  );
}
