import { privateHeaders,sameOrigin } from '../../../../../membership/server.mjs';
import { rateLimit,readJsonBody,requestErrorResponse } from '../../../../../security/request-guard.mjs';
import { requestQuayIdentity } from '../../../../../community/quay/request.mjs';
import { currentWalker } from '../../../../../community/quay/players.mjs';
import { applyCareerAction,careerView } from '../../../../../community/quay/career-store.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(request){
  try{
    const identity=await requestQuayIdentity(request);
    const now=Date.now();
    currentWalker(identity,now);
    const limited=await rateLimit('career-view',identity.id,30);
    return limited||Response.json(await careerView(identity,now),{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}
export async function POST(request){
  if(!sameOrigin(request))return Response.json({error:'INVALID_ORIGIN'},{status:403,headers:privateHeaders});
  try{
    const identity=await requestQuayIdentity(request);
    const now=Date.now();
    const actor=currentWalker(identity,now);
    const limited=await rateLimit('career-action',identity.id,28);
    if(limited)return limited;
    const body=await readJsonBody(request,2048);
    const result=await applyCareerAction(identity,body,now);
    const {path,rank,title,prestige}=result.career;
    actor.progress={...actor.progress,career:{path,rank,title,prestige}};
    return Response.json(result,{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}
