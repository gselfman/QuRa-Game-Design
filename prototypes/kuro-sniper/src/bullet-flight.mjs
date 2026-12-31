// Cinematic playback samples the very same frozen ballistic coefficients as
// GameCore. No homing, end-point interpolation or aim assistance is applied.
export function shotPointAt(shot, fraction) {
  const f = Math.max(0, fraction);
  return {
    x: shot.origin.x + shot.direction.x * shot.travel * f + (shot.wind + shot.field) * f * f,
    y: shot.origin.y + shot.direction.y * shot.travel * f + shot.zeroDrop * f - shot.drop * f * f,
    z: shot.origin.z + shot.direction.z * shot.travel * f,
  };
}

export function flightPresentationSeconds(distanceM) {
  return Math.min(4.2, 1.65 + Math.log2(Math.max(10, distanceM) / 10 + 1) * 0.3);
}

export function shotDebrief(point, targets, result) {
  const candidates = targets.filter(t => (!t.solved || t.id === result.targetId) && (!t.paintball || !t.hidden || t.id === result.targetId));
  const reference = candidates.slice().sort((a, b) =>
    Math.hypot(point.x - a.x, point.y - a.y) - Math.hypot(point.x - b.x, point.y - b.y)
  )[0];
  if (!reference) return null;
  const offsetX = point.x - reference.x, offsetY = point.y - reference.y;
  return {
    targetId: reference.id, targetX: reference.x, targetY: reference.y,
    offsetX, offsetY, correctionX: -offsetX, correctionY: -offsetY,
    gapM: Math.hypot(offsetX, offsetY),
  };
}
