import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { getPlatformProxy } from 'wrangler';
import { TFEX_INTELLIGENCE_SCHEMA } from '../src/tfex-intelligence/schema.mjs';
import { withD1Database } from '../src/storage/database.mjs';
import { demoFor } from '../src/tfex-intelligence/demo.mjs';
import { claimScan, publishSignal, trackSignal, latestSignal } from '../src/tfex-intelligence/store.mjs';

const directory = await mkdtemp(join(tmpdir(), 'tfex-intelligence-d1-'));
let runtime;
try {
  const configPath = join(directory, 'wrangler.json');
  await writeFile(configPath, JSON.stringify({
    name: 'tfex-intelligence-fixture',
    compatibility_date: '2026-01-01',
    d1_databases: [{ binding:'DB', database_name:'tfex-fixture', database_id:'00000000-0000-4000-8000-000000000033' }],
  }));
  runtime = await getPlatformProxy({ configPath, persist:false, remoteBindings:false });
  const db = runtime.env.DB;
  const statements = ['CREATE TABLE members(id TEXT PRIMARY KEY)', ...TFEX_INTELLIGENCE_SCHEMA.split(';').map(sql => sql.trim()).filter(Boolean)];
  await db.batch(statements.map(sql => db.prepare(sql)));
  const { asOf, contract, scan, engineVersion } = demoFor('S50');
  await withD1Database(db, async () => {
    assert(await claimScan(asOf));
    assert.equal(await claimScan(asOf), null);
    const data = { root:'S50', symbol:contract.symbol, tradeDay:'2026-12-01', setup:scan.setup, engineVersion, contract };
    const row = await publishSignal(data);
    assert.equal(row.id, (await publishSignal(data)).id);
    const [lo,hi] = scan.setup.zone;
    await trackSignal(row, [{time:asOf,open:lo,low:lo,high:hi,close:hi}], asOf+300);
    assert.deepEqual((await latestSignal(contract.symbol,asOf+300)).events.map(event => event.status), ['WAITING','ENTRY_TOUCHED']);
  });
  console.log('Native D1 migration, lease, dedup and audit passed');
} finally {
  await runtime?.dispose();
  await rm(directory, { recursive:true, force:true });
}
