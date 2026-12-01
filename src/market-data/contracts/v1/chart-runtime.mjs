import {currentMember} from '../../../membership/server.mjs';
import {membershipFor} from '../../../membership/rights.mjs';
import {ALL_ASSETS} from '../../../markets/catalog.mjs';
import {candleClosedAt} from '../../delayed-candles.mjs';
import {rightsEvidence,scanAssets} from './runtime.mjs';
import {createChartHandler} from './chart-handlers.mjs';
import {intradayDisplayAllowed,readStockIntraday} from '../../stock-intraday.mjs';
const stockIntraday = async (asset,providers) => {
 try { return Response.json(await readStockIntraday(asset,providers)); }
 catch { return new Response(null,{status:503}); }
};
export const chartHandler=(read,market=null)=>createChartHandler({read,stockIntraday,intradayDisplayAllowed,currentMember,membershipFor,assets:ALL_ASSETS,scanAssets,evidence:rightsEvidence,closedAt:candleClosedAt,market});
