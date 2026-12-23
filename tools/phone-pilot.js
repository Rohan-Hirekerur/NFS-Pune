const w = (a) => Math.atan2(Math.sin(a), Math.cos(a));
G.autopilot = (P) => {
  const L = 9 + P.speed * 0.55,
    q = G.ground.nearestRoadPoint(P.x + Math.cos(P.h) * L, P.z + Math.sin(P.h) * L, P.h),
    e = w(Math.atan2(q.z - P.z, q.x - P.x) - P.h);
  G.stuck = P.speed < 2 ? (G.stuck ?? 0) + 1 : 0;
  if (G.stuck > 150) {
    G.stuck = 0;
    G.sim.respawn();
  }
  return {
    steer: Math.max(-1, Math.min(1, e * 2.4)),
    throttle: P.speed < (Math.abs(e) > 0.35 ? 9 : 21) ? 1 : 0,
    brake: Math.abs(e) > 0.5 && P.speed > 12 ? 0.6 : 0,
    handbrake: 0,
    nitro: 0,
  };
};
