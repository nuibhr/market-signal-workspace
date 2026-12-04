'use client';

import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Bot,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Plus,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Save,
  Send,
  Share2,
  Sliders,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  PAPER_TEMPLATES,
  SOCIAL_CARD_PRESETS,
  TEMPLATE_TONES,
  TRAINABLE_SECTIONS,
  paperToCleanText,
  paperToCompactBrief,
  paperToHtml,
  paperToMarkdown,
  stripMarkdownFormatting,
} from '../../research-studio/paper-templates.mjs';
import { SUGGESTED_QUESTIONS } from '../../research-studio/copilot-engine.mjs';
import { getStudioCopy } from '../../research-studio/i18n.mjs';
import styles from './research-studio.module.css';

function renderSocialCardPng(paper, preset) {
  const canvas = document.createElement('canvas');
  canvas.width = preset.width;
  canvas.height = preset.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#2563EB';
  ctx.fillRect(0, 0, canvas.width, 16);

  const pad = Math.round(canvas.width * 0.065);
  ctx.fillStyle = '#93C5FD';
  ctx.font = `700 ${Math.round(canvas.width * 0.024)}px Inter, sans-serif`;
  ctx.fillText(`NUGAOM GLOBAL RESEARCH STUDIO · ${paper.status.toUpperCase()}`, pad, pad + 26);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${Math.round(canvas.width * 0.062)}px Inter, sans-serif`;
  ctx.fillText(`${paper.symbol}  (${paper.exchange})`, pad, pad + 106);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 ${Math.round(canvas.width * 0.026)}px Inter, sans-serif`;
  ctx.fillText(paper.companyName, pad, pad + 148);

  const boxY = pad + 185;
  const boxH = Math.round(canvas.height * 0.14);
  const gap = 18;
  const boxW = (canvas.width - pad * 2 - gap * 2) / 3;
  const items = [
    { label: 'CURRENT PRICE', val: `${paper.headerMeta.currentPrice} ${paper.currency}`, color: '#F8FAFC' },
    {
      label: 'EST. FAIR VALUE',
      val: `${paper.headerMeta.fairValue} ${paper.currency}`,
      sub: `${paper.headerMeta.upsidePct >= 0 ? '+' : ''}${paper.headerMeta.upsidePct}%`,
      color: paper.headerMeta.upsidePct >= 0 ? '#10B981' : '#EF4444',
    },
    { label: 'RESEARCH SCORE', val: `${paper.headerMeta.researchScore} / 100`, color: '#38BDF8' },
  ];

  items.forEach((it, idx) => {
    const x = pad + idx * (boxW + gap);
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(x, boxY, boxW, boxH);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, boxY, boxW, boxH);

    ctx.fillStyle = '#94A3B8';
    ctx.font = `700 ${Math.round(canvas.width * 0.018)}px Inter, sans-serif`;
    ctx.fillText(it.label, x + 20, boxY + 38);

    ctx.fillStyle = it.color;
    ctx.font = `800 ${Math.round(canvas.width * 0.032)}px Inter, sans-serif`;
    ctx.fillText(it.val, x + 20, boxY + 86);
    if (it.sub) {
      ctx.font = `700 ${Math.round(canvas.width * 0.022)}px Inter, sans-serif`;
      ctx.fillText(it.sub, x + 20, boxY + 120);
    }
  });

  const sumY = boxY + boxH + 54;
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `700 ${Math.round(canvas.width * 0.024)}px Inter, sans-serif`;
  ctx.fillText('INVESTMENT SUMMARY', pad, sumY);

  const summaryText = stripMarkdownFormatting(paper.blocks?.[0]?.body || '').replace(/\s+/g, ' ');
  ctx.fillStyle = '#CBD5E1';
  ctx.font = `400 ${Math.round(canvas.width * 0.022)}px 'IBM Plex Sans Thai', Inter, sans-serif`;
  let line = '';
  let yCursor = sumY + 38;
  const maxWidth = canvas.width - pad * 2;
  let lineCount = 0;
  // Character-safe wrap so Thai text without spaces never overflows the PNG edge
  for (const ch of summaryText) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line.trim(), pad, yCursor);
      line = ch === ' ' ? '' : ch;
      yCursor += Math.round(canvas.width * 0.032);
      lineCount += 1;
      if (lineCount >= 5) break;
    } else {
      line = test;
    }
  }
  if (line.trim() && lineCount < 5) ctx.fillText(line.trim(), pad, yCursor);

  ctx.fillStyle = '#64748B';
  ctx.font = `500 ${Math.round(canvas.width * 0.017)}px Inter, sans-serif`;
  ctx.fillText(
    `Analyst: ${paper.analystName} · ${paper.researchDate} · For educational research only — Not investment advice.`,
    pad,
    canvas.height - pad
  );

  return canvas.toDataURL('image/png');
}

export default function ResearchCopilotPanel({
  instrument,
  activeMode,
  onModeChange,
  chatMessages,
  isStreaming,
  onAskQuestion,
  onInsertAnswerToPaper,
  paper,
  templateId,
  customTemplates = [],
  onSaveCustomTemplate,
  onDeleteCustomTemplate,
  language = 'th',
  onTemplateChange,
  onLanguageChange,
  onGenerateDraft,
  onRefreshDraftVersion,
  onUpdatePaperTitle,
  onUpdateBlock,
  onAddBlock,
  onMoveBlock,
  onDeleteBlock,
  onUndoPaper,
  onRedoPaper,
  canUndo,
  canRedo,
  onSaveDraft,
  onPublishPaper,
  library,
  onOpenFromLibrary,
  onDuplicateFromLibrary,
  onArchiveFromLibrary,
  onToggleLibraryFavorite,
  allInstruments,
  onCollapse,
  onNotify,
  isMobileMode = false,
}) {
  const copy = getStudioCopy(language);
  const c = copy.copilot;
  const [questionInput, setQuestionInput] = useState('');
  const [fullscreenPaper, setFullscreenPaper] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportCopyMode, setExportCopyMode] = useState('compact'); // 'compact' | 'full'
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [showTrainerModal, setShowTrainerModal] = useState(false);
  const [publishConfirmed, setPublishConfirmed] = useState(false);
  const [libraryFilter, setLibraryFilter] = useState('ALL');
  const [libraryQuery, setLibraryQuery] = useState('');

  // Custom Template Trainer Form State
  const [trainerName, setTrainerName] = useState(language === 'th' ? 'สไตล์วิเคราะห์หุ้น VI ส่วนตัว' : 'My Custom Equity Style');
  const [trainerAnalyst, setTrainerAnalyst] = useState('NUGAOM Analyst');
  const [trainerTone, setTrainerTone] = useState('vi');
  const [trainerSections, setTrainerSections] = useState(TRAINABLE_SECTIONS.map((s) => s.id));
  const [trainerSample, setTrainerSample] = useState('');
  const [trainerDisclaimer, setTrainerDisclaimer] = useState('');

  const filteredLibrary = useMemo(() => {
    const q = libraryQuery.trim().toUpperCase();
    return (library || []).filter((item) => {
      if (libraryFilter === 'Draft' && item.status !== 'Draft') return false;
      if (libraryFilter === 'Published' && item.status !== 'Published') return false;
      if (libraryFilter === 'Archived' && item.status !== 'Archived') return false;
      if (libraryFilter === 'Favorites' && !item.favorite) return false;
      if (q && !`${item.symbol} ${item.title} ${item.templateLabel}`.toUpperCase().includes(q)) return false;
      return true;
    });
  }, [library, libraryFilter, libraryQuery]);

  function handleSend(e) {
    e.preventDefault();
    const q = questionInput.trim();
    if (!q || isStreaming) return;
    onAskQuestion(q);
    setQuestionInput('');
  }

  function handleSaveTrainer(e) {
    e.preventDefault();
    const name = trainerName.trim() || 'Custom Template';
    const tpl = {
      id: `ctpl-${Date.now()}`,
      name,
      analystName: trainerAnalyst.trim() || 'NUGAOM Analyst',
      tone: trainerTone,
      sections: trainerSections.length ? trainerSections : ['summary', 'metrics', 'sources'],
      styleSample: trainerSample.trim(),
      disclaimer: trainerDisclaimer.trim(),
      createdAt: new Date().toISOString(),
    };
    onSaveCustomTemplate?.(tpl);
    setShowTrainerModal(false);
  }

  function handleExportPdfPrint() {
    if (!paper) return;
    const html = paperToHtml(paper);
    const w = window.open('', '_blank', 'width=900,height=1000');
    if (!w) {
      onNotify?.(language === 'th' ? 'กรุณาอนุญาต Pop-up เพื่อพิมพ์เป็น PDF A4' : 'Allow pop-ups to print PDF A4');
      return;
    }
    w.document.open();
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 250);
  }

  function handleDownloadFile(content, filename, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify?.(`${language === 'th' ? 'ดาวน์โหลด' : 'Downloaded'} ${filename}`);
  }

  const exportPreviewText = useMemo(() => {
    if (!paper) return '';
    return exportCopyMode === 'compact' ? paperToCompactBrief(paper) : paperToCleanText(paper);
  }, [paper, exportCopyMode]);

  function handleCopyText(mode = exportCopyMode) {
    if (!paper) return;
    const text = mode === 'compact' ? paperToCompactBrief(paper) : paperToCleanText(paper);
    navigator.clipboard?.writeText(text);
    onNotify?.(
      language === 'th'
        ? mode === 'compact'
          ? 'คัดลอกสรุปกระชับพร้อมโพสต์ LINE/FB แล้ว (ไม่มี ** / ##)'
          : 'คัดลอกบทวิเคราะห์ฉบับเต็มแบบอ่านง่ายแล้ว (ไม่มี ** / ##)'
        : mode === 'compact'
          ? 'Copied clean concise brief (no Markdown symbols)'
          : 'Copied clean full research text (no Markdown symbols)'
    );
  }

  function handleSocialExport(preset) {
    if (!paper) return;
    const url = renderSocialCardPng(paper, preset);
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `nugaom-${paper.symbol}-${preset.id}.png`;
    a.click();
    onNotify?.(`Social Card (${preset.width}×${preset.height}) PNG downloaded`);
  }

  const paperEditorBody = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className={styles.cardSurface} style={{ display: 'grid', gap: 8 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            className={styles.selectInput}
            style={{ flex: '1 1 150px' }}
            value={templateId}
            onChange={(e) => onTemplateChange(e.target.value)}
            aria-label="เลือกเทมเพลตบทวิเคราะห์"
          >
            {customTemplates.length > 0 && (
              <optgroup label={language === 'th' ? '★ เทมเพลตส่วนตัวที่ฝึกไว้' : '★ My Trained Templates'}>
                {customTemplates.map((ct) => (
                  <option key={ct.id} value={`custom:${ct.id}`}>★ {ct.name}</option>
                ))}
              </optgroup>
            )}
            <optgroup label={language === 'th' ? 'เทมเพลตมาตรฐานสถาบัน' : 'Standard Institutional Templates'}>
              {PAPER_TEMPLATES.map((t) => (
                <option key={t.id} value={t.id}>
                  {language === 'en' ? t.labelEn : t.label}
                </option>
              ))}
            </optgroup>
          </select>

          <button
            type="button"
            className={styles.btn}
            onClick={() => setShowTrainerModal(true)}
            title={c.trainerTitle}
          >
            <Sliders size={13} /> {c.trainBtn}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className={styles.btnPrimary} style={{ flex: 1 }} onClick={onGenerateDraft}>
            <Sparkles size={13} /> {c.generateBtn}
          </button>
          {paper && (
            <button type="button" className={styles.btn} onClick={onRefreshDraftVersion} title="สร้าง Version ใหม่จากข้อมูลล่าสุด">
              <RefreshCw size={13} /> v{(paper.version || 1) + 1}
            </button>
          )}
        </div>
      </div>

      {!paper ? (
        <div className={styles.noticeBox} style={{ textAlign: 'center', padding: 24 }}>
          {c.emptyPaper} <strong>{instrument.symbol}</strong>
        </div>
      ) : (
        <>
          <div className={styles.cardSurface} style={{ display: 'grid', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 5, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className={`${styles.badge} ${paper.status === 'Published' ? styles.badgeGreen : styles.badgeAmber}`}>
                  {paper.status} · v{paper.version}
                </span>
                <span className={`${styles.badge} ${styles.badgeBlue}`}>{paper.analystName}</span>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                <button type="button" className={styles.btnIcon} disabled={!canUndo} onClick={onUndoPaper} title="Undo"><RotateCcw size={13} /></button>
                <button type="button" className={styles.btnIcon} disabled={!canRedo} onClick={onRedoPaper} title="Redo"><RotateCw size={13} /></button>
                <button type="button" className={styles.btnIcon} onClick={() => setFullscreenPaper((v) => !v)} title={fullscreenPaper ? 'Exit Fullscreen' : 'Fullscreen Editor'}>
                  {fullscreenPaper ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                </button>
              </div>
            </div>

            <input
              type="text"
              className={styles.input}
              style={{ fontWeight: 700, fontSize: 13.5 }}
              value={paper.title}
              onChange={(e) => onUpdatePaperTitle(e.target.value)}
              aria-label="หัวข้อบทวิเคราะห์"
            />

            <div className={styles.num} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11, color: 'var(--rs-text-subtle)' }}>
              <span>{language === 'th' ? 'ราคา' : 'Price'}: <strong>{paper.headerMeta.currentPrice} {paper.currency}</strong></span>
              <span>{language === 'th' ? 'เป้าโมเดล' : 'Fair'}: <strong>{paper.headerMeta.fairValue} {paper.currency} ({paper.headerMeta.upsidePct >= 0 ? '+' : ''}{paper.headerMeta.upsidePct}%)</strong></span>
              <span>Score: <strong>{paper.headerMeta.researchScore}/100</strong></span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
              <button type="button" className={styles.btn} style={{ justifyContent: 'center' }} onClick={onSaveDraft}><Save size={13} /> {c.saveDraft}</button>
              <button
                type="button"
                className={styles.btn}
                style={{ justifyContent: 'center' }}
                onClick={() => handleCopyText('compact')}
                title={language === 'th' ? 'คัดลอกสรุปกระชับไม่มี ** / ## พร้อมวาง Telegram/FB ทันที' : 'Copy clean concise brief'}
              >
                <Copy size={13} /> {language === 'th' ? 'ก๊อปโพสต์' : 'Quick Copy'}
              </button>
              <button type="button" className={styles.btn} style={{ justifyContent: 'center' }} onClick={() => setShowExportModal(true)}><Download size={13} /> {c.exportBtn}</button>
              <button type="button" className={styles.btnPrimary} style={{ justifyContent: 'center' }} onClick={() => { setPublishConfirmed(false); setShowPublishModal(true); }}>
                <Share2 size={13} /> {c.publishBtn}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {paper.blocks.map((blk, idx) => (
              <div key={blk.id} className={styles.paperBlockCard}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <input
                    type="text"
                    value={blk.heading || ''}
                    onChange={(e) => onUpdateBlock(blk.id, { heading: e.target.value })}
                    style={{ flex: 1, border: 'none', background: 'transparent', fontWeight: 700, fontSize: 12.5, outline: 'none' }}
                  />
                  <div style={{ display: 'flex', gap: 3 }}>
                    <button type="button" className={styles.btnGhost} style={{ padding: 3 }} disabled={idx === 0} onClick={() => onMoveBlock(idx, -1)} title="Move Up"><ArrowUp size={12} /></button>
                    <button type="button" className={styles.btnGhost} style={{ padding: 3 }} disabled={idx === paper.blocks.length - 1} onClick={() => onMoveBlock(idx, 1)} title="Move Down"><ArrowDown size={12} /></button>
                    <button type="button" className={styles.btnGhost} style={{ padding: 3, color: 'var(--rs-negative)' }} onClick={() => onDeleteBlock(blk.id)} title="Delete Block"><Trash2 size={12} /></button>
                  </div>
                </div>

                {blk.type === 'chart_snapshot' && blk.snapshot && (
                  <div className={styles.cardSurface} style={{ padding: 8, display: 'grid', gap: 5 }}>
                    {blk.snapshot.dataUrl ? (
                      <img src={blk.snapshot.dataUrl} alt={blk.heading} style={{ width: '100%', borderRadius: 6, border: '1px solid var(--rs-border)' }} />
                    ) : (
                      <div style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>[Chart Snapshot Metadata Attached]</div>
                    )}
                    <div style={{ fontSize: 11, color: 'var(--rs-text-muted)' }}>
                      <strong>{blk.snapshot.symbol} ({blk.snapshot.exchange})</strong> · TF {blk.snapshot.timeframe} · {blk.snapshot.capturedAt?.slice(0, 16)}
                      <br />{blk.snapshot.source}
                    </div>
                  </div>
                )}

                {blk.type === 'score_snapshot' && blk.snapshot && (
                  <div className={styles.cardSurface} style={{ padding: 8, fontSize: 11.5 }}>
                    <strong>Score {blk.snapshot.overallScore}/100 ({blk.snapshot.grade})</strong> · Coverage {blk.snapshot.dataCoveragePct}%
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4, color: 'var(--rs-text-muted)' }}>
                      {(blk.snapshot.pillars || []).map((p) => <span key={p.label}>{p.label.split(' ')[0]}: <strong>{p.score}</strong></span>)}
                    </div>
                  </div>
                )}

                {blk.type === 'valuation_snapshot' && blk.snapshot && (
                  <div className={`${styles.cardSurface} ${styles.num}`} style={{ padding: 8, fontSize: 11.5, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                    <span>Bear: <strong>{blk.snapshot.bearCase}</strong></span>
                    <span>Base: <strong style={{ color: 'var(--rs-primary)' }}>{blk.snapshot.baseCase} ({blk.snapshot.upsidePct >= 0 ? '+' : ''}{blk.snapshot.upsidePct}%)</strong></span>
                    <span>Bull: <strong style={{ color: 'var(--rs-positive)' }}>{blk.snapshot.bullCase}</strong></span>
                    <span>MoS: <strong>{blk.snapshot.marginOfSafetyPrice}</strong></span>
                  </div>
                )}

                {blk.type === 'trading_plan_snapshot' && blk.snapshot && (
                  <div className={`${styles.cardSurface} ${styles.num}`} style={{ padding: 8, fontSize: 11.5 }}>
                    <strong>{blk.snapshot.direction} ({blk.snapshot.strategy})</strong> · Entry {blk.snapshot.entry} · SL {blk.snapshot.stopLoss} · TP1 {blk.snapshot.tp1} (1:{blk.snapshot.rr1}) · Size {blk.snapshot.shares} · Risk {blk.snapshot.actualRiskPct}%
                  </div>
                )}

                {blk.type === 'metrics_snapshot' && blk.snapshot && (
                  <div className={`${styles.cardSurface} ${styles.num}`} style={{ padding: 8, fontSize: 11, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <span>Price {blk.snapshot.price} {blk.snapshot.currency}</span>
                    <span>P/E {blk.snapshot.pe ?? 'N/A'}</span>
                    <span>Fwd P/E {blk.snapshot.forwardPe ?? 'N/A'}</span>
                    <span>P/BV {blk.snapshot.pbv ?? 'N/A'}</span>
                    <span>ROE {blk.snapshot.roe ?? 'N/A'}%</span>
                    <span>Div {blk.snapshot.dividendYield ?? 'N/A'}%</span>
                  </div>
                )}

                <textarea
                  className={styles.textarea}
                  value={blk.body || ''}
                  onChange={(e) => onUpdateBlock(blk.id, { body: e.target.value })}
                  placeholder={language === 'th' ? 'พิมพ์บันทึกนักวิเคราะห์ ข้อสังเกต หรือสมมติฐานเพิ่มเติม...' : 'Add analyst commentary or thesis notes...'}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className={styles.btn} onClick={() => onAddBlock('section')}><Plus size={12} /> {c.addSection}</button>
            <button type="button" className={styles.btn} onClick={() => onAddBlock('callout')}><Plus size={12} /> {c.addCallout}</button>
            <button type="button" className={styles.btn} onClick={() => onAddBlock('citation')}><Plus size={12} /> {c.addCitation}</button>
          </div>
        </>
      )}
    </div>
  );

  return (
    <>
      <div className={styles.panelHeader}>
        <div className={styles.segmented}>
          <button type="button" className={`${styles.segItem} ${activeMode === 'ai' ? styles.segItemActive : ''}`} onClick={() => onModeChange('ai')}>
            <Bot size={12} style={{ verticalAlign: -2, marginRight: 3 }} /> {copy.rightTabs.ai}
          </button>
          <button type="button" className={`${styles.segItem} ${activeMode === 'paper' ? styles.segItemActive : ''}`} onClick={() => onModeChange('paper')}>
            <FileText size={12} style={{ verticalAlign: -2, marginRight: 3 }} /> {copy.rightTabs.paper}
          </button>
          <button type="button" className={`${styles.segItem} ${activeMode === 'library' ? styles.segItemActive : ''}`} onClick={() => onModeChange('library')}>
            <BookOpen size={12} style={{ verticalAlign: -2, marginRight: 3 }} /> {copy.rightTabs.library} ({library.length})
          </button>
        </div>

        {!isMobileMode && onCollapse && (
          <button type="button" className={styles.btnIcon} onClick={onCollapse} title="Collapse Panel" aria-label="ซ่อนแถบผู้ช่วยวิจัย">
            <PanelRightClose size={15} />
          </button>
        )}
      </div>

      {activeMode === 'ai' && (
        <>
          <div className={styles.copilotScroll}>
            <div className={styles.noticeBox} style={{ padding: '7px 10px' }}>
              <strong>{c.contextNotice}</strong> {instrument.symbol} ({instrument.exchange}) · {c.contextDesc}
            </div>

            {chatMessages.length === 0 ? (
              <div style={{ display: 'grid', gap: 6 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--rs-text-muted)' }}>{c.suggestedTitle}</div>
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={styles.btn}
                    style={{ justifyContent: 'flex-start', whiteSpace: 'normal', textAlign: 'left', padding: '7px 10px' }}
                    onClick={() => onAskQuestion(q)}
                  >
                    <Sparkles size={12} color="var(--rs-primary)" style={{ flexShrink: 0 }} /> {q}
                  </button>
                ))}
              </div>
            ) : (
              <>
                {chatMessages.map((msg) =>
                  msg.role === 'user' ? (
                    <div key={msg.id} className={styles.chatBubbleUser}>{msg.text}</div>
                  ) : (
                    <div key={msg.id} className={styles.chatBubbleAi}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <strong style={{ fontSize: 12.5, color: 'var(--rs-primary)' }}>{msg.title}</strong>
                        <button type="button" className={styles.chip} onClick={() => onInsertAnswerToPaper(msg)}>{c.insertBtn}</button>
                      </div>
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--rs-text-subtle)', marginBottom: 3 }}>{c.factsHeader}</div>
                        <ul style={{ margin: 0, paddingLeft: 16, display: 'grid', gap: 3 }}>
                          {(msg.facts || []).map((f, i) => <li key={i}>{f}</li>)}
                        </ul>
                      </div>
                      <div>
                        <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--rs-primary)', marginBottom: 3 }}>{c.interpHeader}</div>
                        {(msg.interpretation || []).map((t, i) => <div key={i}>{t}</div>)}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--rs-text-subtle)', borderTop: '1px solid var(--rs-border)', paddingTop: 5 }}>
                        {language === 'th' ? 'แหล่งข้อมูล' : 'Sources'}: {(msg.sources || []).join(' · ')}
                      </div>
                    </div>
                  )
                )}
                {isStreaming && <div className={styles.noticeBox}>{language === 'th' ? 'กำลังวิเคราะห์จากข้อมูลตลาดจริง…' : 'Analyzing live engine data…'}</div>}
              </>
            )}
          </div>

          {chatMessages.length > 0 && (
            <div className={styles.quickPromptBar} aria-label={c.suggestedTitle}>
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  className={styles.quickPromptChip}
                  disabled={isStreaming}
                  onClick={() => onAskQuestion(q)}
                >
                  <Sparkles size={11} color="var(--rs-primary)" style={{ flexShrink: 0 }} /> {q}
                </button>
              ))}
            </div>
          )}

          <form className={styles.chatFooter} onSubmit={handleSend}>
            <input
              type="text"
              className={styles.input}
              placeholder={`${c.askPlaceholder} ${instrument.symbol}...`}
              value={questionInput}
              onChange={(e) => setQuestionInput(e.target.value)}
            />
            <button type="submit" className={styles.btnPrimary} disabled={!questionInput.trim() || isStreaming} aria-label="ส่งคำถาม">
              <Send size={14} />
            </button>
          </form>
        </>
      )}

      {activeMode === 'paper' && <div className={styles.copilotScroll}>{paperEditorBody}</div>}

      {activeMode === 'library' && (
        <div className={styles.copilotScroll}>
          <input type="text" className={styles.input} placeholder={c.libSearchPlaceholder} value={libraryQuery} onChange={(e) => setLibraryQuery(e.target.value)} />
          <div className={styles.chipRow}>
            {['ALL', 'Draft', 'Published', 'Archived', 'Favorites'].map((f) => (
              <button key={f} type="button" className={`${styles.chip} ${libraryFilter === f ? styles.chipActive : ''}`} onClick={() => setLibraryFilter(f)}>{f}</button>
            ))}
          </div>

          {filteredLibrary.length === 0 ? (
            <div className={styles.noticeBox} style={{ textAlign: 'center', padding: 20 }}>{c.libEmpty}</div>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {filteredLibrary.map((doc) => {
                const liveInst = allInstruments.find((i) => i.symbol === doc.symbol);
                const priceAtCreate = doc.headerMeta?.currentPrice;
                const livePrice = liveInst?.quote?.price ?? priceAtCreate;
                const perfSince = priceAtCreate && livePrice ? Number((((livePrice - priceAtCreate) / priceAtCreate) * 100).toFixed(2)) : 0;
                return (
                  <div key={doc.id} className={styles.paperBlockCard}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 12.5 }}>{doc.symbol} · {doc.templateLabel}</strong>
                      <span className={`${styles.badge} ${doc.status === 'Published' ? styles.badgeGreen : styles.badgeAmber}`}>{doc.status} v{doc.version}</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--rs-text-muted)' }}>{doc.title}</div>
                    <div className={styles.num} style={{ fontSize: 11, color: 'var(--rs-text-subtle)' }}>
                      {doc.researchDate} · Snapshot {priceAtCreate} → {livePrice} (
                      <span style={{ color: perfSince >= 0 ? 'var(--rs-positive)' : 'var(--rs-negative)', fontWeight: 700 }}>{perfSince >= 0 ? '+' : ''}{perfSince}%</span>)
                    </div>
                    <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                      <button type="button" className={styles.btn} onClick={() => onOpenFromLibrary(doc)}>{language === 'th' ? 'เปิดแก้ไข' : 'Open'}</button>
                      <button type="button" className={styles.btn} onClick={() => onDuplicateFromLibrary(doc)}>{language === 'th' ? 'ทำสำเนา' : 'Duplicate'}</button>
                      <button type="button" className={styles.btn} onClick={() => onToggleLibraryFavorite(doc.id)}>{doc.favorite ? '★' : '☆'}</button>
                      {doc.status !== 'Archived' && <button type="button" className={styles.btnGhost} onClick={() => onArchiveFromLibrary(doc.id)}>Archive</button>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Custom Template Trainer Modal */}
      {showTrainerModal && (
        <div className={styles.modalBackdrop} onClick={() => setShowTrainerModal(false)}>
          <div className={styles.modalCard} style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}><Sliders size={14} color="var(--rs-primary)" /> {c.trainerTitle}</span>
              <button type="button" className={styles.btnIcon} onClick={() => setShowTrainerModal(false)}><X size={15} /></button>
            </div>
            <form className={styles.modalBody} onSubmit={handleSaveTrainer}>
              <div className={styles.noticeBox}>{c.trainerDesc}</div>

              <div className={styles.grid2}>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{c.trainerName}</label>
                  <input type="text" className={styles.input} value={trainerName} onChange={(e) => setTrainerName(e.target.value)} required />
                </div>
                <div className={styles.fieldGroup}>
                  <label className={styles.fieldLabel}>{c.trainerAnalyst}</label>
                  <input type="text" className={styles.input} value={trainerAnalyst} onChange={(e) => setTrainerAnalyst(e.target.value)} />
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{c.trainerTone}</label>
                <select className={styles.selectInput} value={trainerTone} onChange={(e) => setTrainerTone(e.target.value)}>
                  {TEMPLATE_TONES.map((t) => (
                    <option key={t.id} value={t.id}>{language === 'en' ? t.labelEn : t.labelTh}</option>
                  ))}
                </select>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{c.trainerSections}</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
                  {TRAINABLE_SECTIONS.map((sec) => {
                    const checked = trainerSections.includes(sec.id);
                    return (
                      <label key={sec.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, padding: '6px 8px', borderRadius: 7, border: '1px solid var(--rs-border)', background: checked ? 'var(--rs-primary-soft)' : 'var(--rs-surface)', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setTrainerSections((prev) => (prev.includes(sec.id) ? prev.filter((x) => x !== sec.id) : [...prev, sec.id]))
                          }
                        />
                        <span>{language === 'en' ? sec.labelEn : sec.labelTh}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{c.trainerSample}</label>
                <textarea className={styles.textarea} value={trainerSample} onChange={(e) => setTrainerSample(e.target.value)} placeholder={c.trainerSamplePh} />
              </div>

              <div className={styles.fieldGroup}>
                <label className={styles.fieldLabel}>{c.trainerDisclaimer}</label>
                <input type="text" className={styles.input} value={trainerDisclaimer} onChange={(e) => setTrainerDisclaimer(e.target.value)} placeholder={language === 'th' ? 'เว้นว่างเพื่อใช้คำเตือนมาตรฐาน...' : 'Leave blank for default disclaimer...'} />
              </div>

              {customTemplates.length > 0 && (
                <div className={styles.cardSurface} style={{ display: 'grid', gap: 5 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700 }}>{language === 'th' ? 'เทมเพลตที่บันทึกไว้:' : 'Saved Custom Templates:'}</div>
                  {customTemplates.map((ct) => (
                    <div key={ct.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                      <span>★ <strong>{ct.name}</strong> ({ct.sections.length} {language === 'th' ? 'หัวข้อ' : 'sections'})</span>
                      <button type="button" className={styles.btnGhost} style={{ color: 'var(--rs-negative)', fontSize: 11 }} onClick={() => onDeleteCustomTemplate?.(ct.id)}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className={styles.btn} onClick={() => setShowTrainerModal(false)}>{language === 'th' ? 'ปิด' : 'Cancel'}</button>
                <button type="submit" className={styles.btnPrimary}><Sparkles size={13} /> {c.trainerSaveAndGen}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fullscreen Paper Editor Modal */}
      {fullscreenPaper && (
        <div className={styles.modalBackdrop} onClick={() => setFullscreenPaper(false)}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>{language === 'th' ? 'โหมดเต็มจอ — แก้ไขบทวิเคราะห์' : 'Fullscreen Research Paper Editor'} ({instrument.symbol})</span>
              <button type="button" className={styles.btnIcon} onClick={() => setFullscreenPaper(false)}><X size={15} /></button>
            </div>
            <div className={styles.modalBody}>{paperEditorBody}</div>
          </div>
        </div>
      )}

      {/* Export Modal */}
      {showExportModal && paper && (
        <div className={styles.modalBackdrop} onClick={() => setShowExportModal(false)}>
          <div className={styles.modalCard} style={{ maxWidth: 640 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>{language === 'th' ? 'ส่งออกบทวิเคราะห์ (ตัด ** / ## พร้อมโพสต์ทันที)' : 'Export Clean Research Paper & Social Cards'}</span>
              <button type="button" className={styles.btnIcon} onClick={() => setShowExportModal(false)}><X size={15} /></button>
            </div>
            <div className={styles.modalBody}>
              {/* Clean Copy Mode Switcher + Live Preview */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div className={styles.segmented} role="tablist" aria-label="รูปแบบข้อความที่จะคัดลอก">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={exportCopyMode === 'compact'}
                    className={`${styles.segItem} ${exportCopyMode === 'compact' ? styles.segItemActive : ''}`}
                    onClick={() => setExportCopyMode('compact')}
                  >
                    📲 {language === 'th' ? 'สรุปกระชับ (LINE / FB)' : 'Compact Social Brief'}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={exportCopyMode === 'full'}
                    className={`${styles.segItem} ${exportCopyMode === 'full' ? styles.segItemActive : ''}`}
                    onClick={() => setExportCopyMode('full')}
                  >
                    📄 {language === 'th' ? 'ฉบับเต็ม (อ่านง่าย)' : 'Full Clean Report'}
                  </button>
                </div>
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={() => handleCopyText(exportCopyMode)}
                >
                  <Copy size={14} /> {language === 'th' ? 'คัดลอกข้อความนี้' : 'Copy Clean Text'}
                </button>
              </div>

              <pre className={styles.exportPreviewBox} aria-label="ตัวอย่างข้อความส่งออก">
                {exportPreviewText}
              </pre>

              <div style={{ fontSize: 12, fontWeight: 700 }}>{language === 'th' ? 'ดาวน์โหลดไฟล์เอกสาร' : 'Download Document'}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                <button type="button" className={styles.btnPrimary} onClick={handleExportPdfPrint}><FileText size={14} /> PDF (A4 Print)</button>
                <button type="button" className={styles.btn} onClick={() => handleDownloadFile(paperToHtml(paper), `${paper.symbol}-research.html`, 'text/html')}><Download size={14} /> HTML</button>
                <button type="button" className={styles.btn} onClick={() => handleDownloadFile(paperToCleanText(paper), `${paper.symbol}-research.txt`, 'text/plain;charset=utf-8')}><Download size={14} /> TXT ({language === 'th' ? 'ข้อความล้วน' : 'Plain Text'})</button>
                <button type="button" className={styles.btn} onClick={() => handleDownloadFile(paperToMarkdown(paper), `${paper.symbol}-research.md`, 'text/markdown')}><Download size={14} /> Markdown (.md)</button>
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>Social Research Cards (PNG)</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                {SOCIAL_CARD_PRESETS.map((preset) => (
                  <button key={preset.id} type="button" className={styles.btn} onClick={() => handleSocialExport(preset)}><ImageIcon size={14} /> {preset.label}</button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Publish Confirmation Modal */}
      {showPublishModal && paper && (
        <div className={styles.modalBackdrop} onClick={() => setShowPublishModal(false)}>
          <div className={styles.modalCard} style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div className={styles.panelHeader}>
              <span className={styles.panelTitle}>{language === 'th' ? 'ยืนยันการเผยแพร่บทวิเคราะห์' : 'Publish to NUGAOM Community'}</span>
              <button type="button" className={styles.btnIcon} onClick={() => setShowPublishModal(false)}><X size={15} /></button>
            </div>
            <div className={styles.modalBody}>
              <div className={styles.noticeBox}>
                {language === 'th'
                  ? `ระบบจะบันทึก Snapshot ราคา ณ เวลาเผยแพร่ (${paper.headerMeta.currentPrice} ${paper.currency}) เพื่อติดตามผลย้อนหลังอย่างโปร่งใส`
                  : `Publishing locks the current price snapshot (${paper.headerMeta.currentPrice} ${paper.currency}) for transparent performance tracking.`}
              </div>
              <label style={{ display: 'flex', gap: 8, fontSize: 12.5, alignItems: 'flex-start', cursor: 'pointer' }}>
                <input type="checkbox" checked={publishConfirmed} onChange={(e) => setPublishConfirmed(e.target.checked)} style={{ marginTop: 3 }} />
                <span>{language === 'th' ? 'ข้าพเจ้าได้ตรวจสอบตัวเลข แหล่งอ้างอิงจริง และสมมติฐานทั้งหมดแล้ว' : 'I have verified all numbers, real data citations, and disclosures.'}</span>
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button type="button" className={styles.btn} onClick={() => setShowPublishModal(false)}>{language === 'th' ? 'ยกเลิก' : 'Cancel'}</button>
                <button type="button" className={styles.btnPrimary} disabled={!publishConfirmed} onClick={() => { onPublishPaper(); setShowPublishModal(false); }}>
                  <CheckCircle2 size={14} /> {language === 'th' ? 'ยืนยันเผยแพร่' : 'Confirm Publish'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
