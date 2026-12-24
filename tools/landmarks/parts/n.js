// ===== the small bridge over a stream (odha), as one sees it from a car: a parapet at the edge of the footpath, painted posts, and what the municipality wants to say =====
// h: towards the street. w: half its length. t: which of the notices, or none
function odha(g, l, ctx) {
  const F = frame(g, l, ctx, 0.12),
    W = l.w ?? 3.2,
    ST = [0.2, 0.185, 0.16],
    YEL = [0.62, 0.36, 0.015],
    INK = [0.012, 0.012, 0.013],
    low = Math.min(ground(F, ctx, -W, 0), ground(F, ctx, W, 0)) - 0.4;
  F.bx(-W, W, low, 0.78, -0.17, 0.17, ST);
  F.bx(-W, W, 0.78, 0.9, -0.23, 0.23, mul(ST, 1.5), '');
  for (const s of [-1, 1]) {
    // the posts at both ends, in the colours of every kerb in the city
    const P = F.at(s * (W + 0.2), 0, 0);
    for (let i = 0; i < 5; i++)
      P.bx(-0.24, 0.24, i ? i * 0.25 : low, (i + 1) * 0.25, -0.24, 0.24, i % 2 ? INK : YEL, 'bt');
    P.bx(-0.28, 0.28, 1.25, 1.34, -0.28, 0.28, mul(ST, 1.7), '');
    P.f(-0.07, 0.07, 1.04, 1.18, 0.25, lit(2.2, 0.25, 0.05)); // a reflector
  }
  wallOf(F, ctx, -W - 0.45, 0, W + 0.45, 0);
  if (l.t) {
    // a tin board on two pipes, that says it once and for all
    for (const u of [-0.75, 0.75]) F.bx(u - 0.03, u + 0.03, 0.9, 2.2, -0.03, 0.03, STEEL);
    F.bx(-1.2, 1.2, 1.3, 2.2, 0.03, 0.06, YEL, '');
    F.f(-1.14, 1.14, 1.35, 2.15, 0.066, lit(0.95, 0.6, 0.05));
    F.txt(l.t + '1', 0, 1.84, 0.075, 0.34, INK, { fit: 2.05 });
    F.txt(l.t + '2', 0, 1.47, 0.075, 0.34, INK, { fit: 2.05 });
  }
}
