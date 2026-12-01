const rounds = ['morning_0930', 'afternoon_1330', 'evening_1730'];

try {
  const [round, mode, ...extra] = process.argv.slice(2);
  if (!rounds.includes(round) || (mode !== undefined && mode !== '--dry-run') || extra.length) {
    throw new Error('Usage: send-daily-playbook.mjs ROUND [--dry-run]');
  }

  const secret = (process.env.DAILY_SCAN_CRON_SECRET || process.env.AUTO_PICK_RUN_SECRET || '').trim();
  if (secret.length < 32) throw new Error('DAILY_SCAN_CRON_SECRET is missing or too short');

  const dry = mode === '--dry-run';
  const response = await fetch('http://127.0.0.1:3000/api/daily-scan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${secret}`,
      'X-Nugaom-Origin-Secret': process.env.VPS_ORIGIN_SECRET || '',
    },
    body: JSON.stringify({ round, broadcastTelegram: !dry }),
    signal: AbortSignal.timeout(240_000),
  });

  if (!response.ok) throw new Error(`/api/daily-scan returned HTTP ${response.status}`);
  const data = await response.json();
  if (!data.ok || data.round !== round || !Array.isArray(data.results) || !data.results.length) {
    throw new Error('Unexpected daily scan response');
  }

  for (const { market, pickedSymbols, telegram } of data.results) {
    const status = telegram?.reason === 'TRACKING_ACK_PENDING' ? telegram.reason : telegram?.sent ? 'SENT' : telegram?.skippedDuplicate ? 'ALREADY_SENT_OR_IN_PROGRESS' : telegram?.reason || 'FAILED';
    console.log(`${new Date().toISOString()} ${round} ${market} ${status} picks=${telegram?.picksCount ?? pickedSymbols?.length ?? 0}`);
    if (!['SENT', 'ALREADY_SENT_OR_IN_PROGRESS', 'NO_VALID_PICKS', 'SKIPPED_BY_REQUEST'].includes(status)) {
      process.exitCode = 1;
    }
  }
} catch (error) {
  console.error(`${new Date().toISOString()} Daily scan delivery: ${error.message}`);
  process.exitCode = 1;
}
