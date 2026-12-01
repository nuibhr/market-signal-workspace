'use client';

import { useState } from 'react';
import { ArrowRight, CreditCard, ExternalLink, Receipt, RefreshCw, Search, Users } from 'lucide-react';
import { useAdminResource } from './use-admin-resource.mjs';
import MemberAvatar from '../account/member-avatar.jsx';
import { Pager, ResourceNotice, Status, date, thb } from './admin-operations-ui.jsx';

const PLAN_LABELS = { pro: 'PRO VIP', starter: 'BASIC' };
const INTERVAL_LABELS = { month: 'รายเดือน', year: 'รายปี' };
const SUB_STATUS_LABELS = {
  active: 'Active (ต่ออายุอัตโนมัติ)',
  past_due: 'ค้างชำระ (Past Due)',
  canceled: 'ยกเลิกแล้ว',
};

function formatExactThb(value) {
  const n = Number(value) || 0;
  return `฿${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

export default function AdminPayments({ onSelectMember }) {
  const [view, setView] = useState('customers'); // 'customers' | 'invoices'
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [plan, setPlan] = useState('all');
  const [interval, setInterval] = useState('all');
  const [page, setPage] = useState(1);

  const params = new URLSearchParams({
    view,
    q: search,
    plan,
    interval,
    page: String(page),
    limit: '15',
  });
  const resource = useAdminResource(`/api/admin/payments?${params.toString()}`);
  const data = resource.data;
  const summary = data?.summary;

  return (
    <div style={{ display: 'grid', gap: '18px' }}>
      <section className="account-card">
        <div className="admin-section-title">
          <div>
            <h2>
              <CreditCard size={18} style={{ verticalAlign: '-3px', marginRight: '6px' }} />
              ยอดรับชำระผ่าน Stripe &amp; ยอดจ่ายลูกค้าแต่ละราย
            </h2>
            <p>
              บันทึกจาก Stripe Webhook ตามลำดับบิลจริง แยกตามรายลูกค้าและราย Invoice พร้อมเชื่อมค่าคอม Affiliate 30%
              {summary?.mode ? ` · โหมด ${summary.mode.toUpperCase()}` : ''}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <a
              href={`/api/admin/payments?format=csv&q=${encodeURIComponent(search)}&plan=${encodeURIComponent(plan)}&interval=${encodeURIComponent(interval)}`}
              className="account-secondary"
              style={{ textDecoration: 'none' }}
            >
              📥 Export ยอดขาย CSV
            </a>
            <button type="button" className="account-secondary" onClick={resource.reload} disabled={resource.loading}>
              <RefreshCw size={15} /> {resource.loading ? 'กำลังโหลด' : 'รีเฟรช'}
            </button>
          </div>
        </div>

        <ResourceNotice resource={resource} />

        {summary && (
          <div className="admin-stat-grid" style={{ marginTop: '12px' }}>
            <article>
              <span>ยอดเข้า Stripe เดือนนี้ ({summary.currentMonth})</span>
              <strong style={{ color: '#38bdf8' }}>{formatExactThb(summary.monthRevenueThb)}</strong>
              <small>{summary.monthCount} บิลที่ชำระสำเร็จในเดือนนี้</small>
            </article>
            <article>
              <span>ยอดรับ Stripe สะสมทั้งหมด</span>
              <strong style={{ color: '#34d399' }}>{formatExactThb(summary.totalRevenueThb)}</strong>
              <small>{summary.totalCount} บิล · {summary.uniqueCustomers} ลูกค้า (เฉลี่ย {formatExactThb(summary.avgPaidPerCustomerThb)}/คน)</small>
            </article>
            <article>
              <span>Subscription Active</span>
              <strong style={{ color: '#c084fc' }}>{summary.activeSubscriptions} ราย</strong>
              <small>PRO {summary.proActiveCount} · BASIC {summary.starterActiveCount}{summary.cancellingCount > 0 ? ` · รอยกเลิก ${summary.cancellingCount}` : ''}</small>
            </article>
            <article>
              <span>ค่าคอม Affiliate 30% (จาก Stripe)</span>
              <strong style={{ color: '#fbbf24' }}>{formatExactThb(summary.stripeCommissionTotalThb)}</strong>
              <small>รอโอนจ่ายพาร์ทเนอร์ {formatExactThb(summary.stripeCommissionPendingThb)}</small>
            </article>
          </div>
        )}

        {/* Sub-view Switcher & Filters */}
        <div className="admin-toolbar" style={{ marginTop: '18px', gap: '10px', flexWrap: 'wrap' }}>
          <div className="admin-subview-tabs" role="tablist" aria-label="มุมมองยอดชำระ Stripe">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'customers'}
              className={view === 'customers' ? 'selected' : ''}
              onClick={() => { setView('customers'); setPage(1); }}
            >
              <Users size={15} /> ยอดจ่ายสะสมรายลูกค้า
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'invoices'}
              className={view === 'invoices' ? 'selected' : ''}
              onClick={() => { setView('invoices'); setPage(1); }}
            >
              <Receipt size={15} /> ประวัติบิล Stripe ทุกรายการ
            </button>
          </div>

          <form
            className="admin-search"
            onSubmit={event => {
              event.preventDefault();
              setSearch(query.trim());
              setPage(1);
            }}
          >
            <Search size={16} />
            <input
              aria-label="ค้นหาลูกค้าหรือเลขบิล Stripe"
              value={query}
              maxLength={80}
              onChange={e => setQuery(e.target.value)}
              placeholder="ชื่อลูกค้า, Invoice ID, รหัส ?ref="
            />
            <button className="account-secondary">ค้นหา</button>
          </form>

          <label>
            แพ็กเกจ
            <select value={plan} onChange={e => { setPlan(e.target.value); setPage(1); }}>
              <option value="all">ทั้งหมด</option>
              <option value="pro">PRO VIP (399 / 3,990)</option>
              <option value="starter">BASIC (159 / 1,590)</option>
            </select>
          </label>

          <label>
            รอบบิล
            <select value={interval} onChange={e => { setInterval(e.target.value); setPage(1); }}>
              <option value="all">ทั้งหมด</option>
              <option value="month">รายเดือน</option>
              <option value="year">รายปี</option>
            </select>
          </label>
        </div>

        {/* View 1: Customer Totals Rollup */}
        {data && view === 'customers' && (
          <>
            <div className="admin-member-list">
              {data.customers.map((cust, index) => (
                <article key={cust.memberId}>
                  <div className="admin-member-identity">
                    <span className="admin-avatar">
                      <MemberAvatar account={{ pictureUrl: cust.pictureUrl, displayName: cust.displayName }} size={42} />
                    </span>
                    <div>
                      <strong>
                        #{(data.page - 1) * data.pageSize + index + 1} · {cust.displayName}
                      </strong>
                      <small>
                        {PLAN_LABELS[cust.planId] || cust.planId || '—'} ({INTERVAL_LABELS[cust.interval] || cust.interval})
                        {cust.referredByCode ? ` · แนะนำโดย ${cust.referredByCode}` : ''}
                      </small>
                    </div>
                  </div>

                  <div className="admin-member-meta">
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <Status value={cust.stripeStatus === 'active' || cust.stripeStatus === 'past_due' ? 'active' : 'expired'}>
                        {cust.cancelAtPeriodEnd ? 'ยกเลิกเมื่อสิ้นรอบ' : (SUB_STATUS_LABELS[cust.stripeStatus] || cust.stripeStatus || 'ไม่มีข้อมูล Sub')}
                      </Status>
                      {cust.paidUntil && <small>ใช้ได้ถึง {date(cust.paidUntil)}</small>}
                    </div>
                    <strong style={{ color: '#34d399', fontSize: '15px' }}>
                      ยอดจ่ายรวม {formatExactThb(cust.totalPaidThb)} <small style={{ color: '#94a3b8', fontWeight: 500 }}>({cust.paymentCount} บิล)</small>
                    </strong>
                    <small>
                      ชำระล่าสุด {date(cust.lastPaidAt)}
                      {cust.commissionGeneratedThb > 0 ? ` · สร้างค่าคอม Affiliate ${formatExactThb(cust.commissionGeneratedThb)}` : ''}
                    </small>
                  </div>

                  <div className="admin-row-actions">
                    <button type="button" className="account-secondary" onClick={() => onSelectMember?.(cust.memberId)}>
                      ดูบิล &amp; รายละเอียด <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
            {!data.customers.length && (
              <p className="account-empty">ยังไม่มีรายการรับชำระผ่าน Stripe ในตัวกรองนี้ (ระบบจะบันทึกอัตโนมัติทันทีเมื่อ Webhook `invoice.paid` เข้ามา)</p>
            )}
            <Pager data={data} onPage={setPage} loading={resource.loading} />
          </>
        )}

        {/* View 2: Invoice Ledger */}
        {data && view === 'invoices' && (
          <>
            <div className="admin-member-list">
              {data.payments.map(inv => (
                <article key={inv.invoiceId}>
                  <div className="admin-member-identity">
                    <span className="admin-avatar">
                      <MemberAvatar account={{ pictureUrl: inv.pictureUrl, displayName: inv.displayName }} size={42} />
                    </span>
                    <div>
                      <strong>{inv.displayName}</strong>
                      <small>
                        {PLAN_LABELS[inv.planId] || inv.planId || '—'} · {INTERVAL_LABELS[inv.interval] || inv.interval}
                        {inv.invoiceNumber ? ` · เลขที่ ${inv.invoiceNumber}` : ''}
                      </small>
                      <small style={{ color: '#64748b' }}>
                        <code>{inv.invoiceId}</code> · ชำระเมื่อ {date(inv.paidAt)}
                      </small>
                    </div>
                  </div>

                  <div className="admin-member-meta">
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <Status value={inv.status === 'paid' ? 'active' : 'expired'}>
                        {inv.status === 'paid' ? (inv.invoiceNumber?.startsWith('PP-') || inv.subscriptionId?.startsWith('pp_') ? '📱 PromptPay QR' : '💳 บัตร Auto-Renew') : inv.status}
                      </Status>
                      <strong style={{ color: '#38bdf8', fontSize: '15px' }}>{formatExactThb(inv.amountThb)}</strong>
                    </div>
                    {inv.periodStart && inv.periodEnd && (
                      <small>รอบสิทธิ์ {date(inv.periodStart)} – {date(inv.periodEnd)}</small>
                    )}
                    {inv.referralCode && (
                      <small>
                        Affiliate: <b>{inv.referralCode}</b> ({inv.affiliatePartnerName || 'Partner'})
                        {inv.affiliateCommissionThb !== null ? ` · ค่าคอม +${formatExactThb(inv.affiliateCommissionThb)} (${inv.affiliateStatus === 'paid' ? 'โอนแล้ว' : inv.affiliateStatus === 'cancelled' ? 'ยกเลิก' : 'รอโอน'})` : ''}
                      </small>
                    )}
                  </div>

                  <div className="admin-row-actions">
                    {inv.hostedInvoiceUrl && (
                      <a href={inv.hostedInvoiceUrl} target="_blank" rel="noopener noreferrer" className="account-secondary">
                        ใบเสร็จ Stripe <ExternalLink size={14} />
                      </a>
                    )}
                    <button type="button" className="account-secondary" onClick={() => onSelectMember?.(inv.memberId)}>
                      ดูลูกค้ารายนี้ <ArrowRight size={15} />
                    </button>
                  </div>
                </article>
              ))}
            </div>
            {!data.payments.length && (
              <p className="account-empty">ยังไม่มีบิล Stripe ในตัวกรองนี้</p>
            )}
            <Pager data={data} onPage={setPage} loading={resource.loading} />
          </>
        )}
      </section>
    </div>
  );
}
