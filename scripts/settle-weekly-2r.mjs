import { settleWeekly2R } from '../src/community/weekly-2r-settlement.mjs';
import { closeStorage } from '../src/storage/database.mjs';

try {
  const result = await settleWeekly2R();
  console.log(JSON.stringify(result));
  if (result.unavailable || result.rewardRetries) process.exitCode = 1;
} finally {
  await closeStorage();
}
