import {isAdmin} from '../../../../membership/roles.mjs';
import {rateLimit,readJsonBody} from '../../../../security/request-guard.mjs';
import {storage} from '../../../../storage/database.mjs';
import { recentGmBroadcasts,publishBroadcast } from '../../../../community/broadcasts.mjs';
import { privateHeaders,currentMember,sameOrigin } from '../../../../membership/server.mjs';
import { requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const q = new URL(request.url).searchParams;
    if(q.has('audio')){
      const seq=Number(q.get('audio'));
      const clip=Number.isSafeInteger(seq)&&seq>0?await storage.first('SELECT a.mime,a.data FROM quay_gm_audio a JOIN plaza_broadcasts b USING(seq) WHERE a.seq=? AND b.owner_broadcast=1',seq):null;
      return clip?new Response(Buffer.from(clip.data,'base64'),{headers:{...privateHeaders,'Content-Type':clip.mime,'X-Content-Type-Options':'nosniff'}}):new Response(null,{status:404,headers:privateHeaders});
    }
    const rawAfter = Number(q.get('after'));
    const after = Number.isSafeInteger(rawAfter) && rawAfter >= 0 ? rawAfter : 0;
    const rows = await recentGmBroadcasts(after);
    const broadcasts = rows.map(row => ({
      id: `gm-broadcast:${row.seq}`,
      seq: row.seq,
      type: 'GM_BROADCAST',
      market: 'community',
      symbol: row.alias ? `GM ${row.alias}` : 'GM',
      alias: row.alias || 'ทีมงาน',
      body: row.body,
      href: row.linkedRoom?'/community?panel=social&room='+encodeURIComponent(row.linkedRoom):'/community?panel=social',
      audioUrl:row.hasAudio?'/api/community/broadcasts?audio='+row.seq:null,
      cost: row.cost ?? 0,
      createdAt: Number.isFinite(Number(row.createdAt))
        ? new Date(Number(row.createdAt)).toISOString()
        : new Date().toISOString(),
    }));
    return Response.json({ status: 'available', broadcasts }, { headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}

export async function POST(request){
  if(!sameOrigin(request))return Response.json({error:'INVALID_ORIGIN'},{status:403,headers:privateHeaders});
  try{
    const member=await currentMember(request);
    if(!isAdmin(member))return Response.json({error:'GM_OWNER_ONLY'},{status:403,headers:privateHeaders});
    const limited=await rateLimit('site-gm-radio',member.id,10);if(limited)return limited;
    const body=await readJsonBody(request,360000);
    return Response.json(await publishBroadcast(member,{...body,expectedCost:0,siteWide:true}),{headers:privateHeaders});
  }catch(error){return requestErrorResponse(error);}
}
