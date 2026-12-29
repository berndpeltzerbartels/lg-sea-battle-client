// The server deadline describes an active hunt, not continuous visual contact.
export function isSubmarineDetectionVisible(detection, ship, serverTime) {
  return !!(ship?.vehicleType === 'submarine' && ship.state === 'active'
    && detection?.lifeId === ship.lifeId
    && Number.isFinite(detection.until) && Number.isFinite(serverTime) && detection.until > serverTime);
}

// How long the eye shines brighter after the hunters learned the position (first report or sonar).
export const SUBMARINE_DETECTION_FLASH_SECONDS = 1.5;

// Seconds the eye still shines brighter, or 0. A steady sonar contact keeps it bright.
export function submarineDetectionFlashRemaining(detection, serverTime) {
  if (!Number.isFinite(detection?.foundAt) || !Number.isFinite(serverTime)) return 0;
  const age = serverTime - detection.foundAt;
  return age >= 0 && age < SUBMARINE_DETECTION_FLASH_SECONDS ? SUBMARINE_DETECTION_FLASH_SECONDS - age : 0;
}
