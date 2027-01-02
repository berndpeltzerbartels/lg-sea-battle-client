// The battle radar in a window of its own, for a second monitor. The game keeps drawing it from this
// window into the other one: no second connection, no second game, and the radar is drawn once, not twice.

const WINDOW_NAME = "kuestenkrieg-radar";
const WINDOW_FEATURES = "popup,width=760,height=800";
// Some blockers let the window open and close it at once; look again after this many milliseconds.
const LATE_BLOCK_CHECK_MS = 400;
const FORWARDED_KEY_EVENTS = ["keydown", "keyup"];

const RADAR_WINDOW_HTML = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>Küstenkrieg – Radar</title>
<style>
  html, body { margin: 0; height: 100%; background: #04141c; color: #c7f4ef; overflow: hidden;
    font: 13px Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  body { display: grid; grid-template-rows: auto 1fr auto; }
  header { padding: 8px 12px 0; font-size: 11px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #9be5df; }
  main { display: grid; place-items: center; min-height: 0; padding: 8px; }
  canvas { width: min(100%, calc(100vh - 64px)); aspect-ratio: 1; border-radius: 50%; }
  footer { padding: 0 12px 10px; font-size: 12px; }
</style>
</head>
<body>
<header>Gefechtsradar</header>
<main><canvas id="radarWindowCanvas" width="600" height="600"></canvas></main>
<footer id="radarWindowStatus">Clear</footer>
</body>
</html>`;

/**
 * Opens the radar window. Returns the window's canvas and status line, or { blocked: true } when the
 * browser's popup blocker refused it. A blocker that closes the window right after opening it is
 * reported later through onLateBlock.
 */
export function openRadarWindow({ host = window, onClosed, onLateBlock } = {}) {
  let popup = null;
  try {
    popup = host.open("", WINDOW_NAME, WINDOW_FEATURES);
  } catch {
    popup = null;
  }
  if (!popup || popup.closed) return { blocked: true };

  const doc = popup.document;
  // A window of the same name from before is reused; give it fresh content either way.
  doc.open();
  doc.write(RADAR_WINDOW_HTML);
  doc.close();

  const canvas = doc.getElementById("radarWindowCanvas");
  const status = doc.getElementById("radarWindowStatus");
  const forward = (event) => {
    // Game keys keep working while the radar window has the focus.
    const copy = new host.KeyboardEvent(event.type, {
      key: event.key, code: event.code, location: event.location, repeat: event.repeat,
      shiftKey: event.shiftKey, altKey: event.altKey, ctrlKey: event.ctrlKey, metaKey: event.metaKey,
      bubbles: true, cancelable: true
    });
    if (!host.dispatchEvent(copy)) event.preventDefault();
  };
  for (const type of FORWARDED_KEY_EVENTS) popup.addEventListener(type, forward);

  let closedByGame = false;
  const handle = {
    blocked: false,
    canvas,
    status,
    isOpen: () => !popup.closed,
    close() {
      closedByGame = true;
      if (!popup.closed) popup.close();
    }
  };
  popup.addEventListener("pagehide", () => { if (!closedByGame) onClosed?.(); });
  host.addEventListener("pagehide", () => handle.close());
  host.setTimeout(() => {
    if (!closedByGame && popup.closed) onLateBlock?.();
  }, LATE_BLOCK_CHECK_MS);
  return handle;
}
