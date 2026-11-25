import { scannerBridge } from '../../../scanner/bridge.mjs';
import { createSqliteD1Compat, sqliteDatabase } from '../../../storage/sqlite.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request) {
  if ((process.env.STORAGE_PROVIDER || 'sqlite') !== 'sqlite') {
    return Response.json({ code: 'SCANNER_BRIDGE_DISABLED' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  return scannerBridge(request, {
    SCANNER_BRIDGE_SECRET: process.env.SCANNER_BRIDGE_SECRET,
    SCANNER_BRIDGE_ENABLED: 'true',
    DB: createSqliteD1Compat(sqliteDatabase()),
  });
}
