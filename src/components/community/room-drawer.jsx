'use client';
import {browserId} from '../../security/browser-id.mjs';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useAdminResource } from '../admin/use-admin-resource.mjs';
import { createCommunityWriter, sendCommunityMutation } from '../../community/writer.mjs';
import { defaultAppearance, spritePath } from '../../community/appearance.mjs';
import TickerMessageBody from './ticker-message.jsx';
import styles from './plaza.module.css';

const TEAMS = { marketing: 'บัญชีและแพ็กเกจ', analyst: 'ข้อมูลและแผนเทรด' };
const STATUS = { pending: 'รับเรื่องแล้ว', review: 'กำลังตรวจ', answered: 'ตอบแล้ว', closed: 'ปิดเรื่อง' };
const ERRORS = {
  DEMO_READ_ONLY: 'บัญชีทดลองสาธิตอ่านแชตได้ กรุณาเข้า LINE เพื่อส่งข้อความ',
  LOGIN_REQUIRED: 'กรุณาเข้าสู่ระบบด้วย LINE เพื่อร่วมพูดคุย',
  MEMBERSHIP_REQUIRED: 'ซุ้มแชทสดเปิดให้สมาชิกทดลองฟรี 7 วัน, PRO VIP และผู้เปิดพอร์ต 3 โบรก',
  ROOM_LOCKED: 'ซุ้มนี้พักการส่งข้อความชั่วคราว',
  THREAD_CLOSED: 'หัวข้อนี้ปิดแล้ว เปิดหัวข้อใหม่ได้ทันที',
  RATE_LIMITED: 'ส่งข้อความถี่เกินไป กรุณารอสักครู่',
  INVALID_COMMUNITY_INPUT: 'กรุณาตรวจสอบข้อความอีกครั้ง',
};

const fmtTime = value => new Date(value).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' });

export default function RoomDrawer({ stall, viewer, mode = 'room', onClose, onActivity }) {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [body, setBody] = useState('');
  const [reportId, setReportId] = useState(null);
  const [reason, setReason] = useState('');
  const [notice, setNotice] = useState('');
  const [writeState, setWriteState] = useState({ busy: false, error: '' });

  // Support thread mode states
  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [newTeam, setNewTeam] = useState('analyst');
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');

  const writer = useRef(null);
  const acked = useRef(0);
  const canSend = mode === 'support' ? viewer.canContactCoach : viewer.canPost;

  const overview = useAdminResource(
    `/api/community?team=0&page=1&revision=${revision}`,
    Boolean(mode === 'support' && viewer.authenticated)
  );

  const channelUrl =
    mode === 'room' && viewer.canInteract && stall?.id
      ? `/api/community?view=channel&kind=room&id=${encodeURIComponent(stall.id)}&page=${page}&revision=${revision}`
      : mode === 'support' && viewer.authenticated && selectedThreadId
        ? `/api/community?view=channel&kind=thread&id=${encodeURIComponent(selectedThreadId)}&page=${page}&revision=${revision}`
        : null;

  const channel = useAdminResource(channelUrl, Boolean(channelUrl));

  if (!writer.current) {
    writer.current = createCommunityWriter({
      onChange: state => setWriteState(state),
      onConfirmed: () => {
        setRevision(n => n + 1);
        setNotice('บันทึกข้อความแล้ว ✓');
        onActivity?.();
      },
    });
  }

  useEffect(() => {
    setPage(1);
    acked.current = 0;
  }, [stall?.id, selectedThreadId, mode]);

  useEffect(() => {
    const data = channel.data;
    if (!data || !channelUrl || document.hidden) return;
    const lastSeq = Math.max(0, ...(data.messages || []).map(m => m.seq));
    if (lastSeq <= acked.current) return;
    acked.current = lastSeq;
    const kind = mode === 'room' ? 'room' : 'thread';
    const channelId = mode === 'room' ? stall?.id : selectedThreadId;
    if (!channelId) return;
    sendCommunityMutation({
      action: 'read',
      kind,
      channelId,
      lastSeq,
      operationId: browserId(),
    }).then(() => onActivity?.());
  }, [channel.data, channelUrl, mode, stall?.id, selectedThreadId, onActivity]);

  const pending = writeState.busy || writeState.uncertain;
  const data = channel.data;
  const messages = data?.messages || [];
  const totalPages = Math.ceil((data?.total || 0) / 7) || 1;
  const isLocked =
    mode === 'room'
      ? Boolean(data?.channel?.locked && !viewer.isAdmin)
      : data?.channel?.status === 'closed';

  return (
    <section className={styles.sectionCard} aria-label={mode === 'room' ? stall?.label : 'คุยส่วนตัวกับทีมงาน'}>
      <div className={styles.sectionHeader}>
        <div>
          <button type="button" className={styles.btnGhost} onClick={onClose} style={{ marginBottom: 8 }}>
            ← กลับลานนักเทรด
          </button>
          <h3>
            {mode === 'room'
              ? `🏮 ${stall?.label || stall?.name} — ห้องแชทสดประจำซุ้ม`
              : '🎧 คุยส่วนตัวกับ GM หนุ่ย & ทีมงาน'}
          </h3>
          <p className={styles.sectionSub}>
            {mode === 'room'
              ? `${stall?.description || ''} · แลกเปลี่ยนมุมมองอย่างสุภาพ ไม่แชร์เลขพอร์ตเต็มหรือคีย์ API`
              : 'มีเพียงคุณและทีมงานที่รับเรื่องเท่านั้นที่เห็นข้อความนี้'}
          </p>
        </div>
        {mode === 'room' && stall?.href && (
          <Link href={stall.href} className={styles.btnPrimary}>
            เปิดโต๊ะกราฟ {stall.short} ↗
          </Link>
        )}
      </div>

      {notice && (
        <div className={styles.noticeBanner}>
          <span>{notice}</span>
          <button type="button" className={styles.btnGhost} onClick={() => setNotice('')}>ปิด</button>
        </div>
      )}
      {writeState.error && (
        <div className={styles.errorBanner}>{ERRORS[writeState.error] || 'ยังยืนยันผลไม่ได้ กรุณาลองอีกครั้ง'}
          {writeState.uncertain && <button type="button" className={styles.btnGhost} disabled={writeState.busy}
            onClick={() => writer.current.retry()}>ตรวจและส่งข้อความเดิมอีกครั้ง</button>}
        </div>
      )}

      {(channel.error || overview.error) && <div role="alert" className={styles.errorBanner}>
        โหลดบทสนทนาไม่สำเร็จ <button type="button" className={styles.btnGhost}
          onClick={() => { if (overview.error) overview.reload(); if (channel.error) channel.reload(); }}>ลองโหลดอีกครั้ง</button>
      </div>}
      {/* Guest or Locked Member Conversion Gate */}
      {!viewer.authenticated ? (
        <div style={{ padding: 20, borderRadius: 16, background: 'rgba(6, 199, 85, 0.08)', border: '1px solid rgba(6, 199, 85, 0.35)', display: 'grid', gap: 12 }}>
          <strong style={{ fontSize: 16, color: '#d1fae5' }}>
            💚 เข้าสู่ระบบ LINE 1 คลิก เพื่อเข้าซุ้มแชทสดนี้ + รับสิทธิ์ทดลองเต็มรูปแบบ 7 วันฟรี!
          </strong>
          <p style={{ margin: 0, fontSize: 13.5, color: '#cbd5e1', lineHeight: 1.6 }}>
            สมาชิกทดลองฟรี 7 วันเข้าคุยได้ครบทั้ง 6 ซุ้มตลาด สแกนหุ้นได้ 5 ตลาด และถาม AI ได้วันละ 10 ครั้ง โดยไม่ต้องใส่บัตรเครดิต
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a href="/api/auth/line/start?returnTo=%2Fcommunity" className={styles.btnLine}>
              เข้าสู่ระบบด้วย LINE (ฟรี 7 วัน) →
            </a>
            <Link href="/open-account" className={styles.btnVip}>
              🎁 เปิดพอร์ตฟรี 3 โบรก รับ VIP ตลอดชีพ
            </Link>
          </div>
        </div>
      ) : mode === 'room' && !viewer.canInteract ? (
        <div style={{ padding: 20, borderRadius: 16, background: 'rgba(251, 191, 36, 0.09)', border: '1px solid rgba(251, 191, 36, 0.38)', display: 'grid', gap: 12 }}>
          <strong style={{ fontSize: 15.5, color: '#fde68a' }}>
            👑 ซุ้มแชทสดเปิดสำหรับ PRO VIP / ผู้เปิดพอร์ต 3 โบรกพันธมิตร
          </strong>
          <p style={{ margin: 0, fontSize: 13.5, color: '#cbd5e1' }}>
            เปิดพอร์ตกับ บล.พาย (003), ทรีนีตี้ (022) หรือ เอเอสแอล (050) เพื่อปลดล็อกห้องแชทสด + ชุดแม่ทัพทองคำ + ห้อง Telegram VIP ฟรี!
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Link href="/open-account" className={styles.btnPrimary}>เปิดพอร์ตฟรีรับ VIP →</Link>
            <Link href="/account#membership-plans" className={styles.btnGhost}>ดูแพ็กเกจ PRO VIP</Link>
          </div>
        </div>
      ) : (
        <>
          {/* Support thread selector + create form */}
          {mode === 'support' && (
            <div className={styles.formRow2} style={{ alignItems: 'start' }}>
              <div style={{ display: 'grid', gap: 8 }}>
                <strong style={{ fontSize: 14, color: '#fef3c7' }}>หัวข้อของคุณ</strong>
                {(overview.data?.threads || []).map(t => (
                  <button
                    key={t.id}
                    type="button"
                    className={`${styles.stallCard} ${selectedThreadId === t.id ? styles.stallCardActive : ''}`}
                    onClick={() => setSelectedThreadId(t.id)}
                  >
                    <div className={styles.stallCardTop}>
                      <strong>{t.subject}</strong>
                      {t.unread > 0 && <span className={styles.optionBadge}>ใหม่ {t.unread}</span>}
                    </div>
                    <span className={styles.stallCardDesc}>
                      {TEAMS[t.team]} · {STATUS[t.status]}
                    </span>
                  </button>
                ))}
                {!overview.loading && !(overview.data?.threads?.length) && (
                  <p className={styles.sectionSub}>ยังไม่มีหัวข้อ — เปิดหัวข้อใหม่ทางด้านขวาได้เลยครับ</p>
                )}
              </div>

              <form
                className={styles.formGrid}
                style={{ padding: 14, borderRadius: 14, background: 'rgba(7, 12, 20, 0.55)', border: '1px solid rgba(148,163,184,0.16)' }}
                onSubmit={e => {
                  e.preventDefault();
                  writer.current.write(
                    { action: 'create-thread', team: newTeam, subject: newSubject, body: newBody },
                    payload => {
                      setNewSubject('');
                      setNewBody('');
                      setSelectedThreadId(payload.threadId);
                    }
                  );
                }}
              >
                <strong style={{ fontSize: 14, color: '#fef3c7' }}>เปิดหัวข้อใหม่ถึงทีมงาน / โค้ช</strong>
                {!canSend && <p className={styles.sectionSub}>{ERRORS.DEMO_READ_ONLY}</p>}
                <label className={styles.field}>
                  เรื่องที่ต้องการคุย
                  <select value={newTeam} onChange={e => setNewTeam(e.target.value)}>
                    {Object.entries(TEAMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
                <label className={styles.field}>
                  หัวข้อ
                  <input required maxLength={100} value={newSubject} onChange={e => setNewSubject(e.target.value)} placeholder="เช่น สอบถามการเปิดพอร์ต VIP / แผนกราฟ" />
                </label>
                <label className={styles.field}>
                  รายละเอียด
                  <textarea required maxLength={2000} value={newBody} onChange={e => setNewBody(e.target.value)} placeholder="พิมพ์คำถามของคุณที่นี่..." />
                </label>
                <button type="submit" className={styles.btnPrimary} disabled={!canSend || pending || !newSubject.trim() || !newBody.trim()}>
                  ส่งเรื่องถึงทีมงาน
                </button>
              </form>
            </div>
          )}

          {/* Active Channel Messages */}
          {channelUrl && (
            <div style={{ display: 'grid', gap: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <span className={styles.sectionSub}>
                  {channel.loading && !data ? 'กำลังโหลดข้อความ…' : `ข้อความทั้งหมด ${data?.total ?? 0} รายการ`}
                </span>
                <button type="button" className={styles.btnGhost} onClick={channel.reload}>
                  ↻ รีเฟรช
                </button>
              </div>

              <div className={styles.chatMessages}>
                {messages.map(m => (
                  <article key={m.id} className={`${styles.chatItem} ${m.own ? styles.chatItemOwn : ''}`}>
                    <div className={`${styles.miniAvatar} ${m.authorCostume === 'commander' || m.fromTeam ? styles.miniAvatarVip : ''}`}>
                      <img
                        src={m.fromTeam ? '/community/costumes/npc-gm-nui.webp' : (m.authorSprite || spritePath(defaultAppearance))}
                        alt=""
                      />
                    </div>
                    <div className={styles.chatBody}>
                      <div className={styles.chatMeta}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <strong style={{ color: m.fromTeam ? '#fde68a' : '#f8fafc' }}>{m.author}</strong>
                          <span className={styles.lvTag}>Lv.{m.authorLevel || 1}</span>
                          {m.fromTeam && <span className={styles.optionBadge}>GM / ทีมงาน</span>}
                        </div>
                        <time style={{ color: '#94a3b8', fontSize: 11 }}>{fmtTime(m.createdAt)}</time>
                      </div>
                      <div style={{ fontSize: 14, lineHeight: 1.65, color: '#e2e8f0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                        {m.hidden ? 'ข้อความนี้ถูกซ่อนโดยผู้ดูแล' : <TickerMessageBody text={m.body} />}
                      </div>
                      {!m.hidden && (
                        <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                          <button
                            type="button"
                            className={`${styles.reactBtn} ${m.liked ? styles.reactBtnActive : ''}`}
                            disabled={writeState.busy}
                            onClick={() => writer.current.write({ action: 'react-message', messageId: m.id })}
                          >
                            ❤️ {m.likes || 0}
                          </button>
                          {!m.own && !m.fromTeam && (
                            <button
                              type="button"
                              className={styles.reactBtn}
                              onClick={() => { setReportId(m.id); setReason(''); }}
                            >
                              รายงาน
                            </button>
                          )}
                          {viewer.isAdmin && (
                            <button
                              type="button"
                              className={styles.reactBtn}
                              onClick={() => writer.current.write({ action: 'moderate', messageId: m.id, hidden: !m.hidden })}
                            >
                              {m.hidden ? 'แสดงกลับ' : 'ซ่อน'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
                {!channel.loading && !messages.length && (
                  <p className={styles.sectionSub} style={{ textAlign: 'center', padding: '18px 0' }}>
                    ยังไม่มีข้อความในซุ้มนี้ — เริ่มเปิดบทสนทนาแรกได้เลยครับ!
                  </p>
                )}
              </div>

              {totalPages > 1 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <button type="button" className={styles.btnGhost} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                    ← ก่อนหน้า
                  </button>
                  <span className={styles.sectionSub}>หน้า {page} / {totalPages}</span>
                  <button type="button" className={styles.btnGhost} disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                    ถัดไป →
                  </button>
                </div>
              )}

              {reportId && (
                <form
                  className={styles.formGrid}
                  style={{ padding: 12, borderRadius: 12, background: 'rgba(159, 18, 57, 0.16)', border: '1px solid rgba(251, 113, 133, 0.35)' }}
                  onSubmit={e => {
                    e.preventDefault();
                    writer.current.write({ action: 'report', messageId: reportId, reason }, () => {
                      setReportId(null);
                      setReason('');
                    });
                  }}
                >
                  <label className={styles.field}>
                    เหตุผลการรายงาน
                    <input required maxLength={300} value={reason} onChange={e => setReason(e.target.value)} placeholder="ระบุเหตุผลสั้นๆ" />
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="submit" className={styles.btnPrimary} disabled={writeState.busy}>ส่งรายงาน</button>
                    <button type="button" className={styles.btnGhost} onClick={() => setReportId(null)}>ยกเลิก</button>
                  </div>
                </form>
              )}

              <form
                className={styles.formGrid}
                onSubmit={e => {
                  e.preventDefault();
                  if (!body.trim() || isLocked) return;
                  writer.current.write(
                    {
                      action: 'send',
                      kind: mode === 'room' ? 'room' : 'thread',
                      channelId: mode === 'room' ? stall.id : selectedThreadId,
                      body,
                    },
                    () => setBody('')
                  );
                }}
              >
                <label className={styles.field}>
                  {isLocked ? 'ช่องทางนี้ปิดรับข้อความชั่วคราว' : mode === 'support' ? 'ตอบกลับโค้ชเป็นการส่วนตัว' : 'ส่งข้อความในซุ้ม'}
                  <textarea
                    rows={2}
                    maxLength={2000}
                    disabled={pending || isLocked || !canSend}
                    value={body}
                    onChange={e => setBody(e.target.value)}
                    placeholder={canSend ? 'พิมพ์มุมมองหุ้น คำถาม หรือทักทายเพื่อนในลาน...' : 'โหมด Demo อ่านได้อย่างเดียว'}
                  />
                </label>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <small className={styles.sectionSub}>ความเห็นในห้องไม่ใช่คำแนะนำการลงทุน · เลขยาวจะถูกปิดบางส่วนอัตโนมัติ</small>
                  <button
                    type="submit"
                    className={styles.btnPrimary}
                    disabled={pending || isLocked || !canSend || !body.trim()}
                  >
                    {writeState.busy ? 'กำลังส่ง…' : 'ส่งข้อความ →'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </>
      )}
    </section>
  );
}
