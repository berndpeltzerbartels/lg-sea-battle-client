import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestFiringGun } from '../src/firingGun.js';

const cannons = [{ key: 'forwardCannon', x: 0, z: 19 }, { key: 'aftCannon', x: 0, z: -13 }];

test('a crewmate shot from the aft cannon gets its smoke at the aft cannon', () => {
  assert.equal(nearestFiringGun(cannons, .4, -14), 'aftCannon');
  assert.equal(nearestFiringGun(cannons, -.3, 20.5), 'forwardCannon');
});

test('ships without several guns of that kind fall back to their single gun', () => {
  assert.equal(nearestFiringGun([], 0, 0), null);
});
