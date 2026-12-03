import {createHash,timingSafeEqual} from 'node:crypto';
import {currentMember,privateHeaders,SESSION_COOKIE} from '../../../../../membership/server.mjs';
import {createSession,upsertLineMember} from '../../../../../membership/store.mjs';
import {rateLimit,requestErrorResponse} from '../../../../../security/request-guard.mjs';
import {storage} from '../../../../../storage/database.mjs';

export const runtime='nodejs';
export const dynamic='force-dynamic';

function permitted(url,key) {
  if(process.env.STORAGE_PROVIDER!=='sqlite'||!/^\/private\/tmp\/nugaom-quay-playtest-[a-zA-Z0-9_-]+\.sqlite$|^\/tmp\/nugaom-quay-playtest-[a-zA-Z0-9_-]+\.sqlite$/.test(process.env.DATABASE_PATH||'')) return false;
  const secret=process.env.QUAY_PLAYTEST_KEY;
  if(!/^[a-f0-9]{40}$/.test(secret||'')||!/^[a-f0-9]{40}$/.test(key||'')) return false;
  if(!timingSafeEqual(Buffer.from(secret),Buffer.from(key))) return false;
  return url.protocol==='http:'&&/^(127\.0\.0\.1|localhost|192\.168\.\d{1,3}\.\d{1,3}|10(?:\.\d{1,3}){3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/.test(url.hostname);
}

export async function GET(request) {
  const incoming=new URL(request.url);
  const forwardedProtocol=request.headers.get('x-forwarded-proto');
  const host=request.headers.get('host')||incoming.host;
  let address;
  try { address=new URL('http://'+host); } catch {}
  const player=incoming.searchParams.get('player');
  if(!address||forwardedProtocol==='https'||!['a','b'].includes(player)||!permitted(address,incoming.searchParams.get('key'))) {
    return new Response(null,{status:404,headers:privateHeaders});
  }
  try {
    const headers=new Headers(privateHeaders);
    const panel=incoming.searchParams.get('panel');
    headers.set('Location',['rpg','arena','social','stalls','research'].includes(panel)?'/community?panel='+panel:'/community');
    headers.set('Referrer-Policy','no-referrer');
    const keyPrint=createHash('sha256').update(process.env.QUAY_PLAYTEST_KEY).digest('hex').slice(0,18);
    const lineId='quay-preview-'+keyPrint+'-'+player;
    if((await currentMember(request))?.line_id===lineId) return new Response(null,{status:303,headers});
    const limited=await rateLimit('quay-playtest',keyPrint,36);
    if(limited)return limited;
    const member=await upsertLineMember({lineId,displayName:player==='a'?'นักเดินทาง A':'นักเดินทาง B'});
    if(process.env.QUAY_PLAYTEST_ARCHIVE==='true'){
      const now=new Date();
      await storage.run('UPDATE members SET trial_started_at=COALESCE(trial_started_at,?),trial_ends_at=? WHERE id=?',
        now.toISOString(),new Date(now.getTime()+86400000).toISOString(),member.id);
    }
    const session=await createSession(member.id,new Date(Date.now()+86400000).toISOString());
    headers.append('Set-Cookie',SESSION_COOKIE+'='+session.value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400');
    return new Response(null,{status:303,headers});
  } catch(error) { return requestErrorResponse(error); }
}
