import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {transformSync} from 'next/dist/build/swc/index.js';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {monitorRow,MARKET_LABELS} from './view.mjs';
// Compile the actual small UI components, including their logo fallback, with
// Next's bundled transform. CSS class names are retained for structural checks.
function component(file) {
 const path=new URL(file,import.meta.url),nativeRequire=createRequire(path);
 const source=readFileSync(path,'utf8').replace(/import styles from ['"].*?\.css['"];?/g,"const styles=new Proxy({}, {get:(_t,key)=>String(key)});");
 const compiled=transformSync(source,{jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}}).code;
 const module={exports:{}};
 new Function('require','module','exports',compiled)(name=>name.endsWith('.jsx')?component(new URL(name,path).href):nativeRequire(name),module,module.exports);
 return module.exports;
}
const Table=component('../components/monitor/market-table.jsx').default;
const Cards=component('../components/monitor/opportunity-cards.jsx').default;
const Logo=component('../components/monitor/instrument-logo.jsx').default;
const RecordDetails=component('../components/monitor/trade-record.jsx').TradeRecordDetails;
const DecisionPlan=component('../components/dr/decision-desk.jsx').DecisionPlan;
const {ThaiScreenerTable,filterThaiRows}=component('../components/thai/thai-screener-dashboard.jsx');
const Radar=component('../components/dr/dr-strategy-radar.jsx').default;
const {MarketScanner}=component('../components/workspace/workspace-features.jsx');
const {default:ThaiWorkspaceNav,THAI_VIEWS,thaiViewForHash}=component('../components/thai/thai-workspace-nav.jsx');
test('Thai workspace exposes stable deep links, one selected view and a reachable research link',()=>{
 for(const view of THAI_VIEWS.filter(v=>!v.isRoute)){
  const html=renderToStaticMarkup(React.createElement(ThaiWorkspaceNav,{view:view.id,symbol:'PTT'}));
  const navigation=html.match(/<nav\b[\s\S]*?<\/nav>/g);
  assert.equal(navigation.length,1);
  assert.equal((navigation[0].match(/aria-current="location"/g)??[]).length,1);
  for(const target of THAI_VIEWS)assert.ok(html.includes(`href="${target.hash}"`));
  assert.equal(thaiViewForHash(view.hash),view.id);
  assert.ok(html.includes('Research'));assert.ok(html.includes('PTT'));
 }
 assert.equal(thaiViewForHash('#section-overview'),'stage2');
});
test('compact Thai table keeps chart and plan identities while revealing optional metrics only when requested',()=>{
 const row={symbol:'PTT',market:'thai',section:'SET100',score:8,stage:2,status:'available',criteria:[],rsi:62,pe:9,rvol:2,plan:{entry:30,stopLoss:28,minimumTarget:35,stopPercent:7},planFrame:'4H'};
 const compact=renderToStaticMarkup(React.createElement(ThaiScreenerTable,{rows:[row],showMetrics:false}));
 const detailed=renderToStaticMarkup(React.createElement(ThaiScreenerTable,{rows:[row],showMetrics:true}));
 for(const html of [compact,detailed]){assert.ok(html.includes('ดูกราฟ PTT'));assert.ok(html.includes('30 / 28 / 35'));}
 for(const label of ['RSI14','P/E / Div%','RVOL / RS vs SET']){assert.ok(!compact.includes(label));assert.ok(detailed.includes(label));}
});
test('restored Radar renders only its market tools and one canonical ledger; the style scanner retains both styles',()=>{
 for(const market of ['thai','dr']){
  const html=renderToStaticMarkup(React.createElement(Radar,{currentMarket:market,signalAccess:false}));
  assert.ok(html.includes(market==='thai'?'Thai Strategy Radar':'DR Strategy Radar'));
  assert.equal(html.includes('หุ้นไทย Scanner (SET Picks)'),market==='thai');
  assert.equal(html.includes('DR80 Scanner (DR Picks)'),market==='dr');
  assert.equal(html.includes('Indicative &amp; Arbitrage Bridge'),market==='dr');
  assert.equal(html.split('id="section-results"').length-1,1);
  assert.ok(html.includes('สแกนตามสไตล์ (Swing / EOD)'));
 }
 const html=renderToStaticMarkup(React.createElement(MarketScanner,{asset:{symbol:'PTT',id:'thai'},market:{id:'thai'},favorites:[]}));
 for(const text of ['เลือกสไตล์การสแกน','Swing Trading','EOD / Position','4H','scanner-search-label','type="search"','CPALL','BDMS','ADVANC','/instrument-logos/thai/PTT.png'])assert.ok(html.includes(text),text);
 assert.ok(!html.includes('Scalping / Daytrade'));
 assert.ok(!html.includes('AAPL80'));
 const drScannerHtml=renderToStaticMarkup(React.createElement(MarketScanner,{asset:{symbol:'NVDA80',id:'dr'},market:{id:'dr'},favorites:[]}));
 for(const drImg of ['/instrument-logos/dr/NVDA80.png','/instrument-logos/dr/AAPL80.png','/instrument-logos/dr/TSLA80.png'])assert.ok(drScannerHtml.includes(drImg),drImg);
});
const now=Date.parse('2026-10-15T15:00:00Z');
const row={symbol:'NTES',name:'NETEASE INC-ADR',kind:'stock_cfd',status:'READY',price:100,latestBar:now/1000-900,receivedAt:now,bars:100,stale:false,side:null,monitorPlan:{entry:100,side:'LONG',status:'WAITING'}};
test('Thai table preserves accessible favorites, exact chart action and honest missing values; filters never treat missing fundamentals as cheap',()=>{
 const rows=[{symbol:'PTT',name:'PTT',market:'thai',section:'SET100',score:8,criteria:[],stage:2,status:'available',templatePass:true,pe:9,dividendPercent:6,rsi:60,rvol:2,rs:{outperforming:true,excessReturnPercent:5}},
 {symbol:'AOT',name:'AOT',market:'thai',section:'SET100',score:null,criteria:[],stage:null,status:'unavailable',pe:null,dividendPercent:null,rsi:null,rvol:null}];
 const html=renderToStaticMarkup(React.createElement(ThaiScreenerTable,{rows,favorites:['PTT'],selectedSymbol:'PTT'}));
 for(const copy of ['ดูกราฟ PTT','เลิกติดตาม PTT','8/8','/instrument-logos/thai/PTT.png','ประวัติไม่ครบ'])assert.ok(html.includes(copy),copy);
 assert.deepEqual(filterThaiRows(rows,{preset:'dividend'}).map(r=>r.symbol),['PTT']);assert.deepEqual(filterThaiRows(rows,{peMax:15}).map(r=>r.symbol),['PTT']);assert.equal(filterThaiRows(rows,{preset:'orb'}).length,0);
 assert.deepEqual(filterThaiRows(rows,{savedOnly:true,favorites:['AOT']}).map(r=>r.symbol),['AOT']);
});
test('decision card renders canonical net-cost levels and risk sizing without implying an entered trade',()=>{
 const plan={signalEligible:true,entry:100,entryBasis:101,stopLoss:97,minimumTarget:110,netRiskPerUnit:4.5,stopPercent:4,friction:{assumptions:{commissionPercent:0.06,marketFeePercent:0.005,commissionVatPercent:7,slippagePercent:0.15}}};
 const candidate={market:'thai',symbol:'PTT',name:'PTT',mode:'breakout',category:'waiting',price:100,relativeVolume:1.2,trigger:{breakout:101},plan,checks:[{label:'D1 ขาขึ้น',passed:true},{label:'4H ทะลุกรอบ',passed:false}]};
 const html=renderToStaticMarkup(React.createElement(DecisionPlan,{row:candidate,capital:'50000',riskBudget:'1000',lotSize:'100'}));
 for(const value of ['รอเงื่อนไขครบ','ระดับเข้าแผน','Stop โครงสร้าง','TP1 · ขาย 50%','200 หุ้น','20,200','900','แบ่ง TP1 100','Gap','0.15'])assert.ok(html.includes(value),value);
 assert.ok(!html.includes('ซื้อทันที'));const zero=renderToStaticMarkup(React.createElement(DecisionPlan,{row:candidate,capital:'100',riskBudget:'10',lotSize:'100'}));assert.ok(zero.includes('งบยังไม่พอ'));assert.ok(!zero.includes('200 หุ้น'));
});
test('real table component renders NTES target touch with accessible button and truthful time/price labels',()=>{
 const r=monitorRow(row,'us','connected',now),html=renderToStaticMarkup(React.createElement(Table,{rows:[r],selected:{market:'us',symbol:'NTES'}}));
 for(const copy of ['NTES','NETEASE','US CFD','ราคาเข้า / ระยะห่าง','แตะระดับราคา','รอเงื่อนไขครบ','Delayed','ปิดแท่ง 15m','ประเมิน','รับ'])assert.ok(html.includes(copy),copy);
 assert.ok(html.includes('tabindex="0"'));assert.ok(html.includes('aria-selected="true"'));assert.ok(html.includes('<button'));assert.ok(!html.includes('Real-time'));assert.ok(!html.includes('เข้าเงื่อนไขแล้ว'));
});
test('real component renders simultaneous groups and textual abnormal state, no color-only signal',()=>{
 const rows=[monitorRow({...row,side:'LONG',monitorPlan:{...row.monitorPlan,status:'OPEN'}},'thai','server',now),monitorRow({...row,symbol:'S50',status:'UNAVAILABLE'},'tfex','server',now),monitorRow({...row,symbol:'NTES',latestBar:null,price:null,monitorPlan:null},'us','stale',now)];
 const html=renderToStaticMarkup(React.createElement(Table,{rows}));assert.equal((html.split('<tbody>')[1].match(/<tr/g)||[]).length,3);assert.ok(html.includes('เข้าเงื่อนไขแล้ว'));assert.ok(html.includes('ตรวจเงื่อนไขไม่ได้'));assert.ok(html.includes('Unavailable'));assert.ok(html.includes('ยังไม่มีแผน'));assert.ok(html.includes('TFEX'));
});

test('MVP cards show real score breakdown, direction and selected accessible chart action',()=>{
 const pick=monitorRow({...row,side:'LONG',ranking:{score:82,factors:[{label:'แนวโน้ม',points:30,max:30}]}},'us','connected',now);
 const html=renderToStaticMarkup(React.createElement(Cards,{rows:[pick],selected:{symbol:'NTES',market:'us'}}));
 for(const copy of ['82','/100','LONG','ที่มาคะแนน','30/30','เปิดกราฟ NTES คะแนน 82 จาก 100','aria-pressed="true"','image-stock/NTES.png','ไม่ใช่โอกาสชนะ'])assert.ok(html.includes(copy),copy);
});
test('MVP has explicit empty/loading/member states and no sample picks',()=>{
 for(const [props,copy] of [[{},'ยังไม่มีสินทรัพย์ผ่านเกณฑ์'],[{loading:true},'กำลังจัดอันดับ'],[{locked:true},'เข้าสู่ระบบสมาชิก'],[{unavailable:true},'รอข้อมูลที่พร้อมประเมิน']]){
  const html=renderToStaticMarkup(React.createElement(Cards,props));assert.ok(html.includes(copy));assert.ok(!html.includes('/100'));assert.ok(!html.includes('<img'));
 }
});
test('unknown logo stays a local monogram and known logo uses no-referrer without secrets',async()=>{
 const {existsSync}=await import('node:fs');
 const {LOCAL_INSTRUMENT_LOGOS}=await import('../markets/local-logos.mjs');
 const unknown=renderToStaticMarkup(React.createElement(Logo,{asset:{market:'us',symbol:'UNKNOWN.a'}}));assert.ok(!unknown.includes('<img'));assert.ok(unknown.includes('UN'));
 const known=renderToStaticMarkup(React.createElement(Logo,{asset:{market:'thai',symbol:'PTT'}}));assert.ok(known.includes('/instrument-logos/thai/PTT.png'));assert.ok(known.includes('referrerPolicy="no-referrer"'));assert.ok(!known.includes('apikey'));
 for(const sym of ['NVDA80','BYDCOM80','POPMART80','XIAOMI80','SONY80','SPACEX80','CBRS80','CNRE80','ZJINNO80']){
  const drLogo=renderToStaticMarkup(React.createElement(Logo,{asset:{market:'dr',symbol:sym}}));
  assert.ok(drLogo.includes(`/instrument-logos/dr/${sym}.png`),sym);
 }
 for(const [key,entry] of Object.entries(LOCAL_INSTRUMENT_LOGOS)){
  assert.ok(existsSync(new URL(`../../public${entry.url}`,import.meta.url)),`Missing asset for ${key}: ${entry.url}`);
 }
});
test('actual record details show entry, exit, timeline, counted state and same ledger summary',()=>{
  const t={id:'exact-record',market:'us',symbol:'NTES',side:'SHORT',status:'CLOSED',publishedAt:now,entryTime:now/1000+900,exitTime:now/1000+1800,trigger:100,stop:105,plan:{entry:100,stop:105,target:90},exit:90,reason:'TP',netR:2};
  const html=renderToStaticMarkup(React.createElement(RecordDetails,{reference:{ledger:'daytrade'},data:{record:t,rule:'daytrade-trend-15m-v1',summary:{closed:1,winRate:100,averageR:2,review:0}}}));
  for(const copy of ['exact-record','NTES','SHORT','นับในสถิติแล้ว 1 ไม้','Exit 90','ถึง TP · ปิดไม้','หนึ่งไม้มีหลายแจ้งเตือนได้','สถิติจากบันทึกชุดเดียวกัน'])assert.ok(html.includes(copy),copy);
  const review=renderToStaticMarkup(React.createElement(RecordDetails,{reference:{ledger:'daytrade'},data:{record:{...t,status:'REVIEW',exitTime:null,netR:null},summary:{closed:0,review:1}}}));
  assert.ok(review.includes('ยังไม่นับในสถิติไม้ปิด'));assert.ok(!review.includes('นับในสถิติแล้ว 1 ไม้'));
});
test('enabled legacy Swing shell renders with centralized audio state, without a missing speechState variable',()=>{
  const path=new URL('../components/signals/signal-desk.jsx',import.meta.url),nativeRequire=createRequire(path);
  const source=readFileSync(path,'utf8').replace(/import DaytradePanel from .*?;/,"const DaytradePanel=()=>null;").replace(/import \{useMonitor\} from .*?;/,"const useMonitor=()=>({audio:'blocked'});")+"\nexport {LegacySignalDesk};";
  const compiled=transformSync(source,{jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}}).code;
  const module={exports:{}};new Function('require','module','exports',compiled)(nativeRequire,module,module.exports);
  const html=renderToStaticMarkup(React.createElement(module.exports.LegacySignalDesk,{marketId:'thai',memberId:'fixture',rights:{capabilities:{autoPickFeed:true}}}));
  assert.ok(html.includes('อุปกรณ์ยังเล่นเสียงไม่ได้'));assert.ok(html.includes('กดเปิดเสียงที่แถบบนอีกครั้ง'));assert.ok(html.includes('สแกนและติดตามสัญญาณ'));
});
test('Thai workspace nav omits duplicate 3-broker tab and unified Backtest hub renders honest EOD backtest metrics',()=>{
  assert.ok(!THAI_VIEWS.some(v=>v.id==='portfolio'));
  const navHtml=renderToStaticMarkup(React.createElement(ThaiWorkspaceNav,{view:'stage2',symbol:'PTT'}));
  assert.ok(!navHtml.includes('เปิดพอร์ต 3 โบรกเกอร์'));
  assert.ok(navHtml.includes('Backtest &amp; ผลงาน'));
  const BacktestHub=component('../components/signals/backtest-performance-hub.jsx').default;
  const fixture={basis:'backtest-in-sample',validated:false,costMode:'real',costPct:0.1,symbols:8,from:'2026-08-01',to:'2026-11-20',closed:12,wins:8,losses:4,winRate:66.7,cagrPct:23.3,netReturnPct:18.4,avgWinPct:6.4,avgLossPct:3.2,avgReturnPct:2.4,netRr:2.0,payoffRatio:2.0,profitFactor:2.1,expectancyR:0.55,netReturnR:6.6,maxDrawdownR:2.1,maxDrawdownPct:8.1,calmarRatio:2.86,maxConsecLosses:3,avgHoldDays:7.5,oos:{from:'2026-05-01',closed:6,winRate:73.0,profitFactor:2.21,cagrPct:38.5},strategyNote:'คัดเฉพาะหุ้นไทย Stage 2 ขาขึ้น',winRateContext:'Win Rate 66.7% ผ่านเกณฑ์',trades:[
    {symbol:'PTT',market:'thai',setup:'SMC_SWEEP',status:'WIN',stage:'TP2_RUNNER',signalAt:'2026-11-01',enteredAt:'2026-11-02',exitedAt:'2026-11-10',entry:32,sl:30.5,tp1:34,tp2:35,exit:35,netR:1.87,returnPct:8.78,analysisNote:'Stage 2 · SMC Sweep',outcomeNote:'ชนเป้าหลัก TP2'},
    {symbol:'ADVANC',market:'thai',setup:'PULLBACK',status:'LOSS',stage:'SL_HIT',signalAt:'2026-10-15',enteredAt:'2026-10-16',exitedAt:'2026-10-20',entry:280,sl:270,tp1:293.5,tp2:300,exit:270,netR:-1.17,returnPct:-4.17,analysisNote:'ย่อแตะ EMA20',outcomeNote:'หลุด SL ตามแผน'},
  ]};
  const hubHtml=renderToStaticMarkup(React.createElement(BacktestHub,{fixedMarket:'thai',initialTrackRecord:fixture}));
  for(const text of ['Quant Lab 2 สไตล์','บันทึกเดินหน้า (Forward Ledger)','ไม่ใช่ผลเทรดจริงในอนาคต','66.7%','2.10','+23.3%','2.86','73.0%','PTT','ADVANC','สวิงทำรอบ','ถือรันเทรนด์','SMC Sweep 10D','ค่าคอมจริง 0.05%/ฝั่ง','เผื่อ Slippage (0.25%)','Copy สรุป Quant','โหลดการ์ด PNG','/playbook?market=thai']){
    assert.ok(hubHtml.includes(text),text);
  }
  const MarketHeatmap=component('../components/market-command/market-sector-heatmap.jsx').default;
  const hmHtml=renderToStaticMarkup(React.createElement(MarketHeatmap,{market:'thai',rows:[{symbol:'GUNKUL',price:2.32,changePercent:5.37,change5dPct:7.1,change20dPct:14.2,rvol:2.1,score:6,stage:2},{symbol:'ADVANC',price:329,changePercent:1.23,sector:'สื่อสาร & อิเล็กฯ',score:7,stage:2}]}));
  for(const text of ['SET Sector Heatmap','GUNKUL','ADVANC','วันนี้ (1D %)','1 สัปดาห์ (5D %)','1 เดือน (20D %)','วอลุ่มเข้า (RVOL)','+3% นำตลาด (1)','ค้นหาหุ้นหรือกลุ่ม']){
    assert.ok(hmHtml.includes(text),text);
  }
  const UsCompare=component('../components/us/us-compare-lab.jsx').default;
  const cmpHtml=renderToStaticMarkup(React.createElement(UsCompare,{initialSymbols:['NVDA','AMD'],initialRows:[{symbol:'NVDA',name:'NVIDIA',price:149.2,changePercent:1.5,healthScore:75,rsRating:80,riskPercent:4.5,spreadPercent:0.08,stage:2},{symbol:'AMD',name:'AMD Inc',price:160.1,changePercent:-0.4,healthScore:65,rsRating:72,riskPercent:5.1,spreadPercent:0.1,stage:2}],liveFxRate:34.5}));
  for(const text of ['US Head-to-Head','Momentum (RS)','Stage Health','52W Strength','R:R Plan','Spread Quality']){
    assert.ok(cmpHtml.includes(text),text);
  }
  const ChartToolbox=component('../components/workspace/chart-toolbox.jsx').default;
  const tbxHtml=renderToStaticMarkup(React.createElement(ChartToolbox,{
    asset:{id:'thai',symbol:'PTT'},
    bars:[],
    analysis:null,
    tradePlan:null,
    freshness:'recent',
    latestDay:'2026-11-25',
    timeframe:'1D',
    indicators:{ema20:true},
    onToggleIndicator:()=>{},
    onOpenAutomation:()=>{},
  }));
  for(const text of ['CONNECTED TOOLBOX','PTT','/risk?market=thai&amp;symbol=PTT','/research?symbol=PTT','/backtest?market=thai','ภาพรวม &amp; แนวรับต้าน']){
    assert.ok(tbxHtml.includes(text),text);
  }
  const AnalysisRail=component('../components/workspace/analysis-rail.jsx').default;
  const railHtml=renderToStaticMarkup(React.createElement(AnalysisRail,{
    asset:{id:'thai',symbol:'PTT'},
    analysis:{price:32.5,support:31,resistance:35,ema20:32,ema50:30.5,rsi14:58,macdHistogram:0.12,trend:'up',events:[{label:'ยืนเหนือ EMA20',tone:'up'}],levels:{period:'week',rrPlan:{entry:32.5,stop:31,target:35.5,blocked:false}}},
    tradePlan:null,
    tradePlanState:'idle',
    aiState:'idle',
    aiResult:null,
    sourceState:'available',
    barsCount:200,
    latestDay:'2026-11-25',
    timeframe:'1D',
    freshness:'recent',
    onOpenAutomation:()=>{},
    onRunAiScan:()=>{},
  }));
  for(const text of ['AI CHART SCAN','AI สแกนกราฟ PTT สด','สรุปทรงกราฟ (มือใหม่)','ดูโซนแนวรับตรงไหน?','ถ้าผิดทางคัทตรงไหน?','จุดเสี่ยงที่ต้องระวัง']){
    assert.ok(railHtml.includes(text),text);
  }
  const drRailHtml=renderToStaticMarkup(React.createElement(AnalysisRail,{
    asset:{id:'dr',symbol:'AAPL80'},
    analysis:{price:11.95,support:11.17,resistance:12.07,ema20:11.78,ema50:11.46,rsi14:57,macdHistogram:-0.005,trend:'up',events:[],levels:{period:'week'}},
    marketContext:{mode:'dr_xray',region:'us',hasNightSession:true,sessionStatus:{badge:'🟢 เปิดตลาดรอบกลางวัน (08:00–16:30 น.)'},underlying:{symbol:'AAPL',price:232.5,changePct:1.2,currency:'USD',marketState:'REGULAR'},fx:{pair:'USD/THB',rate:34.5,changePct:0.35,wind:{label:'🌬️ บาทอ่อน · ลมส่งหนุน DR',note:'เงินบาทอ่อนค่า'}},fairValueThb:8.02,premiumPct:1.1,spreadStatus:{tone:'neutral',label:'🟢 ใกล้เคียงมูลค่าหุ้นแม่'}},
    sourceState:'available',barsCount:376,latestDay:'2026-11-25',timeframe:'1D',freshness:'recent',
  }));
  for(const text of ['DR X-RAY','AI สแกน DR X-Ray AAPL80','หุ้นแม่ต่างประเทศ','ลมส่งค่าเงินบาท','รอบกลางวัน vs รอบค่ำ']){
    assert.ok(drRailHtml.includes(text),text);
  }
  const usRailHtml=renderToStaticMarkup(React.createElement(AnalysisRail,{
    asset:{id:'us',symbol:'NVDA'},
    analysis:{price:149.3,support:146.8,resistance:231.7,ema20:169.6,ema50:191.4,rsi14:37.4,macdHistogram:-0.67,trend:'down',events:[],levels:{period:'week'}},
    marketContext:{mode:'us_wallstreet',consensus:{targetMean:185,upsidePct:23.9,analystCount:42,counts:{buy:38,hold:3,sell:1}},range52w:{high:210,low:95,pctFromHigh:-28.9,positionPct:47},rsVsSpy:{stock20dPct:-4.2,spy20dPct:1.1,excess20dPct:-5.3},earnings:{date:'2026-12-08',daysUntil:12,isSoon:true},usdThbRate:34.5},
    sourceState:'available',barsCount:755,latestDay:'2026-11-25',timeframe:'1D',freshness:'recent',
  }));
  for(const text of ['WALL STREET RADAR','AI สแกน Wall Street NVDA','เป้า Wall Street','ระยะห่างไฮ 52 สัปดาห์','แรงเทียบ S&amp;P 500']){
    assert.ok(usRailHtml.includes(text),text);
  }
});

test('WorkspaceSidebar streamlines customer menu without dead overview label and renders working Watchlist modal',()=>{
  const {WorkspaceSidebar,WatchlistModalPanel}=component('../components/workspace/workspace-hub.jsx');
  const sidebarHtml=renderToStaticMarkup(React.createElement(WorkspaceSidebar,{marketId:'dr',activeNav:'scanner',favoriteCount:2,onNavigate:()=>{},mobileScanView:'dr-scanner',mobileActiveView:'dr-scanner',mobileViews:[]}));
  assert.ok(!sidebarHtml.includes('แดชบอร์ดภาพรวมตลาด'));
  const dock=sidebarHtml.match(/<nav[^>]*aria-label="เมนูหลักบนมือถือ"[\s\S]*?<\/nav>/)?.[0];
  assert.ok(dock);
  assert.deepEqual([...dock.matchAll(/<span>([^<]+)<\/span>/g)].map(match=>match[1]),['ผลสแกน','กราฟราคา','หุ้นโปรด','เข้า LINE','เครื่องมือ']);
  assert.match(dock,/aria-current="location"[^>]*>[\s\S]*?ผลสแกน/);
  for(const label of ['ทางลัดเครื่องมือประจำตลาด','เครื่องมือด่วนประจำวัน','ค้นหาสินทรัพย์ 5 ตลาด','Watchlist (หุ้นโปรด)','สแกน Swing / EOD','กราฟเทคนิค &amp; AI','หนุ่มนักออม 2R Risk']){
    assert.ok(sidebarHtml.includes(label),label);
  }
  const watchHtml=renderToStaticMarkup(React.createElement(WatchlistModalPanel,{
    market:{id:'dr',label:'DR หุ้นโลก'},
    favorites:['AAPL80','NVDA'],
    onSelect:()=>{},
    onToggleFavorite:()=>{},
    onOpenSearch:()=>{},
  }));
  for(const copy of ['AAPL80','NVDA','ดูกราฟ','เปิดหน้าตลาด']){
    assert.ok(watchHtml.includes(copy),copy);
  }
});

test('Hydrogen workbench renders interactive engine tabs, 2R simulator, and zero customer-facing Webull branding',()=>{
  const HydrogenWorkbench=component('../components/landing/hydrogen-workbench.jsx').default;
  const html=renderToStaticMarkup(React.createElement(HydrogenWorkbench));
  for(const text of ['HYDROGEN ENGINE // INTERACTIVE WORKBENCH','Thai Stage 2','DR80 Bridge','US Real-Time','EMA20 &gt; 50 &gt; 100']){
    assert.ok(html.includes(text),text);
  }
  assert.ok(!/webull/i.test(html));
  const UsNav=component('../components/us/us-workspace-nav.jsx').default;
  const usHtml=renderToStaticMarkup(React.createElement(UsNav,{activeTab:'focus',symbol:'NVDA'}));
  assert.ok(usHtml.includes('หุ้นสหรัฐฯ และ ETF'));
  assert.ok(!/webull/i.test(usHtml));
  const DrNav=component('../components/dr/dr-workspace-nav.jsx').default;
  const drHtml=renderToStaticMarkup(React.createElement(DrNav,{activeTab:'decision',symbol:'AAPL80'}));
  assert.ok(drHtml.includes('ราคา DR และหุ้นอ้างอิง'));
  assert.ok(!/webull/i.test(drHtml));
});

test('Landing hero replaces geometric robot with Nugaom tossing real verified stock logos out of stock bag',async ()=>{
  const {existsSync}=await import('node:fs');
  const {default:LandingHero,HERO_STOCK_WAVES}=component('../components/landing/landing-robot.jsx');
  const html=renderToStaticMarkup(React.createElement(LandingHero));
  for(const text of ['น้องหนุ่มนักออม','STOCK BAG','NUGAOM STOCK BAG','โยนหุ้นชุดถัดไป','NVDA80','PTT','/instrument-logos/dr/NVDA80.png','/instrument-logos/thai/PTT.png']){
    assert.ok(html.includes(text),text);
  }
  assert.ok(!html.includes('หุ่นยนต์'));
  for(const wave of HERO_STOCK_WAVES){
    for(const item of wave){
      assert.ok(existsSync(new URL(`../../public${item.logo}`,import.meta.url)),`Missing hero bag logo ${item.logo}`);
    }
  }
});

test('AdminConsole simplifies Super Admin sidebar into 4 focused hubs without coaches or manual signal clutter',()=>{
  const AdminConsole=component('../components/admin/admin-console.jsx').default;
  const ownerHtml=renderToStaticMarkup(React.createElement(AdminConsole,{initialBrokerRole:null,initialAffiliateOnly:false}));
  for(const label of ['📊 งานวันนี้ &amp; ภาพรวม','👥 ลูกค้า &amp; ออกโค้ด VIP','💳 เงินเข้า &amp; คอม 30%','⚙️ ระบบ &amp; ประวัติ']){
    assert.ok(ownerHtml.includes(label),label);
  }
  assert.ok(!ownerHtml.includes('ค้นหาสมาชิก &amp; ออกโค้ด VIP'));
  assert.ok(!ownerHtml.includes('พอร์ตโค้ช'));
  assert.ok(!ownerHtml.includes('ส่งโพย &amp; สัญญาณ'));
  const brokerHtml=renderToStaticMarkup(React.createElement(AdminConsole,{initialBrokerRole:{brokerId:'050',brokerName:'ASL Securities (บล.เอเอสแอล)',isSuper:false,brokerTeam:'kaija'},initialAffiliateOnly:false}));
  assert.ok(brokerHtml.includes('ลูกค้า ASL Securities (บล.เอเอสแอล)'));
  assert.ok(!brokerHtml.includes('💳 เงินเข้า &amp; คอม 30%'));
});

test('Thai, DR, and US workspace navs and SentPlaybookBanner all expose direct synced Playbook tracking links',()=>{
  const ThaiNav=component('../components/thai/thai-workspace-nav.jsx').default;
  const DrNav=component('../components/dr/dr-workspace-nav.jsx').default;
  const UsNav=component('../components/us/us-workspace-nav.jsx').default;
  const SentPlaybookBanner=component('../components/playbook/sent-playbook-banner.jsx').default;
  const thaiHtml=renderToStaticMarkup(React.createElement(ThaiNav,{view:'stage2',symbol:'PTT'}));
  const drHtml=renderToStaticMarkup(React.createElement(DrNav,{activeTab:'dr-scanner',symbol:'AAPL80'}));
  const usHtml=renderToStaticMarkup(React.createElement(UsNav,{activeTab:'focus',symbol:'NVDA'}));
  assert.ok(thaiHtml.includes('/playbook?market=thai'),'Thai nav missing /playbook?market=thai');
  assert.ok(drHtml.includes('/playbook?market=dr'),'DR nav missing /playbook?market=dr');
  assert.ok(usHtml.includes('/playbook?market=us'),'US nav missing /playbook?market=us');
  for(const m of ['thai','dr','us']){
    const bannerHtml=renderToStaticMarkup(React.createElement(SentPlaybookBanner,{market:m,enabled:false}));
    assert.ok(bannerHtml.includes(`/playbook?market=${m}`),`SentPlaybookBanner missing playbook link for ${m}`);
    assert.ok(bannerHtml.includes(`/backtest?market=${m}`),`SentPlaybookBanner missing backtest link for ${m}`);
  }
});
