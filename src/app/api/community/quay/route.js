import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { rateLimit, readJsonBody, requestErrorResponse, RequestError } from '../../../../security/request-guard.mjs';
import { quayIdentity, visitorCookie } from '../../../../community/quay/session.mjs';
import { districtAction, districtSnapshot, enterDistrict } from '../../../../community/quay/store.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
async function identityFor(request,join=false) {
  const cookie=request.headers.get('cookie')?.split(/;\s*/).find(s=>s.startsWith(visitorCookie+'='))?.slice(visitorCookie.length+1);
  const identity=quayIdentity(await currentMember(request),cookie,join);
  if(!identity) throw new RequestError('REJOIN',409);
  return identity;
}
export async function GET(request) {
  try {
    const identity=await identityFor(request);
    return Response.json(await districtSnapshot(identity,new URL(request.url).searchParams.get('v')||''),{headers:privateHeaders});
  } catch(err) {return requestErrorResponse(err);}
}
export async function POST(request) {
  if(!sameOrigin(request)) return Response.json({error:'INVALID_ORIGIN'},{status:403,headers:privateHeaders});
  try {
    const body=await readJsonBody(request,3072);
    const enter=body.type==='enter';
    const identity=await identityFor(request,enter);
    const ip=(request.headers.get('x-forwarded-for')||'local').split(',')[0].trim();
    const limited=await rateLimit(enter?'quay-entry':'quay-actions',enter&&identity.guest?ip:identity.id,enter?45:180);
    if(limited) return limited;
    const data=enter ? await enterDistrict(identity) : await districtAction(identity,body);
    const headers=new Headers(privateHeaders);
    if(identity.issued) {
      const secure=(process.env.APP_ORIGIN || new URL(request.url).origin).startsWith('https://');
      headers.append('Set-Cookie',visitorCookie+'='+identity.issued+'; Path=/api/community/quay; HttpOnly; SameSite=Lax; Max-Age=604800'+(secure?'; Secure':''));
    }
    return Response.json(data,{headers});
  } catch(err) {return requestErrorResponse(err);}
}
