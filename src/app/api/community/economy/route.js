import { publishBroadcast } from '../../../../community/broadcasts.mjs';
import { discoverCityStamp } from '../../../../community/world-city-store.mjs';
import { redeemGear } from '../../../../community/gear-store.mjs';
import { currentMember, privateHeaders, sameOrigin } from '../../../../membership/server.mjs';
import { claimPlazaReward, claimPlazaSupplyDrop, getMemberEconomyState, purchasePlazaItem, submitWeekly2RPlan } from '../../../../community/economy.mjs';
import { getTopPetCompanions, interactWithPet } from '../../../../community/pets.mjs';
import { rateLimit, readJsonBody, requestErrorResponse } from '../../../../security/request-guard.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  if (!sameOrigin(request)) {
    return Response.json({ error: 'INVALID_ORIGIN' }, { status: 403, headers: privateHeaders });
  }
  try {
    const member = await currentMember(request);
    if (!member) {
      return Response.json({ error: 'LOGIN_REQUIRED' }, { status: 401, headers: privateHeaders });
    }
    const limited = await rateLimit('community-economy', member.id, 30);
    if (limited) return limited;
    const body = await readJsonBody(request, 4096);
    const action = body?.action;
    if (action === 'city_discover') {
      return Response.json(await discoverCityStamp(member, body.stamp), { headers: privateHeaders });
    }
    if (action === 'broadcast') {
      return Response.json(await publishBroadcast(member, body), { headers: privateHeaders });
    }
    if (action === 'claim') {
      return Response.json(await claimPlazaReward(member, body?.rewardId), { headers: privateHeaders });
    }
    if (action === 'supply_drop') {
      return Response.json(await claimPlazaSupplyDrop(member), { headers: privateHeaders });
    }
    if (action === 'gear') {
      return Response.json(await redeemGear(member, body), { headers: privateHeaders });
    }
    if (action === 'buy') {
      return Response.json(await purchasePlazaItem(member, { itemType: body?.itemType, itemId: body?.itemId }), { headers: privateHeaders });
    }
    if (action === 'submit-2r') {
      return Response.json(await submitWeekly2RPlan(member, body), { headers: privateHeaders });
    }
    if (action === 'pet_care') {
      const petRes = await interactWithPet(member, {
        action: body?.petAction,
        petName: body?.petName,
        petType: body?.petType,
      });
      const [economy, topPets] = await Promise.all([
        getMemberEconomyState(member.id),
        getTopPetCompanions(8),
      ]);
      return Response.json({ ...petRes, balance: economy.balance, economy, topPets }, { headers: privateHeaders });
    }
    return Response.json({ error: 'INVALID_ACTION' }, { status: 400, headers: privateHeaders });
  } catch (error) {
    return requestErrorResponse(error);
  }
}
