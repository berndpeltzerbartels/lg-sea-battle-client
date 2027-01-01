import test from 'node:test';
import assert from 'node:assert/strict';
import { lossFeedLabels, lossMessage } from '../src/shipLosses.js';

const people = new Map([
  ['player-BP-1', { name: 'bernd', alias: 'BP' }],
  ['player-MESS-1', { name: 'Messung', alias: 'MESS' }],
  ['player-GUN-1', { name: 'Gunner', alias: 'GUN' }]
]);

test('a bot destroyer sinking a player: the player and the destroyer by its name', () => {
  const loss = { shipId: 'dark-S9', designation: 'S 89', captainId: 'player-BP-1', crew: ['player-BP-1'], weapon: 'cannon',
    causeShipId: 'light-S1', causeDesignation: 'Z 51', causeCaptainId: null, shooterId: null };
  assert.deepEqual(lossFeedLabels(loss, people), { targetLabel: 'BP', sourceLabel: 'Z 51', weaponLabel: 'Kanone' });
  assert.equal(lossMessage(loss, people), 'Abgeschossen durch Kanone von Z 51');
});

test('a gunner on a bot destroyer is named; captain and gunner both in the message', () => {
  const gunnerOnBot = { shipId: 'dark-S9', designation: 'S 89', crew: [], weapon: 'cannon', causeShipId: 'light-S1',
    causeDesignation: 'Z 51', causeCaptainId: null, shooterId: 'player-GUN-1' };
  assert.equal(lossFeedLabels(gunnerOnBot, people).sourceLabel, 'GUN', 'A person, not the ship');
  assert.equal(lossFeedLabels(gunnerOnBot, people).targetLabel, 'S 89', 'A bot ship by its name');
  assert.equal(lossMessage(gunnerOnBot, people), 'Abgeschossen durch Kanone von Z 51 (Schütze Gunner)');
  const crewed = { ...gunnerOnBot, causeCaptainId: 'player-MESS-1' };
  assert.equal(lossFeedLabels(crewed, people).sourceLabel, 'MESS', 'The feed has room for the captain');
  assert.equal(lossMessage(crewed, people), 'Abgeschossen durch Kanone von Z 51 (Kapitän Messung, Schütze Gunner)');
});

test('ram, sinking wreck and own torpedo read as what happened', () => {
  const base = { shipId: 'light-S3', designation: 'S 53', crew: ['player-MESS-1'], captainId: 'player-MESS-1' };
  assert.equal(lossMessage({ ...base, weapon: 'ram', causeShipId: 'dark-S2', causeDesignation: 'S 82', causeCaptainId: 'player-BP-1', shooterId: 'player-BP-1' }, people),
    'Gerammt von S 82 (Kapitän bernd)');
  assert.equal(lossMessage({ ...base, weapon: 'wreck', causeShipId: 'dark-H1', causeDesignation: 'H 81' }, people),
    'Vom sinkenden Schiff H 81 mitgerissen');
  assert.equal(lossMessage({ ...base, weapon: 'torpedo', causeShipId: 'light-S3', causeDesignation: 'S 53' }, people),
    'Durch Torpedo des eigenen Schiffs versenkt');
});
