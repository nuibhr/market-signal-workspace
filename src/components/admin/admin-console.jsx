'use client';
import { useState } from 'react';
import AdminEodSync from './admin-eod-sync.jsx';
import AdminAffiliates from './admin-affiliates.jsx';
import AdminPayments from './admin-payments.jsx';
import AdminResearch from './admin-research.jsx';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Check, CircleAlert, Copy, CreditCard, Gift, KeyRound, LayoutDashboard, LogOut, RefreshCw, Search, ShieldCheck, UserPlus, Users, X, Zap } from 'lucide-react';
import { useAdminResource } from './use-admin-resource.mjs';
import { AuditList, date, LaunchPanel, MemberDialog, MemberIdentity, Pager, ResourceNotice, ReviewDialog, Status, SystemPanel, thb, VipMonitorPanel } from './admin-operations-ui.jsx';

const OWNER_HUB_GROUPS = [
  {
    id: 'overview',
    label: '📊 งานวันนี้ & ภาพรวม',
    defaultTab: 'overview',
    tabs: ['overview'],
    icon: LayoutDashboard,
    subtabs: [],
  },
  {
    id: 'customers',
    label: '👥 ลูกค้า & ออกโค้ด VIP',
    defaultTab: 'members',
    tabs: ['members', 'partner_leads', 'vip_monitor', 'renewals'],
    icon: Users,
    subtabs: [
      ['members', '🔑 สมาชิก LINE & ออกโค้ด'],
      ['partner_leads', '✨ ลูกค้าเปิดพอร์ต / ขอ VIP'],
      ['vip_monitor', '🏆 มอนิเตอร์ ≥฿4,000'],
      ['renewals', '📝 คำขอต่ออายุ'],
    ],
  },
  {
    id: 'finance',
    label: '💳 เงินเข้า & คอม 30%',
    defaultTab: 'payments',
    tabs: ['payments', 'affiliates'],
    icon: CreditCard,
    subtabs: [
      ['payments', '💳 ยอดจ่าย Stripe รายคน'],
      ['affiliates', '🎁 ค่าคอม Affiliate 30%'],
    ],
  },
  {
    id: 'advanced',
    label: '⚙️ ระบบ & ประวัติ',
    defaultTab: 'system',
    tabs: ['system', 'research', 'audit'],
    icon: ShieldCheck,
    subtabs: [
      ['system', '🛡️ สถานะระบบ & EOD'],
      ['research', '📖 บทวิเคราะห์ & IAA'],
      ['audit', '📜 ประวัติย้อนหลัง'],
    ],
  },
];

function ownerHubForTab(tab) {
  return OWNER_HUB_GROUPS.find(g => g.tabs.includes(tab)) || OWNER_HUB_GROUPS[0];
}
const ERRORS={FORBIDDEN:'บัญชีนี้ไม่มีสิทธิผู้ดูแล',PORTFOLIO_MISMATCH:'เลขพอร์ตไม่ตรงกับที่สมาชิกแจ้ง',INVALID_PORTFOLIO:'กรุณาตรวจรูปแบบเลขพอร์ต',PORTFOLIO_NOT_VERIFIED:'ต้องตรวจบัญชีหุ้นให้ผ่านก่อน หรือเลือกออกโค้ด Promo VIP',REQUEST_UNAVAILABLE:'รายการถูกจัดการไปแล้ว กรุณารีเฟรช',INVALID_CREDIT_AMOUNT:'เครดิตต้องเป็นจำนวนเต็ม 1–1,000',INVALID_REQUEST_ID:'รหัสรายการไม่ตรงกับรายการเดิม กรุณาเปิดรายการใหม่',INVALID_NOTE:'หมายเหตุยาวเกินกำหนด',CODE_UNAVAILABLE:'โค้ดถูกใช้ ยกเลิก หรือหมดอายุแล้ว',PAYMENT_CONFIRMATION_REQUIRED:'กรุณายืนยันการรับชำระก่อน',INVALID_VOLUME:'ยอดเทรดต้องเป็นตัวเลขตั้งแต่ 0 บาทขึ้นไป',INVALID_DURATION:'จำนวนวันต้องอยู่ระหว่าง 1–365 วัน',RATE_LIMITED:'ทำรายการถี่เกินไป กรุณารอสักครู่'};
function SectionTitle({title,detail,onRefresh,loading}){return <div className="admin-section-title"><div><h2>{title}</h2><p>{detail}</p></div><button className="account-secondary" onClick={onRefresh} disabled={loading}><RefreshCw size={16}/>{loading?'กำลังโหลด':'รีเฟรช'}</button></div>;}
export default function AdminConsole({ initialBrokerRole = null, initialAffiliateOnly = false }){
  const isBrokerStaff = Boolean(initialBrokerRole && !initialBrokerRole.isSuper);
  const restrictedStaff = isBrokerStaff || initialAffiliateOnly;
  const [tab, setTab] = useState(initialAffiliateOnly ? 'affiliates' : isBrokerStaff ? 'partner_leads' : 'overview');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(1);
  const [leadBrokerFilter, setLeadBrokerFilter] = useState(isBrokerStaff ? initialBrokerRole.brokerId : 'all');
  const [leadTeamFilter, setLeadTeamFilter] = useState(initialBrokerRole?.brokerTeam || 'all');
  const [leadTypeFilter, setLeadTypeFilter] = useState('all');
  const [leadStatusFilter, setLeadStatusFilter] = useState('all');
  const [renewalState, setRenewalState] = useState('pending');
  const [renewalPage, setRenewalPage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [selected, setSelected] = useState(null);
  const [detailVersion, setDetailVersion] = useState(0);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [issued, setIssued] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copiedInviteMsg, setCopiedInviteMsg] = useState(false);
  const [sweepBusy, setSweepBusy] = useState(false);
  const [sweepResult, setSweepResult] = useState(null);
  const [commBusyId, setCommBusyId] = useState('');

  const memberParams = new URLSearchParams({ q: search, filter, sort, page: String(page), renewalState, renewalPage: String(renewalPage) });
  const members = useAdminResource(restrictedStaff ? null : `/api/admin/memberships?${memberParams}`);

  const leadParams = new URLSearchParams();
  if (leadBrokerFilter !== 'all') leadParams.set('brokerId', leadBrokerFilter);
  if (leadTeamFilter !== 'all') leadParams.set('brokerTeam', leadTeamFilter);
  if (leadTypeFilter !== 'all') leadParams.set('leadType', leadTypeFilter);
  if (leadStatusFilter !== 'all') leadParams.set('status', leadStatusFilter);
  const partnerLeads = useAdminResource(initialAffiliateOnly ? null : `/api/admin/partner-leads?${leadParams.toString()}`, !initialAffiliateOnly && (tab === 'overview' || tab === 'partner_leads'));

  const system = useAdminResource(restrictedStaff ? null : '/api/admin/system', !restrictedStaff && (tab === 'overview' || tab === 'system'));
  const audit = useAdminResource(restrictedStaff ? null : `/api/admin/audit?page=${auditPage}`, !restrictedStaff && tab === 'audit');

  const data = members?.data, summary = data?.summary;
  const activeOwnerHub = ownerHubForTab(tab);
  const customerAttentionCount = Number(summary?.pendingPortfolios || 0) + Number(summary?.pendingRenewals || 0) + Number(partnerLeads?.data?.summary?.pendingOwnerApprovalLeads || partnerLeads?.data?.summary?.newLeads || 0);
  const restrictedNavGroups = initialAffiliateOnly
    ? [{ label: 'พาร์ทเนอร์ Affiliate', items: [['affiliates', 'ค่าคอม Affiliate 30%', Gift]] }]
    : isBrokerStaff
      ? [{ label: 'เจ้าหน้าที่ บล.', items: [['partner_leads', `ลูกค้า ${initialBrokerRole.brokerName}`, UserPlus], ['affiliates', 'ลิงก์แนะนำ & Affiliate 30%', Gift]] }]
      : null;
  function review(value){setError('');setMessage('');const opId=crypto.randomUUID();setDraft({...value,body:{...value.body,operationId:opId}});}
  async function act(body){
    if(busy)return;setBusy(true);setError('');setMessage('');
    try{
      const endpoint=draft?.endpoint||'/api/admin/memberships';
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
      const payload=await response.json();
      if(!response.ok){setError(ERRORS[payload.error]||payload.message||payload.error||'ทำรายการไม่สำเร็จ กรุณารีเฟรชข้อมูล');return;}
      setMessage(`${draft.title}สำเร็จ · ${draft.memberName}`);
      if(payload.code){setIssued({code:payload.code,id:payload.codeId,name:draft.memberName,grantType:payload.grantType||'partner_vip',durationDays:payload.durationDays||30,minVolumeThb:payload.minVolumeThb??4000});setCopied(false);setCopiedInviteMsg(false);setSelected(null);}
      setDraft(null);setDetailVersion(value=>value+1);members.reload();partnerLeads.reload();audit.reload();
    }catch{setError(['issue-code','grant-ai-credits','approve-free-vip'].includes(body.action)?'ยังไม่ได้รับคำตอบจากเซิร์ฟเวอร์ กดยืนยันรายการเดิมอีกครั้งได้ ระบบจะไม่ทำซ้ำ':'ยังไม่ได้รับคำตอบจากเซิร์ฟเวอร์ กรุณาปิดหน้าต่างและรีเฟรชตรวจสถานะก่อนทำรายการอีกครั้ง');}
    finally{setBusy(false);}
  }
  async function runVolumeSweep(options){
    if(sweepBusy)return;setSweepBusy(true);setError('');
    try{
      const response=await fetch('/api/alerts/telegram',{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify({action:'auto-kick-inactive-broker',...options}),
      });
      const payload=await response.json();
      if(!response.ok){setError(ERRORS[payload.error]||payload.error||'สแกนเกณฑ์วอลุ่มไม่สำเร็จ');return;}
      setSweepResult(payload);
      if(!options.dryRun){
        setMessage(`ดำเนินการระงับ & เตะกลุ่มผู้ไม่ถึงเกณฑ์สำเร็จ: พบ ${payload.matchedCount} ราย · ระงับเว็บ ${payload.revokedCount} · เตะ Telegram ${payload.kickedCount}`);
        members.reload();audit.reload();
      }
    }catch{setError('เชื่อมต่อคำสั่งตรวจวอลุ่มไม่สำเร็จ');}
    finally{setSweepBusy(false);}
  }
  function openPending(){setTab('members');setFilter('pending');setSearch('');setQuery('');setPage(1);}
  function openAllMembers(){setTab('members');setFilter('all');setSearch('');setQuery('');setPage(1);}
  function openLeadsQueue(nextStatus='all'){setTab('partner_leads');setLeadStatusFilter(nextStatus);setError('');}
  function refresh(){members.reload();partnerLeads.reload();if(tab==='overview'||tab==='system')system.reload();if(tab==='audit')audit.reload();}
  async function copyCode(){try{await navigator.clipboard.writeText(issued.code);setCopied(true);}catch{setError('คัดลอกไม่ได้ กรุณาเลือกโค้ดแล้วคัดลอกด้วยตนเอง');}}
  async function copyPromoMessage(){
    const origin=typeof window!=='undefined'?window.location.origin:'https://app.nugaom.com';
    const condText=Number(issued.minVolumeThb)>0?`\n📌 เงื่อนไขต่อสิทธิ์: ผ่านเกณฑ์ค่าคอมพอร์ตพาร์ทเนอร์ ≥ ${thb(issued.minVolumeThb)}/เดือน (อนุมัติเฉพาะบัญชี LINE ของคุณ ป้องกันการสวมสิทธิ์)`:'';
    const text=`🎁 โค้ดต่อโปร Nugaom AI Pick (${issued.grantType==='promo_vip'?'Promo VIP':'Partner VIP'} · ${issued.durationDays} วัน)\nสำหรับคุณ: ${issued.name}\n\n🔑 โค้ดเฉพาะบัญชีของคุณ (ใช้ได้ 1 ครั้ง): ${issued.code}${condText}\n\n👉 วิธีเปิดใช้งาน:\n1. เข้าเว็บ ${origin}/account (ล็อกอินด้วย LINE ของคุณเอง)\n2. เลือกหัวข้อ "ต่ออายุสมาชิก / กรอกโค้ด"\n3. วางโค้ดนี้เพื่อรับสิทธิ์ PRO VIP & ลิงก์เข้าห้อง Telegram VIP ทันที`;
    try{await navigator.clipboard.writeText(text);setCopiedInviteMsg(true);}catch{setError('คัดลอกข้อความไม่ได้ กรุณาคัดลอกโค้ดด้วยตนเอง');}
  }
  return <div className="account-page admin-page admin-operations">
    <header className="account-topbar">
      <a className="account-brand" href="/"><span><Image src="/nugaom-mascot.png" width={38} height={38} alt=""/></span><span><strong>Nugaom AI Pick</strong><small>ศูนย์ดูแลลูกค้า</small></span></a>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <a className="account-primary" href="/" style={{ padding: '7px 14px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}>ไปหน้าลูกค้า / ตลาดหุ้น <ArrowRight size={15}/></a>
        <a className="account-back" href="/account"><ArrowLeft size={16}/>บัญชีของฉัน</a>
        <button
          type="button"
          className="account-secondary"
          style={{ padding: '6px 12px', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={async () => {
            await fetch('/api/auth/logout', { method: 'POST' });
            window.location.href = '/account';
          }}
        >
          <LogOut size={15}/> ออกจากระบบ
        </button>
      </div>
    </header>
    <div className="account-hero"><div className="account-hero-inner"><span className="account-kicker">OWNER CONTROL PANEL · 4 เมนูหลัก</span><h1>ศูนย์จัดการลูกค้า <em>และรายได้</em></h1><p>ดูงานค้างวันนี้ กดเปิดสิทธิ์ VIP หรือออกโค้ด NUG-... เช็กยอดจ่าย Stripe และค่าคอมพาร์ทเนอร์จบในที่เดียว</p></div></div>
    <div className="account-layout">
      <aside className="account-nav">
        {restrictedNavGroups ? restrictedNavGroups.map(group=><div key={group.label} className="admin-nav-group"><span className="account-nav-label">{group.label}</span>{group.items.map(([id,label,Icon])=><button key={id} className={tab===id?'selected':''} onClick={()=>{setTab(id);setError('');}}><Icon size={18}/>{label}{id==='partner_leads'&&partnerLeads?.data?.summary?.newLeads>0&&<i>{partnerLeads.data.summary.newLeads}</i>}</button>)}</div>) : (
          <div className="admin-nav-group">
            <span className="account-nav-label">เมนูหลักเจ้าของระบบ</span>
            {OWNER_HUB_GROUPS.map(hub => {
              const Icon = hub.icon;
              const isSelected = activeOwnerHub.id === hub.id;
              return (
                <button
                  key={hub.id}
                  type="button"
                  className={isSelected ? 'selected' : ''}
                  onClick={() => {
                    if (!hub.tabs.includes(tab)) setTab(hub.defaultTab);
                    setError('');
                  }}
                >
                  <Icon size={18} />
                  {hub.label}
                  {hub.id === 'customers' && customerAttentionCount > 0 && <i>{customerAttentionCount}</i>}
                </button>
              );
            })}
          </div>
        )}
        {!restrictedStaff&&<a className="admin-nav-link" href="/team"><Users size={17}/>กล่องงานทีมและชุมชน</a>}
        <a className="admin-nav-link" href="/"><ArrowLeft size={17}/>กลับหน้าตลาด</a>
      </aside>
      <main className="account-main">
        {!restrictedStaff && activeOwnerHub.subtabs.length > 0 && (
          <nav className="admin-subview-tabs" aria-label={`เมนูย่อย ${activeOwnerHub.label}`}>
            {activeOwnerHub.subtabs.map(([subId, subLabel]) => (
              <button
                key={subId}
                type="button"
                className={tab === subId ? 'selected' : ''}
                onClick={() => { setTab(subId); setError(''); }}
              >
                {subLabel}
                {subId === 'members' && summary?.pendingPortfolios > 0 ? ` (${summary.pendingPortfolios})` : ''}
                {subId === 'partner_leads' && (partnerLeads?.data?.summary?.pendingOwnerApprovalLeads || partnerLeads?.data?.summary?.newLeads) > 0 ? ` (${partnerLeads.data.summary.pendingOwnerApprovalLeads || partnerLeads.data.summary.newLeads})` : ''}
                {subId === 'renewals' && summary?.pendingRenewals > 0 ? ` (${summary.pendingRenewals})` : ''}
              </button>
            ))}
          </nav>
        )}
        {!draft&&error&&<div className="account-alert error" role="alert"><CircleAlert size={17}/>{error}</div>}{message&&<div className="account-alert success" role="status"><Check size={17}/>{message}</div>}
        {issued&&<div className="account-issued" role="status"><div className="admin-issued-head"><strong>โค้ด {issued.grantType==='promo_vip'?'Promo VIP':'Partner VIP'} ({issued.durationDays} วัน) ของ {issued.name}</strong><button className="account-secondary" onClick={()=>setIssued(null)} aria-label="ซ่อนโค้ด"><X size={16}/></button></div><code>{issued.code}</code><span>อ้างอิง {issued.id?.slice(0,8)} · ใช้ได้ 1 ครั้งภายใน 30 วัน{Number(issued.minVolumeThb)>0?` · เงื่อนไขค่าคอม ≥ ${thb(issued.minVolumeThb)}/เดือน`:' · ไม่บังคับยอดค่าคอม (Promo VIP)'}</span><div style={{display:'flex',gap:'8px',flexWrap:'wrap'}}><button className="account-secondary" onClick={copyCode}><Copy size={15}/>{copied?'คัดลอกโค้ดแล้ว':'คัดลอกโค้ด'}</button><button className="account-primary" onClick={copyPromoMessage}><Copy size={15}/>{copiedInviteMsg?'คัดลอกข้อความส่งลูกค้าแล้ว!':'คัดลอกข้อความส่ง LINE / Telegram'}</button></div></div>}
        {tab==='overview'&&<>
          <section className="account-card"><SectionTitle title="งานที่ต้องทำวันนี้ &amp; ภาพรวมธุรกิจ" detail={`ข้อมูลล่าสุด ${date(data?.updatedAt)}`} onRefresh={refresh} loading={members?.loading||system?.loading||partnerLeads?.loading}/><ResourceNotice resource={members}/>{summary&&<><div className="admin-queue-grid"><button onClick={()=>openLeadsQueue('pending_owner_approval')}><span><KeyRound size={20}/>1. รออนุมัติ &amp; ออกโค้ด (จาก บล.)</span><strong>{partnerLeads.data?.summary?.pendingOwnerApprovalLeads??0}</strong><ArrowRight size={18}/></button><button onClick={()=>openLeadsQueue('new')}><span><UserPlus size={20}/>2. ลูกค้าเปิดพอร์ตใหม่ (รอติดต่อ)</span><strong>{partnerLeads.data?.summary?.newLeads??0}</strong><ArrowRight size={18}/></button><button onClick={openAllMembers}><span><Users size={20}/>3. ดูสมาชิก LINE ทั้งหมด &amp; ออกโค้ดทันที</span><strong>{summary.total}</strong><ArrowRight size={18}/></button><button onClick={()=>{if(summary.pendingRenewals>0){setTab('renewals');setRenewalState('pending');setRenewalPage(1);}else openPending();}}><span><ShieldCheck size={20}/>4. คำขอต่ออายุ &amp; เลขพอร์ตรอตรวจ</span><strong>{(summary.pendingRenewals||0)+(summary.pendingPortfolios||0)}</strong><ArrowRight size={18}/></button></div><div className="admin-stat-grid"><article><span>ยอดรับ Stripe เดือนนี้ ({summary.currentMonth})</span><strong style={{color:'#38bdf8'}}>{thb(summary.stripeMonthRevenueThb)}</strong><small>สะสมทั้งหมด {thb(summary.stripeGrossRevenueThb)} · {summary.stripePayingCustomersCount??0} ลูกค้า</small></article><article><span>Stripe Active (Est. MRR)</span><strong style={{color:'#34d399'}}>{thb(summary.estimatedMrrThb)}/ด.</strong><small>PRO {summary.stripeProCount??0} · BASIC {summary.stripeStarterCount??0}{summary.stripeCancelPendingCount>0?` · รอยกเลิก ${summary.stripeCancelPendingCount}`:''}</small></article><article><span>Partner VIP (ค่าคอม ≥฿4,000)</span><strong style={{color:'#c084fc'}}>{summary.partnerVipCount??0} ราย</strong><small>ผ่านเกณฑ์ {summary.volumePassedCount??0} · ไม่ผ่าน/รอตรวจ {summary.volumeRiskCount??0}</small></article><article><span>ลูกค้า LINE &amp; Telegram VIP</span><strong>{summary.total} ราย</strong><small>VIP Active {summary.subscribers} · TG Active {summary.telegramActiveCount??0} · ทดลอง {summary.trials}</small></article></div><div className="admin-queue-grid"><button onClick={()=>setTab('payments')}><span><CreditCard size={20}/>ยอดจ่าย Stripe / PromptPay รายคน ({summary.stripePaidInvoicesCount??0} บิล)</span><ArrowRight size={18}/></button><button onClick={()=>setTab('affiliates')}><span><Gift size={20}/>ค่าคอม Affiliate 30%</span><ArrowRight size={18}/></button><a className="account-secondary" href="/team" style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:'10px',padding:'14px 16px',borderRadius:'16px',textDecoration:'none'}}><span><Users size={18} style={{verticalAlign:'-3px',marginRight:'6px'}}/>💬 กล่องข้อความซัพพอร์ทลูกค้า (/team)</span><ArrowRight size={18}/></a></div><p className="admin-explainer">เคล็ดลับ: กดปุ่มข้อ 3 ด้านบนเพื่อเห็นรายชื่อ LINE ทั้งหมด {summary.total} คนทันที และในแท็บสมาชิกสามารถค้นได้ทั้ง <strong>ชื่อ LINE, ชื่อจริงที่กรอกเปิดพอร์ต, เบอร์โทร และเลขพอร์ต</strong></p></>}</section>
          <ResourceNotice resource={system}/>{system?.data&&<LaunchPanel launch={system.data.launch}/>}
        </>}
        {tab==='payments'&&<AdminPayments onSelectMember={setSelected} />}
        {tab==='vip_monitor'&&<section className="account-card"><SectionTitle title="พอร์ตพาร์ทเนอร์ &amp; เกณฑ์ค่าคอมโบรกเกอร์ ≥ 4,000 บาท/คน/เดือน" detail={`ตรวจสอบสถานะผ่าน/ไม่ผ่านเกณฑ์ค่าคอมรายเดือน, สิทธิ Telegram VIP, วันหมดอายุ และการออกโค้ดต่อโปร (${summary?.currentMonth || 'เดือนนี้'})`} onRefresh={refresh} loading={members.loading}/><ResourceNotice resource={members}/>{data&&<VipMonitorPanel data={data} loading={members.loading} filter={filter} onFilter={val=>{setFilter(val);setPage(1);}} query={query} setQuery={setQuery} onSearch={()=>{setSearch(query.trim());setPage(1);}} onPage={setPage} onSelectMember={setSelected} onReview={review} onRunVolumeSweep={runVolumeSweep} sweepResult={sweepResult} sweepBusy={sweepBusy}/>}</section>}
        {tab==='members'&&<section className="account-card"><SectionTitle title="สมาชิก LINE &amp; ออกโค้ด / เปิด VIP ทันที" detail="ค้นได้ทั้งชื่อโปรไฟล์ LINE, ชื่อ-สกุลจริงที่กรอกเปิดพอร์ต, เบอร์โทร, โบรกเกอร์ หรือเลขท้าย 4 หลัก — ลบช่องค้นหาให้ว่างเพื่อดูทั้งหมด" onRefresh={members.reload} loading={members.loading}/><div className="admin-toolbar"><form className="admin-search" onSubmit={event=>{event.preventDefault();setSearch(query.trim());setPage(1);}}><Search size={17}/><input aria-label="ค้นหาสมาชิก" value={query} maxLength={80} onChange={event=>setQuery(event.target.value)} placeholder="ชื่อ LINE, ชื่อจริงที่กรอก, เบอร์โทร, โบรกเกอร์, เลขพอร์ตท้าย"/><button className="account-secondary">ค้นหา</button>{query&&<button type="button" className="account-secondary" onClick={()=>{setQuery('');setSearch('');setPage(1);}}>ล้าง</button>}</form><label>สถานะ<select value={filter} onChange={event=>{setFilter(event.target.value);setPage(1);}}><option value="all">ทั้งหมด</option><option value="stripe_paid">จ่าย Stripe แล้ว</option><option value="stripe_pro">Stripe PRO VIP</option><option value="stripe_starter">Stripe BASIC</option><option value="stripe_cancel_pending">Stripe รอยกเลิกสิ้นรอบ</option><option value="partner_vip">พอร์ตพาร์ทเนอร์ VIP</option><option value="volume_pass">ผ่านเกณฑ์ ≥฿4,000</option><option value="volume_risk">ไม่ผ่าน/รอตรวจ &lt;฿4,000</option><option value="expiring_7d">ใกล้หมด ≤7 วัน</option><option value="telegram_active">ผูก Telegram VIP</option><option value="pending">รอตรวจพอร์ต</option><option value="trial">กำลังทดลอง</option><option value="subscriber">สมาชิก Active</option><option value="expired">หมดอายุ</option><option value="onboarding">ยังไม่แจ้งพอร์ต</option><option value="portfolio-fix">ต้องแจ้งใหม่</option><option value="revoked">เคยถูกระงับ</option></select></label><label>เรียงตาม<select value={sort} onChange={event=>{setSort(event.target.value);setPage(1);}}><option value="recent">อัปเดตล่าสุด</option><option value="paid_desc">ยอดจ่าย Stripe สูงสุด</option><option value="expires_asc">ใกล้หมดอายุก่อน</option></select></label></div><div style={{display:'flex',flexWrap:'wrap',gap:'6px',margin:'-10px 0 18px'}}>{[['all',`ทั้งหมด (${summary?.total??0})`],['subscriber',`VIP Active (${summary?.subscribers??0})`],['trial',`กำลังทดลอง (${summary?.trials??0})`],['stripe_paid','จ่าย Stripe'],['partner_vip',`Partner VIP (${summary?.partnerVipCount??0})`],['pending',`รอตรวจ (${summary?.pendingPortfolios??0})`],['expired',`หมดอายุ (${summary?.expired??0})`]].map(([fId,fText])=><button key={fId} type="button" onClick={()=>{setFilter(fId);setPage(1);}} style={{padding:'5px 12px',borderRadius:'9999px',border:'1px solid rgba(148,163,184,0.24)',background:filter===fId?'rgba(56,189,248,0.22)':'rgba(255,255,255,0.03)',color:filter===fId?'#38bdf8':'#cbd5e1',fontSize:'11.5px',fontWeight:700,cursor:'pointer'}}>{fText}</button>)}</div><ResourceNotice resource={members}/>{data&&<><div className="admin-member-list">{data.members.map(member=><article key={member.id}><MemberIdentity member={member}/><div className="admin-member-meta"><div style={{display:'flex',gap:'6px',alignItems:'center',flexWrap:'wrap'}}><Status value={member.tier}>{member.tierLabel}</Status>{member.stripeCancelAtPeriodEnd&&<Status value="negative">ยกเลิกสิ้นรอบ</Status>}</div>{member.lead_full_name&&<small style={{color:'#7dd3fc'}}>ชื่อเปิดพอร์ต: {member.lead_full_name}{member.lead_phone?` · ${member.lead_phone}`:''}</small>}<small>{member.stripePaymentCount>0?<>จ่าย Stripe <strong style={{color:'#38bdf8'}}>{thb(member.stripeTotalPaidThb)}</strong> ({member.stripePaymentCount} บิล)</>:member.portfolio_status==='pending'?'รอตรวจพอร์ต':member.portfolio_status==='verified'?`พอร์ตยืนยัน · ${member.volumeQualified?'✅ ผ่านเกณฑ์ ≥฿4,000':'❌ ยังไม่ผ่านเกณฑ์ ฿4,000'}`:'ยังไม่ผูกพอร์ต'}{member.referredByCode?` · แนะนำโดย ${member.referredByCode}`:''}</small><small>AI วันนี้ {member.aiUsedToday??0}/{member.aiDailyLimit??3} · เครดิต {member.ai_credits}{member.daysRemaining!==null?` · ${member.daysRemaining>0?`เหลือ ${member.daysRemaining} วัน`:'หมดแล้ว'}`:''}</small></div><div className="admin-row-actions"><button className="account-primary" onClick={()=>review({body:{action:'extend-vip',memberId:member.id,days:30,reason:'OWNER_DIRECT_VIP',note:'เปิด VIP +30 วันโดยตรงจากหน้าผู้ดูแล'},title:'⚡ เปิด VIP +30 วันทันที',detail:'เปิดสิทธิ์ PRO VIP 30 วันเข้าบัญชี LINE นี้ทันทีโดยไม่ต้องกรอกโค้ด',memberName:member.display_name})} disabled={members.loading}><Zap size={14}/>เปิด VIP +30 วัน</button><button className="account-secondary" onClick={()=>review({body:{action:'issue-code',memberId:member.id,grantType:member.portfolio_status==='verified'?'partner_vip':'promo_vip',durationDays:30,minVolumeThb:member.portfolio_status==='verified'?4000:0,allowUnverified:member.portfolio_status!=='verified',note:'ต่อโปร 30 วัน'},title:'ออกโค้ดต่อโปร (30 วัน)',detail:'ออกโค้ด NUG-... ใช้ได้ 1 ครั้งเฉพาะบัญชี LINE ของลูกค้ารายนี้',memberName:member.display_name})} disabled={members.loading}><KeyRound size={14}/>ออกโค้ด</button><button className="account-secondary" onClick={()=>setSelected(member.id)} disabled={members.loading}>จัดการ / ดูบิล<ArrowRight size={15}/></button></div></article>)}</div>{!data.members.length&&<p className="account-empty">ไม่พบสมาชิกในตัวกรองนี้ (ลองกดปุ่ม &quot;ล้าง&quot; หรือเลือก &quot;ทั้งหมด&quot;)</p>}<Pager data={data} onPage={setPage} loading={members.loading}/></>}</section>}
        {tab==='renewals'&&<section className="account-card"><SectionTitle title="คำขอต่ออายุ" detail="อนุมัติหลังตรวจยอดรับชำระจริง สิทธิเดิมที่เหลืออยู่จะต่อเนื่อง" onRefresh={members.reload} loading={members.loading}/><div className="admin-toolbar"><label>รายการ<select value={renewalState} onChange={event=>{setRenewalState(event.target.value);setRenewalPage(1);}}><option value="pending">รอตรวจ</option><option value="approved">อนุมัติแล้ว</option><option value="rejected">ปฏิเสธแล้ว</option><option value="all">ทั้งหมด</option></select></label></div><ResourceNotice resource={members}/>{data&&<><div className="admin-renewal-list">{data.renewals.map(item=><article key={item.id}><div><strong>{item.display_name}</strong><p>{item.broker} · ••{item.portfolio_last4}</p><small>ขอเมื่อ {date(item.created_at)}</small>{item.resolved_at&&<small>จัดการ {date(item.resolved_at)} · {item.resolved_by_name}</small>}</div><div className="admin-row-actions"><Status value={item.status}>{({pending:'รอตรวจ',approved:'อนุมัติแล้ว',rejected:'ปฏิเสธแล้ว'})[item.status]}</Status><button className="account-secondary" onClick={()=>setSelected(item.member_id)}>รายละเอียดสมาชิก</button>{item.status==='pending'&&<><button className="account-primary" disabled={members.loading} onClick={()=>review({body:{action:'approve-renewal',requestId:item.id},title:'อนุมัติต่ออายุ',detail:'เปิดสิทธิอีก 30 วันหลังตรวจยอดชำระแล้ว',memberName:item.display_name})}>ตรวจยอดและเปิดสิทธิ</button><button className="account-secondary" disabled={members.loading} onClick={()=>review({body:{action:'reject-renewal',requestId:item.id},title:'ปฏิเสธคำขอต่ออายุ',detail:'สิทธิเดิมยังคงอยู่ ลูกค้าสามารถส่งคำขอใหม่ได้',memberName:item.display_name})}>ปฏิเสธคำขอ</button></>}</div></article>)}</div>{!data.renewals.length&&<p className="account-empty">ไม่มีคำขอในตัวกรองนี้</p>}<Pager data={{total:data.renewalTotal,page:data.renewalPage,pageSize:data.renewalPageSize}} onPage={setRenewalPage} loading={members.loading}/></>}</section>}
        {tab==='partner_leads'&&<section className="account-card">
          <SectionTitle
            title={isBrokerStaff ? `รายชื่อลูกค้า บล. ${initialBrokerRole.brokerName}` : 'รายชื่อลูกค้าเปิดพอร์ต & แจ้งเลขพอร์ต VIP (ASL, Trinity)'}
            detail={isBrokerStaff ? 'ข้อมูลเฉพาะของโบรคเกอร์ท่าน (Multi-Tenant Isolation) พร้อมแจ้งเตือนแบบเรียลไทม์' : 'ข้อมูลบันทึกลง SQLite partner_account_leads พร้อมแยกสถานะพอร์ตและยิงแจ้งเตือน Telegram ทันที'}
            onRefresh={partnerLeads.reload}
            loading={partnerLeads.loading}
          />
          <ResourceNotice resource={partnerLeads}/>
          {partnerLeads.data&&<>
            {isBrokerStaff && (
              <div style={{ padding: '12px 16px', borderRadius: '14px', background: 'rgba(56, 189, 248, 0.1)', color: '#7dd3fc', fontSize: '12px', fontWeight: 600, marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>🛡️</span>
                <span>สิทธิ์เจ้าหน้าที่ บล. {initialBrokerRole.brokerName}: ติ๊ก ✅ ผ่านเกณฑ์ (ค่าคอม ≥ ฿4,000) หรือ ❌ ไม่ผ่านเกณฑ์ เพื่อส่งผลไปยังเจ้าของระบบ (Owner) ตรวจชื่อลูกค้าและอนุมัติออกโค้ดต่อสิทธิ์เฉพาะบัญชี LINE นั้นๆ (ป้องกันการสวมสิทธิ์)</span>
              </div>
            )}

            <div className="admin-stat-grid compact" style={{marginBottom:'16px'}}>
              <article><span>รายการทั้งหมด</span><strong>{partnerLeads.data.summary?.totalLeads||0}</strong></article>
              <article><span>รอติดต่อ (ใหม่)</span><strong style={{color:'#f59e0b'}}>{partnerLeads.data.summary?.newLeads||0}</strong></article>
              <article><span>ติดต่อแล้ว</span><strong style={{color:'#38bdf8'}}>{partnerLeads.data.summary?.contactedLeads||0}</strong></article>
              <article><span>อนุมัติ/เปิดพอร์ตแล้ว</span><strong style={{color:'#10b981'}}>{partnerLeads.data.summary?.openedLeads||0}</strong></article>
              <article><span>🔑 รอ Owner อนุมัติโค้ด</span><strong style={{color:'#f97316'}}>{partnerLeads.data.summary?.pendingOwnerApprovalLeads||0}</strong></article>
              <article><span>❌ ไม่ผ่านเกณฑ์ (฿4,000)</span><strong style={{color:'#f43f5e'}}>{partnerLeads.data.summary?.failedCommissionLeads||0}</strong></article>
              <article><span>👤 มีพอร์ตแล้ว (ยืนยันสิทธิ์)</span><strong style={{color:'#34d399'}}>{partnerLeads.data.summary?.existingPortLeads||0}</strong></article>
              <article><span>✨ ขอเปิดบัญชีใหม่</span><strong style={{color:'#818cf8'}}>{partnerLeads.data.summary?.newAccountLeads||0}</strong></article>
              {!isBrokerStaff&&<>
                <article><span>บล.เอเอสแอล (050)</span><strong style={{color:'#fbbf24'}}>{partnerLeads.data.summary?.aslLeads||0}</strong><small>ไก่จ๋า {partnerLeads.data.summary?.aslKaijaLeads||0} · Mira {partnerLeads.data.summary?.aslMiraLeads||0} · Toke {partnerLeads.data.summary?.aslTokeLeads||0}</small></article>
                <article><span>บล.ทรีนีตี้ (022)</span><strong style={{color:'#38bdf8'}}>{partnerLeads.data.summary?.trinityLeads||0}</strong></article>
              </>}
              {isBrokerStaff && initialBrokerRole?.brokerId === '050' && !initialBrokerRole?.brokerTeam && <>
                <article><span>🐔 ASL ไก่จ๋า</span><strong style={{color:'#fbbf24'}}>{partnerLeads.data.summary?.aslKaijaLeads||0}</strong></article>
                <article><span>✨ ASL Mira</span><strong style={{color:'#38bdf8'}}>{partnerLeads.data.summary?.aslMiraLeads||0}</strong></article>
                <article><span>🔥 ASL Toke</span><strong style={{color:'#34d399'}}>{partnerLeads.data.summary?.aslTokeLeads||0}</strong></article>
                <article><span>⏳ รอจัดสรรทีม</span><strong style={{color:'#94a3b8'}}>{partnerLeads.data.summary?.aslUnassignedLeads||0}</strong></article>
              </>}
            </div>

            {/* Liquid Glass Multi-Filter Toolbar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', margin: '14px 0 18px', padding: '12px 14px', background: 'rgba(255,255,255,0.03)', borderRadius: '16px', backdropFilter: 'blur(16px)' }}>
              {!isBrokerStaff && (
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <small style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700, marginRight: '4px' }}>โบรคเกอร์:</small>
                  {[
                    ['all', 'ทั้งหมด'],
                    ['050', '⚡ บล.เอเอสแอล (050)'],
                    ['022', '🌟 บล.ทรีนีตี้ (022)'],
                  ].map(([bVal, bLabel]) => (
                    <button
                      key={bVal}
                      type="button"
                      onClick={() => { setLeadBrokerFilter(bVal); if (bVal !== '050' && bVal !== 'all') setLeadTeamFilter('all'); }}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '9999px',
                        border: 'none',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: leadBrokerFilter === bVal ? 'rgba(56,189,248,0.22)' : 'rgba(255,255,255,0.05)',
                        color: leadBrokerFilter === bVal ? '#38bdf8' : '#94a3b8',
                        boxShadow: leadBrokerFilter === bVal ? '0 0 14px rgba(56,189,248,0.25)' : 'none',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {bLabel}
                    </button>
                  ))}
                </div>
              )}

              {(!isBrokerStaff || (initialBrokerRole?.brokerId === '050' && !initialBrokerRole?.brokerTeam)) && (leadBrokerFilter === '050' || leadBrokerFilter === 'all') && (
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                  <small style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700, marginRight: '4px' }}>ทีม ASL:</small>
                  {[
                    ['all', 'ทุกทีม'],
                    ['kaija', '🐔 ASL ไก่จ๋า'],
                    ['mira', '✨ ASL Mira'],
                    ['toke', '🔥 ASL Toke'],
                    ['unassigned', '⏳ ยังไม่จัดทีม'],
                  ].map(([tmVal, tmLabel]) => (
                    <button
                      key={tmVal}
                      type="button"
                      onClick={() => setLeadTeamFilter(tmVal)}
                      style={{
                        padding: '6px 14px',
                        borderRadius: '9999px',
                        border: 'none',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        background: leadTeamFilter === tmVal ? 'rgba(245,158,11,0.22)' : 'rgba(255,255,255,0.05)',
                        color: leadTeamFilter === tmVal ? '#fbbf24' : '#94a3b8',
                        boxShadow: leadTeamFilter === tmVal ? '0 0 14px rgba(245,158,11,0.25)' : 'none',
                        transition: 'all 0.2s ease',
                      }}
                    >
                      {tmLabel}
                    </button>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <small style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700, marginRight: '4px' }}>ประเภท:</small>
                {[
                  ['all', 'ทั้งหมด'],
                  ['existing_port', '👤 มีพอร์ตแล้ว (ยืนยันเลขพอร์ต)'],
                  ['new_account', '✨ ขอเปิดบัญชีใหม่'],
                ].map(([tVal, tLabel]) => (
                  <button
                    key={tVal}
                    type="button"
                    onClick={() => setLeadTypeFilter(tVal)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '9999px',
                      border: 'none',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: leadTypeFilter === tVal ? 'rgba(52,211,153,0.22)' : 'rgba(255,255,255,0.05)',
                      color: leadTypeFilter === tVal ? '#34d399' : '#94a3b8',
                      boxShadow: leadTypeFilter === tVal ? '0 0 14px rgba(52,211,153,0.25)' : 'none',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {tLabel}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <small style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 700, marginRight: '4px' }}>สถานะ:</small>
                {[
                  ['all', 'ทั้งหมด'],
                  ['pending_owner_approval', '🔑 รอ Owner อนุมัติโค้ด'],
                  ['failed_commission', '❌ ไม่ผ่านเกณฑ์ ฿4,000'],
                  ['new', '⏳ รอติดต่อ'],
                  ['contacted', '📞 ติดต่อแล้ว'],
                  ['account_opened', '👑 อนุมัติแล้ว'],
                ].map(([sVal, sLabel]) => (
                  <button
                    key={sVal}
                    type="button"
                    onClick={() => setLeadStatusFilter(sVal)}
                    style={{
                      padding: '6px 14px',
                      borderRadius: '9999px',
                      border: 'none',
                      fontSize: '11px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      background: leadStatusFilter === sVal ? 'rgba(168,85,247,0.22)' : 'rgba(255,255,255,0.05)',
                      color: leadStatusFilter === sVal ? '#c084fc' : '#94a3b8',
                      boxShadow: leadStatusFilter === sVal ? '0 0 14px rgba(168,85,247,0.25)' : 'none',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {sLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="admin-renewal-list">
              {(partnerLeads.data.leads||[]).map(lead=>{
                let interestsList=[];
                try{interestsList=JSON.parse(lead.interests||'[]');}catch{interestsList=[];}
                return <article key={lead.id} style={{ borderRadius: '16px', background: 'rgba(255,255,255,0.03)', border: 'none', backdropFilter: 'blur(16px)', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap' }}>
                  <div>
                    <div style={{display:'flex',gap:'8px',alignItems:'center',flexWrap:'wrap'}}>
                      <span style={{
                        background: lead.broker_id==='003'?'rgba(168,85,247,0.18)':lead.broker_id==='050'?'rgba(245,158,11,0.18)':'rgba(34,211,238,0.18)',
                        color: lead.broker_id==='003'?'#c084fc':lead.broker_id==='050'?'#fbbf24':'#38bdf8',
                        border: 'none',
                        fontSize:'10px',
                        fontWeight:800,
                        padding:'3px 8px',
                        borderRadius:'9999px'
                      }}>
                        [{lead.broker_id}] {lead.broker_name}
                      </span>
                      {lead.broker_id === '050' && (
                        lead.broker_team ? (
                          <span style={{
                            background: lead.broker_team === 'kaija' ? 'rgba(245,158,11,0.2)' : lead.broker_team === 'toke' ? 'rgba(16,185,129,0.2)' : 'rgba(56,189,248,0.2)',
                            color: lead.broker_team === 'kaija' ? '#fbbf24' : lead.broker_team === 'toke' ? '#34d399' : '#38bdf8',
                            fontSize: '10px',
                            fontWeight: 800,
                            padding: '3px 8px',
                            borderRadius: '9999px'
                          }}>
                            {lead.broker_team === 'kaija' ? '🐔 ทีม ASL ไก่จ๋า' : lead.broker_team === 'toke' ? '🔥 ทีม ASL Toke' : '✨ ทีม ASL Mira'}
                          </span>
                        ) : (
                          <span style={{ background: 'rgba(148,163,184,0.16)', color: '#cbd5e1', fontSize: '10px', fontWeight: 700, padding: '3px 8px', borderRadius: '9999px' }}>
                            ⏳ รอจัดทีม (ไก่จ๋า / Mira / Toke)
                          </span>
                        )
                      )}
                      {lead.lead_type === 'existing_port' ? (
                        <span style={{
                          background: 'rgba(16,185,129,0.18)',
                          color: '#34d399',
                          border: 'none',
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: '9999px'
                        }}>
                          👤 มีพอร์ตแล้ว: <b>{lead.account_no || 'ไม่ระบุ'}</b>
                        </span>
                      ) : (
                        <span style={{
                          background: 'rgba(56,189,248,0.14)',
                          color: '#38bdf8',
                          border: 'none',
                          fontSize: '10px',
                          fontWeight: 800,
                          padding: '3px 8px',
                          borderRadius: '9999px'
                        }}>
                          ✨ ขอเปิดบัญชีใหม่
                        </span>
                      )}
                      <strong style={{ fontSize: '15px' }}>{lead.full_name}</strong>
                    </div>
                    <p style={{margin:'6px 0 4px', fontSize: '13px'}}>
                      📞 <b>{lead.phone}</b> {lead.line_id?`· LINE ID: ${lead.line_id}`:''} {lead.email?`· ${lead.email}`:''}
                    </p>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', margin: '4px 0' }}>
                      <span style={{ fontSize: '11.5px', padding: '3px 9px', borderRadius: '9999px', background: lead.member_id ? 'rgba(56,189,248,0.14)' : 'rgba(244,63,94,0.16)', color: lead.member_id ? '#7dd3fc' : '#fda4af', fontWeight: 700 }}>
                        {lead.member_id ? `🪪 บัญชี LINE ในระบบ: ${lead.member_display_name || 'เชื่อมแล้ว'}` : '⚠️ ยังไม่ผูกบัญชี LINE ในระบบ'}
                      </span>
                    </div>
                    {interestsList.length>0&&<small style={{display:'block',color:'#94a3b8', marginTop:'2px'}}>🎯 สนใจ: {interestsList.join(', ')}</small>}
                    {lead.notes&&<small style={{display:'block',color:'#cbd5e1', marginTop:'2px'}}>📝 หมายเหตุ: {lead.notes}</small>}
                    {lead.member_id&&(
                      <div style={{marginTop:'10px',padding:'10px 12px',borderRadius:'12px',background:lead.vipPendingOwnerApproval?'rgba(249,115,22,0.12)':lead.commissionStatus==='failed'?'rgba(244,63,94,0.1)':'rgba(16,185,129,0.08)',border:lead.vipPendingOwnerApproval?'1px solid rgba(249,115,22,0.35)':lead.commissionStatus==='failed'?'1px solid rgba(244,63,94,0.3)':'1px solid rgba(16,185,129,0.22)',display:'flex',alignItems:'center',gap:'8px',flexWrap:'wrap',fontSize:'12px'}}>
                        <span style={{fontWeight:700,color:'#e2e8f0'}}>
                          เกณฑ์ค่าคอม {lead.currentMonth||'เดือนนี้'} (≥ {thb(lead.targetCommissionThb||4000)}):
                        </span>
                        {lead.vipApprovedThisMonth ? (
                          <span style={{background:'rgba(16,185,129,0.22)',color:'#6ee7b7',padding:'3px 9px',borderRadius:'9999px',fontSize:'11px',fontWeight:800}}>
                            👑 Owner อนุมัติ &amp; ออกโค้ดรอบนี้แล้ว
                          </span>
                        ) : lead.vipPendingOwnerApproval ? (
                          <span style={{background:'rgba(249,115,22,0.22)',color:'#fdba74',padding:'3px 9px',borderRadius:'9999px',fontSize:'11px',fontWeight:800}}>
                            🔔 ติ๊กผ่านแล้ว · รอ Owner ตรวจชื่อ &amp; อนุมัติโค้ด
                          </span>
                        ) : lead.commissionStatus === 'failed' ? (
                          <span style={{background:'rgba(244,63,94,0.22)',color:'#fda4af',padding:'3px 9px',borderRadius:'9999px',fontSize:'11px',fontWeight:800}}>
                            ❌ ติ๊กไม่ผ่านเกณฑ์ (&lt; ฿4,000)
                          </span>
                        ) : (
                          <span style={{background:'rgba(148,163,184,0.18)',color:'#cbd5e1',padding:'3px 9px',borderRadius:'9999px',fontSize:'11px',fontWeight:700}}>
                            ⏳ ยังไม่ได้ติ๊กตรวจเดือนนี้
                          </span>
                        )}

                        <button
                          type="button"
                          className="account-primary"
                          style={{padding:'5px 12px',fontSize:'12px',background:lead.commissionQualified?'linear-gradient(135deg,#059669,#10b981)':'rgba(16,185,129,0.2)',color:'#fff',border:'1px solid rgba(52,211,153,0.4)'}}
                          disabled={commBusyId===lead.id}
                          onClick={async()=>{
                            setCommBusyId(lead.id);setError('');setMessage('');
                            try{
                              const res=await fetch('/api/admin/partner-leads',{
                                method:'POST',
                                headers:{'Content-Type':'application/json'},
                                body:JSON.stringify({id:lead.id,action:'record-commission',passed:true,targetThb:4000,extendVip:false}),
                              });
                              const payload=await res.json();
                              if(!res.ok){setError(payload.message||payload.error||'บันทึกผลตรวจไม่สำเร็จ');return;}
                              setMessage(
                                payload.pendingOwnerApproval
                                  ? `✅ ติ๊กผ่านเกณฑ์ (≥ ฿4,000) ให้ ${lead.full_name} แล้ว · ส่งแจ้ง Owner เพื่อตรวจชื่อและอนุมัติออกโค้ดต่อสิทธิ์`
                                  : `✅ บันทึกผ่านเกณฑ์ (≥ ฿4,000) ให้ ${lead.full_name} แล้ว · กดปุ่ม "อนุมัติ & ออกโค้ด" เพื่อส่งโค้ดเฉพาะตัว`
                              );
                              partnerLeads.reload();
                              if(!isBrokerStaff)members.reload();
                            }finally{setCommBusyId('');}
                          }}
                        >
                          <Check size={14}/> {commBusyId===lead.id?'กำลังบันทึก…':'ผ่านเกณฑ์ (≥ ฿4,000)'}
                        </button>

                        <button
                          type="button"
                          className="account-secondary"
                          style={{padding:'5px 12px',fontSize:'12px',background:lead.commissionStatus==='failed'?'rgba(244,63,94,0.28)':'rgba(244,63,94,0.12)',color:'#fda4af',border:'1px solid rgba(244,63,94,0.35)'}}
                          disabled={commBusyId===lead.id}
                          onClick={async()=>{
                            setCommBusyId(lead.id);setError('');setMessage('');
                            try{
                              const res=await fetch('/api/admin/partner-leads',{
                                method:'POST',
                                headers:{'Content-Type':'application/json'},
                                body:JSON.stringify({id:lead.id,action:'record-commission',passed:false,targetThb:4000}),
                              });
                              const payload=await res.json();
                              if(!res.ok){setError(payload.message||payload.error||'บันทึกผลตรวจไม่สำเร็จ');return;}
                              setMessage(`❌ ติ๊กไม่ผ่านเกณฑ์ (< ฿4,000) ให้ ${lead.full_name} แล้ว · แจ้งผลไปยัง Owner เรียบร้อย`);
                              partnerLeads.reload();
                              if(!isBrokerStaff)members.reload();
                            }finally{setCommBusyId('');}
                          }}
                        >
                          <X size={14}/> ไม่ผ่านเกณฑ์
                        </button>

                        {!isBrokerStaff&&(lead.vipPendingOwnerApproval||lead.commissionQualified)&&(
                          <button
                            type="button"
                            className="account-primary"
                            style={{padding:'5px 12px',fontSize:'12px',background:'linear-gradient(135deg,#0284c7,#2563eb)',color:'#fff'}}
                            disabled={commBusyId===lead.id}
                            onClick={async()=>{
                              setCommBusyId(lead.id);setError('');setMessage('');
                              try{
                                const res=await fetch('/api/admin/partner-leads',{
                                  method:'POST',
                                  headers:{'Content-Type':'application/json'},
                                  body:JSON.stringify({id:lead.id,action:'approve-issue-code',days:30,targetThb:4000,operationId:crypto.randomUUID()}),
                                });
                                const payload=await res.json();
                                if(!res.ok){setError(payload.message||payload.error||'อนุมัติออกโค้ดไม่สำเร็จ');return;}
                                setIssued({
                                  code:payload.code,
                                  id:payload.codeId,
                                  name:`${payload.memberName}${payload.lineDisplayName?` (LINE: ${payload.lineDisplayName})`:''}`,
                                  grantType:payload.grantType||'partner_vip',
                                  durationDays:payload.durationDays||30,
                                  minVolumeThb:payload.minVolumeThb??4000,
                                });
                                setCopied(false);
                                setCopiedInviteMsg(false);
                                setMessage(`🔑 อนุมัติและออกโค้ดต่อสิทธิ์เฉพาะบัญชี ${lead.full_name} เรียบร้อยแล้ว (คัดลอกโค้ดด้านบนได้เลย)`);
                                partnerLeads.reload();
                                members.reload();
                              }finally{setCommBusyId('');}
                            }}
                          >
                            <KeyRound size={14}/> อนุมัติ &amp; ออกโค้ดต่อสิทธิ์ (NUG-...)
                          </button>
                        )}

                        {!isBrokerStaff&&lead.vipPendingOwnerApproval&&(
                          <button
                            type="button"
                            className="account-secondary"
                            style={{padding:'5px 10px',fontSize:'12px',color:'#fb7185'}}
                            disabled={commBusyId===lead.id}
                            onClick={async()=>{
                              setCommBusyId(lead.id);setError('');setMessage('');
                              try{
                                const res=await fetch('/api/admin/partner-leads',{
                                  method:'POST',
                                  headers:{'Content-Type':'application/json'},
                                  body:JSON.stringify({id:lead.id,action:'reject-owner-approval',notes:'ชื่อ/บัญชี LINE ไม่ตรงหรือไม่ผ่านการอนุมัติจาก Owner'}),
                                });
                                const payload=await res.json();
                                if(!res.ok){setError(payload.message||payload.error||'ปฏิเสธไม่สำเร็จ');return;}
                                setMessage(`🚫 ปฏิเสธคำขออนุมัติของ ${lead.full_name} เรียบร้อยแล้ว`);
                                partnerLeads.reload();
                                members.reload();
                              }finally{setCommBusyId('');}
                            }}
                          >
                            🚫 ปฏิเสธ (ชื่อไม่ตรง)
                          </button>
                        )}
                      </div>
                    )}
                    <small style={{display:'block',color:'#64748b', marginTop:'4px'}}>ยื่นเมื่อ {date(lead.created_at)}</small>
                  </div>
                  <div className="admin-row-actions">
                    {lead.broker_id === '050' && (!isBrokerStaff || !initialBrokerRole?.brokerTeam) && (
                      <select
                        aria-label={`เลือกทีม ASL ของ ${lead.full_name}`}
                        value={lead.broker_team || ''}
                        onChange={async e => {
                          const teamVal = e.target.value;
                          const res = await fetch('/api/admin/partner-leads', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ id: lead.id, action: 'assign-team', brokerTeam: teamVal || null }),
                          });
                          if (res.ok) {
                            setMessage(`จัดทีม ${lead.full_name} เป็น ${teamVal === 'kaija' ? 'ASL ไก่จ๋า' : teamVal === 'mira' ? 'ASL Mira' : teamVal === 'toke' ? 'ASL Toke' : 'ยังไม่ระบุทีม'} แล้ว`);
                            partnerLeads.reload();
                          }
                        }}
                        style={{ padding: '6px 10px', borderRadius: '9999px', fontSize: '11px', background: 'rgba(255,255,255,0.06)', color: '#e2e8f0', border: 'none' }}
                      >
                        <option value="">⏳ รอจัดทีม ASL</option>
                        <option value="kaija">🐔 ASL ไก่จ๋า</option>
                        <option value="mira">✨ ASL Mira</option>
                        <option value="toke">🔥 ASL Toke</option>
                      </select>
                    )}
                    <Status value={lead.status==='account_opened'?'subscriber':lead.status==='contacted'?'trial':'pending'}>
                      {lead.status==='new'?'รอติดต่อ':lead.status==='contacted'?'ติดต่อแล้ว':lead.status==='account_opened'?(lead.lead_type==='existing_port'?'ยืนยันสิทธิ์แล้ว':'เปิดพอร์ตแล้ว'):lead.status}
                    </Status>
                    <button className="account-secondary" onClick={async()=>{try{await navigator.clipboard.writeText(`${lead.full_name} | โทร: ${lead.phone}${lead.line_id?` | LINE: ${lead.line_id}`:''}${lead.account_no?` | เลขพอร์ต: ${lead.account_no}`:''}`);setMessage(`คัดลอกข้อมูลติดต่อของ ${lead.full_name} แล้ว`);}catch{}}}>
                      <Copy size={14}/> คัดลอกติดต่อ
                    </button>
                    {!isBrokerStaff&&lead.member_id&&(
                      <>
                        <button
                          type="button"
                          className="account-primary"
                          onClick={()=>review({
                            endpoint:'/api/admin/partner-leads',
                            body:{id:lead.id,action:'approve-free-vip',days:30,targetThb:4000,commissionThb:4000,notes:`Owner เปิด VIP +30 วันทันทีให้ ${lead.full_name} (${lead.broker_name})`},
                            title:'⚡ เปิด VIP +30 วันทันที (ไม่ต้องส่งโค้ด)',
                            detail:`ต่ออายุสิทธิ์ PRO VIP เข้าบัญชี LINE "${lead.member_display_name||lead.full_name}" 30 วันทันทีโดยไม่ต้องก๊อปโค้ดให้ลูกค้ากรอก`,
                            memberName:lead.full_name,
                          })}
                        >
                          <Zap size={14}/> เปิด VIP +30 วันทันที
                        </button>
                        <button className="account-secondary" onClick={()=>review({body:{action:'link-partner-broker',memberId:lead.member_id,broker:lead.broker_id==='003'?'PI':lead.broker_id==='022'?'TRINITY':lead.broker_id==='050'?'ASL':'OTHER',accountNo:lead.account_no||lead.phone||'00000',targetThb:4000,note:`Partner Lead ${lead.broker_name}`},title:'ยืนยันพอร์ต & ผูกบัญชี',detail:`ผูกพอร์ต บล.${lead.broker_name} (${lead.account_no||'ข้อมูล Lead'}) เข้ากับบัญชี LINE นี้ พร้อมเกณฑ์ค่าคอม 4,000 บาท/เดือน`,memberName:lead.full_name})}>
                          <ShieldCheck size={14}/> ยืนยันพอร์ต &amp; ผูกบัญชี
                        </button>
                        <button type="button" className="account-secondary" onClick={()=>setSelected(lead.member_id)}>
                          จัดการ / ออกโค้ดทันที
                        </button>
                      </>
                    )}
                    {!isBrokerStaff&&!lead.member_id&&(
                      <button
                        type="button"
                        className="account-secondary"
                        onClick={async()=>{
                          const origin=typeof window!=='undefined'?window.location.origin:'https://app.nugaom.com';
                          const text=`สวัสดีครับคุณ ${lead.full_name}\nรบกวนเข้าเว็บ ${origin}/account แล้วกดปุ่ม "เข้าใช้ด้วย LINE" 1 ครั้ง ก่อนแจ้งชื่อ LINE กลับมาให้แอดมินเปิดสิทธิ์ / ออกโค้ด VIP ให้นะครับ`;
                          try{await navigator.clipboard.writeText(text);setMessage(`📋 ยังไม่ผูก LINE: คัดลอกวิธีล็อกอินส่งให้ ${lead.full_name} แล้ว`);}catch{setMessage(`ลูกค้ารายนี้ (${lead.full_name}) ยังไม่ได้เข้าสู่ระบบ LINE (/account) จึงยังออกโค้ดผูกบัญชีไม่ได้`);}
                        }}
                      >
                        <Copy size={14}/> ยังไม่ผูก LINE (คัดลอกวิธีแจ้งลูกค้า)
                      </button>
                    )}
                    {lead.status==='new'&&<button className="account-primary" onClick={async()=>{await fetch('/api/admin/partner-leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:lead.id,status:'contacted'})});partnerLeads.reload();}}>ทำเครื่องหมาย: ติดต่อแล้ว</button>}
                    {lead.status==='contacted'&&<button className="account-primary" onClick={async()=>{await fetch('/api/admin/partner-leads',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:lead.id,status:'account_opened'})});partnerLeads.reload();}}>ทำเครื่องหมาย: {lead.lead_type==='existing_port'?(isBrokerStaff?'ตรวจพอร์ตแล้ว (รอ Owner อนุมัติ)':'ยืนยันสิทธิ์ VIP สำเร็จ'):'เปิดพอร์ตสำเร็จ'}</button>}
                  </div>
                </article>;
              })}
            </div>
            {!(partnerLeads.data.leads||[]).length&&<p className="account-empty">ไม่พบรายการในตัวกรองนี้</p>}
          </>}
        </section>}
        {tab==='affiliates'&&<AdminAffiliates />}
        {tab==='research'&&<AdminResearch />}
        {tab==='audit'&&<section className="account-card"><SectionTitle title="ประวัติรายการ" detail="ดูว่าใครจัดการสิทธิและเครดิตให้ลูกค้าคนไหน เมื่อไร" onRefresh={audit.reload} loading={audit.loading}/><ResourceNotice resource={audit}/>{audit.data&&<><AuditList events={audit.data.events}/><Pager data={audit.data} onPage={setAuditPage} loading={audit.loading}/></>}</section>}
        {tab==='system'&&<><section className="account-card"><SectionTitle title="สถานะระบบและจุดที่ต้องแก้" detail={`อัปเดต ${date(system.data?.updatedAt)}`} onRefresh={system.reload} loading={system.loading}/><ResourceNotice resource={system}/>{system.data&&<SystemPanel system={system.data}/>}</section><AdminEodSync /></>}
      </main>
    </div><footer className="account-footer"><span>© 2026 Nugaom AI Pick</span><span>ข้อมูลนี้เปิดให้เฉพาะผู้ดูแลที่กำหนดในระบบ</span></footer>
    {selected&&<MemberDialog key={selected} id={selected} version={detailVersion} message={message} onClose={()=>setSelected(null)} onReview={review}/>}
    {draft&&<ReviewDialog key={draft.body.operationId} draft={draft} busy={busy} error={error} onClose={()=>{setDraft(null);setError('');}} onConfirm={act}/>}
  </div>;
}
