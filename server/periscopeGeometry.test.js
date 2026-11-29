import test from 'node:test';
import assert from 'node:assert/strict';
import { periscopeMastTop, periscopeMastBase, periscopeSizeScale, periscopeLiftAtDepth, periscopeFoamStrength } from '../src/periscopeGeometry.js';
import { createPeriscopeFoamState } from '../src/periscopeFoamState.js';
test('trial scales the complete mast height and extension by thirty percent, retracting at surface and deep', () => {
  const previousHeight = .986 * .9 + (periscopeMastBase + .986 * .9 - 1.86) * .2;
  assert.equal(periscopeSizeScale, 1.3);
  assert.ok(Math.abs((periscopeMastTop - periscopeMastBase + periscopeLiftAtDepth(-1.6)) / previousHeight - 1.3) < 1e-10);
  assert.equal(periscopeLiftAtDepth(0), 0);
  assert.equal(periscopeLiftAtDepth(-6.16), 0);
});
test('small periscope foam stays anchored, bounded, works in reverse and dissolves', () => {
  const state = createPeriscopeFoamState(3);
  state.update({x:0,z:0},0,9,1,.1);
  state.update({x:0,z:1},0,9,1,.1);
  const first = {...state.patches[0]};
  state.update({x:1,z:1},Math.PI/2,9,1,.1);
  assert.deepEqual(state.patches[0],first);
  for(let i=0;i<500;i++)state.update({x:1,z:-i},0,-9,1,.05);
  assert.equal(state.patches.length,164);
  const born=state.patches.map(p=>p.born);
  state.update({x:1,z:-499},0,0,0,2.3);
  assert.deepEqual(state.patches.map(p=>p.born),born);
  assert.ok(state.patches.every(p=>state.now-p.born>p.life));
});

test('Slow has the former one-third trace and higher speeds scale proportionally to FULL', () => {
  const factor = 10.5 / 13.5;
  const slow = .9 * factor;
  const full = 10.5;
  assert.equal(periscopeFoamStrength(0, slow, full), 0);
  assert.equal(periscopeFoamStrength(NaN, slow, full), 0);
  assert.equal(periscopeFoamStrength(slow, slow, full), .13);
  assert.equal(periscopeFoamStrength(full, slow, full), 1);
  assert.equal(periscopeFoamStrength(full * 2, slow, full), 1);
  for (const speed of [slow, 2.93 * factor, 6.18 * factor, 10.4 * factor, 12 * factor, full]) {
    const strength = periscopeFoamStrength(speed, slow, full);
    assert.ok(Math.abs(strength - (.13 + .87 * (speed - slow) / (full - slow))) < 1e-12);
    assert.equal(periscopeFoamStrength(-speed, slow, full), strength);
  }
  const state = createPeriscopeFoamState(3);
  state.update({x:0,z:0}, 0, slow, periscopeFoamStrength(slow, slow, full), .1);
  state.update({x:0,z:1}, 0, slow, periscopeFoamStrength(slow, slow, full), .1);
  assert.ok(state.patches.some(p => p.head));
  assert.ok(state.patches.slice(0, 144).some(p => Number.isFinite(p.born)));
});
test('FULL outer trail lasts 50 percent longer and pressure waves cover both mast positions', () => {
  const state=createPeriscopeFoamState(3);
  state.update({x:0,z:0},0,9,1,.1);
  state.update({x:0,z:1},0,9,1,.1);
  assert.ok(Math.abs(state.patches[0].life-2.1)<1e-10);
  const heads=state.patches.filter(p=>p.head);
  assert.equal(heads.length,20);
  assert.ok(heads.some(p=>p.z>1+.184*3));
  assert.ok(heads.some(p=>p.x<0) && heads.some(p=>p.x>0));
});
