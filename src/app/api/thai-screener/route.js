import {marketHandler} from '../../../market-data/contracts/v1/runtime.mjs';
import {apiError,privateHeaders} from '../../../market-data/contracts/v1/http.mjs';
import {currentMember,sameOrigin} from '../../../membership/server.mjs';
import {membershipFor} from '../../../membership/rights.mjs';
import {enrichRowsWithLiveQuotes} from '../../../market-data/stock-doctor.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const baseGet=marketHandler('thai','thai');
export async function GET(request){
 const res=await baseGet(request);
 const url=new URL(request.url);
 if(!res.ok||url.searchParams.get('format')==='canonical')return res;
 try{
  const body=await res.json();
  if(Array.isArray(body?.rows)&&body.rows.length>0){
   body.rows=await enrichRowsWithLiveQuotes(body.rows,'thai');
  }
  return Response.json(body,{status:res.status,headers:privateHeaders});
 }catch{
  return res;
 }
}
export async function POST(request){
 if(!sameOrigin(request))return apiError('INVALID_ORIGIN');
 if(!membershipFor(await currentMember()).capabilities.autoPickFeed)return apiError('MEMBERSHIP_REQUIRED');
 return GET(request);
}
