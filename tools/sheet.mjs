// Joins pictures into one, two side by side, so that they can be looked at together. Uses the Mac's own picture tool.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { PNG } from 'pngjs';
export async function sheet(out, files, cols = 2, W = 1000) {
  const ims = files.map((f, i) => {
      const t = `${out}.${i}.png`;
      execFileSync('sips', ['-s', 'format', 'png', '--resampleWidth', String(W), f, '--out', t], { stdio: 'ignore' });
      const p = PNG.sync.read(fs.readFileSync(t));
      fs.unlinkSync(t);
      return p;
    }),
    H = Math.max(...ims.map((i) => i.height)),
    s = new PNG({ width: W * Math.min(cols, ims.length), height: H * Math.ceil(ims.length / cols) }),
    t = `${out}.tmp.png`;
  ims.forEach((p, k) => PNG.bitblt(p, s, 0, 0, p.width, p.height, (k % cols) * W, Math.floor(k / cols) * H));
  fs.writeFileSync(t, PNG.sync.write(s));
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', t, '--out', out], { stdio: 'ignore' });
  fs.unlinkSync(t);
}
