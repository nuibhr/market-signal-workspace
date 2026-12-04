'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useAdminResource } from '../admin/use-admin-resource.mjs';
import { createCommunityWriter, sendCommunityMutation } from '../../community/writer.mjs';
import styles from './plaza.module.css';

const TEAMS = { marketing: 'บัญชีและแพ็กเกจ', analyst: 'ข้อมูลและแผน' };
const STATUS = { pending: 'รับเรื่องแล้ว', review: 'กำลังตรวจ', answered: 'ตอบแล้ว', closed: 'ปิดเรื่อง' };
const fmtTime = v => new Date(v).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' });

export default function TeamDesk() {
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [revision, setRevision] = useState(0);
  const [reply, setReply] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [memberId, setMemberId] = useState('');
  const [role, setRole] = useState('marketing');
  const writer = useRef(null);

  const overview = useAdminResource(`/api/community?team=1&page=${page}&revision=${revision}`);
  const channel = useAdminResource(
    selectedId ? `/api/community?view=channel&kind=thread&id=${encodeURIComponent(selectedId)}&page=1&revision=${revision}` : null,
    Boolean(selectedId)
  );
  const adminRes = useAdminResource(
    `/api/community?view=admin&page=1&revision=${revision}`,
    Boolean(overview.data?.access?.admin)
  );

  if (!writer.current) {
    writer.current = createCommunityWriter({
      onChange: st => { setBusy(st.busy || st.uncertain); setError(st.error || ''); },
      onConfirmed: () => { setRevision(n => n + 1); setNotice('บันทึกรายการแล้ว ✓'); },
    });
  }

  useEffect(() => {
    const data = channel.data;
    if (!data || !selectedId) return;
    const lastSeq = Math.max(0, ...(data.messages || []).map(m => m.seq));
    if (lastSeq > 0) {
      sendCommunityMutation({ action: 'read', kind: 'thread', channelId: selectedId, lastSeq, operationId: crypto.randomUUID() });
    }
  }, [channel.data, selectedId]);

  const data = overview.data;

  return (
    <div className={styles.page}>
      <header className={styles.topbar}>
        <Link className={styles.brand} href="/">
          <Image src="/nugaom-mascot.png" width={38} height={38} alt="Nugaom" />
          <span>
            <strong>Nugaom AI Pick</strong>
            <small>กล่องงานทีมและผู้ดูแลลาน</small>
          </span>
        </Link>
        <div className={styles.topActions}>
          <Link href="/community" className={styles.btnPrimary}>🏮 ไปลานนักเทรด</Link>
          <Link href="/admin" className={styles.btnGhost}>ศูนย์ควบคุมแอดมิน →</Link>
        </div>
      </header>

      <main className={styles.container}>
        {notice && <div className={styles.noticeBanner}><span>{notice}</span><button type="button" className={styles.btnGhost} onClick={() => setNotice('')}>ปิด</button></div>}
        {error && <div className={styles.errorBanner}>ทำรายการไม่สำเร็จ ({error})</div>}

        <div className={styles.formRow2} style={{ alignItems: 'start' }}>
          <section className={styles.sectionCard}>
            <div className={styles.sectionHeader}>
              <div>
                <h3>📥 กล่องงานที่รับผิดชอบ</h3>
                <p className={styles.sectionSub}>เลือกหัวข้อเพื่อตอบกลับ เปลี่ยนสถานะ หรือส่งต่อทีม</p>
              </div>
              <button type="button" className={styles.btnGhost} onClick={overview.reload}>↻</button>
            </div>
            {(data?.threads || []).map(t => (
              <button
                key={t.id}
                type="button"
                className={`${styles.stallCard} ${selectedId === t.id ? styles.stallCardActive : ''}`}
                onClick={() => setSelectedId(t.id)}
              >
                <div className={styles.stallCardTop}>
                  <strong>{t.subject}</strong>
                  {t.unread > 0 && <span className={styles.optionBadge}>ใหม่ {t.unread}</span>}
                </div>
                <span className={styles.stallCardDesc}>{t.memberName} · {TEAMS[t.team]} · {STATUS[t.status]}</span>
              </button>
            ))}
            {!overview.loading && !(data?.threads?.length) && <p className={styles.sectionSub}>ยังไม่มีหัวข้อในกล่องงาน</p>}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <button type="button" className={styles.btnGhost} disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← ก่อนหน้า</button>
              <span className={styles.sectionSub}>หน้า {page}</span>
              <button type="button" className={styles.btnGhost} disabled={(data?.threads?.length || 0) < 7} onClick={() => setPage(p => p + 1)}>ถัดไป →</button>
            </div>
          </section>

          <section className={styles.sectionCard}>
            {selectedId && channel.data ? (
              <>
                <div className={styles.sectionHeader}>
                  <div>
                    <h3>{channel.data.channel.subject}</h3>
                    <p className={styles.sectionSub}>{TEAMS[channel.data.channel.team]} · {STATUS[channel.data.channel.status]}</p>
                  </div>
                </div>
                {channel.data.canManage && (
                  <div className={styles.formRow2}>
                    <label className={styles.field}>
                      สถานะ
                      <select
                        disabled={busy}
                        value={channel.data.channel.status}
                        onChange={e => writer.current.write({ action: 'thread-state', threadId: selectedId, version: channel.data.channel.version, status: e.target.value })}
                      >
                        {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </label>
                    <label className={styles.field}>
                      ส่งต่อทีม
                      <select
                        disabled={busy}
                        value={channel.data.channel.team}
                        onChange={e => writer.current.write({ action: 'transfer', threadId: selectedId, version: channel.data.channel.version, team: e.target.value })}
                      >
                        {Object.entries(TEAMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </label>
                  </div>
                )}
                <div className={styles.chatMessages}>
                  {(channel.data.messages || []).map(m => (
                    <article key={m.id} className={`${styles.chatItem} ${m.fromTeam ? styles.chatItemOwn : ''}`}>
                      <div className={styles.chatBody}>
                        <div className={styles.chatMeta}>
                          <strong>{m.author} {m.fromTeam ? '· ทีมงาน' : ''}</strong>
                          <time style={{ color: '#94a3b8' }}>{fmtTime(m.createdAt)}</time>
                        </div>
                        <p>{m.body}</p>
                      </div>
                    </article>
                  ))}
                </div>
                <form
                  className={styles.formGrid}
                  onSubmit={e => {
                    e.preventDefault();
                    if (!reply.trim()) return;
                    writer.current.write({ action: 'send', kind: 'thread', channelId: selectedId, body: reply }, () => setReply(''));
                  }}
                >
                  <label className={styles.field}>
                    ตอบกลับสมาชิก
                    <textarea rows={2} value={reply} onChange={e => setReply(e.target.value)} disabled={busy || channel.data.channel.status === 'closed'} />
                  </label>
                  <button type="submit" className={styles.btnPrimary} disabled={busy || !reply.trim()}>ส่งคำตอบ</button>
                </form>
              </>
            ) : (
              <p className={styles.sectionSub}>เลือกหัวข้อทางซ้ายเพื่อดูรายละเอียดและตอบกลับสมาชิก</p>
            )}
          </section>
        </div>

        {data?.access?.admin && adminRes.data && (
          <section className={styles.sectionCard}>
            <h3>🛡️ ดูแลความเรียบร้อย &amp; สิทธิ์ทีมงาน</h3>
            <div className={styles.formRow2}>
              <div style={{ display: 'grid', gap: 10 }}>
                <strong>รายงานข้อความ ({adminRes.data.reports.length})</strong>
                {adminRes.data.reports.map(r => (
                  <div key={r.id} style={{ padding: 12, borderRadius: 12, background: 'rgba(15,23,42,0.8)', border: '1px solid rgba(148,163,184,0.2)', display: 'grid', gap: 6 }}>
                    <small style={{ color: '#94a3b8' }}>ผู้แจ้ง: {r.reporter} · เหตุผล: {r.reason}</small>
                    <p style={{ margin: 0, fontSize: 13 }}>{r.body}</p>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className={styles.btnGhost} onClick={() => writer.current.write({ action: 'moderate', messageId: r.messageId, hidden: !r.hidden })}>
                        {r.hidden ? 'แสดงกลับ' : 'ซ่อนข้อความ'}
                      </button>
                      <button type="button" className={styles.btnPrimary} onClick={() => writer.current.write({ action: 'resolve-report', reportId: r.id })}>
                        ปิดรายงาน
                      </button>
                    </div>
                  </div>
                ))}
                {!adminRes.data.reports.length && <p className={styles.sectionSub}>ไม่มีรายงานค้างตรวจ</p>}
              </div>

              <div style={{ display: 'grid', gap: 10 }}>
                <strong>ทีมงานชุมชน ({adminRes.data.staff.length})</strong>
                {adminRes.data.staff.map(s => (
                  <div key={`${s.memberId}:${s.role}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 10, background: 'rgba(15,23,42,0.8)' }}>
                    <span>{s.name} · {TEAMS[s.role]}</span>
                    <button type="button" className={styles.btnGhost} onClick={() => writer.current.write({ action: 'role', memberId: s.memberId, role: s.role, enabled: false })}>
                      ถอนสิทธิ์
                    </button>
                  </div>
                ))}
                <form
                  className={styles.formGrid}
                  onSubmit={e => {
                    e.preventDefault();
                    writer.current.write({ action: 'role', memberId: memberId.trim(), role, enabled: true }, () => setMemberId(''));
                  }}
                >
                  <label className={styles.field}>รหัสสมาชิก<input value={memberId} onChange={e => setMemberId(e.target.value)} required /></label>
                  <label className={styles.field}>
                    ทีม
                    <select value={role} onChange={e => setRole(e.target.value)}>
                      {Object.entries(TEAMS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </label>
                  <button type="submit" className={styles.btnPrimary} disabled={busy || !memberId.trim()}>เพิ่มสิทธิ์ทีม</button>
                </form>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
