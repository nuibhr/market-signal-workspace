import { storage } from '../../storage/database.mjs';

export async function marketSummary(identity) {
  const result=await storage.first('SELECT COALESCE(SUM(points),0) AS points,COUNT(*) AS completed FROM quay_market_journal WHERE profile=?',identity.id);
  return {points:result?.points||0,completed:result?.completed||0};
}
