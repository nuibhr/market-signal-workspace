import {privateHeaders,sameOrigin} from '../../../../../membership/server.mjs';
import {rateLimit,readJsonBody,requestErrorResponse,RequestError} from '../../../../../security/request-guard.mjs';
import {requestQuayIdentity} from '../../../../../community/quay/request.mjs';
import {currentWalker} from '../../../../../community/quay/players.mjs';
import {applyRpgAction,rpgView,settleRpgDay,whaleScans} from '../../../../../community/quay/rpg-store.mjs';
import {isRpgPreview} from '../../../../../community/quay/rpg-market.mjs';
import {arenaWindow} from '../../../../../community/quay/rpg-rules.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(request){
  try{
    const identity=await requestQuayIdentity(request),now=Date.now();
    currentWalker(identity,now);
    const limited=await rateLimit('quay-rpg-view',identity.id,60);
    if(limited)return limited;
    const view=new URL(request.url).searchParams.get('view');
    const payload=view==='whale'?{scans:await whaleScans(identity,now)}:await rpgView(identity,now,view==='summary');
    return Response.json(payload,{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}

export async function POST(request){
  if(!sameOrigin(request))return Response.json({error:'INVALID_ORIGIN'},{status:403,headers:privateHeaders});
  try{
    const identity=await requestQuayIdentity(request),now=Date.now();
    currentWalker(identity,now);
    const limited=await rateLimit('quay-rpg-action',identity.id,48);
    if(limited)return limited;
    const body=await readJsonBody(request,2048);
    if(body.action==='scan'){
      const scanLimit=await rateLimit('quay-rpg-scan',identity.id,12);
      if(scanLimit)return scanLimit;
    }
    if(body.action==='demoSettle'){
      if(!isRpgPreview()||identity.guest)throw new RequestError('RPG_INVALID_ACTION',403);
      const session=arenaWindow(now,'demo');
      await settleRpgDay(session.day,now,{mode:'demo'});
      return Response.json(await rpgView(identity,now),{headers:privateHeaders});
    }
    return Response.json(await applyRpgAction(identity,body,now),{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}
