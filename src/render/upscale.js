// Makes a finished picture larger in one step and keeps its edges sharp, so that the city can be drawn with fewer pixels than the screen has. A trial: `?up=1` in the address turns it on.
// After Snapdragon Game Super Resolution 1 (https://github.com/SnapdragonGameStudios/snapdragon-gsr, sgsr/v1), rewritten for three.js, with its sharpening held back. Its notice:
//
// Copyright (c) 2025, Qualcomm Innovation Center, Inc. All rights reserved.
// SPDX-License-Identifier: BSD-3-Clause
//
// Redistribution and use in source and binary forms, with or without modification, are permitted provided that the following conditions are met:
// 1. Redistributions of source code must retain the above copyright notice, this list of conditions and the following disclaimer.
// 2. Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation
//    and/or other materials provided with the distribution.
// 3. Neither the name of the copyright holder nor the names of its contributors may be used to endorse or promote products derived from this software
//    without specific prior written permission.
// THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
// WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT,
// INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
// PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE)
// ARISING IN ANY WAY OUT OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
import { Fn, If, abs, clamp, dot, float, floor, fract, max, min, textureSize, uv, vec2, vec4 } from 'three/tsl';
const EDGE = 8 / 255, // smaller differences than this are left alone: most of a night picture, and there one read is enough
  SHARP = 1, // how steep edges become. The original has 2, which draws a grid into the glow around every lamp
  PART = 0.7, // how much of the change is made. With the original's two values, strings of bulbs and shop signs crawl 55 to 63 % more than without sharpening while the picture moves; with these 12 to 17 % more
  MOST = 23 / 255, // how far the brightness of a pixel may move before that
  FALL = 0.55, // how fast a neighbour counts less with its distance
  SPREAD = 2.181818; // how much less it counts when it differs from the four nearest
// pic: the texture node of the small picture, with display values from 0 to 1. Only its green is looked at closely, which stands in for the brightness; the change is then the same for all three colours.
export const upscaled = (pic) =>
  Fn(() => {
    const p = uv(),
      size = vec2(textureSize(pic, 0)),
      colour = pic.sample(p).level(0).rgb.toVar(), // what the browser would have done: a mix of the four nearest
      at = p.mul(size).add(vec2(-0.5, 0.5)),
      whole = floor(at),
      f = fract(at),
      four = (x, y) => pic.sample(whole.add(vec2(x, y)).div(size)).gather(1), // the four around a corner, in the order: below left, below right, above right, above left
      left = four(0, 0).toVar();
    If(
      abs(left.z.sub(left.y))
        .add(abs(colour.g.sub(left.y)))
        .add(abs(colour.g.sub(left.z)))
        .greaterThan(EDGE),
      () => {
        const right = four(2, 0).toVar(),
          rest = four(1, -1).wz.toVar(),
          low = four(1, 1).yx.toVar(),
          mean = left.y.add(left.z).add(right.x).add(right.w).mul(0.25).toVar();
        left.subAssign(mean);
        right.subAssign(mean);
        rest.subAssign(mean);
        low.subAssign(mean);
        const sum = dot(abs(left), vec4(1))
            .add(dot(abs(right), vec4(1)))
            .add(dot(abs(rest), vec2(1)))
            .add(dot(abs(low), vec2(1))),
          spread = float(SPREAD).div(max(sum, 1e-4)).toVar(),
          got = vec2(0).toVar();
        for (const [x, y, v] of [
          [0, -1, rest.x],
          [1, -1, rest.y],
          [1, 2, low.x],
          [0, 2, low.y],
          [-1, 1, left.x],
          [0, 1, left.y],
          [0, 0, left.z],
          [-1, 0, left.w],
          [1, 1, right.x],
          [2, 1, right.y],
          [2, 0, right.z],
          [1, 0, right.w],
        ]) {
          const d = f.sub(vec2(x, y)),
            r = dot(d, d)
              .mul(FALL)
              .add(clamp(abs(v).mul(spread), 0, 1))
              .toVar(),
            q = r.sub(4).toVar(),
            w = r.sub(1).mul(q).mul(q).mul(q);
          got.addAssign(vec2(w, w.mul(v)));
        }
        const top = max(max(left.y, left.z), max(right.x, right.w)),
          bottom = min(min(left.y, left.z), min(right.x, right.w)),
          g = clamp(got.y.div(got.x).mul(SHARP), bottom, top); // never beyond the four nearest, so no dark or bright rims
        colour.addAssign(clamp(g.sub(colour.g.sub(mean)), -MOST, MOST).mul(PART));
      },
    );
    return clamp(colour, 0, 1);
  })();
// The same arithmetic without a graphics chip, for the test and for comparing pictures: change both together. p: { w, h, d }, with d holding red, green and blue from 0 to 1, row by row
export function enlarged(p, W, H) {
  const out = { w: W, h: H, d: new Float32Array(W * H * 3) },
    within = (v, a, b) => Math.min(b, Math.max(a, v)),
    read = (x, y, c) => p.d[(within(y, 0, p.h - 1) * p.w + within(x, 0, p.w - 1)) * 3 + c];
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      const u = ((X + 0.5) / W) * p.w - 0.5,
        v = ((Y + 0.5) / H) * p.h - 0.5,
        i = Math.floor(u),
        j = Math.floor(v),
        a = u - i,
        b = v - j,
        colour = [0, 1, 2].map(
          (c) =>
            (read(i, j, c) * (1 - a) + read(i + 1, j, c) * a) * (1 - b) +
            (read(i, j + 1, c) * (1 - a) + read(i + 1, j + 1, c) * a) * b,
        ),
        green = (x, y) => read(i + x, j + y, 1),
        g = colour[1];
      let change = 0;
      if (Math.abs(green(0, 0) - green(0, 1)) + Math.abs(g - green(0, 1)) + Math.abs(g - green(0, 0)) > EDGE) {
        const near = [green(0, 0), green(1, 0), green(0, 1), green(1, 1)],
          mean = (near[0] + near[1] + near[2] + near[3]) / 4,
          all = [];
        for (let y = -1; y < 3; y++)
          for (let x = -1; x < 3; x++)
            if (x === 0 || x === 1 || y === 0 || y === 1) all.push([x, y, green(x, y) - mean]);
        const spread =
          SPREAD /
          Math.max(
            1e-4,
            all.reduce((s, q) => s + Math.abs(q[2]), 0),
          );
        let sum = 0,
          weight = 0;
        for (const [x, y, d] of all) {
          const r = ((a - x) ** 2 + (b - y) ** 2) * FALL + within(Math.abs(d) * spread, 0, 1),
            w = (r - 1) * (r - 4) ** 3;
          weight += w;
          sum += w * d;
        }
        const to = within((sum / weight) * SHARP, Math.min(...near) - mean, Math.max(...near) - mean);
        change = within(to - (g - mean), -MOST, MOST) * PART;
      }
      for (let c = 0; c < 3; c++) out.d[(Y * W + X) * 3 + c] = within(colour[c] + change, 0, 1);
    }
  return out;
}
