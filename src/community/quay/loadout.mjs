import {storage} from '../../storage/database.mjs';
import {isDemoIdentity} from '../../membership/demo-policy.mjs';
import {defaultAppearance,readAppearance} from '../appearance.mjs';
import {resolveMemberContext} from '../plaza-access.mjs';
import {levelFromDays} from '../scan-level.mjs';
import {getPetCompanionState} from '../pets.mjs';
import {ownedPlazaItems} from '../gear-store.mjs';

export async function quayLoadout(member) {
  if(!member||member.demo||isDemoIdentity(member)) return {viewer:{authenticated:false,cityReadOnly:!!member,coins:0,...levelFromDays(0),
    ownedItems:[],metrics:{tpHits:0},appearance:{...defaultAppearance,alias:'นักเดินทาง'}},petCompanion:null};
  const [ctx,avatar,days,ideas,wallet,items,petCompanion]=await Promise.all([
    resolveMemberContext(member),storage.first('SELECT appearance FROM community_avatars WHERE member_id=?',member.id),
    storage.first('SELECT count(*) AS n FROM community_scan_days WHERE member_id=?',member.id),
    storage.first("SELECT count(*) AS n FROM community_trade_ideas WHERE author_id=? AND hidden=0 AND status='hit_tp'",member.id),
    storage.first('SELECT balance FROM community_coin_wallets WHERE member_id=?',member.id),
    ownedPlazaItems(member.id),getPetCompanionState(member.id),
  ]);
  const look=readAppearance(avatar?.appearance,ctx?.gm?.kind);
  return {viewer:{authenticated:true,displayName:member.display_name,...levelFromDays(days.n),coins:wallet?.balance||0,metrics:{tpHits:ideas.n},
    isVip:ctx.isVip,isGm:ctx.gm.isGm,gmKind:ctx.gm.kind,ownedItems:items.map(i=>i.item_type+':'+i.item_id),
    appearance:{...look,alias:look.alias||member.display_name||'นักเดินทาง'}},petCompanion};
}
