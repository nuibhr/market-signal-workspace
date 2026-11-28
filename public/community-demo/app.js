'use strict';
const byId=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tags=['หุ้นไทย','TFEX','คุยทั่วไป'];
const jobs=['นักสำรวจ','นักธนู','นักปราชญ์','นักเวท','อัศวิน','นักเล่นแร่'];
const bodies=['ผมสั้น','ผมเปีย'];
const skins=['ชุดนักเดินทาง','ชุดนักปราชญ์','ชุดอัศวิน'];
const seed=[
 ['KTB หลุดแนวรับ ดูอะไรต่อดี?','จอมยุทธ์กราฟ',0,0],
 ['ใกล้หมดอายุสัญญา TFEX ดูตรงไหน?','ลมเหนือ',1,1],
 ['ใครมีวิธีจดบันทึกหลังเทรดบ้าง?','มะลิถือยาว',2,2]
].map(([title,author,tag,job],i)=>({id:'sample'+i,title,author,tag,job,skin:i,body:i%2,mine:false,claimed:i===2,replies:i===2?[{author:'GM หนุ่ย',gm:true,text:'ผมเริ่มจากจดเหตุผลก่อนเข้า แล้วกลับมาเทียบกับสิ่งที่เกิดขึ้นหลังปิดสถานะครับ'}]:[]}));
const key='nugaom-courtyard-demo-1';
let state={profile:{name:'',tier:159,job:0,skin:0,body:0},rooms:seed};
try{const saved=JSON.parse(localStorage.getItem(key));if(saved?.profile && Array.isArray(saved.rooms))state=saved}catch{}
let gm=false,tab='all';
function persist(){try{localStorage.setItem(key,JSON.stringify(state))}catch{byId('warn').textContent='เบราว์เซอร์นี้บันทึกข้อมูลไม่ได้ ข้อมูลจะอยู่จนกว่าจะปิดหน้า'}}
const alias=()=>state.profile.name||'นักเดินทาง';
const status=r=>r.replies.some(p=>p.gm)?'GM ตอบแล้ว':r.claimed?'GM รับเรื่องแล้ว':'รอ GM';
const badge=i=>'<span class="tag '+(['','tf','other'][i])+'">'+tags[i]+'</span>';
function avatar(body,skin){
 const character=body===1?'braid':'short';
 const costume=['traveler','scholar','knight'][skin]||'traveler';
 return '<span class="figure"><img class="sprite" alt="" src="/community/costumes/'+character+'-'+costume+'-standing.webp"></span>';
}
function person(r){return r.mine?state.profile:r}
function render(){
 byId('who').textContent=gm?'ผู้ดูแลลาน · GM หนุ่ย':alias()+' · '+jobs[state.profile.job];
 byId('role').textContent=gm?'กลับเป็นสมาชิก':'ทดลองเป็น GM';
 byId('gear').hidden=gm;byId('new').hidden=gm;
 const buttons=[['all','ทุกห้อง'],gm?['queue','คิวรอตอบ']:['mine','ห้องของฉัน']];
 byId('tabs').innerHTML=buttons.map(([id,t])=>'<button data-tab="'+id+'" aria-pressed="'+(tab===id)+'">'+t+'</button>').join('');
 const visible=state.rooms.filter(r=>tab==='all'||(tab==='mine'?r.mine:status(r)!=='GM ตอบแล้ว'));
 byId('rooms').innerHTML=visible.map(r=>'<button class="card" data-id="'+esc(r.id)+'"><span class="row">'+badge(r.tag)+'<span class="status">'+status(r)+'</span></span><strong>'+esc(r.title)+'</strong><span class="meta">'+esc(r.mine?alias():r.author)+' · '+r.replies.length+' คำตอบ</span></button>').join('')||'<p class="empty">'+(tab==='mine'?'เมื่อเปิดห้อง คำถามของคุณจะอยู่ที่นี่':'GM ตอบครบทุกห้องแล้ว')+'</p>';
 const slots=[[21,65],[76,59],[52,93]];
 byId('map').innerHTML=state.rooms.slice(0,3).map((r,i)=>{const p=person(r);return '<button class="pin" data-id="'+esc(r.id)+'" style="left:'+slots[i][0]+'%;top:'+slots[i][1]+'%"><span class="bubble">'+esc(r.title.length>37?r.title.slice(0,36)+'…':r.title)+'</span>'+avatar(p.body,p.skin)+'<em>'+esc(r.mine?alias():r.author)+'</em></button>'}).join('');
}
function panel(title,markup){byId('dt').textContent=title;byId('body').innerHTML=markup;if(!byId('modal').open)byId('modal').showModal();byId('modal').scrollTop=0}
function options(values,selected){return values.map((v,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+esc(v)+'</option>').join('')}
function wardrobe(next){
 const p={...state.profile};
 panel('แต่งตัวละคร','<form id="profile"><div class="herochar"><span id="preview"></span><strong id="costume"></strong></div><label>นามแฝง<input required maxlength="24" id="alias" placeholder="ชื่อที่ใช้ในลาน" value="'+esc(p.name)+'"></label><label>แพ็กเกจทดลอง<select id="tier"><option value="159">159 บาท / เดือน</option><option value="399">399 บาท / เดือน</option></select></label><div class="pair"><label>ตัวละคร<select id="bodyType"></select></label><label>อาชีพ<select id="job"></select></label><label>ชุดที่สวม<select id="skin"></select></label></div><button class="action save">บันทึกตัวละคร</button></form>');
 byId('tier').value=p.tier;
 function draw(){byId('preview').innerHTML=avatar(p.body,p.skin);byId('costume').textContent=jobs[p.job]+' · '+skins[p.skin]}
 function choices(){const pro=p.tier===399;p.job=p.job<(pro?6:3)?p.job:0;p.skin=p.skin<(pro?3:2)?p.skin:0;byId('job').innerHTML=options(jobs.slice(0,pro?6:3),p.job);byId('skin').innerHTML=options(skins.slice(0,pro?3:2),p.skin);draw()}
 byId('bodyType').innerHTML=options(bodies,p.body||0);byId('bodyType').onchange=e=>{p.body=Number(e.target.value);draw()};
 choices();byId('tier').onchange=e=>{p.tier=Number(e.target.value);choices()};
 for(const k of ['job','skin'])byId(k).onchange=e=>{p[k]=Number(e.target.value);draw()};
 byId('profile').onsubmit=e=>{e.preventDefault();p.name=byId('alias').value.trim();if(!p.name){byId('alias').value='';byId('alias').reportValidity();return}state.profile=p;persist();render();if(next)next();else byId('modal').close()};
}
function newRoom(){
 if(!state.profile.name){wardrobe(newRoom);return}
 panel('เปิดห้องถาม','<form id="ask"><label>คำถามบนป้าย<textarea id="question" rows="3" maxlength="110" required placeholder="อยากชวนคุยเรื่องอะไร?"></textarea></label><label>หัวข้อ<select id="tag">'+options(tags,0)+'</select></label><button class="action save">เปิดห้องในลาน</button></form>');
 byId('ask').onsubmit=e=>{e.preventDefault();const title=byId('question').value.trim();if(!title){byId('question').value='';byId('question').reportValidity();return}const r={id:crypto.randomUUID(),title,author:alias(),tag:Number(byId('tag').value),mine:true,claimed:false,replies:[]};state.rooms.unshift(r);tab='mine';persist();render();room(r)};
}
function room(r){
 panel(r.title,'<div class="row">'+badge(r.tag)+'<span class="status">'+status(r)+'</span></div><p class="meta">เปิดโดย '+esc(r.mine?alias():r.author)+'</p>'+r.replies.map(p=>'<div class="post"><small>'+esc(p.author)+'</small><p>'+esc(p.text)+'</p></div>').join('')+(r.replies.length?'':'<p class="empty">ยังไม่มีคำตอบในห้องนี้</p>')+(gm&&!r.claimed?'<button id="claim">รับเรื่องนี้</button>':'')+'<form id="respond"><label>ตอบในชื่อ '+esc(gm?'GM หนุ่ย':alias())+'<textarea rows="2" id="message" required maxlength="1600"></textarea></label><button class="action save">ส่งคำตอบ</button></form>');
 if(byId('claim'))byId('claim').onclick=()=>{r.claimed=true;persist();render();room(r)};
 byId('respond').onsubmit=e=>{e.preventDefault();const message=byId('message').value.trim();if(!message){byId('message').value='';byId('message').reportValidity();return}const send=()=>{r.replies.push({author:gm?'GM หนุ่ย':alias(),gm,text:message});if(gm)r.claimed=true;persist();render();room(r)};if(!gm&&!state.profile.name)wardrobe(send);else send()};
}
byId('role').onclick=()=>{gm=!gm;tab=gm?'queue':'mine';render()};
byId('gear').onclick=()=>wardrobe();byId('new').onclick=newRoom;byId('close').onclick=()=>byId('modal').close();
byId('tabs').onclick=e=>{const b=e.target.closest('[data-tab]');if(b){tab=b.dataset.tab;render()}};
for(const id of ['rooms','map'])byId(id).onclick=e=>{const b=e.target.closest('[data-id]');if(b)room(state.rooms.find(r=>r.id===b.dataset.id))};
render();
