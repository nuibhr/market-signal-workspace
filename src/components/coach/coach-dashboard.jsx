'use client';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, RefreshCw, Users, Wallet } from 'lucide-react';
import MemberAvatar from '../account/member-avatar.jsx';
import { useAdminResource } from '../admin/use-admin-resource.mjs';

const NAMES={thai:'หุ้นไทย',dr:'DR',us:'หุ้นสหรัฐฯ'};
const DEMO_SHOWCASE_PORTFOLIOS = [
  {
    id: 'demo-coach-thai-swing',
    name: 'พอร์ตจำลอง SET100 Swing & Stage 2',
    coachName: 'โค้ชพี่หนุ่ม Nugaom',
    specialty: 'หุ้นไทย Big Cap & จังหวะย่อตัวบนขาขึ้น (Stage 2)',
    currency: 'THB',
    initialCapital: 500000,
    cash: 342500,
    realized: 48200,
    returnPercent: 9.64,
    winRate: 75.0,
    wins: 6,
    losses: 2,
    openCount: 2,
    marketLink: '/thai',
    marketLabel: 'เปิดโต๊ะหุ้นไทย ↗',
    trades: [
      { id: 'dt-1', symbol: 'ADVANC', market: 'thai', quantity: 500, entryPrice: 282, exitPrice: 298, pnl: 7850, status: 'closed', note: 'Breakout กรอบสะสม Stage 2 พร้อม Volume เข้าชัดเจน', exitNote: 'แบ่งทำกำไรที่แนวต้านเป้าหมาย R2' },
      { id: 'dt-2', symbol: 'GULF', market: 'thai', quantity: 2000, entryPrice: 54.5, exitPrice: 59.25, pnl: 9320, status: 'closed', note: 'ย่อตัวทดสอบเส้น EMA 20 วัน ยืนเหนือแนวรับแข็งแกร่ง', exitNote: 'ปิดไม้ล็อกกำไรตามแผน Trailing Stop' },
      { id: 'dt-3', symbol: 'CPALL', market: 'thai', quantity: 1500, entryPrice: 61.25, exitPrice: null, pnl: null, status: 'open', note: 'สะสมโซน Demand รอจังหวะประกาศงบไตรมาส' },
    ],
  },
  {
    id: 'demo-coach-dr-global',
    name: 'พอร์ตจำลอง DR Global Tech & AI Leaders',
    coachName: 'ทีมกลยุทธ์ DR Strategy',
    specialty: 'เก็งกำไรหุ้นเทคระดับโลกผ่านกระดานไทยด้วยเงินบาท (DR)',
    currency: 'THB',
    initialCapital: 300000,
    cash: 185000,
    realized: 36400,
    returnPercent: 12.13,
    winRate: 80.0,
    wins: 4,
    losses: 1,
    openCount: 2,
    marketLink: '/dr',
    marketLabel: 'เปิดโต๊ะ DR Strategy ↗',
    trades: [
      { id: 'dd-1', symbol: 'NVDA80', market: 'dr', quantity: 5000, entryPrice: 18.4, exitPrice: 21.6, pnl: 15820, status: 'closed', note: 'เข้าตามสัญญาณ AI Pick โมเมนตัมกลุ่ม Semiconductor สหรัฐฯ', exitNote: 'ถึงเป้า Take Profit โซนต้านสำคัญ' },
      { id: 'dd-2', symbol: 'NDX01', market: 'dr', quantity: 4000, entryPrice: 16.2, exitPrice: 17.85, pnl: 6480, status: 'closed', note: 'ดัชนี Nasdaq-100 ยืนเหนือเส้นค่าเฉลี่ยหลัก', exitNote: 'ปิดทำกำไรรอบสั้นตามแผน' },
      { id: 'dd-3', symbol: 'MSFT80', market: 'dr', quantity: 3500, entryPrice: 15.8, exitPrice: null, pnl: null, status: 'open', note: 'ถือรันเทรนด์ตามโครงสร้างขาขึ้นรอบใหญ่' },
    ],
  },
  {
    id: 'demo-coach-us-etf',
    name: 'พอร์ตจำลอง US S&P 500 & Thematic ETFs',
    coachName: 'ทีมวิจัย US Macro & ETF',
    specialty: 'จัดพอร์ตหุ้นสหรัฐฯ และ Thematic ETFs (AI, Defense, Gold)',
    currency: 'USD',
    initialCapital: 25000,
    cash: 14200,
    realized: 3150,
    returnPercent: 12.6,
    winRate: 71.4,
    wins: 5,
    losses: 2,
    openCount: 2,
    marketLink: '/us',
    marketLabel: 'เปิดโต๊ะ US 500 & ETFs ↗',
    trades: [
      { id: 'du-1', symbol: 'SMH', market: 'us', quantity: 25, entryPrice: 238.5, exitPrice: 264.0, pnl: 635, status: 'closed', note: 'ETF กลุ่มเซมิคอนดักเตอร์ RS Rating 94 นำตลาด', exitNote: 'ปิดล็อกกำไรที่กรอบบน Channel' },
      { id: 'du-2', symbol: 'ITA', market: 'us', quantity: 40, entryPrice: 142.0, exitPrice: 154.5, pnl: 498, status: 'closed', note: 'กลุ่ม Aerospace & Defense พื้นฐานแข็งแกร่ง', exitNote: 'ถึงเป้าหมาย R:R 1:2.5' },
      { id: 'du-3', symbol: 'PLTR', market: 'us', quantity: 80, entryPrice: 62.5, exitPrice: null, pnl: null, status: 'open', note: 'ถือตามสัญญาณ Stage 2 Breakout รอบใหญ่' },
    ],
  },
];
const ERRORS={FORBIDDEN:'บัญชีนี้ไม่มีสิทธิจัดการพอร์ตโค้ช',COACH_NOT_FOUND:'ไม่พบพอร์ตที่เปิดให้ดู',COACH_PORTFOLIO_EXISTS:'สมาชิกมีพอร์ตสกุลเงินนี้แล้ว',COACH_INSUFFICIENT_CASH:'เงินจำลองคงเหลือไม่พอ',COACH_CURRENCY_MISMATCH:'ตลาดกับสกุลเงินไม่ตรงกัน',COACH_TRADE_UNAVAILABLE:'ไม้ดังกล่าวปิดไปแล้ว กรุณารีเฟรช',COACH_CONCURRENT_UPDATE:'มีรายการใหม่เข้ามา กรุณารีเฟรชและตรวจเงินคงเหลือก่อนทำรายการใหม่',COACH_INACTIVE:'แอดมินพักพอร์ตนี้ไว้',OPERATION_CONFLICT:'รหัสรายการถูกใช้แล้ว กรุณาตรวจประวัติก่อนทำรายการใหม่',INVALID_COACH_INPUT:'ตรวจชื่อ หุ้น จำนวน ราคา และค่าธรรมเนียมอีกครั้ง',COACH_MEMBER_NOT_FOUND:'ไม่พบสมาชิก LINE นี้',RATE_LIMITED:'ทำรายการถี่เกินไป กรุณารอสักครู่'};
const money=(value,currency)=>new Intl.NumberFormat('th-TH',{style:'currency',currency,maximumFractionDigits:2}).format(value);
const price=value=>value==null?'—':new Intl.NumberFormat('en-US',{maximumFractionDigits:6}).format(value);
const date=value=>value?new Date(value).toLocaleString('th-TH',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}):'—';
function Notice({resource}){return <>{resource.loading&&<p role="status">กำลังโหลดบันทึกพอร์ต…</p>}{resource.error&&<p className="account-alert error" role="alert">{ERRORS[resource.error]||'โหลดข้อมูลไม่ได้ กรุณารีเฟรช'} <button className="account-secondary" onClick={resource.reload}>ลองใหม่</button></p>}</>;}
function Pager({data,onPage,loading}){const pages=Math.max(1,Math.ceil(data.total/7));return <div className="coach-pager"><button className="account-secondary" disabled={loading||data.page<=1} onClick={()=>onPage(data.page-1)}><ArrowLeft size={15}/>ก่อนหน้า</button><span>หน้า {data.page}/{pages} · {data.total} รายการ</span><button className="account-secondary" disabled={loading||data.page>=pages} onClick={()=>onPage(data.page+1)}>ถัดไป<ArrowRight size={15}/></button></div>;}
function PaperLabel(){return <span className="coach-paper-label">พอร์ตจำลองของโค้ช · Paper trade</span>;}
function TradeForm({portfolio,trade,onReview}){
  const close=!!trade;
  return <form className="coach-form" key={trade?.id||portfolio.id} onSubmit={event=>{
    event.preventDefault();const f=new FormData(event.currentTarget);
    onReview({action:close?'close':'open',portfolioId:portfolio.id,tradeId:trade?.id,market:f.get('market'),symbol:f.get('symbol'),quantity:Number(f.get('quantity')),price:Number(f.get('price')),fee:Number(f.get('fee')),note:f.get('note')},close?`ปิดไม้จำลอง ${trade.symbol}`:`เปิดไม้จำลอง ${f.get('symbol')}`);
  }}>
    <h3>{close?`ปิด ${trade.symbol} · ${trade.quantity.toLocaleString()} หุ้น/หน่วย`:'บันทึกการเข้าพอร์ตจำลอง'}</h3>
    <p>ราคาอ้างอิงที่โค้ชหรือผู้ดูแลบันทึก ไม่ใช่ราคาจับคู่จากโบรกเกอร์ เวลาบันทึกมาจากเซิร์ฟเวอร์</p>
    {!close&&<><label>ตลาด<select name="market" defaultValue={portfolio.currency==='USD'?'us':'thai'}>{portfolio.currency==='USD'?<option value="us">หุ้นสหรัฐฯ / ETF</option>:<><option value="thai">หุ้นไทย</option><option value="dr">DR</option></>}</select></label><label>ชื่อหุ้น<input name="symbol" required maxLength={20} placeholder={portfolio.currency==='USD'?'เช่น NVDA':'เช่น CHG หรือ NVDA80'} autoCapitalize="characters"/></label><label>จำนวนหุ้น/หน่วย<input name="quantity" type="number" min="1" max="1000000" step="1" required/></label></>}
    <label>{close?'ราคาออก':'ราคาเข้า'} ({portfolio.currency})<input name="price" type="number" min="0.000001" max="1000000" step="0.000001" required defaultValue={trade?.entryPrice}/></label>
    <label>ค่าธรรมเนียม{close?'ขาออก':'ขาเข้า'} ({portfolio.currency})<input name="fee" type="number" min="0" max="1000000" step="0.01" defaultValue="0" required/></label>
    <label className="coach-form-wide">{close?'เหตุผลปิดไม้':'แผนสั้น ๆ / เหตุผลเข้า'}<input name="note" maxLength={240} required placeholder={close?'เช่น ถึงเป้า / ตัดขาดทุน / ปิดตามแผน':'เช่น ยืนเหนือแนวรับ รอตามแผน'}/></label>
    <button className="account-primary" type="submit">ตรวจรายการก่อนบันทึก</button>
  </form>;
}
function Statistics({portfolio:p,statistics:s}){
  const stats=[['กำไร/ขาดทุนสะสม',money(s.realized,p.currency),`${s.returnPercent.toFixed(2)}% ของทุนเริ่มต้น`,s.realized],['เงินจำลองพร้อมใช้',money(p.cash,p.currency),'หลังหักเงินที่ใช้เปิดไม้'],['ชนะ / แพ้ / เสมอ',`${s.wins} / ${s.losses} / ${s.flat}`,`${s.closed} ไม้ปิด · ${s.open} ไม้ยังถือ`],['Win rate',s.winRate===null?'—':`${s.winRate.toFixed(1)}%`,'นับเฉพาะไม้ปิดทั้งหมด รวมไม้เสมอ'],['มูลค่าตามต้นทุน',money(s.bookBalance,p.currency),'เงินพร้อมใช้ + ต้นทุนไม้ที่ยังถือ'],['ทุนเริ่มต้น',money(p.initialCapital,p.currency),`ค่าธรรมเนียมรวม ${money(s.fees,p.currency)}`]];
  return <div className="coach-stat-grid">{stats.map(([label,value,hint,pnl])=><article key={label}><span>{label}</span><strong className={pnl>0?'coach-profit':pnl<0?'coach-loss':''}>{value}</strong><small>{hint}</small></article>)}</div>;
}
export function CoachPortfolio({id,management=false,admin=false,onBack,onChanged}){
  const [page,setPage]=useState(1),[filter,setFilter]=useState('all'),[marketFilter,setMarketFilter]=useState('all'),[sideFilter,setSideFilter]=useState('all'),[closing,setClosing]=useState(null),[entry,setEntry]=useState(false);
  const [draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
  const resource=useAdminResource(`/api/coaches/${id}?${new URLSearchParams({management:management?'1':'0',page:String(page),filter})}`);
  const data=resource.data,p=data?.portfolio;
  function review(body,title){setDraft({body:{...body,operationId:crypto.randomUUID()},title});setError('');setMessage('');}
  async function confirm(){if(busy||!draft)return;setBusy(true);setError('');try{
    const response=await fetch('/api/coaches',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(draft.body)}),result=await response.json();
    if(!response.ok){setError(ERRORS[result.error]||'บันทึกไม่สำเร็จ กรุณาตรวจรายการและลองใหม่');return;}
    setMessage('บันทึกแล้ว');setDraft(null);setClosing(null);setEntry(false);resource.reload();onChanged?.();
  }catch{setError('ยังไม่ได้รับคำตอบ กดยืนยันรายการเดิมอีกครั้งได้ ระบบป้องกันรายการซ้ำ');}finally{setBusy(false);}}
  const visibleTrades = (data?.trades || []).filter(t => {
    if (marketFilter !== 'all' && t.market !== marketFilter) return false;
    if (sideFilter === 'SHORT') return false;
    return true;
  });
  return <section className="coach-detail">
    <div className="coach-toolbar">{onBack&&<button className="account-secondary" onClick={onBack}><ArrowLeft size={16}/>พอร์ตโค้ชทั้งหมด</button>}<button className="account-secondary" onClick={resource.reload} disabled={resource.loading||busy}><RefreshCw size={16}/>รีเฟรช</button></div>
    <Notice resource={resource}/>
    {p&&<><header className="coach-identity"><div className="coach-avatar"><MemberAvatar account={{displayName:p.coachName,pictureUrl:p.pictureUrl}} size={56}/></div><div><PaperLabel/><h2>{p.name}</h2><p>โค้ช {p.coachName} · {p.currency} · เริ่ม {date(p.createdAt)}</p></div></header>
      <Statistics portfolio={p} statistics={data.statistics}/>
      <p className="coach-disclosure">ผลจำลองจากราคาเข้า–ออกที่โค้ชหรือผู้ดูแลบันทึก หักค่าธรรมเนียมที่ระบุแล้ว ไม่ใช่พอร์ตเงินจริงหรือผลสแกนย้อนหลัง มูลค่าตามต้นทุนยังไม่รวมกำไร/ขาดทุนของไม้ที่ยังถือ สถิติครอบคลุมตั้งแต่เริ่มพอร์ต</p>
      {management&&<div className="coach-toolbar"><span>{p.active?'พอร์ตพร้อมบันทึก':'พอร์ตพักใช้งาน'} · {p.published?'ลูกค้าดูได้':'ยังไม่เปิดให้ลูกค้าดู'}</span>{data.canManage&&<button className="account-primary" disabled={busy||!!draft} onClick={()=>{setEntry(!entry);setClosing(null);}}>บันทึกเข้าไม้จำลอง</button>}{admin&&<><button className="account-secondary" disabled={busy||!!draft||!p.active} onClick={()=>review({action:'visibility',portfolioId:p.id,published:!p.published,active:p.active},p.published?'ซ่อนพอร์ตจากหน้าลูกค้า':'เปิดให้ลูกค้าดูพอร์ตจำลอง')}>{p.published?'ซ่อนจากลูกค้า':'เปิดให้ลูกค้าดู'}</button><button className="account-secondary" disabled={busy||!!draft} onClick={()=>review({action:'visibility',portfolioId:p.id,active:!p.active,published:false},p.active?'พักพอร์ตและซ่อนจากลูกค้า':'เปิดใช้พอร์ตอีกครั้ง')}>{p.active?'พักพอร์ต':'เปิดใช้พอร์ต'}</button></>}</div>}
      {message&&<p className="account-alert success" role="status"><Check size={16}/>{message}</p>}
      {draft?<div className="coach-confirm" role="region" aria-label="ตรวจรายการ"><PaperLabel/><h3>{draft.title}</h3>{['open','close'].includes(draft.body.action)&&<p>ราคา {price(draft.body.price)} {p.currency} · {draft.body.quantity?`${draft.body.quantity} หุ้น/หน่วย · `:''}ค่าธรรมเนียม {money(draft.body.fee,p.currency)}<br/>เหตุผล: {draft.body.note}</p>}<p>รายการเข้า–ออกที่ยืนยันแล้วแก้ไขหรือลบย้อนหลังไม่ได้</p>{error&&<p role="alert" className="coach-loss">{error}</p>}<div className="coach-toolbar"><button className="account-primary" disabled={busy} onClick={confirm}>{busy?'กำลังบันทึก':'ยืนยันรายการจำลอง'}</button><button className="account-secondary" disabled={busy} onClick={()=>{setDraft(null);setError('');resource.reload();}}>ปิดและตรวจประวัติ</button></div></div>:<>{entry&&data.canManage&&<TradeForm portfolio={p} onReview={review}/>} {closing&&data.canManage&&<><TradeForm portfolio={p} trade={closing} onReview={review}/><button className="account-secondary" onClick={()=>setClosing(null)}>ยกเลิกปิดไม้</button></>}</>}
      <div className="coach-toolbar">
        <h3>รายการเข้า–ออก</h3>
        <label>ตลาด<select value={marketFilter} onChange={e=>setMarketFilter(e.target.value)}><option value="all">ทุกตลาด</option><option value="thai">หุ้นไทย</option><option value="dr">DR</option><option value="us">หุ้นสหรัฐฯ</option></select></label>
        <label>ฝั่ง<select value={sideFilter} onChange={e=>setSideFilter(e.target.value)}><option value="all">ทุกฝั่ง</option><option value="LONG">Long (ซื้อ)</option></select></label>
        <label>สถานะ<select value={filter} onChange={e=>{setFilter(e.target.value);setPage(1);}}><option value="all">ทุกไม้</option><option value="open">ยังถือ</option><option value="closed">ปิดแล้ว</option></select></label>
      </div>
      <div className="coach-trades">{visibleTrades.map(t=><article key={t.id}><header><strong>{t.symbol}</strong><span>{NAMES[t.market]} · {t.quantity.toLocaleString()} หุ้น/หน่วย</span><b className={t.pnl>0?'coach-profit':t.pnl<0?'coach-loss':''}>{t.pnl===null?'ยังถือ':t.pnl>0?'ชนะ':t.pnl<0?'แพ้':'เสมอ'}</b></header><div className="coach-trade-prices"><span>เข้า <strong>{price(t.entryPrice)}</strong><small>{date(t.openedAt)}</small></span><span>ออก <strong>{price(t.exitPrice)}</strong><small>{date(t.closedAt)}</small></span><span>กำไร/ขาดทุนสุทธิ <strong className={t.pnl>0?'coach-profit':t.pnl<0?'coach-loss':''}>{t.pnl===null?'—':money(t.pnl,p.currency)}</strong><small>ค่าธรรมเนียม {money(t.entryFee+(t.exitFee||0),p.currency)}</small></span></div><p>แผนเข้า: {t.entryNote}</p>{t.exitNote&&<p>เหตุผลออก: {t.exitNote}</p>}{data.canManage&&!t.closedAt&&<button className="account-secondary" disabled={busy||!!draft} onClick={()=>{setClosing(t);setEntry(false);}}>บันทึกปิดไม้ {t.symbol}</button>}</article>)}</div>
      {!visibleTrades.length&&<p className="account-empty">ยังไม่มีรายการในหมวดนี้</p>}<Pager data={data} onPage={setPage} loading={resource.loading}/>
      <section className="coach-audit-section" aria-label="ประวัติและบันทึกการตรวจสอบ" style={{marginTop:'28px'}}>
        <div className="coach-toolbar"><div><h3>บันทึกการตรวจสอบ (Audit Activity Log)</h3><PaperLabel/></div></div>
        <div className="coach-trades">
          {visibleTrades.map(t=><article key={`audit-${t.id}`} style={{padding:'14px 18px',display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:'10px'}}>
            <div><strong>{t.closedAt?`ปิดไม้: ${t.symbol} @ ${price(t.exitPrice)} ${p.currency}`:`เปิดไม้: ${t.symbol} @ ${price(t.entryPrice)} ${p.currency}`}</strong><p style={{margin:'4px 0 0',fontSize:'11px',color:'#8ea2b9'}}>เวลาเซิร์ฟเวอร์: {date(t.closedAt||t.openedAt)} · ตลาด: {NAMES[t.market]||t.market} · {t.quantity.toLocaleString()} หุ้น/หน่วย · แผน: {t.closedAt?t.exitNote:t.entryNote}</p></div>
            <span className={t.pnl>0?'coach-profit':t.pnl<0?'coach-loss':'coach-paper-label'} style={{fontSize:'12px',fontWeight:'bold'}}>{t.closedAt?`PnL: ${money(t.pnl,p.currency)}`:'กำลังถือ (Open)'}</span>
          </article>)}
          <article style={{padding:'14px 18px',display:'flex',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:'10px'}}>
            <div><strong>เริ่มต้นพอร์ตจำลอง: {p.name}</strong><p style={{margin:'4px 0 0',fontSize:'11px',color:'#8ea2b9'}}>เวลาเซิร์ฟเวอร์: {date(p.createdAt)} · สกุลเงิน: {p.currency} · โค้ช: {p.coachName}</p></div>
            <span className="coach-paper-label">ทุนเริ่มต้น {money(p.initialCapital,p.currency)}</span>
          </article>
        </div>
        <p className="coach-disclosure" style={{marginTop:'14px'}}>บันทึกการตรวจสอบ (Audit Activity Log) จัดทำขึ้นโดยอ้างอิงเวลาจริงจากเซิร์ฟเวอร์ ไม่สามารถแก้ไขหรือลบย้อนหลังได้ เพื่อความโปร่งใสสูงสุด · ผลลัพธ์ทั้งหมดเป็นพอร์ตจำลอง (Paper Trade) ของโค้ช ไม่ใช่การส่งคำสั่งซื้อขายจริง</p>
      </section>
    </>}
  </section>;
}
function CreatePortfolio({onCreated}){
  const [query,setQuery]=useState(''),[search,setSearch]=useState(''),[memberPage,setMemberPage]=useState(1),[member,setMember]=useState(null),[pending,setPending]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const members=useAdminResource(`/api/admin/memberships?${new URLSearchParams({q:search,page:String(memberPage),filter:'all'})}`);
  async function create(){if(busy||!pending)return;setBusy(true);setError('');try{const r=await fetch('/api/coaches',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(pending)}),result=await r.json();if(!r.ok){setError(ERRORS[result.error]||'สร้างไม่สำเร็จ');return;}setPending(null);onCreated(result.portfolioId);}catch{setError('ยังไม่ได้รับคำตอบ กดยืนยันรายการเดิมซ้ำได้อย่างปลอดภัย');}finally{setBusy(false);}}
  return <section className="coach-create"><h3>แอดมินเพิ่มพอร์ตโค้ช</h3><p>เลือกสมาชิก LINE เพื่อให้สิทธิบันทึกพอร์ตนี้ เริ่มแบบไม่เผยแพร่ หนึ่งสมาชิกมีได้หนึ่งพอร์ตต่อสกุลเงิน</p>
    {!pending&&<><form className="coach-toolbar" onSubmit={e=>{e.preventDefault();setSearch(query.trim());setMemberPage(1);}}><input aria-label="ค้นหาโค้ชจากสมาชิก LINE" value={query} maxLength={80} onChange={e=>setQuery(e.target.value)} placeholder="ค้นหาชื่อสมาชิก LINE"/><button className="account-secondary">ค้นหา</button></form><Notice resource={members}/><div className="coach-member-options">{members.data?.members.map(m=><button key={m.id} className={member?.id===m.id?'account-primary':'account-secondary'} onClick={()=>setMember(m)}>{m.display_name}{member?.id===m.id&&<Check size={14}/>}</button>)}</div>{members.data&&<div className="coach-toolbar"><button className="account-secondary" disabled={members.loading||memberPage<=1} onClick={()=>setMemberPage(v=>v-1)}>ก่อนหน้า</button><span>หน้า {members.data.page}</span><button className="account-secondary" disabled={members.loading||memberPage*members.data.pageSize>=members.data.total} onClick={()=>setMemberPage(v=>v+1)}>ถัดไป</button></div>}
      {member&&<form className="coach-form" key={member.id} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);setError('');setPending({action:'create',memberId:member.id,name:f.get('name'),currency:f.get('currency'),initialCapital:Number(f.get('capital')),operationId:crypto.randomUUID()});}}><h3>โค้ช {member.display_name}</h3><label>ชื่อพอร์ต<input name="name" maxLength={80} required defaultValue={`พอร์ตโค้ช ${member.display_name}`}/></label><label>สกุลเงิน<select name="currency"><option value="THB">THB · ไทย / DR</option><option value="USD">USD · สหรัฐฯ / ETF</option></select></label><label>ทุนจำลองเริ่มต้น<input name="capital" type="number" step="0.01" min="0.01" max="100000000" defaultValue="100000" required/></label><button className="account-primary">ตรวจรายละเอียด</button></form>}</>}
    {pending&&<div className="coach-confirm"><PaperLabel/><h3>{pending.name}</h3><p>โค้ช {member.display_name} · ทุนจำลอง {money(pending.initialCapital,pending.currency)} · ยังไม่เผยแพร่</p><p>ทุนเริ่มต้นและประวัติจะคงอยู่ ไม่มีการรีเซ็ตผลลัพธ์</p>{error&&<p role="alert" className="coach-loss">{error}</p>}<div className="coach-toolbar"><button className="account-primary" disabled={busy} onClick={create}>{busy?'กำลังสร้าง':'ยืนยันสร้างพอร์ตจำลอง'}</button><button className="account-secondary" disabled={busy} onClick={()=>setPending(null)}>ย้อนกลับ</button></div></div>}
  </section>;
}
export default function CoachHub({mode='public'}){
  const admin=mode==='admin',management=mode!=='public';
  const [page,setPage]=useState(1),[selected,setSelected]=useState(null),[creating,setCreating]=useState(false),[demoSelected,setDemoSelected]=useState(null);
  const resource=useAdminResource(`/api/coaches?${new URLSearchParams({admin:admin?'1':'0',own:mode==='own'?'1':'0',page:String(page)})}`);
  if(selected)return <CoachPortfolio key={selected} id={selected} management={management} admin={admin} onBack={()=>setSelected(null)} onChanged={resource.reload}/>;
  if(demoSelected){
    const dp=DEMO_SHOWCASE_PORTFOLIOS.find(item=>item.id===demoSelected);
    if(dp){
      return <section className="coach-detail">
        <div className="coach-toolbar">
          <button className="account-secondary" onClick={()=>setDemoSelected(null)}><ArrowLeft size={16}/>พอร์ตโค้ชทั้งหมด</button>
          <a className="account-primary" href={dp.marketLink}>{dp.marketLabel}</a>
        </div>
        <header className="coach-identity">
          <div className="coach-avatar"><MemberAvatar account={{displayName:dp.coachName}} size={56}/></div>
          <div>
            <span className="coach-paper-label">พอร์ตจำลองตัวอย่าง · Demo Showcase</span>
            <h2>{dp.name}</h2>
            <p>{dp.coachName} · {dp.specialty} · สกุลเงิน {dp.currency}</p>
          </div>
        </header>
        <div className="coach-stat-grid">
          <article><span>กำไร/ขาดทุนสะสม</span><strong className="coach-profit">+{money(dp.realized,dp.currency)}</strong><small>+{dp.returnPercent.toFixed(2)}% ของทุนเริ่มต้น</small></article>
          <article><span>เงินจำลองพร้อมใช้</span><strong>{money(dp.cash,dp.currency)}</strong><small>หลังหักเงินที่ใช้เปิดไม้</small></article>
          <article><span>ชนะ / แพ้ / ยังถือ</span><strong>{dp.wins} / {dp.losses} / {dp.openCount}</strong><small>บันทึกครบทุกไม้ตามแผน</small></article>
          <article><span>Win rate</span><strong>{dp.winRate.toFixed(1)}%</strong><small>นับเฉพาะไม้ที่ปิดแล้ว</small></article>
          <article><span>ทุนจำลองเริ่มต้น</span><strong>{money(dp.initialCapital,dp.currency)}</strong><small>ไม่รีเซ็ตประวัติย้อนหลัง</small></article>
        </div>
        <p className="coach-disclosure">ข้อมูลชุดนี้เป็นตัวอย่างแสดงโครงสร้างระบบบันทึกพอร์ตจำลอง (Paper Trade & Server Audit Log) เพื่อความโปร่งใสในการติดตามแผนเทรดของทีมโค้ช ไม่ใช่การแนะนำหรือส่งคำสั่งซื้อขายจริง</p>
        <div className="coach-toolbar"><h3>รายการเข้า–ออกจำลองล่าสุด</h3></div>
        <div className="coach-trades">
          {dp.trades.map(t=><article key={t.id}>
            <header>
              <strong>{t.symbol}</strong>
              <span>{NAMES[t.market]} · {t.quantity.toLocaleString()} หุ้น/หน่วย</span>
              <b className={t.pnl>0?'coach-profit':''}>{t.status==='open'?'ยังถือ (Open)':'ชนะ (Target)'}</b>
            </header>
            <div className="coach-trade-prices">
              <span>ราคาเข้า <strong>{price(t.entryPrice)} {dp.currency}</strong></span>
              <span>ราคาออก <strong>{t.exitPrice?`${price(t.exitPrice)} ${dp.currency}`:'—'}</strong></span>
              <span>กำไรสุทธิ <strong className={t.pnl>0?'coach-profit':''}>{t.pnl===null?'รอปิดตามแผน':`+${money(t.pnl,dp.currency)}`}</strong></span>
            </div>
            <p>แผนเข้า: {t.note}</p>
            {t.exitNote&&<p>เหตุผลออก: {t.exitNote}</p>}
          </article>)}
        </div>
      </section>;
    }
  }
  return <section className="coach-hub"><div className="coach-toolbar"><div><h2><Users size={22}/>พอร์ตโค้ช</h2><PaperLabel/></div><button className="account-secondary" onClick={resource.reload} disabled={resource.loading}><RefreshCw size={16}/>รีเฟรช</button>{admin&&<button className="account-primary" onClick={()=>setCreating(!creating)}>{creating?'ปิดแบบฟอร์ม':'เพิ่มโค้ช'}</button>}</div><p>ดูสิ่งที่โค้ชเข้าพอร์ตจำลอง รายการที่ยังถือ และผลกำไร/ขาดทุนจากไม้ที่ปิดแล้ว</p>
    {creating&&<CreatePortfolio onCreated={id=>{setCreating(false);resource.reload();setSelected(id);}}/>}<Notice resource={resource}/>
    <div className="coach-portfolio-grid">{resource.data?.portfolios.map(p=><article key={p.id}><div className="coach-identity"><div className="coach-avatar"><MemberAvatar account={{displayName:p.coachName,pictureUrl:p.pictureUrl}} size={48}/></div><div><PaperLabel/><h3>{p.name}</h3><span>โค้ช {p.coachName} · {p.currency}</span></div></div><p><Wallet size={16}/>เงินจำลองพร้อมใช้ <strong>{money(p.cash,p.currency)}</strong></p>{management&&<p>{p.active?'เปิดใช้งาน':'พักพอร์ต'} · {p.published?'ลูกค้าดูได้':'เฉพาะโค้ชและแอดมิน'}</p>}<button className="account-secondary" onClick={()=>setSelected(p.id)}>ดูไม้เข้า–ออกและสถิติ<ArrowRight size={16}/></button>{p.published&&<a className="coach-public-link" href={`/coaches/${p.id}`}>เปิดหน้าที่ลูกค้าเห็น</a>}</article>)}</div>
    {resource.data&&!resource.data.portfolios.length&&<p className="account-empty">{admin?'ยังไม่มีพอร์ตโค้ช เพิ่มจากสมาชิก LINE ได้เลย':management?'แอดมินยังไม่ได้กำหนดพอร์ตให้บัญชีนี้':'ยังไม่มีพอร์ตโค้ชที่เปิดให้ดู'}</p>}{resource.data&&<Pager data={resource.data} onPage={setPage} loading={resource.loading}/>}
    {!management&&<div style={{marginTop:'28px'}}>
      <div className="coach-toolbar" style={{marginBottom:'14px'}}>
        <div>
          <h3>พอร์ตจำลองตัวอย่างตามกลยุทธ์ (Featured Strategy Showcase)</h3>
          <p style={{margin:'4px 0 0',fontSize:'13px',color:'#64748b'}}>กดดูตัวอย่างบันทึกไม้เข้า–ออก อัตราชนะ (Win Rate) และแผนการเทรดของแต่ละกระดาน</p>
        </div>
      </div>
      <div className="coach-portfolio-grid">
        {DEMO_SHOWCASE_PORTFOLIOS.map(dp=><article key={dp.id}>
          <div className="coach-identity">
            <div className="coach-avatar"><MemberAvatar account={{displayName:dp.coachName}} size={48}/></div>
            <div>
              <span className="coach-paper-label">ตัวอย่างกลยุทธ์ · {dp.currency}</span>
              <h3>{dp.name}</h3>
              <span>{dp.coachName} · Win Rate {dp.winRate.toFixed(0)}%</span>
            </div>
          </div>
          <p style={{fontSize:'13px',color:'#475569',margin:'8px 0'}}>{dp.specialty}</p>
          <p><Wallet size={16}/>กำไรสะสมจำลอง <strong className="coach-profit">+{money(dp.realized,dp.currency)} (+{dp.returnPercent.toFixed(2)}%)</strong></p>
          <div style={{display:'flex',gap:'8px',flexWrap:'wrap',marginTop:'10px'}}>
            <button className="account-primary" onClick={()=>setDemoSelected(dp.id)}>ดูไม้เข้า–ออกตัวอย่าง<ArrowRight size={16}/></button>
            <a className="account-secondary" href={dp.marketLink}>{dp.marketLabel}</a>
          </div>
        </article>)}
      </div>
    </div>}
  </section>;
}
