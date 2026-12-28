// Fixed pool of water-anchored foam marks. No particles, timers or growing history.
// hull (optional, destroyer): sternZ/bowZ where the marks start, laneScale spreads them, sizeScale
// enlarges and lifeScale lengthens the trail. Without it the torpedo boat's values apply.
export function createSternFoamState(scale, capacity = 144, { submarine = false, hull = null } = {}) {
  const laneScale = hull?.laneScale ?? 1, sizeScale = hull?.sizeScale ?? 1, lifeScale = hull?.lifeScale ?? 1;
  const patches = Array.from({ length: capacity }, () => ({ born: -Infinity }));
  let now = 0, cursor = 0, serial = 0, lastX = NaN, lastZ = NaN, distanceLeft = 0;
  const spacing = scale * (submarine ? .28 : .5);
  function reset() {
    for (const patch of patches) patch.born = -Infinity;
    lastX = lastZ = NaN;
    distanceLeft = 0;
  }
  function emit(x, z, heading, strength, reverse) {
    const sin = Math.sin(heading), cos = Math.cos(heading);
    for (const lane of [-1, 0, 1]) {
      const p = patches[cursor]; cursor = (cursor + 1) % capacity;
      const variation = ((serial++ * 37) % 101) / 100;
      // Astern motion leaves a narrower, shorter trail at the pointed bow.
      const localX = lane * (reverse ? (submarine ? .12 : .22) : (submarine ? .19 : .64)) * laneScale * scale
        + (variation - .5) * (submarine ? .05 : .12) * scale;
      const localZ = (reverse ? (hull?.bowZ ?? (submarine ? 4.65 : 4.15)) + variation * .12
        : (hull?.sternZ ?? (submarine ? -4.62 : -4.06)) - variation * .12) * scale;
      p.x = x + cos * localX + sin * localZ;
      p.z = z - sin * localX + cos * localZ;
      p.heading = heading + lane * .12;
      p.born = now;
      p.life = (2.2 + strength * 3.2 + variation * .4) * (lane === 0 ? .3 : .5) * lifeScale;
      p.width = scale * (submarine ? (lane === 0 ? .14 : .11) : (lane === 0 ? .31 : .21)) * (.5 + strength * .5) * sizeScale;
      p.length = scale * (submarine ? .34 + variation * .16 : .48 + variation * .22) * sizeScale;
      if (reverse) { p.life *= .7; p.width *= .75; p.length *= .7; }
      p.strength = strength;
      p.seed = variation;
      p.lane = lane;
    }
  }
  function update(position, heading, speed, strength, dt) {
    now += Math.max(0, dt);
    if (!Number.isFinite(lastX)) { lastX = position.x; lastZ = position.z; }
    const dx = position.x - lastX, dz = position.z - lastZ;
    const distance = Math.hypot(dx, dz);
    if (distance > scale * 30) { reset(); lastX = position.x; lastZ = position.z; return; }
    if (Math.abs(speed) > .3 && strength > .04 && distance > 0) {
      // Keep deposition continuous through turns; never move old marks with the ship.
      let offset = spacing - distanceLeft;
      let count = 0;
      while (offset <= distance && count++ < 8) {
        const t = offset / distance;
        emit(lastX + dx * t, lastZ + dz * t, heading, strength, speed < 0);
        offset += spacing;
      }
      distanceLeft = (distanceLeft + distance) % spacing;
    } else distanceLeft = 0;
    lastX = position.x; lastZ = position.z;
  }
  return { patches, update, reset, get now() { return now; } };
}
