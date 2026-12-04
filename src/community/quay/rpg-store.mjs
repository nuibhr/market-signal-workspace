import {createHash,randomInt,randomUUID} from 'node:crypto';
import {storage,operation} from '../../storage/database.mjs';
import {RequestError} from '../../security/request-guard.mjs';
import {arenaWindow,DEMO_SECURITIES,rankPicks,refinementOffer,refinementOutcome,RPG_CLASSES,RPG_HOUR,RPG_ITEMS} from './rpg-rules.mjs';
import {arenaIndex,arenaPrices,isRpgPreview,marketSymbol,providerAllowed,rpgTier,screenRpg} from './rpg-market.mjs';

const fail=(code,status=409)=>{throw new RequestError(code,status);};
const modeFor=()=>isRpgPreview()?'demo':'market';
const needAccount=identity=>{if(identity.guest)fail('RPG_LOGIN_REQUIRED',403);};
const validKey=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{12,80}$/.test(value);
const isCatalogKey=(catalog,value)=>typeof value==='string'&&Object.hasOwn(catalog,value);
const read=(id)=>storage.first('SELECT * FROM quay_rpg_profiles WHERE profile=?',id);
const shareAllowed=(profile,identity)=>profile.refine_level>=7&&rpgTier(identity)!=='GUEST';

async function hasUnifiedWallet(){
  try{return Boolean(await storage.first("SELECT 1 FROM sqlite_master WHERE type='table' AND name='community_coin_wallets'"));}
  catch{return false;}
}

async function profileFor(identity){
  let current=await read(identity.id);
  if(!current){
    await storage.run('INSERT OR IGNORE INTO quay_rpg_profiles(profile) VALUES(?)',identity.id);
    current=await read(identity.id);
  }
  const memberId=!identity.guest?identity.member?.id:null;
  if(memberId&&await hasUnifiedWallet()){
    const nowIso=new Date().toISOString();
    let wallet=await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',memberId);
    if(!wallet){
      const seed=Number.isFinite(current?.coins)?current.coins:100;
      await storage.run('INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,?,?,?)',memberId,seed,seed,nowIso);
      wallet=await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',memberId);
    }
    if(wallet&&current&&wallet.balance!==current.coins){
      await storage.run('UPDATE quay_rpg_profiles SET coins=? WHERE profile=?',wallet.balance,identity.id);
      current={...current,coins:wallet.balance};
    }
  }
  return current;
}
async function progressFor(identity,mode){
  if(identity.guest)return {short:0,wins:0,statements:0,fundamental:0,contrarian:0};
  return storage.first(`SELECT
    (SELECT COUNT(DISTINCT symbol||':'||lower(trim(thesis))) FROM community_trade_ideas WHERE author_id=? AND hidden=0 AND room_id='thai' AND market='thai' AND timeframe IN ('15m','1h','4h') AND length(thesis)>=20) AS short,
    (SELECT COUNT(*) FROM quay_rpg_picks WHERE profile=? AND mode=? AND place BETWEEN 1 AND 3) AS wins,
    (SELECT COUNT(*) FROM quay_rpg_statements WHERE profile=?) AS statements,
    (SELECT COUNT(DISTINCT idea.symbol||':'||lower(trim(idea.thesis))) FROM community_trade_ideas AS idea WHERE idea.author_id=? AND idea.hidden=0 AND idea.room_id='thai' AND idea.market='thai'
      AND idea.rpg_review='fundamental' AND EXISTS (SELECT 1 FROM quay_rpg_statements WHERE profile=? AND symbol=idea.symbol)) AS fundamental,
    (SELECT COUNT(*) FROM quay_rpg_votes AS vote JOIN quay_rpg_arena AS arena USING (mode,day) WHERE vote.profile=?
      AND vote.mode=? AND vote.direction='RED' AND arena.result='RED' AND arena.green_share>.7) AS contrarian`,
    identity.member.id,identity.id,mode,identity.id,identity.member.id,identity.id,identity.id,mode);
}
function petStatus(profile,now){
  const elapsed=Math.max(0,now-(profile.last_pet_claim??0)),remaining=Math.max(0,RPG_HOUR-profile.active_ms,RPG_HOUR-elapsed);
  return {remainingMs:remaining,ready:profile.equipped_pet==='LUCKY_CAT'&&remaining===0};
}
function compactProfile(profile,now){
  return {revision:profile.revision,coins:profile.coins,exp:profile.exp,classId:profile.user_class,refine:profile.refine_level,
    weapon:profile.equipped_weapon,pet:profile.equipped_pet,scrolls:profile.protection_scrolls,
    share:Boolean(profile.share_scans),petClaim:petStatus(profile,now)};
}
async function arenaView(identity,now,mode){
  const window=arenaWindow(now,mode);
  const [completed,own,vote]=await Promise.all([
    storage.first('SELECT day,result,green_share AS greenShare FROM quay_rpg_arena WHERE mode=? AND day<=? ORDER BY day DESC LIMIT 1',mode,window.day),
    storage.first('SELECT symbol,thesis FROM quay_rpg_picks WHERE mode=? AND day=? AND profile=?',mode,window.day,identity.id),
    storage.first('SELECT direction FROM quay_rpg_votes WHERE mode=? AND day=? AND profile=?',mode,window.day,identity.id),
  ]);
  const board=completed?await storage.all('SELECT alias,symbol,thesis,gain_bps AS gainBps,place,provider FROM quay_rpg_picks WHERE mode=? AND day=? AND place BETWEEN 1 AND 3 ORDER BY place',mode,completed.day):[];
  return {...window,mode,phase:completed?.day===window.day?'SETTLED':window.phase,own,vote:vote?.direction??null,completed,
    board:board.every(row=>mode==='demo'||providerAllowed(row.provider,now))?board.map(({provider,...row})=>row):[]};
}
export async function rpgView(identity,now=Date.now(),summary=false){
  const profile=await profileFor(identity);
  const compact=compactProfile(profile,now);
  if(summary)return {profile:compact};
  const mode=modeFor(),day=arenaWindow(now,mode).day;
  const [items,progress,arena,quota]=await Promise.all([
    storage.all('SELECT item FROM quay_rpg_items WHERE profile=?',identity.id),
    progressFor(identity,mode),arenaView(identity,now,mode),
    storage.first("SELECT COUNT(*) AS count FROM quay_rpg_scans WHERE profile=? AND day=? AND item='VOLUME_LANCE'",identity.id,day),
  ]);
  return {profile:compact,items:items.map(row=>row.item),progress,arena,volumeLeft:Math.max(0,5-quota.count),guest:identity.guest,
    canWhale:shareAllowed(profile,identity),refining:refinementOffer(profile.refine_level)};
}
async function heartbeat(identity,now){
  await storage.run(`UPDATE quay_rpg_profiles SET
    active_ms=MIN(3600000,active_ms+CASE WHEN heartbeat_ms BETWEEN ? AND ? THEN MIN(45000,?-heartbeat_ms) ELSE 0 END),
    heartbeat_ms=?, revision=revision+1 WHERE profile=? AND equipped_pet='LUCKY_CAT' AND (heartbeat_ms IS NULL OR heartbeat_ms<=?)`,
    now-75000,now-20000,now,now,identity.id,now-20000);
  return rpgView(identity,now,true);
}
function cleanSymbol(value){
  if(typeof value!=='string'||value.length>24)fail('RPG_INVALID_SYMBOL',400);
  return value.trim().toUpperCase();
}
function symbolFor(value,mode){
  const symbol=cleanSymbol(value);
  if(mode==='demo'?!Object.hasOwn(DEMO_SECURITIES,symbol):!marketSymbol(symbol))fail('RPG_INVALID_SYMBOL',400);
  return symbol;
}
function communityAlias(identity){
  return String(identity.member.display_name||'นักลงทุน').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,48)||'นักลงทุน';
}
const opFingerprint=(body)=>createHash('sha256').update(JSON.stringify([
  body.action,body.item??null,body.symbol??null,body.thesis??null,body.direction??null,body.enabled??null,body.protection??null,
])).digest('hex');
const allowedActions=new Set(['buy','equip','claim','refine','pick','vote','class','statement','scan','share']);
const profileFields=['coins','exp','user_class','refine_level','equipped_weapon','equipped_pet','last_pet_claim','heartbeat_ms','active_ms','protection_scrolls','share_scans'];
const whenMutated='EXISTS (SELECT 1 FROM quay_rpg_profiles WHERE profile=? AND last_operation=?)';

async function prepareAction(identity,body,profile,now,receipt,{draw,scan}){
  const id=identity.id,item=isCatalogKey(RPG_ITEMS,body.item)?RPG_ITEMS[body.item]:null;
  const mode=modeFor(),window=arenaWindow(now,mode),day=window.day;
  const effects=[];
  let result={action:body.action};
  function giveItem(key){
    effects.push(operation('INSERT OR IGNORE INTO quay_rpg_items(profile,item,acquired) SELECT ?,?,? WHERE '+whenMutated,
      id,key,now,id,receipt));
  }
  if(body.action==='buy'||body.action==='equip'){
    if(!item)fail('RPG_INVALID_ITEM',400);
    if(item.requires&&item.requires!==profile.user_class)fail('RPG_ITEM_CLASS_REQUIRED',403);
    const owned=await storage.first('SELECT item FROM quay_rpg_items WHERE profile=? AND item=?',id,body.item);
    if(body.action==='buy'){
      if(owned)fail('RPG_ALREADY_OWNED');
      if(profile.coins<item.cost)fail('RPG_NO_COINS');
      profile.coins-=item.cost;
      giveItem(body.item);
    }else{
      if(!owned)fail('RPG_NOT_OWNED',403);
      if(item.slot==='weapon')profile.equipped_weapon=body.item;
      if(item.slot==='pet'&&profile.equipped_pet!==body.item){
        profile.equipped_pet=body.item;
        profile.active_ms=0;
        profile.heartbeat_ms=null;
      }
    }
  }else if(body.action==='claim'){
    if(!petStatus(profile,now).ready)fail('RPG_PET_NOT_READY');
    profile.coins+=10;
    profile.active_ms=0;
    profile.last_pet_claim=now;
  }else if(body.action==='refine'){
    const offer=refinementOffer(profile.refine_level);
    if(!offer)fail('RPG_MAX_REFINE');
    if(profile.coins<offer.cost)fail('RPG_NO_COINS');
    if(body.protection===true&&(!offer.canDowngrade||profile.protection_scrolls<1))fail('RPG_NO_SCROLL');
    const outcome=refinementOutcome(profile.refine_level,draw(100),body.protection===true);
    profile.coins-=offer.cost;
    profile.refine_level=outcome.level;
    if(outcome.protected)profile.protection_scrolls--;
    result={...result,...outcome,target:offer.target};
  }else if(body.action==='class'){
    needAccount(identity);
    const career=isCatalogKey(RPG_CLASSES,body.item)?RPG_CLASSES[body.item]:null;
    if(!career?.item)fail('RPG_INVALID_CLASS',400);
    if(profile.user_class!=='NOVICE')fail('RPG_CLASS_CHOSEN');
    const progress=await progressFor(identity,mode);
    if(!career.requirements.every(([key,goal])=>progress[key]>=goal))fail('RPG_CLASS_LOCKED',403);
    profile.user_class=body.item;
    giveItem(career.item);
    if(!profile.equipped_weapon)profile.equipped_weapon=career.item;
  }else if(body.action==='pick'||body.action==='vote'){
    needAccount(identity);
    if(window.phase!=='OPEN'||await storage.first('SELECT 1 FROM quay_rpg_arena WHERE mode=? AND day=?',mode,day))fail('RPG_ROUND_CLOSED');
    if(body.action==='pick'){
      const symbol=symbolFor(body.symbol,mode);
      const thesis=typeof body.thesis==='string'?body.thesis.trim():'';
      if(thesis.length<8||thesis.length>160||/[\u0000-\u001f\u007f]/.test(thesis))fail('RPG_INVALID_THESIS',400);
      if(await storage.first('SELECT 1 FROM quay_rpg_picks WHERE profile=? AND mode=? AND day=?',id,mode,day))fail('RPG_PICK_ALREADY_SENT');
      profile.exp+=10+(profile.equipped_pet==='BULL_PUP'?5:0);
      effects.push(operation(`INSERT INTO quay_rpg_picks(profile,mode,day,symbol,thesis,alias,submitted)
        SELECT ?,?,?,?,?,?,? WHERE ${whenMutated}`,id,mode,day,symbol,thesis,communityAlias(identity),now,id,receipt));
    }else{
      if(!['RED','GREEN'].includes(body.direction))fail('RPG_INVALID_VOTE',400);
      if(await storage.first('SELECT 1 FROM quay_rpg_votes WHERE profile=? AND mode=? AND day=?',id,mode,day))fail('RPG_VOTE_ALREADY_SENT');
      effects.push(operation(`INSERT INTO quay_rpg_votes(profile,mode,day,direction) SELECT ?,?,?,? WHERE ${whenMutated}`,id,mode,day,body.direction,id,receipt));
    }
  }else if(body.action==='statement'){
    needAccount(identity);
    const symbol=symbolFor(body.symbol,'market');
    effects.push(operation(`INSERT OR IGNORE INTO quay_rpg_statements(profile,symbol,opened) SELECT ?,?,? WHERE ${whenMutated}`,id,symbol,now,id,receipt));
    result.url='https://www.set.or.th/th/market/product/stock/quote/'+encodeURIComponent(symbol)+'/financial-statement/company-highlights';
  }else if(body.action==='share'){
    if(body.enabled===true&&!shareAllowed(profile,identity))fail('RPG_WHALE_LOCKED',403);
    profile.share_scans=Number(body.enabled===true);
    if(!profile.share_scans)effects.push(operation('UPDATE quay_rpg_scans SET shared=NULL WHERE profile=? AND shared IS NOT NULL AND '+whenMutated,id,id,receipt));
  }else if(body.action==='scan'){
    if(!profile.equipped_weapon)fail('RPG_EQUIP_WEAPON');
    const key=profile.equipped_weapon;
    if(key==='VOLUME_LANCE'){
      const quota=await storage.first('SELECT COUNT(*) AS count FROM quay_rpg_scans WHERE profile=? AND day=? AND item=?',id,day,key);
      if(quota.count>=5)fail('RPG_SCAN_QUOTA',429);
    }
    const scanResult=await scan(identity,key,now);
    if(scanResult.status!=='READY')fail(scanResult.status==='LOCKED'?'RPG_SCANNER_LOCKED':'RPG_NO_DATA',scanResult.status==='LOCKED'?403:503);
    const first=scanResult.rows[0];
    const share=profile.share_scans&&shareAllowed(profile,identity)&&scanResult.mode!=='demo'&&first;
    effects.push(operation(`INSERT INTO quay_rpg_scans(profile,operation,day,item,symbol,provider,shared) SELECT ?,?,?,?,?,?,? WHERE ${whenMutated}`,
      id,body.operation,day,key,share?first.symbol:null,share?first.provider:null,share?now:null,id,receipt));
    result.scan={...scanResult,item:key};
  }
  return {effects,result,mode,day};
}
function validateReplay(result,identity,now){
  if(!result.scan)return result;
  if(result.scan.mode==='demo'){
    if(!isRpgPreview())fail('RPG_NO_DATA',503);
  }else if(rpgTier(identity)==='GUEST'||result.scan.rows.some(row=>!providerAllowed(row.provider,now)))fail('RPG_SCANNER_LOCKED',403);
  return result;
}
export async function applyRpgAction(identity,body,now=Date.now(),{draw=randomInt,scan=screenRpg}={}){
  await profileFor(identity);
  if(body.action==='heartbeat')return heartbeat(identity,now);
  if(!allowedActions.has(body.action)||!validKey(body.operation))fail('RPG_INVALID_ACTION',400);
  const id=identity.id,fingerprint=opFingerprint(body),receipt=randomUUID();
  async function replay(){
    const recorded=await storage.first('SELECT fingerprint,outcome FROM quay_rpg_operations WHERE profile=? AND operation=?',id,body.operation);
    if(!recorded)return null;
    if(recorded.fingerprint!==fingerprint)fail('RPG_OPERATION_MISMATCH');
    return {...await rpgView(identity,now),outcome:validateReplay(JSON.parse(recorded.outcome),identity,now)};
  }
  for(let attempt=0;attempt<5;attempt++){
    const recorded=await replay();
    if(recorded)return recorded;
    const profile=await read(id);
    const prevCoins=profile.coins;
    let prepared;
    try{prepared=await prepareAction(identity,body,profile,now,receipt,{draw,scan});}
    catch(error){
      const committed=error instanceof RequestError?await replay():null;
      if(committed)return committed;
      throw error;
    }
    const {effects,result,mode,day}=prepared;
    const coinDelta=profile.coins-prevCoins;
    const memberId=!identity.guest?identity.member?.id:null;
    const walletOps=[];
    if(memberId&&coinDelta!==0&&await hasUnifiedWallet()){
      const tsIso=new Date(now).toISOString();
      const note=body.action==='buy'?'ซื้อไอเทมสแกนหุ้น':body.action==='refine'?'ตีบวกเครื่องสแกน':body.action==='claim'?'รับเหรียญแมวกวักรายชั่วโมง':'กิจกรรม RPG';
      walletOps.push(
        operation('INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,?,?,?)',memberId,prevCoins,Math.max(0,prevCoins),tsIso),
        operation(`UPDATE community_coin_wallets SET balance=MAX(0,balance+?),lifetime_earned=lifetime_earned+CASE WHEN ?>0 THEN ? ELSE 0 END,updated_at=? WHERE member_id=? AND ${whenMutated}`,
          coinDelta,coinDelta,coinDelta,tsIso,memberId,id,receipt),
        operation(`INSERT OR IGNORE INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at)
          SELECT ?,w.member_id,?,w.balance,?,?,?,? FROM community_coin_wallets w WHERE w.member_id=? AND ${whenMutated}`,
          'rpg:'+receipt,coinDelta,'rpg_'+body.action,body.operation,note,tsIso,memberId,id,receipt),
      );
    }
    const arenaGuard=['pick','vote'].includes(body.action)?' AND NOT EXISTS (SELECT 1 FROM quay_rpg_arena WHERE mode=? AND day=?)':'';
    const [write]=await storage.batch([
      operation(`UPDATE quay_rpg_profiles SET ${profileFields.map(field=>field+'=?').join(',')},revision=revision+1,last_operation=?
        WHERE profile=? AND revision=? AND NOT EXISTS(SELECT 1 FROM quay_rpg_operations WHERE profile=? AND operation=?)${arenaGuard}`,
        ...profileFields.map(field=>profile[field]),receipt,id,profile.revision,id,body.operation,...(arenaGuard?[mode,day]:[])),
      ...effects,
      ...walletOps,
      operation('INSERT INTO quay_rpg_operations(profile,operation,fingerprint,outcome,created) SELECT ?,?,?,?,? WHERE '+whenMutated,
        id,body.operation,fingerprint,JSON.stringify(result),now,id,receipt),
    ]);
    if(write.changes){
      try{
        const map={vote:'vote_set',pick:'daily_pick',scan:'weapon_scan',refine:'refine_try',claim:'lucky_cat'};
        if(map[body.action]){
          const {bumpQuestStyle}=await import('./rise-store.mjs');
          await bumpQuestStyle(identity,[map[body.action]],now);
        }
        if(body.action==='refine'){
          const {addSeasonPassExp,recordWorldBroadcast,resolveActorName}=await import('./rise-game-core.mjs');
          await addSeasonPassExp(identity,20,now);
          if(result.refine?.ok && result.refine.after>=7){
            const actorName=await resolveActorName(identity);
            await recordWorldBroadcast({
              kind:'refine_high',
              actorName,
              message:`${actorName} ตีบวกอุปกรณ์สำเร็จถึง +${result.refine.after}!`,
              now,
            });
          }
        }
      }catch{}
      return {...await rpgView(identity,now),outcome:result};
    }
  }
  fail('RPG_TRY_AGAIN');
}
export async function whaleScans(identity,now=Date.now()){
  const profile=await profileFor(identity);
  if(!shareAllowed(profile,identity))fail('RPG_WHALE_LOCKED',403);
  const rows=await storage.all(`SELECT scan.symbol,scan.item,scan.shared,scan.provider FROM quay_rpg_scans AS scan
    JOIN quay_rpg_profiles AS rpg USING(profile) WHERE scan.shared>=? AND scan.profile<>?
      AND rpg.refine_level>=7 AND rpg.share_scans=1 ORDER BY scan.shared DESC LIMIT 30`,now-24*RPG_HOUR,identity.id);
  return [...new Map(rows.filter(row=>providerAllowed(row.provider,now)).reverse()
    .map(({provider,...row})=>[row.symbol,row])).values()].sort((a,b)=>b.shared-a.shared).slice(0,12);
}

const validDay=day=>typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day+'T17:00:00+07:00'));
export async function settleRpgDay(day,now=Date.now(),{mode='market',loadPrices=arenaPrices,loadIndex=arenaIndex}={}){
  if(!validDay(day)||!['market','demo'].includes(mode))return {status:'CLOSED'};
  const close=Date.parse(day+'T17:00:00+07:00');
  if(mode==='market'&&(now<close||arenaWindow(close).phase!=='PENDING'))return {status:'CLOSED'};
  const [existing,picks,votes]=await Promise.all([
    storage.first('SELECT * FROM quay_rpg_arena WHERE day=? AND mode=?',day,mode),
    storage.all('SELECT * FROM quay_rpg_picks WHERE day=? AND mode=?',day,mode),
    storage.all('SELECT direction,COUNT(*) AS count FROM quay_rpg_votes WHERE day=? AND mode=? GROUP BY direction',day,mode),
  ]);
  if(existing?.result||existing&&!votes.length)return {status:'SETTLED'};
  const total=votes.reduce((sum,vote)=>sum+vote.count,0);
  const greenShare=total?(votes.find(vote=>vote.direction==='GREEN')?.count??0)/total:null;
  const result=total?(mode==='demo'?'RED':await loadIndex(day,now)):null;
  if(existing){
    if(!result)return {status:'VOTES_PENDING'};
    await storage.run('UPDATE quay_rpg_arena SET result=?,green_share=? WHERE day=? AND mode=? AND result IS NULL',result,greenShare,day,mode);
    return {status:'SETTLED'};
  }
  if(!picks.length&&!votes.length)return {status:'EMPTY'};
  const symbols=[...new Set(picks.map(pick=>pick.symbol))];
  const prices=mode==='demo'?new Map(Object.entries(DEMO_SECURITIES).map(([symbol,price])=>[symbol,{...price,provider:'demo'}])):await loadPrices(day,symbols,now);
  const missing=symbols.filter(symbol=>!prices.has(symbol));
  if(missing.length)return {status:'PRICES_PENDING',missing:missing.length};
  const ranked=rankPicks(picks,Object.fromEntries(prices));
  const priceRows=ranked.map(({profile,open,close,gainBps,place,provider})=>[profile,open,close,gainBps,place,provider]);
  const settlement=randomUUID();
  const gate='EXISTS(SELECT 1 FROM quay_rpg_arena WHERE mode=? AND day=? AND settlement=?)';
  // Gate every mutation on this insert's unique settlement ID. A retry or another worker
  // sees the existing result and cannot award any of the three prizes twice.
  const tsIso=new Date(now).toISOString();
  const winners=ranked.filter(pick=>pick.place<=3);
  const unifiedWallet=await hasUnifiedWallet();
  const [written]=await storage.batch([
    operation(`INSERT OR IGNORE INTO quay_rpg_arena(mode,day,settled,settlement,result,green_share)
      SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM quay_rpg_picks WHERE mode=? AND day=?)=?
      AND (SELECT COUNT(*) FROM quay_rpg_votes WHERE mode=? AND day=?)=?`,
      mode,day,now,settlement,result,greenShare,mode,day,picks.length,mode,day,total),
    ...winners.flatMap(pick=>[
      operation(
        'UPDATE quay_rpg_profiles SET coins=coins+200,protection_scrolls=protection_scrolls+1,exp=exp+30,revision=revision+1 WHERE profile=? AND '+gate,
        pick.profile,mode,day,settlement),
      ...(unifiedWallet?[
        operation(
          `INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at)
           SELECT p.member_id,r.coins-200,MAX(0,r.coins-200),? FROM quay_profiles p JOIN quay_rpg_profiles r ON r.profile=p.id
           WHERE p.id=? AND p.member_id IS NOT NULL AND ${gate}`,
          tsIso,pick.profile,mode,day,settlement),
        operation(
          `UPDATE community_coin_wallets SET balance=balance+200,lifetime_earned=lifetime_earned+200,updated_at=?
           WHERE member_id=(SELECT member_id FROM quay_profiles WHERE id=? AND member_id IS NOT NULL) AND ${gate}`,
          tsIso,pick.profile,mode,day,settlement),
        operation(
          `INSERT OR IGNORE INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at)
           SELECT ?,w.member_id,200,w.balance,'daily_pick_win',?,'รางวัล Daily Pick Top 3',?
           FROM community_coin_wallets w JOIN quay_profiles p ON p.member_id=w.member_id
           WHERE p.id=? AND ${gate}`,
          `arena:${settlement}:${pick.profile}`,`${mode}:${day}`,tsIso,pick.profile,mode,day,settlement),
      ]:[]),
    ]),
    operation(`UPDATE quay_rpg_picks AS pick
      SET open=ranked.value->>1, close=ranked.value->>2, gain_bps=ranked.value->>3, place=ranked.value->>4, provider=ranked.value->>5
      FROM json_each(?) AS ranked WHERE pick.mode=? AND pick.day=? AND pick.profile=ranked.value->>0 AND ${gate}`,
      JSON.stringify(priceRows),mode,day,mode,day,settlement),
  ]);
  if(!written.changes&&!await storage.first('SELECT 1 FROM quay_rpg_arena WHERE mode=? AND day=?',mode,day))return {status:'RETRY',awarded:0};
  return {status:total&&!result?'VOTES_PENDING':'SETTLED',awarded:written.changes?Math.min(3,ranked.length):0};
}
export async function settleRpgRounds(now=Date.now()){
  const today=arenaWindow(now).day;
  const days=await storage.all(`SELECT day FROM (
      SELECT day FROM quay_rpg_picks WHERE mode='market' AND place IS NULL
      UNION SELECT vote.day FROM quay_rpg_votes AS vote LEFT JOIN quay_rpg_arena AS arena USING(mode,day)
      WHERE vote.mode='market' AND arena.result IS NULL
    ) WHERE day<=? ORDER BY day DESC LIMIT 20`,today);
  const results=[];
  for(const {day} of days)results.push({day,...await settleRpgDay(day,now)});
  return results;
}
