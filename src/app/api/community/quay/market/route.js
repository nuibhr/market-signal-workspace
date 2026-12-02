import { privateHeaders, sameOrigin } from '../../../../../membership/server.mjs';
import { rateLimit, readJsonBody, requestErrorResponse, RequestError } from '../../../../../security/request-guard.mjs';
import { requestQuayIdentity } from '../../../../../community/quay/request.mjs';
import { marketBoard, submitMarketPlan } from '../../../../../community/quay/market-board.mjs';
import { characterProgress } from '../../../../../community/quay/rewards.mjs';
import { currentWalker, roomState } from '../../../../../community/quay/players.mjs';
import { researchDesk } from '../../../../../community/quay/catalog.mjs';
import { distance,travelAt } from '../../../../../community/quay/terrain.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

async function visitor(request,scope){
  const identity=await requestQuayIdentity(request);
  const now=Date.now();
  const actor=currentWalker(identity,now);
  if(actor.zone!=='market'||distance(travelAt(actor.route,now),researchDesk)>84)throw new RequestError('VISIT_MARKET_BOARD',409);
  const limited=await rateLimit(scope,identity.id,scope==='quay-submit-plan'?8:18);
  return {identity,actor,now,limited};
}
export async function GET(request){
  try{
    const {identity,now,limited}=await visitor(request,'quay-market-board');
    if(limited)return limited;
    return Response.json(await marketBoard(identity,now),{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}
export async function POST(request){
  if(!sameOrigin(request))return Response.json({error:'INVALID_ORIGIN'},{status:403,headers:privateHeaders});
  try{
    const {identity,actor,now,limited}=await visitor(request,'quay-submit-plan');
    if(limited)return limited;
    const body=await readJsonBody(request,4096);
    const result=await submitMarketPlan(identity,body,now);
    actor.progress=await characterProgress(identity);
    roomState(identity.room,now).revision++;
    return Response.json(result,{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}
