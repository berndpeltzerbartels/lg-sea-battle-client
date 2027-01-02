import test from 'node:test';
import assert from 'node:assert/strict';
import { openRadarWindow } from '../src/radarWindow.js';

class FakeTarget {
  constructor() { this.listeners = {}; }
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
  fire(type, event = {}) { for (const fn of this.listeners[type] ?? []) fn({ type, ...event }); }
}

function fakePopup() {
  const popup = new FakeTarget();
  popup.closed = false;
  popup.close = () => { popup.closed = true; popup.fire('pagehide'); };
  const elements = { radarWindowCanvas: { id: 'canvas' }, radarWindowStatus: { id: 'status' } };
  popup.document = { open() {}, write(html) { popup.html = html; }, close() {}, getElementById: (id) => elements[id] };
  return popup;
}

function fakeHost(openResult) {
  const host = new FakeTarget();
  host.timers = [];
  host.open = () => (typeof openResult === 'function' ? openResult() : openResult);
  host.setTimeout = (fn) => host.timers.push(fn);
  host.dispatched = [];
  host.KeyboardEvent = class { constructor(type, init) { Object.assign(this, init, { type }); } };
  host.dispatchEvent = (event) => { host.dispatched.push(event); return event.code !== 'KeyH'; };
  return host;
}

test('a popup blocker that returns no window is reported at once', () => {
  assert.equal(openRadarWindow({ host: fakeHost(null) }).blocked, true);
  assert.equal(openRadarWindow({ host: fakeHost(() => { throw new Error('blocked'); }) }).blocked, true);
  const closed = fakePopup();
  closed.closed = true;
  assert.equal(openRadarWindow({ host: fakeHost(closed) }).blocked, true);
});

test('a blocker that closes the window right after opening is reported later', () => {
  const popup = fakePopup();
  const host = fakeHost(popup);
  let lateBlocks = 0;
  const handle = openRadarWindow({ host, onLateBlock: () => lateBlocks++ });
  assert.equal(handle.blocked, false);
  popup.closed = true;
  host.timers.forEach((fn) => fn());
  assert.equal(lateBlocks, 1);
});

test('the open window gets the radar canvas and its keys reach the game', () => {
  const popup = fakePopup();
  const host = fakeHost(popup);
  const handle = openRadarWindow({ host });
  assert.equal(handle.canvas.id, 'canvas');
  assert.equal(handle.status.id, 'status');
  assert.match(popup.html, /Küstenkrieg – Radar/);
  let prevented = false;
  popup.fire('keydown', { code: 'KeyW', key: 'w', preventDefault() { prevented = true; } });
  popup.fire('keydown', { code: 'KeyH', key: 'h', preventDefault() { prevented = true; } });
  assert.deepEqual(host.dispatched.map((event) => event.code), ['KeyW', 'KeyH']);
  assert.equal(prevented, true, 'a key the game handles is not also handled by the radar window');
  host.timers.forEach((fn) => fn());
  assert.equal(handle.isOpen(), true);
});

test('closing by the player is reported, closing by the game is not', () => {
  const popup = fakePopup();
  const host = fakeHost(popup);
  let closedReports = 0;
  const handle = openRadarWindow({ host, onClosed: () => closedReports++ });
  popup.close();
  assert.equal(closedReports, 1);

  const second = fakePopup();
  const own = openRadarWindow({ host: fakeHost(second), onClosed: () => closedReports++ });
  own.close();
  assert.equal(second.closed, true);
  assert.equal(closedReports, 1);
  assert.equal(handle.isOpen(), false);
});

test('leaving the game closes the radar window', () => {
  const popup = fakePopup();
  const host = fakeHost(popup);
  openRadarWindow({ host });
  host.fire('pagehide');
  assert.equal(popup.closed, true);
});
