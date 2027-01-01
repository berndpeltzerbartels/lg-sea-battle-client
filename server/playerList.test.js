import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
function extract(name) {
  const start = source.indexOf(`function ${name}(`);
  return source.slice(start, source.indexOf('\nfunction ', start + 1));
}
const labels = source.slice(source.indexOf('const playerStationLabels'), source.indexOf('};', source.indexOf('const playerStationLabels')) + 2);

function element() {
  return { children: [], dataset: {}, style: { setProperty() {} }, classList: { add() {} }, textContent: '',
    set innerHTML(_) { this.children = []; }, append(...items) { this.children.push(...items); } };
}

function render(roster, ships = []) {
  const rows = element();
  const body = { dataset: {} };
  new Function('playerListRows', 'document', 'serverShipsById', 'playerId', 'getTeamDefinition', 'createPlayerListMarker',
    'getRelativeBearingToShip', 'formatMapSector', `${labels}\n${extract('updatePlayerList')}\nreturn updatePlayerList;`)(
    rows, { createElement: element, body }, new Map(ships.map(s => [s.id, s])), 'player-MESS-1',
    () => ({ className: 'light' }), element, () => 0.5, () => 'H9')(roster, { 'player-BP-1': 4 });
  return rows.children.map(row => ({ state: row.dataset.playerState, cells: row.children.slice(1).map(c => c.textContent) }));
}

test('a sunk player stays in the list with the lost ship', () => {
  const rows = render([
    { playerId: 'player-BP-1', name: 'bernd', alias: 'BP', teamId: 'dark', shipId: 'dark-S9', designation: 'S 89', station: 'bridge', state: 'sunk' },
    { playerId: 'player-MESS-1', name: 'Messung', alias: 'MESS', teamId: 'light', shipId: 'light-S8', designation: 'S 58', station: 'cannon', state: 'active' }
  ], [{ id: 'light-S8', teamId: 'light', vehicleType: 'torpedo-boat' }]);
  assert.deepEqual(rows, [
    { state: 'sunk', cells: ['BP', 'S 89', '4', '', 'gesunken'] },
    { state: 'active', cells: ['MESS', 'S 58', '0', '', 'H9'] }
  ]);
});
