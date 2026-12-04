import { currentMember } from '../../membership/server.mjs';
import { RequestError } from '../../security/request-guard.mjs';
import { quayIdentity, visitorCookie } from './session.mjs';

export async function requestQuayIdentity(request,join=false) {
  const cookie=request.headers.get('cookie')?.split(/;\s*/).find(s=>s.startsWith(visitorCookie+'='))?.slice(visitorCookie.length+1);
  const identity=quayIdentity(await currentMember(request),cookie,join);
  if(!identity) throw new RequestError('REJOIN',409);
  return identity;
}
