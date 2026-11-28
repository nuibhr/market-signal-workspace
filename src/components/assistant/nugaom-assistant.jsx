'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import useDraggableMascot from './use-draggable-mascot.jsx';
import { resolveInitialDocked } from './assistant-position.mjs';
import { ChevronLeft, ChevronRight, Coins, ExternalLink, PanelRightClose, PanelRightOpen, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { createAssistantWriter } from '../../membership/assistant-client.mjs';

const DOCK_STORAGE_KEY = 'nugaom-assistant-docked-v1';

const ERRORS = {
  AI_QUOTA_EXHAUSTED: 'วันนี้ใช้โควตาถาม AI ครบแล้ว รอเวลารีเซ็ตหรือเลือกแพ็กเกจใหม่',
  LOGIN_REQUIRED: 'เข้าสู่ระบบ LINE ก่อนถามน้องนักออม AI',
  MEMBERSHIP_REQUIRED: 'สิทธิทดลองหรือสมาชิกหมดอายุแล้ว กรุณาต่ออายุ',
  BIGDATA_NOT_CONFIGURED: 'กำลังรอเชื่อมคีย์ Bigdata API',
  INSUFFICIENT_AI_CREDITS: 'วันนี้ใช้คำถามฟรีครบแล้ว และเครดิตยังไม่พอ',
  BIGDATA_AUTH_FAILED: 'คีย์ Bigdata ใช้ไม่ได้ กรุณาให้ผู้ดูแลตรวจสอบ',
  BIGDATA_RATE_LIMIT: 'Bigdata จำกัดคำขอชั่วคราว ลองใหม่อีกครั้ง',
  BIGDATA_TIMEOUT: 'การค้นข้อมูลใช้เวลานานเกินไป กรุณาตรวจผลคำถามก่อนส่งใหม่',
  BIGDATA_UNGROUNDED: 'ยังไม่พบแหล่งอ้างอิงสำหรับคำถามนี้ ลองระบุบริษัทหรือช่วงเวลาให้ชัดขึ้น',
  BIGDATA_INCOMPLETE_RESPONSE:'การเชื่อมต่อ AI จบก่อนคำตอบครบ ระบบคืนโควตาแล้ว กรุณาลองใหม่',
  QUESTION_IN_PROGRESS: 'คำถามนี้กำลังค้นข้อมูลอยู่',
  RATE_LIMITED: 'ส่งคำขอบ่อยเกินไป กรุณารอแล้วกดยืนยันผลคำถามเดิมอีกครั้ง',
  CONFIRMATION_UNAVAILABLE: 'ยังยืนยันผลคำถามไม่ได้ คำถามอาจถูกประมวลผลแล้ว กดยืนยันคำถามเดิมก่อนส่งคำถามใหม่',
  OLLAMA_NOT_RUNNING: 'ยังไม่ได้เปิดบริการ Ollama ในเครื่อง (พอร์ต 11434)',
  GROK_NOT_CONFIGURED: 'กำลังรอใส่คีย์ GROK_API_KEY หรือ GROQ_API_KEY ใน .env.local',
  GROK_AUTH_FAILED: 'คีย์ Grok / Groq API ไม่ถูกต้อง กรุณาตรวจสอบใน .env.local',
  GROK_RATE_LIMIT: 'Grok / Groq API จำกัดคำขอชั่วคราว ลองใหม่อีกครั้ง',
  GROK_TIMEOUT: 'การเชื่อมต่อ Grok ใช้เวลานานเกินไป ลองใหม่อีกครั้ง',
};

function sourceDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString('en-GB', { timeZone: 'Asia/Bangkok', day: '2-digit', month: 'short', year: 'numeric' });
}

function renderInlineFormatted(line, keyPrefix) {
  const cleaned = String(line || '').replace(/^#{1,6}\s+/, '').replace(/__(.+?)__/g, '**$1**');
  const tokens = cleaned.split(/(\*\*[^*\n]+?\*\*|`[^`\n]+?`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={`${keyPrefix}-b-${idx}`}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={`${keyPrefix}-c-${idx}`}>{part.slice(1, -1)}</code>;
    }
    return part.replace(/\*\*/g, '');
  });
}

function renderFormattedMessage(text, isStreaming = false) {
  const normalized = String(text || '').replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const blocks = [];
  let listItems = [];

  const flushList = (key) => {
    if (!listItems.length) return;
    blocks.push(
      <ul key={`ul-${key}`} className="nugaom-md-list">
        {listItems.map((item, idx) => (
          <li key={`li-${key}-${idx}`}>{renderInlineFormatted(item, `${key}-li-${idx}`)}</li>
        ))}
      </ul>
    );
    listItems = [];
  };

  lines.forEach((rawLine, index) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList(index);
      return;
    }
    const bulletMatch = trimmed.match(/^(?:[-*•])\s+(.+)$/);
    if (bulletMatch) {
      listItems.push(bulletMatch[1]);
      return;
    }
    flushList(index);
    const isHeading = /^#{1,6}\s+/.test(trimmed);
    blocks.push(
      isHeading ? (
        <p key={`h-${index}`} className="nugaom-md-heading">
          {renderInlineFormatted(trimmed, `h-${index}`)}
        </p>
      ) : (
        <p key={`p-${index}`} className="nugaom-md-p">
          {renderInlineFormatted(trimmed, `p-${index}`)}
        </p>
      )
    );
  });
  flushList('end');

  return (
    <div className="nugaom-md">
      {blocks}
      {isStreaming && <span className="nugaom-stream-caret" aria-hidden="true" />}
    </div>
  );
}

export default function NugaomAssistant({ activeSymbol }) {
  const pathname = usePathname() || '/';
  const mascot=useDraggableMascot();
  const [open, setOpen] = useState(false);
  const [docked, setDocked] = useState(() => resolveInitialDocked({ pathname }));
  const [account, setAccount] = useState(null);
  const [rights, setRights] = useState(null);
  const [quota, setQuota] = useState(null);
  const [configured, setConfigured] = useState(false);
  const [aiMode, setAiMode] = useState(null);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([]);
  const [streaming, setStreaming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const messagesRef = useRef(null);
  const conversationIdRef = useRef(null);
  const messageVersion = useRef(0), writer = useRef(null);
  if (!writer.current) writer.current = createAssistantWriter({
    onChange(state) {
      setBusy(state.busy); setPending(state.pending);
      if (state.quota) setQuota(state.quota);
      setError(state.error ? ERRORS[state.error] || (state.pending
        ? ERRORS.CONFIRMATION_UNAVAILABLE : 'ยังตอบจากข้อมูลจริงไม่ได้ กรุณาลองอีกครั้ง') : '');
    },
    onStarted(body) {
      messageVersion.current++;
      setInput('');
      setMessages(current => [...current, { id: `${body.requestId}:question`, role: 'user', text: body.question }]);
    },
    onConfirmed(payload, body) {
      messageVersion.current++;
      const msgId = `${body.requestId}:answer`;
      const fullText = String(payload.answer || '');
      const reducedMotion = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      setMessages(current => [...current, { id: msgId, role: 'assistant', text: fullText,
        sources: payload.sources ?? [], chargeType: payload.chargeType, at: payload.generatedAt }]);
      if (!reducedMotion && fullText.length > 24) {
        setStreaming({ id: msgId, fullText, shown: 12 });
      }
    },
  });

  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    const version = messageVersion.current;
    fetch('/api/assistant', { cache: 'no-store', signal: controller.signal })
      .then(response => response.json())
      .then(data => { if (!controller.signal.aborted) { setAccount(data.account); setRights(data.rights); setConfigured(data.aiConfigured); setAiMode(data.aiMode ?? null);
        if (version === messageVersion.current) setQuota(data.aiQuota);
        if (version === messageVersion.current && !writer.current.snapshot().pending && !writer.current.snapshot().busy) {
          setMessages(data.history ?? []); conversationIdRef.current = data.conversationId ?? null;
        }
      } })
      .catch(() => { if (!controller.signal.aborted) setError('โหลดสถานะผู้ช่วยไม่สำเร็จ'); });
    return () => controller.abort();
  }, [open]);
  useEffect(() => {
    if (!busy) {
      setElapsedSec(0);
      return undefined;
    }
    const startedAt = Date.now();
    setElapsedSec(0);
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (!streaming) return undefined;
    if (streaming.shown >= streaming.fullText.length) {
      setStreaming(null);
      return undefined;
    }
    const step = Math.max(4, Math.ceil(streaming.fullText.length / 45));
    const timer = setTimeout(() => {
      setStreaming((prev) => (prev ? { ...prev, shown: Math.min(prev.fullText.length, prev.shown + step) } : null));
    }, 18);
    return () => clearTimeout(timer);
  }, [streaming]);

  useEffect(() => {
    const box = messagesRef.current;
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: streaming ? 'auto' : 'smooth' });
  }, [messages, streaming, busy, error]);

  async function submitQuestion(rawQuestion) {
    const question = String(rawQuestion || '').trim();
    if (!canAsk || busy || pending || question.length < 3 || question.length > 700) return;
    const conversationId = conversationIdRef.current ?? crypto.randomUUID();
    conversationIdRef.current = conversationId;
    await writer.current.write({ conversationId, question, selectedSymbol: activeSymbol });
  }

  async function ask(event) {
    event.preventDefault();
    await submitQuestion(input);
  }

  const starterPrompts = [
    { label: '🌍 ตลาดโลก & ทองคำวันนี้', q: 'วันนี้ภาพรวมตลาดโลก SET ทองคำ ค่าเงินบาท และอารมณ์ตลาด Fear & Greed เป็นยังไงบ้าง' },
    { label: `📊 วิเคราะห์ ${activeSymbol || 'PTT'} + เป้านักวิเคราะห์`, q: `วิเคราะห์ ${activeSymbol || 'PTT'} ราคาสด แนวรับ เป้านักวิเคราะห์ งบสำคัญ และข่าวล่าสุดให้หน่อย` },
    { label: '🌐 เช็ก NVDA80 เทียบหุ้นแม่', q: 'เช็ก NVDA80 ตอนนี้แพงหรือถูกกว่าหุ้นแม่ และวางแผน 2R ยังไงดี' },
    { label: '🛡️ สอนวางแผน 2R มือใหม่', q: 'สอนหลักการวางแผนความเสี่ยง 2R และตั้ง Stop Loss แบบเข้าใจง่ายสำหรับมือใหม่หน่อย' },
  ];

  useEffect(() => {
    let stored = null;
    try {
      stored = window.localStorage.getItem(DOCK_STORAGE_KEY);
    } catch {}
    setDocked(resolveInitialDocked({ pathname, storedPreference: stored }));
  }, [pathname]);

  function applyDocked(nextDocked) {
    setDocked(nextDocked);
    try {
      window.localStorage.setItem(DOCK_STORAGE_KEY, nextDocked ? '1' : '0');
    } catch {}
  }

  const resetTime=quota?.resetAt?new Date(quota.resetAt).toLocaleString('th-TH',{timeZone:'Asia/Bangkok',dateStyle:'short',timeStyle:'short'}):'00:00 น. เวลาไทย';
  useEffect(()=>{if(!open||!quota?.resetAt)return;const timer=setTimeout(()=>{fetch('/api/assistant',{cache:'no-store'}).then(r=>r.json()).then(d=>{setQuota(d.aiQuota);setRights(d.rights);setAccount(d.account);}).catch(()=>{});},Math.max(1000,Math.min(2147483647,Date.parse(quota.resetAt)-Date.now()+1000)));return()=>clearTimeout(timer);},[open,quota?.resetAt]);
  const canAsk = Boolean(account && rights?.capabilities?.aiQuestions && configured && (quota?.freeRemaining > 0 || quota?.allowExtraCredits && quota?.credits > 0));
  const activeChatStyle = docked ? mascot.dockedChatStyle : mascot.chatStyle;
  const containerStyle = !docked && mascot.position
    ? { left: mascot.position.x, top: mascot.position.y, right: 'auto', bottom: 'auto' }
    : undefined;

  return <>
    {open && <section style={activeChatStyle} className="nugaom-chat" role="dialog" aria-label="ถามน้องนักออม AI" aria-modal="false">
      <header className="nugaom-chat-head">
        <span className="nugaom-chat-avatar"><Image src="/nugaom-mascot.png" alt="" width={45} height={45} /></span>
        <span className="nugaom-chat-title"><strong>น้องนักออม AI <Sparkles size={16} /></strong><small>{aiMode === 'xai' ? 'AI วิจัยหุ้น · xAI Grok' : aiMode === 'groq' ? 'AI วิจัยหุ้น · Groq AI' : aiMode === 'local-ollama' ? 'AI โหมดพัฒนา · Ollama' : 'AI วิจัยหุ้น'}</small></span>
        <button type="button" onClick={() => applyDocked(!docked)} aria-label={docked ? 'แสดงเป็นปุ่มลอย' : 'พับเก็บชิดขอบขวา'} title={docked ? 'แสดงเป็นปุ่มลอย' : 'พับเก็บชิดขอบขวา'}>{docked ? <PanelRightOpen size={17} /> : <PanelRightClose size={17} />}</button>
        <button type="button" onClick={() => { messageVersion.current++; setMessages([]); conversationIdRef.current = null; setError(''); }} disabled={busy || pending || !account} aria-label="เริ่มหัวข้อใหม่" title="เริ่มหัวข้อใหม่"><RotateCcw size={18} /></button>
        <button type="button" onClick={() => setOpen(false)} aria-label="ปิดผู้ช่วย"><X size={21} /></button>
      </header>
      <div className="nugaom-chat-status"><span>AI วันนี้ <b>{account ? quota?.freeRemaining ?? '—' : '—'}/{quota?.freeLimit ?? 5}</b></span><span><Coins size={14} /> เครดิต <b>{account ? quota?.credits ?? '—' : '—'}</b></span><span>{rights?.planName??'สิทธิ์สมาชิก'} · รีเซ็ต {resetTime}</span>{quota?.allowExtraCredits&&<span>เกินโควตา 1 เครดิต/คำถาม</span>}</div>
      <div className="nugaom-chat-messages" aria-live="polite" ref={messagesRef}>
        <div className="nugaom-chat-welcome">
          <Sparkles size={17} />
          <strong>สวัสดี! ถามเรื่องหุ้นและตลาดโลกกับน้องนักออม AI ได้เลย</strong>
          <p>{aiMode === 'bigdata' ? 'ค้นข้อมูลหุ้น ข่าว งบ และ ETF จาก Bigdata พร้อมแหล่งอ้างอิง' : 'ตอบด้วยราคาสด เป้านักวิเคราะห์ งบการเงิน ข่าวล่าสุด Fair Value DR และภาพรวมตลาดโลก (SET · ทองคำ · Fear & Greed)'} พิมพ์ชื่อไทยได้ เช่น ปตท, เดลต้า, เอ็นวิเดีย</p>
          {messages.length === 0 && canAsk && (
            <div className="nugaom-starter-chips">
              {starterPrompts.map(item => (
                <button key={item.label} type="button" className="nugaom-starter-chip" disabled={busy || pending} onClick={() => submitQuestion(item.q)}>
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>
        {messages.map(message => {
          const isStreamingThis = streaming && streaming.id === message.id && streaming.shown < streaming.fullText.length;
          const displayText = isStreamingThis ? streaming.fullText.slice(0, streaming.shown) : message.text;
          return <article key={message.id} className={`nugaom-message ${message.role}`}>{message.role === 'assistant' ? renderFormattedMessage(displayText, isStreamingThis) : <div>{message.text}</div>}{message.role === 'assistant' && !isStreamingThis && <><small>{message.chargeType === 'credit' ? 'ใช้ 1 เครดิต' : 'คำถามฟรี'} · {message.at ? new Date(message.at).toLocaleTimeString('th-TH', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit' }) : ''}</small>{message.sources?.length > 0 && <nav className="nugaom-sources" aria-label="แหล่งอ้างอิง"><strong>แหล่งข้อมูล</strong>{message.sources.map((source, index) => source.url ? <a href={source.url} key={`${source.url}-${index}`} target="_blank" rel="noopener noreferrer">{source.title}{sourceDate(source.publishedAt) && <em>{sourceDate(source.publishedAt)}</em>} <ExternalLink size={12} /></a> : <span key={`${source.title}-${index}`}>{source.title}{sourceDate(source.publishedAt) && <em>{sourceDate(source.publishedAt)}</em>}</span>)}</nav>}</>}</article>;
        })}
        {busy && <div className="nugaom-thinking"><i /><i /><i /><span>กำลังวิเคราะห์และค้นข้อมูลอ้างอิง… ({elapsedSec} วินาที)</span></div>}
        {error && <p className="nugaom-chat-error" role="alert">{error}</p>}
        {pending && <button type="button" className="nugaom-chat-account" disabled={busy} onClick={() => writer.current.retry()}>ยืนยันผลคำถามเดิม</button>}
        {!account && <a className="nugaom-chat-account" href="/account">เข้าสู่ระบบ LINE และแจ้งเลขพอร์ต ↗</a>}
        {account && !rights?.capabilities?.aiQuestions && <a className="nugaom-chat-account" href="/account">ดูสิทธิสมาชิก ↗</a>}
        {account && rights?.capabilities?.aiQuestions && !configured && <p className="nugaom-chat-error" role="status">กำลังรอเชื่อมคีย์ AI (GROK_API_KEY / GROQ_API_KEY หรือเปิด Ollama ในโหมดพัฒนา)</p>}
        {account && quota?.allowExtraCredits && quota?.freeRemaining === 0 && quota?.credits === 0 && <a className="nugaom-chat-account" href="/account">ติดต่อแอดมินเพื่อรับเครดิต ↗</a>}
        {account&&rights?.capabilities?.aiQuestions&&quota?.freeRemaining===0&&!quota?.allowExtraCredits&&<div className="nugaom-quota-full" role="status"><strong>วันนี้ใช้ AI ครบ {quota.freeLimit} ครั้งแล้ว</strong><p>รีเซ็ต {resetTime} (เวลาไทย)</p><a href="/account#membership-plans">ดูแพ็กเกจ / เพิ่มโควตา ↗</a></div>}
      </div>
      <form className="nugaom-compose" onSubmit={ask}><label htmlFor="nugaom-question">คำถามเรื่องหุ้น</label><div><textarea id="nugaom-question" value={input} onChange={event => setInput(event.target.value)} placeholder="เช่น PTT ตอนนี้ราคาเท่าไหร่ แนวรับตรงไหน? หรือ วิเคราะห์ NVDA80" maxLength={700} rows={2} disabled={!canAsk || busy || pending} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><button type="submit" aria-label="ส่งคำถาม" disabled={!canAsk || busy || pending || input.trim().length < 3}><Send size={17} /></button></div><small>คำตอบ AI อ้างอิงราคาเรียลไทม์และข้อมูลตลาดจริง · ไม่ใช่คำสั่งซื้อขาย</small></form>
    </section>}
    <div className={`nugaom-assistant${open?' is-open':''}${docked?' is-folded':''}${mascot.dragging?' is-dragging':''}`} style={containerStyle}>
      {docked ? (
        <div className="nugaom-edge-tab">
          <button
            type="button"
            className="nugaom-edge-unfold"
            onClick={() => applyDocked(false)}
            aria-label="ดึงปุ่มน้องนักออม AI ออกมา"
            title="ดึงปุ่มลอยออกมา"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            className="nugaom-edge-open"
            onClick={() => setOpen(value => !value)}
            onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}
            aria-label={open ? 'ปิดน้องนักออม AI' : 'เปิดน้องนักออม AI'}
            aria-expanded={open}
            title="ถามน้องนักออม AI"
          >
            <span className="nugaom-edge-avatar">
              <Image src="/nugaom-mascot.png" alt="" width={24} height={24} />
            </span>
            <span className="nugaom-edge-label">{open ? 'ปิด' : 'AI'}</span>
          </button>
        </div>
      ) : (
        <div className="nugaom-fab-wrap">
          <button
            className="nugaom-launch"
            type="button"
            {...mascot.pointer}
            onKeyDown={event => { mascot.keyDown(event); if (event.key === 'Escape') setOpen(false); }}
            onClick={event => { if (mascot.canClick(event)) setOpen(value => !value); }}
            title="ถามน้องนักออม AI · ลากเพื่อย้ายตำแหน่ง"
            aria-label={open ? 'ปิดน้องนักออม AI' : 'เปิดน้องนักออม AI'}
            aria-expanded={open}
          >
            <span className="nugaom-launch-avatar">
              <Image src="/nugaom-mascot.png" alt="" width={44} height={44} />
            </span>
            <b aria-hidden="true">{open ? <X size={11} /> : <Sparkles size={11} />}</b>
          </button>
          <button
            type="button"
            className="nugaom-fold-btn"
            onClick={event => { event.stopPropagation(); setOpen(false); applyDocked(true); }}
            aria-label="พับเก็บน้องนักออม AI ชิดขอบขวา"
            title="พับเก็บชิดขอบขวา"
          >
            <ChevronRight size={12} />
          </button>
        </div>
      )}
    </div>
  </>;
}
