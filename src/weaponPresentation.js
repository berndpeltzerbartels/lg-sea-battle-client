export class WeaponHeadingHold {
  constructor() {
    this.enabled = { flak: false, cannon: false };
  }

  occupy(weapon, occupied) {
    if (!occupied) this.enabled[weapon] = false;
  }

  align(weapon) { this.enabled[weapon] = false; }
  manual(weapon) { this.enabled[weapon] = true; }
  follows(weapon) { return this.enabled[weapon]; }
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
