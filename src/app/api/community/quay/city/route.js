import {privateHeaders,sameOrigin} from '../../../../../membership/server.mjs';
import {rateLimit,readJsonBody,requestErrorResponse} from '../../../../../security/request-guard.mjs';
import {requestQuayIdentity} from '../../../../../community/quay/request.mjs';
import {stallDirectory,tradeAtStall} from '../../../../../community/quay/city-stalls.mjs';
import {researchBoard,saveResearch,pinResearchRoom} from '../../../../../community/quay/city-research.mjs';
export const dynamic='force-dynamic';
async function handle(request,write){
  try{
    if(write&&!sameOrigin(request))return Response.json({error:'INVALID_ORIGIN'},{status:403,headers:privateHeaders});
    const identity=await requestQuayIdentity(request);
    const limited=await rateLimit(write?'city-social-write':'city-social-read',identity.id,write?24:60);
    if(limited)return limited;
    const query=new URL(request.url).searchParams;
    const body=write?await readJsonBody(request,3072):null;
    const result=write?(body.action==='pin'?await pinResearchRoom(identity,body.roomId):body.action==='research'?await saveResearch(identity,body):await tradeAtStall(identity,body)):
      query.has('market')?await researchBoard(identity,query.get('market')):await stallDirectory(identity);
    return Response.json(result,{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}
export const GET=request=>handle(request,false);
export const POST=request=>handle(request,true);
