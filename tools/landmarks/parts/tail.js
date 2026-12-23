// the map's own list wins; everything it does not have yet is added from SITES
export function placeLandmarks(have = []) {
  return [...have, ...SITES.filter((s) => !have.some((l) => l.k === s.k && Math.hypot(l.x - s.x, l.z - s.z) < 25))];
}
