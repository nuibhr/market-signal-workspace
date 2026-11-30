import DaytradeWorkspace from '../../components/daytrade/daytrade-workspace.jsx';
import {membershipFor} from '../../membership/rights.mjs';
import {currentMember} from '../../membership/server.mjs';
import {redirect} from 'next/navigation';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const metadata={title:'Daytrade Scanner | Nugaom AI Pick'};
export default async function Page({searchParams}){
  const p=await searchParams;
  const market=['thai','dr','tfex','us','forex'].includes(p.market)?p.market:'forex';
  if(['thai','dr','tfex'].includes(market))redirect(`/${market}${typeof p.symbol==='string'?`?symbol=${encodeURIComponent(p.symbol)}`:''}`);
  const member=await currentMember();
  const rights = membershipFor(member);
  const access = !rights.authenticated ? 'line' : !rights.capabilities.autoPickFeed ? 'member'
    : !rights.markets.includes(market) ? 'vip' : null;
  return <DaytradeWorkspace access={access} market={market} initialSymbol={typeof p.symbol==='string'?p.symbol:null} viewer={member?{displayName:member.display_name,pictureUrl:member.picture_url}:null}/>;
}
