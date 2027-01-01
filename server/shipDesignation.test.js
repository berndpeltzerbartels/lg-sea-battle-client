import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
function extract(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return source.slice(start, source.indexOf('\nfunction ', start + 1));
}

function designations() {
  return new Function('isHumanController', 'getPlayerInitials',
    `const shipDesignationsById = new Map();
     ${extract('createShipDesignation')}
     ${extract('rememberShipDesignations')}
     ${extract('getShipDesignation')}
     return { createShipDesignation, rememberShipDesignations };`)(
    (controller) => String(controller).startsWith('player-'), () => 'BP');
}

test('a ship shows the name the server gave it, also when it is out of sight or sunk', () => {
  const { createShipDesignation, rememberShipDesignations } = designations();
  rememberShipDesignations([{ id: 'dark-S11', teamId: 'dark', vehicleType: 'destroyer', designation: 'Z 91' }]);
  assert.equal(createShipDesignation({ id: 'dark-S11', teamId: 'dark', vehicleType: 'destroyer', designation: 'Z 91' }), 'Z 91');
  // A kill report only knows the id: never an S in front of the destroyer's number.
  assert.equal(createShipDesignation({ id: 'dark-S11', teamId: 'dark', controlledBy: 'bot' }), 'Z 91');
  assert.equal(createShipDesignation({ id: 'light-S1', controlledBy: 'player-BP-x' }), 'BP');
});

test('the client works no name out of the id or the type', () => {
  assert.ok(!source.includes('shipBase'));
  assert.equal(designations().createShipDesignation({ id: 'light-S3', teamId: 'light', vehicleType: 'torpedo-boat' }), '?');
});
