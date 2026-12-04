import test from 'node:test';
import assert from 'node:assert/strict';
import {daytradeRuntime} from './runtime.mjs';
test('native scanning stays enabled on local SQLite and never falls back to SQLite on D1',()=>{
 const env={STORAGE_PROVIDER:'sqlite'};
 assert.equal(daytradeRuntime('thai',env).enabled,true);assert.equal(daytradeRuntime('dr',env).enabled,true);
 assert.equal(daytradeRuntime('us',env).enabled,false);
 for(const market of ['thai','us']){
  const cloud=daytradeRuntime(market,{STORAGE_PROVIDER:'d1'});
  assert.equal(cloud.enabled,false);assert.equal(cloud.disabledReason,'NODE_RECEIVER_REQUIRED');
 }
 assert.equal(daytradeRuntime('thai',{DAYTRADE_DATABASE_PATH:'same.sqlite',DATABASE_PATH:'same.sqlite'}).enabled,false);
});
