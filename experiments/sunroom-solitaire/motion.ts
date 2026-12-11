export interface Pose { x: number; y: number; z: number; rotation: number }

// Smooth acceleration and deceleration keep the travel visible for the whole move.
export function cardPose(from: Pose, to: Pose, progress: number, lift = .65): Pose {
  const t = Math.max(0, Math.min(1, progress));
  const ease = t * t * (3 - 2 * t);
  return {
    x: from.x + (to.x - from.x) * ease,
    y: from.y + (to.y - from.y) * ease + Math.sin(t * Math.PI) * lift,
    z: from.z + (to.z - from.z) * ease,
    rotation: from.rotation + (to.rotation - from.rotation) * ease,
  };
}
