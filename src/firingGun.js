/**
 * The candidate nearest to a shell's start, all positions taken relative to the ship, so where the ship
 * model is drawn does not matter. Candidates are {key, x, z}; returns the key, or null without candidates.
 */
export function nearestFiringGun(candidates, startX, startZ) {
  let best = null;
  let bestDistance = Infinity;
  for (const candidate of candidates) {
    const distance = Math.hypot(candidate.x - startX, candidate.z - startZ);
    if (distance < bestDistance) { bestDistance = distance; best = candidate.key; }
  }
  return best;
}
