import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampMascot,
  restoreMascot,
  saveMascot,
  chatPlacement,
  dockedChatPlacement,
  resolveInitialDocked,
  MASCOT_WIDTH,
  MASCOT_HEIGHT,
} from './assistant-position.mjs';

test('dragged mascot and restored positions stay reachable after resizing to mobile', () => {
  const desktop = { width: 1440, height: 900 };
  const mobile = { width: 360, height: 640 };
  const start = clampMascot({ x: 1300, y: 720 }, desktop);
  const saved = saveMascot(start, desktop);
  const restored = restoreMascot(saved, mobile);
  assert.ok(restored.x >= 8 && restored.x + MASCOT_WIDTH <= 352);
  assert.ok(restored.y >= 8 && restored.y + MASCOT_HEIGHT <= 632);

  const mobilePhone = { width: 390, height: 844 };
  const phonePos = clampMascot({ x: 390, y: 844 }, mobilePhone);
  assert.ok(
    phonePos.y + MASCOT_HEIGHT <= 776,
    `Expected mascot bottom (${phonePos.y + MASCOT_HEIGHT}) above mobile dock top (776)`
  );
  assert.deepEqual(restoreMascot('{bad', mobile), clampMascot(null, mobile));
  assert.deepEqual(restoreMascot('{"x":900,"y":-5}', mobile), clampMascot(null, mobile));
});

test('chat remains inside the viewport near all corners, when docked, and when the mobile keyboard reduces height', () => {
  for (const size of [
    { width: 1440, height: 900 },
    { width: 360, height: 640 },
    { width: 360, height: 300 },
  ]) {
    for (const position of [
      { x: 0, y: 0 },
      { x: 2000, y: 2000 },
      { x: 0, y: 2000 },
      { x: 2000, y: 0 },
    ]) {
      const p = chatPlacement(clampMascot(position, size), size);
      assert.ok(p.left >= 12 && p.top >= 12);
      assert.ok(p.left + p.width <= size.width - 12);
      assert.ok(p.top + p.height <= size.height - 12);
    }
    const docked = dockedChatPlacement(size);
    assert.ok(docked.left >= 12 && docked.top >= 12);
    assert.ok(docked.left + docked.width <= size.width - 12);
    assert.ok(docked.top + docked.height <= size.height - 12);
  }
});

test('resolveInitialDocked auto-docks on landing page and honors saved user preference elsewhere', () => {
  assert.equal(resolveInitialDocked({ pathname: '/', storedPreference: null }), true);
  assert.equal(resolveInitialDocked({ pathname: '/', storedPreference: '0' }), true);
  assert.equal(resolveInitialDocked({ pathname: '/thai', storedPreference: null }), false);
  assert.equal(resolveInitialDocked({ pathname: '/thai', storedPreference: '1' }), true);
  assert.equal(resolveInitialDocked({ pathname: '/us', storedPreference: '0' }), false);
});
