/** Seconds a gun keeps its world heading after the gunner last moved or fired it. */
export const WEAPON_HEADING_HOLD_SECONDS = 4;

/**
 * A gun the gunner moved keeps its world heading while the ship turns, but only while the gunner
 * is busy with it: moving or firing it extends the hold, after a pause it turns with the ship again.
 */
export class WeaponHeadingHold {
  constructor(holdSeconds = WEAPON_HEADING_HOLD_SECONDS) {
    this.holdSeconds = holdSeconds;
    this.enabled = { flak: false, cannon: false };
    this.activeAt = { flak: 0, cannon: 0 };
  }

  occupy(weapon, occupied) {
    if (!occupied) this.enabled[weapon] = false;
  }

  align(weapon) { this.enabled[weapon] = false; }
  /** The gunner moved or fired the gun. */
  manual(weapon, now = 0) { this.enabled[weapon] = true; this.activeAt[weapon] = now; }
  follows(weapon, now = 0) {
    if (this.enabled[weapon] && now - this.activeAt[weapon] > this.holdSeconds) this.enabled[weapon] = false;
    return this.enabled[weapon];
  }
}

export class WeaponShotEvents {
  constructor() {
    this.seen = new Set();
    this.sessionId = null;
  }

  consume(sessionId, shots, playerId, emit) {
    if (this.sessionId !== sessionId) {
      this.seen.clear();
      this.sessionId = sessionId;
    }
    const current = new Set();
    for (const shot of shots) {
      const key = `${shot.id}@${shot.firedAt}`;
      current.add(key);
      if (!this.seen.has(key) && shot.shooterPlayerId !== playerId) emit(shot);
    }
    this.seen = current;
  }
}

// Same curve as the server's FlakProjectile: ballistic until the water, then straight on.
export function remoteShotFlight(shot, age, gravity) {
  const x0 = Number.isFinite(shot.x) ? shot.x : 0, y0 = Number.isFinite(shot.y) ? shot.y : 0;
  const z0 = Number.isFinite(shot.z) ? shot.z : 0;
  const vx = Number.isFinite(shot.vx) ? shot.vx : 0, vy = Number.isFinite(shot.vy) ? shot.vy : 0;
  const vz = Number.isFinite(shot.vz) ? shot.vz : 1;
  const entry = y0 < 0 ? 0 : (vy + Math.sqrt(vy * vy + 2 * gravity * y0)) / gravity;
  if (age < entry) {
    return { x: x0 + vx * age, y: y0 + vy * age - 0.5 * gravity * age * age, z: z0 + vz * age, vx, vy: vy - gravity * age, vz };
  }
  const entryVy = vy - gravity * entry, under = age - entry;
  return { x: x0 + vx * age, y: Math.min(0, y0) + entryVy * under, z: z0 + vz * age, vx, vy: entryVy, vz };
}

/** Seconds over which a teammate's shell moves from the drawn muzzle onto the server's path. */
export const SHELL_MUZZLE_BLEND_SECONDS = 0.35;
/** A drawn muzzle farther than this from the server's start is not followed: the shell stays on its path. */
export const SHELL_MUZZLE_BLEND_MAX_METERS = 4;

/**
 * The offset that starts a shell at the muzzle this browser draws instead of at the shooter's start,
 * which lies a little elsewhere on a moving ship. Null when there is nothing to blend.
 */
export function shellMuzzleOffset(muzzle, start) {
  if (![muzzle?.x, muzzle?.y, muzzle?.z, start?.x, start?.y, start?.z].every(Number.isFinite)) return null;
  const x = muzzle.x - start.x, y = muzzle.y - start.y, z = muzzle.z - start.z;
  const distance = Math.hypot(x, y, z);
  return distance > 0.01 && distance <= SHELL_MUZZLE_BLEND_MAX_METERS ? { x, y, z } : null;
}

/** Share of the muzzle offset still shown after {@code age} seconds of flight: 1 at the muzzle, then easing to 0. */
export function shellMuzzleOffsetWeight(age) {
  const t = Math.min(1, Math.max(0, age / SHELL_MUZZLE_BLEND_SECONDS));
  return 1 - t * t * (3 - 2 * t);
}
