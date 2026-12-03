import {createHash,timingSafeEqual} from 'node:crypto';
import {settleRpgRounds} from '../../../../../../community/quay/rpg-store.mjs';
import {privateHeaders} from '../../../../../../membership/server.mjs';
import {requestErrorResponse} from '../../../../../../security/request-guard.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function POST(request){
  const expected=process.env.RPG_ARENA_CRON_SECRET?.trim();
  const provided=request.headers.get('authorization')||'';
  const hash=value=>createHash('sha256').update(value).digest();
  if(!expected||expected.length<32||!timingSafeEqual(hash(provided),hash('Bearer '+expected))){
    return Response.json({error:'UNAUTHORIZED'},{status:401,headers:privateHeaders});
  }
  try{return Response.json({rounds:await settleRpgRounds()},{headers:privateHeaders});}
  catch(error){return requestErrorResponse(error);}
}
