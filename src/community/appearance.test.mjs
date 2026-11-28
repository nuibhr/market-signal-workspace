import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { characters, costumes, poses, readAppearance, spritePath, validAppearance } from './appearance.mjs';
import { scanDayCredit, SCAN_DAY_SCHEMA } from './scan-level.mjs';

test('every selectable character, garment and pose has a unique sprite', () => {
  const paths = new Set();
  for (const { id: character } of characters) for (const { id: costume } of costumes) for (const pose of poses) {
    const appearance = { character, costume, pose, alias:'นักเดินทาง' };
    assert.ok(validAppearance(appearance));
    assert.deepEqual(readAppearance(JSON.stringify(appearance)), appearance);
    const path = spritePath(appearance);
    assert.ok(existsSync(new URL('../../public' + path, import.meta.url)));
    paths.add(path);
  }
  assert.equal(paths.size, 12);
  assert.equal(validAppearance({ ...readAppearance(null), costume:'unknown' }), false);
  assert.equal(readAppearance('{"body":1,"pose":1,"alias":"มะลิ"}').character, 'braid');
  assert.equal(readAppearance('invalid').pose, 'standing');
});

test('changing appearances preserves eligible scan days, including retries', () => {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE members(id TEXT PRIMARY KEY); INSERT INTO members VALUES ('u')");
  db.exec(SCAN_DAY_SCHEMA);
  for (const day of ['2026-11-01','2026-11-01','2026-11-02','2026-11-03']) {
    for (const op of scanDayCredit('u',day,[{status:'available',signalEligible:true}])) db.prepare(op.sql).run(...op.params);
  }
  assert.deepEqual(scanDayCredit('u','2026-11-04',[{status:'available',signalEligible:false}]), []);
  for (const costume of costumes) {
    db.prepare('INSERT OR REPLACE INTO community_avatars VALUES(?,?,?)').run('u',JSON.stringify({...readAppearance(null),costume:costume.id}),0);
  }
  assert.equal(db.prepare('SELECT COUNT(*) AS days FROM community_scan_days').get().days,3);
  db.close();
});
