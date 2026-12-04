import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after,test} from 'node:test';
import {storage,withD1Database} from '../../storage/database.mjs';
import {sharedDatabase} from '../../storage/sqlite.mjs';
import {CITY_RPG_SCHEMA,QUAY_SCHEMA} from './schema.mjs';
import {arenaWindow,refinementOffer,refinementOutcome,rankPicks,RPG_HOUR,RPG_ITEMS} from './rpg-rules.mjs';
import {arenaIndex,arenaPrices,isRpgPreview,presetMetric,rsi14,screenRpg} from './rpg-market.mjs';
import {applyRpgAction,rpgView,settleRpgDay,whaleScans} from './rpg-store.mjs';

const tmp=mkdtempSync(join(tmpdir(),'quay-rpg-test-'));
process.env.STORAGE_PROVIDER='sqlite';
process.env.DATABASE_PATH=join(tmp,'fixture.sqlite');
after(()=>{sharedDatabase().close();rmSync(tmp,{recursive:true,force:true});});
const iso=v=>Date.parse(v+'+07:00');
const start=iso('2026-12-03T09:00:00');
const close=iso('2026-12-03T17:00:00');
const evidence={yahoo:{status:'CONFIRMED',markets:['thai'],evidenceId:'fixture',verifiedAt:'2026-01-01T00:00:00Z',validUntil:'2027-01-01T00:00:00Z'}};
const action=(identity,command,now=start,deps)=>applyRpgAction(identity,{operation:randomUUID(),...command},now,deps);
const reject=(promise,code)=>assert.rejects(promise,{message:code});
async function player(key,guest=false){
  const member=guest?null:{id:key,display_name:key,trial_ends_at:new Date(Date.now()+86400000).toISOString()};
  if(member)await storage.run('INSERT INTO members(id,line_id,display_name,created_at,updated_at,trial_ends_at) VALUES(?,?,?,?,?,?)',
    key,'line-'+key,key,new Date(start).toISOString(),new Date(start).toISOString(),member.trial_ends_at);
  const id=(guest?'g:':'m:')+key;
  await storage.run('INSERT INTO quay_profiles(id,member_id,x,y,last_visit) VALUES(?,?,0,0,?)',id,member?.id??null,start);
  const identity={id,guest,member};
  await rpgView(identity,start,true);
  return identity;
}

test('migration parity, verified Bangkok auction cutoffs, refinement target odds and unique artwork',()=>{
  assert.equal(CITY_RPG_SCHEMA.trim(),readFileSync('deploy/cloudflare/migrations/0038_city_rpg_arena.sql','utf8').trim());
  assert.equal(arenaWindow(start-1).phase,'UPCOMING');
  assert.equal(arenaWindow(start).phase,'OPEN');
  assert.equal(arenaWindow(iso('2026-12-03T09:54:59')).phase,'OPEN');
  assert.equal(arenaWindow(iso('2026-12-03T09:55:00')).phase,'IN_SESSION');
  assert.equal(arenaWindow(close-30*60000).phase,'CLOSING');
  assert.equal(arenaWindow(close).phase,'PENDING');
  assert.equal(arenaWindow(iso('2026-12-07T09:10:00')).phase,'CLOSED');
  assert.equal(arenaWindow(iso('2027-01-04T09:10:00')).phase,'CLOSED');
  const odds=Array.from({length:10},(_,level)=>refinementOffer(level).chance);
  assert.deepEqual(odds,[100,100,100,85,55,40,25,18,12,7]);
  assert.equal(refinementOffer(10),null);
  assert.deepEqual(refinementOutcome(3,85,false),{success:false,protected:false,broken:false,level:3});
  assert.deepEqual(refinementOutcome(6,40,false),{success:false,protected:false,broken:true,level:4});
  assert.deepEqual(refinementOutcome(9,20,true),{success:false,protected:true,broken:false,level:9});
  assert.deepEqual(refinementOutcome(9,20,false),{success:false,protected:false,broken:true,level:0});
  assert.equal(new Set(Object.values(RPG_ITEMS).map(item=>item.icon)).size,7);
});
test('technical presets and the demo boundaries are deterministic',()=>{
  const bars=Array.from({length:60},(_,i)=>({close:100+i,high:101+i,volume:i===59?200:100}));
  assert.equal(presetMetric('TREND_BOW',bars).pass,true);
  assert.equal(presetMetric('VOLUME_LANCE',bars).value,2);
  assert.equal(presetMetric('BREAKOUT_SWORD',bars).pass,false);
  assert.equal(presetMetric('BREAKOUT_SWORD',[...bars.slice(0,-1),{close:200}]).pass,true);
  assert.equal(presetMetric('DIVIDEND_SHIELD',bars,{dividendPercent:6,pe:12}).pass,true);
  assert.equal(presetMetric('DIVIDEND_SHIELD',bars,{dividendPercent:6,pe:-2}).pass,false);
  assert.equal(rsi14(Array.from({length:30},(_,i)=>100-i)),0);
  assert.equal(rsi14(Array(30).fill(75)),50);
  assert.equal(presetMetric('RSI_DAGGER',bars).pass,false);
  const fixture={QUAY_RPG_DEMO:'true',QUAY_PLAYTEST_KEY:'0'.repeat(40),APP_ORIGIN:'http://127.0.0.1:3142',
    DATABASE_PATH:'/tmp/nugaom-quay-playtest-fixture.sqlite',STORAGE_PROVIDER:'sqlite'};
  assert.equal(isRpgPreview(fixture),true);
  assert.equal(isRpgPreview({...fixture,APP_ORIGIN:'https://nugaom.io'}),false);
  assert.equal(isRpgPreview({...fixture,DATABASE_PATH:'/var/lib/nugaom/live.sqlite'}),false);
});
test('shop and refinement are atomic and a protected fail consumes exactly one scroll',async()=>{
  const p=await player('gear',true);
  await reject(action(p,{action:'equip',item:'BREAKOUT_SWORD'}),'RPG_NOT_OWNED');
  await reject(action(p,{action:'buy',item:'DIVIDEND_SHIELD'}),'RPG_ITEM_CLASS_REQUIRED');
  const purchase={action:'buy',item:'BREAKOUT_SWORD',operation:randomUUID()};
  await Promise.all([applyRpgAction(p,purchase,start),applyRpgAction(p,purchase,start)]);
  assert.equal((await rpgView(p,start)).profile.coins,40);
  await reject(applyRpgAction(p,{...purchase,item:'LUCKY_CAT'},start),'RPG_OPERATION_MISMATCH');
  assert.equal((await action(p,{action:'equip',item:'BREAKOUT_SWORD'})).profile.weapon,'BREAKOUT_SWORD');
  assert.equal((await action(p,{action:'buy',item:'LUCKY_CAT'})).profile.coins,10);
  await reject(action(p,{action:'refine'}),'RPG_NO_COINS');
  await storage.run('UPDATE quay_rpg_profiles SET coins=100,refine_level=6,protection_scrolls=1 WHERE profile=?',p.id);
  const refine={action:'refine',protection:true,operation:randomUUID()};
  const [first,second]=await Promise.all([
    applyRpgAction(p,refine,start,{draw:()=>99}),applyRpgAction(p,refine,start,{draw:()=>99}),
  ]);
  assert.deepEqual(first.outcome,second.outcome);
  assert.equal(first.outcome.protected,true);
  assert.equal(second.profile.refine,6);
  assert.equal(second.profile.coins,50);
  assert.equal(second.profile.scrolls,0);
  await reject(action(p,{action:'refine',protection:true}),'RPG_NO_SCROLL');
  assert.equal((await action(p,{action:'refine'},start,{draw:()=>99})).profile.refine,4);
});
test('cat credits active intervals once across tabs and rejects idle, unequipped and repeated claims',async()=>{
  const p=await player('cat',true);
  await action(p,{action:'buy',item:'LUCKY_CAT'});
  await action(p,{action:'equip',item:'LUCKY_CAT'});
  await reject(action(p,{action:'claim'},start+4*RPG_HOUR),'RPG_PET_NOT_READY');
  const beat=now=>applyRpgAction(p,{action:'heartbeat'},now);
  await beat(start);
  await beat(start+2*RPG_HOUR); // A long inactive gap earns nothing.
  const activeAt=start+2*RPG_HOUR;
  for(let step=1;step<=120;step++){
    const at=activeAt+step*30000;
    await Promise.all([beat(at),beat(at)]);
  }
  const finishedAt=activeAt+RPG_HOUR;
  assert.equal((await rpgView(p,finishedAt,true)).profile.petClaim.ready,true);
  const claims=await Promise.allSettled([action(p,{action:'claim'},finishedAt),action(p,{action:'claim'},finishedAt)]);
  assert.equal(claims.filter(result=>result.status==='fulfilled').length,1);
  assert.equal((await rpgView(p,finishedAt,true)).profile.coins,80);
  await reject(action(p,{action:'claim'},finishedAt+2*RPG_HOUR),'RPG_PET_NOT_READY');
});
async function settlement(prefix){
  const keys=await Promise.all(['a','b','c','d'].map(key=>player(prefix+key))),[a,b,c,d]=keys;
  const day='2026-12-03';
  const dependencies={
    loadPrices:async()=>new Map([['PTT',{open:10,close:11,provider:'yahoo'}],['ADVANC',{open:10,close:10.5,provider:'yahoo'}],
      ['CPALL',{open:10,close:9,provider:'yahoo'}]]),loadIndex:async()=>null,
  };
  const submit=(identity,symbol,now)=>action(identity,{action:'pick',symbol,thesis:'เลือกตามแผนและตรวจปริมาณซื้อขาย'},now);
  const both=await Promise.allSettled([submit(a,'PTT',start),submit(a,'ADVANC',start+1000)]);
  assert.equal(both.filter(row=>row.status==='fulfilled').length,1);
  const own=(await rpgView(a,start)).arena.own.symbol;
  await Promise.all([submit(b,own,start+2000),submit(c,'ADVANC',start+3000),submit(d,'CPALL',start+4000)]);
  await reject(submit(d,'PTT',iso('2026-12-03T09:55:00')),'RPG_ROUND_CLOSED');
  await Promise.all(keys.map(p=>action(p,{action:'vote',direction:p.id===d.id?'RED':'GREEN'})));
  assert.equal((await settleRpgDay(day,close-1,dependencies)).status,'CLOSED');
  assert.equal((await settleRpgDay(day,close,{...dependencies,loadPrices:async()=>new Map()})).status,'PRICES_PENDING');
  const final=await Promise.all([settleRpgDay(day,close,dependencies),settleRpgDay(day,close,dependencies)]);
  assert.equal(final.reduce((sum,row)=>sum+row.awarded,0),3);
  assert.equal((await rpgView(a,close)).profile.coins,300);
  assert.equal((await rpgView(b,close)).profile.coins,300);
  assert.equal((await rpgView(c,close)).profile.scrolls,1);
  assert.equal((await rpgView(d,close)).profile.coins,100);
  assert.equal((await rpgView(d,close)).progress.contrarian,0);
  const index=await settleRpgDay(day,close+60000,{...dependencies,loadIndex:async()=>'RED'});
  assert.equal(index.status,'SETTLED');
  assert.equal((await rpgView(d,close)).progress.contrarian,1);
  assert.equal((await rpgView(a,close)).arena.board.length,0); // Display credentials are absent.
  assert.equal((await rpgView(a,close)).progress.wins,1);
  await reject(action(d,{action:'class',item:'CONTRARIAN'},close),'RPG_CLASS_LOCKED');
  return d;
}
test('daily ranking ties use arrival order and SQLite awards exactly once even while SET evidence is pending',async()=>{
  const ranks=rankPicks([{profile:'one',submitted:1,symbol:'PTT'},{profile:'two',submitted:2,symbol:'PTT'}],{PTT:{open:10,close:10.5}});
  assert.deepEqual(ranks.map(row=>[row.profile,row.gainBps]),[['one',500],['two',500]]);
  const member=await settlement('sql');
  await storage.run("INSERT INTO quay_rpg_arena(mode,day,settled,settlement,result,green_share) VALUES('market','2026-12-02',?,'verified','RED',.8)",close);
  await storage.run("INSERT INTO quay_rpg_votes(profile,mode,day,direction) VALUES(?,'market','2026-12-02','RED')",member.id);
  const promoted=await action(member,{action:'class',item:'CONTRARIAN'},close);
  assert.equal(promoted.profile.classId,'CONTRARIAN');
  assert.equal(promoted.profile.weapon,'RSI_DAGGER');
  await reject(action(member,{action:'class',item:'DAY_TRADER'},close),'RPG_CLASS_CHOSEN');
});
test('role perks use evidence, a valid symbol matters, and concurrent Day Trader scan uses stop at five',async()=>{
  const p=await player('trader');
  const statement=await action(p,{action:'statement',symbol:'PTT'});
  assert.match(statement.outcome.url,/^https:\/\/www\.set\.or\.th\/.+\/PTT\/financial-statement\/company-highlights$/);
  await action(p,{action:'statement',symbol:'PTT'});
  assert.equal((await rpgView(p,start)).progress.statements,1);
  await reject(action(p,{action:'statement',symbol:'BOGUSX404'}),'RPG_INVALID_SYMBOL');
  for(let i=0;i<5;i++)await storage.run(`INSERT INTO community_trade_ideas(id,room_id,author_id,market,symbol,direction,timeframe,title,thesis,created_at,updated_at)
    VALUES(?,'thai',?,'thai','PTT','LONG','1h',?,?,'2026-12-03','2026-12-03')`,randomUUID(),p.member.id,'Idea '+i,'Enough research for a short analysis '+i);
  for(const day of ['2026-11-30','2026-12-01','2026-12-02'])await storage.run(
    "INSERT INTO quay_rpg_picks(profile,mode,day,symbol,thesis,alias,submitted,place) VALUES(?,'market',?,'PTT','Evidence','U',?,1)",p.id,day,start);
  assert.equal((await action(p,{action:'class',item:'DAY_TRADER'})).profile.weapon,'VOLUME_LANCE');
  const scan=async()=>({status:'READY',mode:'latest',rows:[]});
  for(let i=0;i<4;i++)await action(p,{action:'scan'},start,{scan});
  const last=await Promise.allSettled([action(p,{action:'scan'},start,{scan}),action(p,{action:'scan'},start,{scan})]);
  assert.equal(last.filter(row=>row.status==='fulfilled').length,1);
  await reject(action(p,{action:'scan'},start,{scan}),'RPG_SCAN_QUOTA');
});
test('Value research counts distinct official page opens and genuine tagged community posts',async()=>{
  const p=await player('value');
  const {mutateTradeIdeas}=await import('../ideas.mjs');
  await reject(action(p,{action:'class',item:'VALUE_INVESTOR'}),'RPG_CLASS_LOCKED');
  for(const symbol of ['PTT','ADVANC','AOT','BBL','BDMS','BEM','BH','BTS','CBG','CPALL','CPAXT','CPF','EGCO','GPSC','HMPRO','GULF','IVL','KBANK','KTB','KTC']){
    await action(p,{action:'statement',symbol});
  }
  for(const symbol of ['PTT','ADVANC','AOT']){
    const idea={action:'create-idea',operationId:randomUUID(),roomId:'thai',market:'thai',symbol,direction:'NEUTRAL',timeframe:'1d',
      title:'Review '+symbol,thesis:'Reviewed the published operating cash flow and profit margins',rpgReview:'fundamental'};
    const posted=await mutateTradeIdeas(p.member,idea);
    assert.equal(posted.ok,true);
  }
  const view=await rpgView(p,start);
  assert.equal(view.progress.statements,20);
  assert.equal(view.progress.fundamental,3);
  assert.equal((await action(p,{action:'class',item:'VALUE_INVESTOR'})).profile.weapon,'DIVIDEND_SHIELD');
});
test('price and index settlement require a matching session and current rights; whale feed requires opt-in',async()=>{
  const old=process.env.CANONICAL_DISPLAY_RIGHTS_JSON;
  process.env.CANONICAL_DISPLAY_RIGHTS_JSON=JSON.stringify(evidence);
  try{
    await storage.run("INSERT INTO scanner_candles VALUES('PTT','1d','2026-12-03',?,'Yahoo Finance')",JSON.stringify({time:'2026-12-03',open:10,close:11}));
    await storage.run("INSERT INTO scanner_candles VALUES('ADVANC','1d','2026-12-03',?,'unknown')",JSON.stringify({time:'2026-12-03',open:10,close:12}));
    assert.deepEqual([...(await arenaPrices('2026-12-03',['PTT','ADVANC'],close)).keys()],['PTT']);
    assert.equal((await arenaPrices('2026-12-02',['PTT'],close)).size,0);
    const index={status:'available',source:'Yahoo Finance',symbol:'SET',bars:[{time:'2026-12-02',close:1410},{time:'2026-12-03',close:1400}]};
    assert.equal(await arenaIndex('2026-12-03',close,async()=>index),'RED');
    assert.equal(await arenaIndex('2026-12-02',close,async()=>index),null);
    const owner=await player('share-owner'),viewer=await player('share-viewer'),guest=await player('share-guest',true);
    assert.equal((await screenRpg(guest,'BREAKOUT_SWORD',close,{load:async()=>{throw Error('should not read archive');}})).status,'LOCKED');
    await reject(whaleScans(viewer,close),'RPG_WHALE_LOCKED');
    for(const p of [owner,viewer])await storage.run('UPDATE quay_rpg_profiles SET refine_level=7 WHERE profile=?',p.id);
    await action(owner,{action:'buy',item:'BREAKOUT_SWORD'});
    await action(owner,{action:'equip',item:'BREAKOUT_SWORD'});
    const scan=async()=>({status:'READY',mode:'latest',rows:[{symbol:'PTT',provider:'yahoo',price:10,value:2,unit:'%'}]});
    await action(owner,{action:'scan'},close,{scan});
    assert.deepEqual(await whaleScans(viewer,close),[]);
    await action(owner,{action:'share',enabled:true},close);
    await action(owner,{action:'scan'},close,{scan});
    assert.equal((await whaleScans(viewer,close))[0].symbol,'PTT');
    await action(owner,{action:'share',enabled:false},close);
    assert.deepEqual(await whaleScans(viewer,close),[]);
  }finally{
    if(old===undefined)delete process.env.CANONICAL_DISPLAY_RIGHTS_JSON;
    else process.env.CANONICAL_DISPLAY_RIGHTS_JSON=old;
  }
});
test('native D1 can apply migration 38 and retry concurrent settlement',async()=>{
  const {getPlatformProxy}=await import('wrangler');
  const proxy=await getPlatformProxy({configPath:'deploy/cloudflare/wrangler.local.jsonc',persist:false});
  try{
    const base=`CREATE TABLE members(id TEXT PRIMARY KEY,line_id TEXT,display_name TEXT,created_at TEXT,updated_at TEXT,trial_ends_at TEXT);
      CREATE TABLE community_trade_ideas(author_id TEXT,hidden INTEGER,room_id TEXT,market TEXT,timeframe TEXT,thesis TEXT,symbol TEXT);`;
    for(const statement of (base+QUAY_SCHEMA+CITY_RPG_SCHEMA).split(';').map(sql=>sql.trim()).filter(Boolean)){
      await proxy.env.DB.prepare(statement).run();
    }
    await withD1Database(proxy.env.DB,()=>settlement('d1'));
  }finally{await proxy.dispose();}
});
test('logged-in members share one unified coin wallet across community_coin_wallets and RPG actions',async()=>{
  const m=await player('unified',false);
  await storage.run("INSERT OR REPLACE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,250,250,'2026-12-03T00:00:00Z')",m.member.id);
  const view=await rpgView(m,start);
  assert.equal(view.profile.coins,250);
  const bought=await action(m,{action:'buy',item:'BREAKOUT_SWORD'});
  assert.equal(bought.profile.coins,190);
  assert.equal((await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',m.member.id)).balance,190);
  const refined=await action(m,{action:'refine'},start,{draw:()=>10});
  assert.equal(refined.profile.coins,140);
  assert.equal((await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',m.member.id)).balance,140);
});
