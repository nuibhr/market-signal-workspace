import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
import React from 'react';
import {renderToString} from 'react-dom/server';
test('authenticated account overview renders its Pro tools and package section without missing icon errors',async()=>{
 const result=await build({entryPoints:['src/components/account/account-page.jsx'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',jsx:'automatic',logLevel:'silent'});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{const value=createRequire(import.meta.url)(name);return name==='next/image'?value.default:value;},module,module.exports);
 const Account=module.exports.default;
 const markup=renderToString(React.createElement(Account,{initialData:{configured:true,account:{id:'fixture',displayName:'Fixture member',portfolioStatus:'verified'},rights:{tier:'subscriber',label:'สมาชิก',planName:'Pro',expiresAt:'2026-11-21T00:00:00Z',capabilities:{manualDailyScan:true},limits:{dailyScanSymbols:8}},aiQuota:{freeRemaining:50,freeLimit:50},billing:{configured:false}}}));
 assert.match(markup,/Fixture member/);assert.match(markup,/บริหารความเสี่ยง/);assert.match(markup,/แพ็กเกจและน้องนักออม/);assert.match(markup,/50 \/ 50 ครั้งวันนี้/);
 assert.ok(markup.indexOf('สถานะบัญชี')<markup.indexOf('แพ็กเกจและน้องนักออม'),'Status card renders before BillingPanel');
 assert.ok(!markup.includes('/admin')&&!markup.includes('เข้าสู่ระบบผู้ดูแล'),'Normal member must not see admin links');
 assert.match(markup,/เปิดพอร์ต VIP ฟรี/);
 assert.match(markup,/ทดลอง 7 วัน/);
 assert.match(markup,/DR Arbitrage Fair Value/);
 assert.match(markup,/Backtest กฎ 2R · TFEX S50/);
 assert.match(markup,/ค่าคอม ≥ ฿4,000/);
 assert.ok(!markup.includes('account-progress-track'),'Partner commission gauge must be removed');
});
test('customer account has no portfolio enrollment CTA or broker number form and displays the selected-market cap',async()=>{
 const result=await build({entryPoints:['src/components/account/account-page.jsx'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',jsx:'automatic',logLevel:'silent'});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{const value=createRequire(import.meta.url)(name);return name==='next/image'?value.default:value;},module,module.exports);
 const markup=renderToString(React.createElement(module.exports.default,{initialData:{configured:true,account:{id:'fixture',displayName:'Fixture',portfolioStatus:'none'},rights:{tier:'subscriber',planId:'starter',label:'Starter',capabilities:{manualDailyScan:true},limits:{dailyScanSymbols:8}},aiQuota:null,billing:{configured:false}}}));
 assert.ok(!markup.includes('แจ้งเลขพอร์ตหุ้น'));assert.ok(!markup.includes('BROKERAGE ACCOUNT'));assert.ok(!markup.includes('เลขบัญชีซื้อขายหลักทรัพย์'));assert.match(markup,/3 หุ้น \/ ครั้ง/);
 assert.ok(!markup.includes('/admin'));
});
test('admin and broker staff accounts see their /admin portal link while guests do not',async()=>{
 const result=await build({entryPoints:['src/components/account/account-page.jsx'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',jsx:'automatic',logLevel:'silent'});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{const value=createRequire(import.meta.url)(name);return name==='next/image'?value.default:value;},module,module.exports);
 const Account=module.exports.default;
 const guestMarkup=renderToString(React.createElement(Account,{initialData:{configured:true,account:null,rights:{tier:'guest',label:'ยังไม่เข้าสู่ระบบ',markets:[],capabilities:{},limits:{}},billing:{configured:false}}}));
 assert.ok(!guestMarkup.includes('/admin')&&!guestMarkup.includes('เข้าสู่ระบบผู้ดูแล'));
 assert.match(guestMarkup,/แพ็กเกจและน้องนักออม/);
 const staffMarkup=renderToString(React.createElement(Account,{initialData:{configured:true,account:{id:'staff',displayName:'Officer',brokerStaff:true},rights:{tier:'onboarding',label:'สมาชิกใหม่',markets:[],capabilities:{},limits:{}},billing:{configured:false}}}));
 assert.match(staffMarkup,/href="\/admin"/);assert.match(staffMarkup,/พอร์ทัลเจ้าหน้าที่ บล\./);
});
test('TFEX customer terminal renders after BYOK removal and contains no broker credential controls',async()=>{
 const result=await build({entryPoints:['src/components/tfex/tfex-terminal.jsx'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',jsx:'automatic',logLevel:'silent',plugins:[{name:'styles',setup(b){b.onResolve({filter:/\.module\.css$/},a=>({path:a.path,namespace:'styles'}));b.onLoad({filter:/.*/,namespace:'styles'},()=>({contents:'export default {};',loader:'js'}));}}]});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
 const markup=renderToString(React.createElement(module.exports.default,{selectedSymbol:'S50Z26',onSelect:()=>{}}));
 assert.match(markup,/READ-ONLY/);
 assert.match(markup,/Trade Journal/);
 assert.match(markup,/Interactive Payoff Lab/);
 for(const text of ['BYOK','App Secret','App ID','SETTRADE OPEN API GATEWAY','ต่อโบรค'])assert.ok(!markup.includes(text),text);
});
test('TraderPlaza renders Guest Preview and Wardrobe CTA cleanly without hard auth wall',async()=>{
 const result=await build({entryPoints:['src/components/community/trader-plaza.jsx'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',jsx:'automatic',logLevel:'silent',plugins:[{name:'styles',setup(b){b.onResolve({filter:/\.module\.css$/},a=>({path:a.path,namespace:'styles'}));b.onLoad({filter:/.*/,namespace:'styles'},()=>({contents:'export default {};',loader:'js'}));}}]});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{const value=createRequire(import.meta.url)(name);return name==='next/image'?value.default:value;},module,module.exports);
 const markup=renderToString(React.createElement(module.exports.default,{initialSnapshot:{
  timeOfDay:'night',
  viewer:{authenticated:false,memberId:null,displayName:null,tier:'guest',planId:null,planName:'ผู้เยี่ยมชม',isVip:false,canInteract:false,canPost:false,isTeam:false,isAdmin:false,appearance:{character:'short',costume:'traveler',pose:'standing',pet:'cat',title:'นักเดินทางตลาดหุ้น',alias:'',bubble:''},hasSavedAvatar:false,days:0,level:1,progress:0,remaining:3,checkedInToday:false,referralCode:null},
  stalls:[{id:'thai',label:'ซุ้มหุ้นไทย',short:'SET / mai',accent:'#34d399',x:13,y:40,href:'/thai',name:'หุ้นไทย',description:'แลกเปลี่ยนมุมมองหุ้นไทย',locked:false,unread:0,messageCount:4}],
  residents:[],
  ideasPreview:[],
  hotSymbols:[{symbol:'PTT',market:'thai',count:3}],
  stats:{totalMembers:10,activeResidents:5,totalIdeas:2,totalComments:4},
 }}));
 assert.match(markup,/ลานนักเทรด/);
 assert.match(markup,/ลองแต่งตัวละครฟรี/);
 assert.match(markup,/GM หนุ่ย/);
 assert.match(markup,/ซุ้มหุ้นไทย/);
});
test('AdminPayments and AdminConsole render Stripe payment ledger and grouped navigation cleanly',async()=>{
 for(const entry of ['src/components/admin/admin-payments.jsx','src/components/admin/admin-console.jsx']){
  const result=await build({entryPoints:[entry],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',jsx:'automatic',logLevel:'silent',plugins:[{name:'styles',setup(b){b.onResolve({filter:/\.module\.css$/},a=>({path:a.path,namespace:'styles'}));b.onLoad({filter:/.*/,namespace:'styles'},()=>({contents:'export default {};',loader:'js'}));}}]});
  const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{const value=createRequire(import.meta.url)(name);return name==='next/image'?value.default:value;},module,module.exports);
  const markup=renderToString(React.createElement(module.exports.default,entry.includes('admin-console')?{}:{onSelectMember:()=>{}}));
  assert.ok(markup.length>100);
 }
});
test('Thai and DR Radar have no nested customer portfolio tab',async()=>{
 const result=await build({entryPoints:['src/components/dr/dr-strategy-radar.jsx'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external',jsx:'automatic',logLevel:'silent',plugins:[{name:'styles',setup(b){b.onResolve({filter:/\.module\.css$/},a=>({path:a.path,namespace:'styles'}));b.onLoad({filter:/.*/,namespace:'styles'},()=>({contents:'export default {};',loader:'js'}));}}]});
 const module={exports:{}};new Function('require','module','exports',result.outputFiles[0].text)(name=>{const value=createRequire(import.meta.url)(name);return name==='next/image'?value.default:value;},module,module.exports);
 for(const currentMarket of ['thai','dr']){
  const markup=renderToString(React.createElement(module.exports.default,{currentMarket,signalAccess:false,visible:false}));
  assert.ok(!markup.includes('ALGO_EQ'));assert.ok(!markup.includes('App Secret'));assert.ok(!markup.includes('พอร์ต &amp; API'));
 }
});
