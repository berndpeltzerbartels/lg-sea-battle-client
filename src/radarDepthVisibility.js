// Full radar returns only when the boat physically reaches periscope depth.
export function usesUnderwaterRadar(submarine, depthOffset, periscopeOffset) {
  return submarine && depthOffset < periscopeOffset - 0.08;
}

export function shipVisibleAtRadarDepth(underwater, vehicleType, depthState) {
  const submerged = vehicleType === 'submarine' && (depthState === 'periscope' || depthState === 'submerged');
  return underwater ? vehicleType !== 'scout-plane' : !submerged;
}

// A deep-set torpedo runs at the hull of a submarine at periscope depth, like the server's TORPEDO_DEEP_RUN_Y.
export function torpedoDeepRunY(scale) {
  return (-.26 - 1.6 + .2) * scale;
}

// Surface radar still shows a deep-set torpedo; only one from a submerged submarine stays hidden.
export function torpedoVisibleAtRadarDepth(underwater, torpedo, scale = 3) {
  return torpedo?.state === 'running' && (underwater || !(torpedo.y < torpedoDeepRunY(scale) - 1));
}

// The server reports a torpedo that crossed a hull at the wrong depth and ran on.
export function isTorpedoPass(impact) {
  return impact?.reason === 'passed-under' || impact?.reason === 'passed-over';
}

export function torpedoTargetAtDepth(launchY, contact, scale) {
  if (!contact || contact.vehicleType === 'scout-plane') return false;
  // Match the server's torpedoDepthCanDamageShip gate, including depth transitions.
  if (launchY < -1) {
    return contact.vehicleType === 'submarine' && Number.isFinite(contact.y)
      && Math.abs(launchY - (contact.y + .2 * scale)) <= .5 * scale;
  }
  return contact.vehicleType !== 'submarine' || contact.depthState === 'surface';
}
