import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { initializeDaytrade } from './store.mjs';

const stores = new Map();

export function daytradeConfig(env = process.env) {
  const databasePath = env.DAYTRADE_DATABASE_PATH || env.FOREX_MT5_DATABASE_PATH || 'data/daytrade.sqlite';
  const nodeStorage =
    ((env.STORAGE_PROVIDER || 'sqlite') === 'sqlite' ||
      (env.STORAGE_PROVIDER === 'd1-http' && env.AUTO_PICK_PERSISTENT_SERVER_CONFIRMED === 'true')) &&
    env.NUGAOM_CLOUD_BUILD !== 'true' &&
    env.AUTO_PICK_RUNTIME !== 'cloudflare';
  const separateDatabase =
    databasePath === ':memory:' ||
    resolve(databasePath) !== resolve(env.DATABASE_PATH || './data/nugaom.sqlite');
  const disabledReason = !nodeStorage
    ? 'NODE_RECEIVER_REQUIRED'
    : !separateDatabase
      ? 'SEPARATE_DATABASE_REQUIRED'
      : null;

  return {
    enabled: !disabledReason,
    disabledReason,
    databasePath,
    servers: [],
    historyPolicy: 'observed-clock-only',
  };
}

export class DaytradeLocalStore {
  constructor(path = ':memory:') {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    initializeDaytrade(this.db);
    this._limits = new Map();
  }

  connection() {
    return null;
  }

  limit(scope, key, maxPerMinute = 90) {
    const bucket = `${scope}:${key}:${Math.floor(Date.now() / 60000)}`;
    const count = (this._limits.get(bucket) || 0) + 1;
    this._limits.set(bucket, count);
    if (count > maxPerMinute) {
      const err = new Error('RATE_LIMITED');
      err.status = 429;
      throw err;
    }
  }

  close() {
    this.db.close();
  }
}

export function daytradeStoreFor(config) {
  const path = config?.databasePath || ':memory:';
  if (!stores.has(path)) stores.set(path, new DaytradeLocalStore(path));
  return stores.get(path);
}
