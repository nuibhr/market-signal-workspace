import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {after,test} from 'node:test';
import {storage,withD1Database} from '../../storage/database.mjs';
import {sharedDatabase} from '../../storage/sqlite.mjs';
import {CITY_CAREER_SCHEMA,QUAY_SCHEMA,FIELD_REWARDS_SCHEMA,MARKET_QUEST_SCHEMA} from './schema.mjs';
import {careers,CAREER_XP,START_CAPITAL} from './career-catalog.mjs';
import {careerAction,careerRank,eventWindow,initialCareer,publicCareer} from './career-engine.mjs';
import {applyCareerAction,careerView} from './career-store.mjs';

const root=mkdtempSync(join(tmpdir(),'city-careers-'));
process.env.STORAGE_PROVIDER='sqlite';
process.env.DATABASE_PATH=join(root,'fixture.sqlite');
after(()=>{sharedDatabase().close();rmSync(root,{recursive:true,force:true});});
const t=Date.parse('2026-12-03T17:00:00+07:00');
const get=(state,command,now=t,market=0)=>careerAction(state,command,now,market);
const trained=get(initialCareer(),{type:'lesson',lesson:'intro',answer:1}).state;
const activate=path=>get(trained,{type:'choose',path}).state;
const send=(identity,action,now=t)=>applyCareerAction(identity,{operation:randomUUID(),...action},now);

test('six independent branches require training, unlock four stages and expose only exercise prompts',()=>{
  assert.equal(careers.length,6);
  assert.equal(publicCareer(initialCareer(),t,0).title,'Retail Investor');
  assert.equal(get(initialCareer(),{type:'choose',path:'technical'}).error,'CAREER_LOCKED');
  assert.equal(get(initialCareer(),{type:'lesson',lesson:'intro',answer:0}).error,'CHECK_ANSWER');
  assert.equal(trained.xp,80);
  for(const path of careers){
    const active=activate(path.id);
    assert.equal(active.path,path.id);
    assert.equal(get({...trained,balance:0},{type:'choose',path:path.id}).error,'CAREER_LOCKED');
    for(const [index,xp] of CAREER_XP.entries()){
      const view=publicCareer({...active,xp},t,0);
      assert.equal(view.rank,index+1);
      assert.equal(view.title,path.titles[index]);
      assert.ok(view.lesson?.options.length);
      assert.equal(view.lesson.answer,undefined);
    }
    assert.equal(get(active,{type:'choose',path:'technical'}).error,'CAREER_LOCKED');
  }
});

test('Bangkok windows release twice per day and participation is a deliberate, once-per-round simulation',()=>{
  const before=Date.parse('2026-12-03T09:29:59+07:00');
  const at=before+1000;
  assert.equal(eventWindow(before).nextAt,at);
  assert.equal(eventWindow(at).rounds[0].id,'2026-12-03-am');
  assert.ok(eventWindow(at).rounds.every(row=>row.at<=at&&at-row.at<172800000));
  const active=activate('technical'),round=eventWindow(t).rounds[0];
  assert.equal(get(active,{type:'event',round:round.id,mode:'leverage'}).error,'EVENT_MODE_LOCKED');
  const practice=get(active,{type:'event',round:round.id,mode:'reserve'}).state;
  assert.equal(practice.balance,active.balance);
  assert.equal(practice.xp,active.xp+35);
  assert.equal(get(practice,{type:'event',round:round.id,mode:'balanced'}).error,'EVENT_CLOSED');
  assert.equal(get(active,{type:'event',round:round.id,mode:'balanced'},round.at+172800000).error,'EVENT_CLOSED');
  const saver=get(activate('income'),{type:'event',round:round.id,mode:'reserve'}).state;
  const income=get(saver,{type:'income'}).state;
  assert.equal(income.balance,START_CAPITAL+400);
  assert.equal(get(income,{type:'income'}).error,'INCOME_LOCKED');
  assert.equal(get(active,{type:'importXp'},t,100).state.xp,active.xp+50);
});

test('research uses server time and awards an SSR report at mastery; both rebirth routes preserve history',()=>{
  const expert={...activate('value'),xp:650,balance:124000,perks:{research:1,discipline:0}};
  const pending=get(expert,{type:'research'}).state;
  assert.equal(pending.research.quality,'SSR');
  assert.equal(pending.research.readyAt,t+240000);
  assert.equal(get(pending,{type:'collect'},t+239999).error,'RESEARCH_WAITING');
  assert.equal(get(pending,{type:'rebirth',perk:'research'}).error,'REBIRTH_LOCKED');
  const finished=get(pending,{type:'collect'},t+240000).state;
  assert.ok(finished.reports[0].insight);
  const next=get(finished,{type:'rebirth',perk:'research'},t+240001,170).state;
  assert.equal(next.xp,0);assert.equal(next.balance,START_CAPITAL);assert.equal(next.marketClaimed,170);
  assert.equal(next.perks.research,2);assert.equal(next.reports.length,1);
  assert.equal(publicCareer(next,t,170).prestige,'High VI');
  assert.equal(get(next,{type:'lesson',lesson:'intro',answer:1}).state.xp,80);
  let shock;
  for(let day=0;day<7&&!shock;day++)shock=eventWindow(t+day*86400000).rounds.find(row=>row.leverage===-10000);
  const risk={...activate('risk'),xp:220};
  const wipe=get(risk,{type:'event',mode:'leverage',round:shock.id},shock.at).state;
  assert.equal(wipe.balance,0);
  const recovered=get(wipe,{type:'rebirth',perk:'discipline'},shock.at).state;
  assert.equal(recovered.balance,100000);
  assert.equal(publicCareer(recovered,shock.at,0).prestige,'Risk Architect');
  assert.equal(careerRank(next),0);
  const honor=get({...finished,perks:{research:3,discipline:3}},{type:'rebirth',perk:'honor'},t+240001,170).state;
  assert.equal(honor.rebirths,1);assert.equal(honor.perks.research,3);
});

async function fixture(id,guest=false){
  await storage.run('INSERT INTO quay_profiles(id,x,y,last_visit) VALUES(?,0,0,?)',id,t);
  return {id,guest};
}
async function study(identity,path){
  await send(identity,{type:'lesson',lesson:'intro',answer:1});
  return send(identity,{type:'choose',path});
}
async function group(name){
  const a=await fixture(name+'-a'),b=await fixture(name+'-b'),c=await fixture(name+'-guest',true);
  const first={type:'lesson',lesson:'intro',answer:1,operation:randomUUID()};
  const twice=await Promise.all([applyCareerAction(a,first,t),applyCareerAction(a,first,t)]);
  assert.ok(twice.every(result=>result.career.xp===80));
  await assert.rejects(applyCareerAction(a,{...first,answer:2},t),/INVALID_OPERATION/);
  await send(a,{type:'choose',path:'business'});
  await study(b,'news');
  const created=await send(a,{type:'fundCreate',name:'ทีมตลาดคลอง'});
  await assert.rejects(send(c,{type:'fundJoin',invite:created.fund.invite}),/FUND_LOGIN_REQUIRED/);
  const joined=await send(b,{type:'fundJoin',invite:created.fund.invite});
  assert.equal(joined.fund.members,2);
  const ballot={type:'fundVote',deal:'trade-library',day:created.career.day,operation:randomUUID()};
  const duplicate=await Promise.all([applyCareerAction(a,ballot,t),applyCareerAction(a,ballot,t)]);
  assert.ok(duplicate.every(result=>result.career.balance===99000));
  await assert.rejects(send(a,{type:'fundSettle',deal:'trade-library',day:created.career.day}),/FUND_QUORUM_REQUIRED/);
  await send(b,{type:'fundVote',deal:'trade-library',day:created.career.day});
  await assert.rejects(send(b,{type:'fundSettle',deal:'trade-library',day:created.career.day}),/FUND_OWNER_REQUIRED/);
  const settled=await send(a,{type:'fundSettle',deal:'trade-library',day:created.career.day});
  assert.equal(settled.fund.settled.deal,'trade-library');
  assert.equal(settled.fund.balance,500);
  assert.equal((await careerView(b,t)).fund.settled.deal,'trade-library');
  assert.equal((await careerView(c,t)).fund,null);
}
test('SQLite migration is identical and concurrent career or fund actions credit exactly once',async()=>{
  assert.equal(CITY_CAREER_SCHEMA.trim(),readFileSync('deploy/cloudflare/migrations/0037_city_careers.sql','utf8').trim());
  await group('sqlite');
});
test('native D1 supports the same idempotent fund transaction',async()=>{
  const {getPlatformProxy}=await import('wrangler');
  const proxy=await getPlatformProxy({configPath:'deploy/cloudflare/wrangler.local.jsonc',persist:false});
  try{
    await proxy.env.DB.prepare('CREATE TABLE members(id TEXT PRIMARY KEY)').run();
    for(const statement of (QUAY_SCHEMA+FIELD_REWARDS_SCHEMA+MARKET_QUEST_SCHEMA+CITY_CAREER_SCHEMA).split(';').map(sql=>sql.trim()).filter(Boolean)){
      await proxy.env.DB.prepare(statement).run();
    }
    await withD1Database(proxy.env.DB,()=>group('d1'));
  }finally{await proxy.dispose();}
});
