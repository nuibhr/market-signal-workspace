import {randomUUID} from 'node:crypto';
import {storage,operation} from '../../storage/database.mjs';
import {RequestError} from '../../security/request-guard.mjs';
import {roomState} from './players.mjs';
import {opaqueId} from './session.mjs';

const reject=(code,status=409)=>{throw new RequestError(code,status);};

async function syncUnifiedProfileWallet(profileId,memberId,nowIso){
  await storage.run('INSERT OR IGNORE INTO quay_rpg_profiles(profile) VALUES(?)',profileId);
  if(!memberId)return;
  const rpg=await storage.first('SELECT coins FROM quay_rpg_profiles WHERE profile=?',profileId);
  let wallet=await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',memberId);
  if(!wallet){
    const seed=Number.isFinite(rpg?.coins)?rpg.coins:100;
    await storage.run('INSERT OR IGNORE INTO community_coin_wallets(member_id,balance,lifetime_earned,updated_at) VALUES(?,?,?,?)',memberId,seed,seed,nowIso);
    wallet=await storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',memberId);
  }
  if(wallet&&rpg&&wallet.balance!==rpg.coins){
    await storage.run('UPDATE quay_rpg_profiles SET coins=? WHERE profile=?',wallet.balance,profileId);
  }
}

export async function stallDirectory(identity){
  if(!identity.guest&&identity.member?.id){
    await syncUnifiedProfileWallet(identity.id,identity.member.id,new Date().toISOString());
  }
  const [rows,wallet]=await Promise.all([
    storage.all(`WITH visible AS (
      SELECT id FROM quay_stalls WHERE state='open' AND seller<>? ORDER BY created DESC,id LIMIT 100
    ) SELECT s.id,s.alias,s.price,s.seller,i.kind,i.item_level AS level FROM quay_stalls s
      JOIN quay_items i ON i.id=s.item
      WHERE s.state='open' AND (s.seller=? OR s.id IN (SELECT id FROM visible))
      ORDER BY (s.seller=?) DESC,s.created DESC,s.id`,identity.id,identity.id,identity.id),
    storage.first('SELECT coins FROM quay_rpg_profiles WHERE profile=?',identity.id),
  ]);
  return {coins:wallet?.coins??100,rows:rows.map(({seller,...row})=>({...row,own:seller===identity.id,actorId:opaqueId(seller)}))};
}

export async function tradeAtStall(identity,body,now=Date.now()){
  if(identity.guest)reject('LOGIN_REQUIRED',401);
  const {action,operationId}=body;
  if(typeof operationId!=='string'||!/^[a-f0-9-]{36}$/i.test(operationId))reject('INVALID_REQUEST_ID',400);
  const nowIso=new Date(now).toISOString();
  await syncUnifiedProfileWallet(identity.id,identity.member?.id,nowIso);
  const wallet=operation('INSERT OR IGNORE INTO quay_rpg_profiles(profile) VALUES(?)',identity.id);
  if(action==='list'){
    const {price,item,version}=body;
    if(!Number.isSafeInteger(price)||price<1||price>9999||typeof item!=='string'||!Number.isSafeInteger(version)||version<0)reject('INVALID_LISTING',400);
    const id=opaqueId(identity.id,operationId);
    const alias=String(identity.member.display_name||'นักเดินทาง').slice(0,40);
    const result=await storage.batch([wallet,operation(`INSERT OR IGNORE INTO quay_stalls(id,item,seller,alias,price,state,created)
      SELECT ?,id,?,?,?,'open',? FROM quay_items WHERE id=? AND owner=? AND reserved IS NULL AND version=?
      AND kind IN ('compass','rosette','lens')
      AND NOT EXISTS(SELECT 1 FROM quay_profiles WHERE id=? AND equipped=?)`,id,identity.id,alias,price,now,item,identity.id,version,identity.id,item),
      operation(`UPDATE quay_items SET reserved=owner,owner=NULL,room=?,version=version+1,expires=NULL
        WHERE id=? AND owner=? AND version=? AND reserved IS NULL
        AND EXISTS(SELECT 1 FROM quay_stalls WHERE id=? AND item=? AND price=? AND state='open')`,'stall:'+id,item,identity.id,version,id,item,price),
      operation('SELECT item,price FROM quay_stalls WHERE id=?',id)]);
    const row=result.at(-1).results[0];
    if(!row||row.item!==item||row.price!==price)reject('ITEM_UNAVAILABLE');
  }else{
    if(!['purchase','cancel'].includes(action)||typeof body.listing!=='string')reject('INVALID_ACTION',400);
    const sale=action==='purchase',id=body.listing,nonce=randomUUID(),dest=sale?'sold':'cancelled';
    if(sale){
      const listingRow=await storage.first('SELECT s.seller,p.member_id AS sellerMemberId FROM quay_stalls s LEFT JOIN quay_profiles p ON p.id=s.seller WHERE s.id=?',id);
      if(listingRow?.seller&&listingRow?.sellerMemberId){
        await syncUnifiedProfileWallet(listingRow.seller,listingRow.sellerMemberId,nowIso);
      }
    }
    const gate='EXISTS(SELECT 1 FROM quay_stalls WHERE id=? AND receipt=?)';
    const ops=[wallet,operation(`UPDATE quay_stalls SET state=?,buyer=?,receipt=?
      WHERE id=? AND state='open' AND seller ${sale?'<>':'='} ? AND EXISTS(SELECT 1 FROM quay_items WHERE id=quay_stalls.item AND owner IS NULL AND room=?)
      AND (SELECT count(*) FROM quay_items WHERE owner=? AND reserved IS NULL)<24
      ${sale?'AND price<=(SELECT coins FROM quay_rpg_profiles WHERE profile=?)':''}`,dest,identity.id,nonce,id,identity.id,'stall:'+id,identity.id,...(sale?[identity.id]:[]))];
    if(sale){
      // 5% anti-inflation coin burn fee on trades >= 20 NUGA Coin (buyer pays full price, seller receives 95%, 5% burned)
      for(const [sign,person,kind,note,expr] of [
        ['-','buyer','stall_buy','ซื้อของจากร้านผู้เล่น','price'],
        ['+','seller','stall_sell','ขายของในร้านผู้เล่น (หักค่าธรรมเนียมเบิร์น 5%)','(price - CAST(price * 5 / 100 AS INTEGER))'],
      ]){
        ops.push(
          operation(`UPDATE quay_rpg_profiles SET coins=coins${sign}(SELECT ${expr} FROM quay_stalls WHERE id=?),revision=revision+1
            WHERE profile=(SELECT ${person} FROM quay_stalls WHERE id=? AND receipt=?)`,id,id,nonce),
          operation(`UPDATE community_coin_wallets SET balance=MAX(0,balance${sign}(SELECT ${expr} FROM quay_stalls WHERE id=?)),
            lifetime_earned=lifetime_earned${sign==='+'?`+(SELECT ${expr} FROM quay_stalls WHERE id=?)`:''},updated_at=?
            WHERE member_id=(SELECT p.member_id FROM quay_stalls s JOIN quay_profiles p ON p.id=s.${person} WHERE s.id=? AND s.receipt=? AND p.member_id IS NOT NULL)`,
            ...(sign==='+'?[id,id,nowIso,id,nonce]:[id,nowIso,id,nonce])),
          operation(`INSERT OR IGNORE INTO community_coin_ledger(id,member_id,amount,balance_after,kind,ref_id,note,created_at)
            SELECT ?,w.member_id,${sign==='-'?'-s.price':'(s.price - CAST(s.price * 5 / 100 AS INTEGER))'},w.balance,?,?,?,?
            FROM quay_stalls s JOIN quay_profiles p ON p.id=s.${person} JOIN community_coin_wallets w ON w.member_id=p.member_id
            WHERE s.id=? AND s.receipt=?`,
            `stall:${nonce}:${person}`,kind,id,note,nowIso,id,nonce),
        );
      }
    }
    ops.push(operation(`UPDATE quay_items SET owner=?,reserved=NULL,room=?,version=version+1 WHERE id=(SELECT item FROM quay_stalls WHERE id=?) AND ${gate}`,identity.id,identity.room,id,id,nonce),
      operation('SELECT state,buyer FROM quay_stalls WHERE id=?',id));
    const result=await storage.batch(ops),row=result.at(-1).results[0];
    if(row?.state!==dest||row.buyer!==identity.id)reject('TRADE_UNAVAILABLE');
  }
  roomState(identity.room,now).revision++;
  return stallDirectory(identity);
}
