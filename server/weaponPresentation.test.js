import test from "node:test";
import assert from "node:assert/strict";
import { WeaponHeadingHold, WeaponShotEvents, remoteShotFlight, shellMuzzleOffset, shellMuzzleOffsetWeight,
  SHELL_MUZZLE_BLEND_SECONDS } from "../src/weaponPresentation.js";

test("alignment disables heading hold until that weapon is manually moved", () => {
  const hold = new WeaponHeadingHold();
  hold.align("cannon");
  assert.equal(hold.follows("cannon"), false);
  hold.manual("flak");
  assert.equal(hold.follows("cannon"), false);
  hold.manual("cannon");
  assert.equal(hold.follows("cannon"), true);
});

test("heading hold lasts while the gunner moves or fires, then the gun turns with the ship again", () => {
  const hold = new WeaponHeadingHold(4);
  hold.manual("cannon", 10);
  assert.equal(hold.follows("cannon", 13.9), true);
  hold.manual("cannon", 13.9); // a shot or another movement extends the hold
  assert.equal(hold.follows("cannon", 17.5), true);
  assert.equal(hold.follows("cannon", 18), false, "four seconds without activity");
  assert.equal(hold.follows("cannon", 18.1), false, "stays off until the gunner acts again");
  hold.manual("cannon", 20);
  assert.equal(hold.follows("cannon", 20), true);
});

test("retained shots emit once without a live projectile and skip the local shooter", () => {
  const events = new WeaponShotEvents();
  const emitted = [];
  const shots = [
    { id: "cannon-1", firedAt: 1, shooterPlayerId: "gunner" },
    { id: "flak-2", firedAt: 1, shooterPlayerId: "self" }
  ];
  const emit = shot => emitted.push(shot.id);
  events.consume("session", shots, "self", emit);
  events.consume("session", shots, "self", emit);
  assert.deepEqual(emitted, ["cannon-1"]);
  events.consume("session", [], "self", emit);
  assert.equal(events.seen.size, 0);
  events.consume("new-session", shots, "self", emit);
  assert.equal(emitted.length, 2);
});

test("bridge receives every flak flash once even when no projectile remains", () => {
  const events = new WeaponShotEvents();
  const emitted = [];
  const emit = shot => emitted.push(shot.id);
  const shot = index => ({ id: `flak-${index}`, firedAt: index / 10, shooterPlayerId: "gunner" });
  events.consume("session", [shot(1), shot(2)], "captain", emit);
  events.consume("session", [shot(1), shot(2), shot(3)], "captain", emit);
  events.consume("session", [shot(2), shot(3)], "captain", emit);
  assert.deepEqual(emitted, ["flak-1", "flak-2", "flak-3"]);
});


test("heading hold starts inactive and requires aiming again after leaving a weapon", () => {
  const hold = new WeaponHeadingHold();
  for (const weapon of ["flak", "cannon"]) {
    assert.equal(hold.follows(weapon), false);
    hold.occupy(weapon, true);
    assert.equal(hold.follows(weapon), false);
    hold.manual(weapon);
    hold.occupy(weapon, true);
    assert.equal(hold.follows(weapon), true);
    hold.occupy(weapon, false);
    assert.equal(hold.follows(weapon), false);
    hold.occupy(weapon, true);
    assert.equal(hold.follows(weapon), false);
    hold.manual(weapon);
    assert.equal(hold.follows(weapon), true);
  }
});

test('a teammate shell flies on the server curve: ballistic, then straight on under water', () => {
  const shot = { x: 10, y: 3, z: -5, vx: 20, vy: 50, vz: 40 };
  const air = remoteShotFlight(shot, 2, 9);
  assert.deepEqual(air, { x: 50, y: 3 + 100 - 18, z: 75, vx: 20, vy: 50 - 18, vz: 40 });

  // Server FlakProjectile: water entry at the positive root, then entry velocity unchanged.
  const falling = { x: 0, y: 0.1, z: 30, vx: 0, vy: -100, vz: 100 };
  const entry = (-100 + Math.sqrt(100 * 100 + 2 * 9 * 0.1)) / 9;
  const under = remoteShotFlight(falling, 0.3, 9);
  const entryVy = -100 - 9 * entry;
  assert.equal(under.x, 0);
  assert.ok(Math.abs(under.z - (30 + 100 * 0.3)) < 1e-9);
  assert.ok(Math.abs(under.y - entryVy * (0.3 - entry)) < 1e-9);
  assert.ok(Math.abs(under.vy - entryVy) < 1e-12, 'no gravity under water');
});

test("a teammate's shell leaves the drawn muzzle and settles on the server's path", () => {
  const offset = shellMuzzleOffset({ x: 1.2, y: 3.5, z: -0.6 }, { x: 0, y: 3.4, z: 0 });
  assert.deepEqual(offset, { x: 1.2, y: 0.10000000000000009, z: -0.6 });
  assert.equal(shellMuzzleOffsetWeight(0), 1, "at the muzzle");
  assert.ok(shellMuzzleOffsetWeight(SHELL_MUZZLE_BLEND_SECONDS / 2) > 0.4 && shellMuzzleOffsetWeight(SHELL_MUZZLE_BLEND_SECONDS / 2) < 0.6);
  assert.equal(shellMuzzleOffsetWeight(SHELL_MUZZLE_BLEND_SECONDS), 0, "on the server's path, where hits are decided");
  assert.equal(shellMuzzleOffset({ x: 30, y: 3, z: 0 }, { x: 0, y: 3, z: 0 }), null, "a model far off its ship is not followed");
  assert.equal(shellMuzzleOffset(null, { x: 0, y: 3, z: 0 }), null);
});
