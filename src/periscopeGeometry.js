// Model units; keep the matching server SubmarinePeriscopeGeometry in sync.
export const periscopeSizeScale = 1.3; // Mast height and extension stay unchanged.
export const periscopeDiameterScale = periscopeSizeScale * 1.1;
export const periscopeMastBase = .66 + .64 * .9 - .012;
export const periscopeMastTop = periscopeMastBase + .986 * .9 * periscopeSizeScale;
export const periscopeExtraLift = (periscopeMastBase + .986 * .9 - 1.86) * .2 * periscopeSizeScale;
export function periscopeLiftAtDepth(depthOffset) {
  const depth = Math.abs(depthOffset ?? 0);
  const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x-a)/(b-a))); return t*t*(3-2*t); };
  return periscopeExtraLift * smooth(1.2, 1.6, depth) * (1-smooth(1.6, 1.9, depth));
}

// Slow now carries the former 1/3 trace (about 13% strength).
// Above Slow, scale proportionally with actual speed up to the unchanged FULL.
export function periscopeFoamStrength(speed, slowSpeed, fullSpeed) {
  const absolute = Math.abs(Number.isFinite(speed) ? speed : 0);
  if (absolute === 0) return 0;
  const slowStrength = .13;
  if (absolute < slowSpeed) return slowStrength * absolute / slowSpeed;
  const t = Math.max(0, Math.min(1, (absolute - slowSpeed) / (fullSpeed - slowSpeed)));
  return slowStrength + (1 - slowStrength) * t;
}
