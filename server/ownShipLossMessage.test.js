import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lossMessage } from '../src/shipLosses.js';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
function extract(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  return source.slice(start, source.indexOf('\nfunction ', start + 1));
}

function fixture(state) {
  const messages = [];
  const notify = new Function('state', 'showDamageMessage', 'lossMessage', `
    let damageNotificationIds = new Set();
    const time = 0, playerId = state.playerId, playerServerShipId = state.playerServerShipId;
    const pendingPlayerServerShip = null, crewState = state.crewState, playerRoster = state.roster ?? [];
    ${extract('rosterPeople')}
    ${extract('isOwnShipId')}
    ${extract('notifyOwnShipLosses')}
    return notifyOwnShipLosses;`)(state, (text) => messages.push(text), lossMessage);
  return { notify, messages };
}

const cannonLoss = { id: 'loss-1', t: 10, shipId: 'dark-S9', designation: 'S 89', teamId: 'dark', captainId: 'player-BP-1',
  crew: ['player-BP-1'], weapon: 'cannon', causeShipId: 'light-S1', causeDesignation: 'Z 51', causeCaptainId: null, shooterId: null };

test('the captain of a ship sunk by a bot destroyer reads it at once, once', () => {
  const { notify, messages } = fixture({ playerId: 'player-BP-1', playerServerShipId: 'dark-S9' });
  notify({ t: 10, shipLosses: [cannonLoss] });
  notify({ t: 10.1, shipLosses: [cannonLoss] });
  assert.deepEqual(messages, ['Abgeschossen durch Kanone von Z 51']);
});

test('a gunner aboard reads it too, with the names of the people who did it; old losses stay quiet', () => {
  const roster = [{ playerId: 'player-GUN-1', name: 'Gunner', alias: 'GUN' }];
  const { notify, messages } = fixture({ playerId: 'player-MESS-1', playerServerShipId: null, crewState: { shipId: 'dark-S9' }, roster });
  notify({ t: 20, shipLosses: [{ ...cannonLoss, id: 'loss-2', t: 20, shooterId: 'player-GUN-1' }, { ...cannonLoss, id: 'loss-0', t: 12 }] });
  assert.deepEqual(messages, ['Abgeschossen durch Kanone von Z 51 (Schütze Gunner)']);
});
