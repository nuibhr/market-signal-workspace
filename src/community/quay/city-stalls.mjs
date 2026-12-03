import {randomUUID} from 'node:crypto';
import {storage,operation} from '../../storage/database.mjs';
import {RequestError} from '../../security/request-guard.mjs';
import {roomState} from './players.mjs';
import {opaqueId} from './session.mjs';

const reject=(code,status=409)=>{throw new RequestError(code,status);};
export async function stallDirectory(identity){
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
    const gate='EXISTS(SELECT 1 FROM quay_stalls WHERE id=? AND receipt=?)';
    const ops=[wallet,operation(`UPDATE quay_stalls SET state=?,buyer=?,receipt=?
      WHERE id=? AND state='open' AND seller ${sale?'<>':'='} ? AND EXISTS(SELECT 1 FROM quay_items WHERE id=quay_stalls.item AND owner IS NULL AND room=?)
      AND (SELECT count(*) FROM quay_items WHERE owner=? AND reserved IS NULL)<24
      ${sale?'AND price<=(SELECT coins FROM quay_rpg_profiles WHERE profile=?)':''}`,dest,identity.id,nonce,id,identity.id,'stall:'+id,identity.id,...(sale?[identity.id]:[]))];
    if(sale)for(const [sign,person] of [['-','buyer'],['+','seller']]){
      ops.push(operation(`UPDATE quay_rpg_profiles SET coins=coins${sign}(SELECT price FROM quay_stalls WHERE id=?),revision=revision+1
        WHERE profile=(SELECT ${person} FROM quay_stalls WHERE id=? AND receipt=?)`,id,id,nonce));
    }
    ops.push(operation(`UPDATE quay_items SET owner=?,reserved=NULL,room=?,version=version+1 WHERE id=(SELECT item FROM quay_stalls WHERE id=?) AND ${gate}`,identity.id,identity.room,id,id,nonce),
      operation('SELECT state,buyer FROM quay_stalls WHERE id=?',id));
    const result=await storage.batch(ops),row=result.at(-1).results[0];
    if(row?.state!==dest||row.buyer!==identity.id)reject('TRADE_UNAVAILABLE');
  }
  roomState(identity.room,now).revision++;
  return stallDirectory(identity);
}
