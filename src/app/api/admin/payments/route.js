import { currentMember, privateHeaders } from '../../../../membership/server.mjs';
import { isAdmin } from '../../../../membership/store.mjs';
import { adminStripePayments } from '../../../../admin/operations.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function csvCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function fmtBkk(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('th-TH', { timeZone: 'Asia/Bangkok', dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return String(iso);
  }
}

export async function GET(request) {
  let member = null;
  try { member = await currentMember(request); } catch {}
  if (!isAdmin(member)) {
    return Response.json({ error: 'FORBIDDEN' }, { status: 403, headers: privateHeaders });
  }
  try {
    const params = new URL(request.url).searchParams;
    const format = params.get('format') || 'json';
    if (format === 'csv') {
      const data = await adminStripePayments(member, {
        q: params.get('q') || '',
        plan: params.get('plan') || 'all',
        interval: params.get('interval') || 'all',
        view: 'invoices',
        page: 1,
        limit: 500,
      });
      const header = ['วันที่ชำระ (ไทย)', 'ชื่อลูกค้า', 'แพ็กเกจ', 'รอบบิล', 'ช่องทางชำระ', 'ยอดบาท', 'เลขใบเสร็จ', 'Invoice ID', 'สถานะ', 'รหัส Affiliate', 'ค่าคอม 30% (บาท)', 'สถานะคอม'];
      const lines = [header.map(csvCell).join(',')];
      for (const inv of data.payments || []) {
        const isPromptPay = Boolean(inv.invoiceNumber?.startsWith('PP-') || inv.subscriptionId?.startsWith('pp_'));
        lines.push([
          fmtBkk(inv.paidAt),
          inv.displayName || '',
          inv.planId === 'pro' ? 'PRO VIP' : inv.planId === 'starter' ? 'BASIC' : (inv.planId || ''),
          inv.interval === 'year' ? 'รายปี' : 'รายเดือน',
          isPromptPay ? 'PromptPay QR' : 'บัตร Auto-Renew',
          Number(inv.amountThb || 0).toFixed(2),
          inv.invoiceNumber || '',
          inv.invoiceId || '',
          inv.status || '',
          inv.referralCode || '',
          inv.affiliateCommissionThb != null ? Number(inv.affiliateCommissionThb).toFixed(2) : '',
          inv.affiliateStatus || '',
        ].map(csvCell).join(','));
      }
      const day = new Date().toISOString().slice(0, 10);
      return new Response(`\uFEFF${lines.join('\r\n')}`, {
        status: 200,
        headers: {
          ...privateHeaders,
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="nugaom-stripe-payments-${day}.csv"`,
        },
      });
    }

    const data = await adminStripePayments(member, {
      q: params.get('q') || '',
      plan: params.get('plan') || 'all',
      interval: params.get('interval') || 'all',
      view: params.get('view') || 'customers',
      page: params.get('page') || 1,
      limit: params.get('limit') || 15,
    });
    return Response.json(data, { headers: privateHeaders });
  } catch {
    return Response.json({ error: 'PAYMENTS_UNAVAILABLE' }, { status: 503, headers: privateHeaders });
  }
}
