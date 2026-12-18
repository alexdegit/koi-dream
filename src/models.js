// 用成千上万笔“颜料”（带方向的小色块）堆出鲤鱼和女孩
import { rng, smooth, clamp } from './common.js';
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); return (hash(i, j) * (1 - f) + hash(i + 1, j) * f) * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g; };
const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 5, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 9) * .15;
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const hex = h => [(h >> 16) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

class Splats {
  constructor() { this.d = { aA: [], aNor: [], aCol: [], aSize: [], aDir: [] }; this.n = 0; }
  add(a, n, c, size, dir = [1, 0, 0]) { this.d.aA.push(...a); this.d.aNor.push(...n); this.d.aCol.push(...c); this.d.aSize.push(...size); this.d.aDir.push(...dir); this.n++; }
}
export const widthAt = s => .138 * Math.pow(clamp(s / .30), .52) * (s < .30 ? 1 : 1 - smooth(.30, .98, s) * .80);

// aA = (沿身体 s, 横向, 纵向, 种类)  种类 0 身体 1 尾鳍 2 胸鳍 3 背鳍；横纵向单位 = 体长
export function buildKoi(kind, seed) {
  const R = rng(seed), S = new Splats();
  const white = hex(0xfff4e2), red = hex(0xe8391d), org = hex(0xff7a2e), ink = hex(0x1c2136), gold = hex(0xf3b13c), shell = hex(0xffd9c2);
  const pat = (s, th) => {
    const top = Math.sin(th), n = fbm(s * 5.2 + seed, th * .8 + seed * 2);
    if (kind === 0) { let m = smooth(.47, .52, n + (top > -.1 ? .05 : -.3)); if (s < .13 && s > .03 && top > .72) m = 1; return mixc(white, mixc(red, org, noise(s * 30, th * 5) * .45), m); }
    const m = smooth(.5, .54, n + (top > 0 ? .03 : -.2)), g = smooth(.60, .63, fbm(s * 7 + 40, th * 1.2));
    return mixc(mixc(ink, hex(0x39456b), noise(s * 25, th * 4) * .5), mixc(gold, red, g), m);
  };
  for (let i = 0; i < 34000; i++) {
    const s = Math.pow(R(), .92) * .97 + .004, th = (R() * 1.5 - .25) * Math.PI;
    const w = widthAt(s), h = w * (s < .2 ? .86 : .98) * (1 + smooth(.5, .95, s) * .5);
    const c = Math.cos(th), sn = Math.sin(th);
    let col = pat(s, th);
    if (s > .2 && s < .93) { // 鳞片
      const u = s * 44, v = th * 6.2 + (Math.floor(u) % 2) * .5, fu = u - Math.floor(u), fv = v - Math.floor(v) - .5;
      const e = fu - Math.sqrt(Math.max(0, .25 - fv * fv)) * .9; const rim = smooth(.32, .5, e) * (sn > -.2 ? 1 : .3);
      col = kind === 0 ? mixc(col, mixc(col, hex(0xb9a3b6), .75), rim * .6) : mixc(col, gold, rim * .55);
    }
    if (s < .2) { const gill = Math.abs(s - .185 + Math.abs(c) * .03); if (gill < .006) col = mixc(col, hex(0x6a4a66), .6); }
    const j = .9 + R() * .2;
    S.add([s, c * w, sn * h, 0], [0, c, sn], col.map(v => v * j), [.16 + R() * .16, .055 + R() * .045]);
  }
  for (const sd of [-1, 1]) for (let i = 0; i < 260; i++) { // 眼睛、鼻孔、须
    const a = R() * 6.28, r = Math.sqrt(R()) * .0125, s = .072 + Math.cos(a) * r, w = widthAt(.072);
    S.add([s, sd * (w * .80 + .004), w * .56 + Math.sin(a) * r, 0], [0, sd * .6, .8], r < .0085 ? hex(0x0b0d18) : gold, [.07, .06]);
    if (i < 120) { const t = R(); S.add([.018 - t * .012, sd * (.045 + t * .075), -.02 - t * .03, 0], [0, 0, 1], kind ? gold : shell, [.1, .035]); }
  }
  const fin = (kindId, n, f) => { for (let i = 0; i < n; i++) f(R(), R(), kindId); };
  const fc = kind === 0 ? [white, hex(0xffc9b5), red] : [hex(0x2a3153), gold, hex(0xf8d58a)];
  fin(1, 15000, (u, v, k) => { // 尾鳍：两片长纱
    const side = v < .5 ? -1 : 1, q = Math.abs(v - .5) * 2, len = .42 + .16 * Math.sin(q * 2.4), t = Math.pow(u, .75);
    const lat = side * (q * .30 + .02) * Math.pow(t, .8) , s = .90 + t * len * (1 - q * .18);
    const ray = Math.sin(q * 46) * .5 + .5, col = mixc(mixc(fc[0], fc[1], t * .8), fc[2], smooth(.62, .95, fbm(t * 4 + seed, q * 3 + side)) * .9 + (1 - smooth(0, .25, t)) * (kind ? 0 : .5));
    S.add([s, lat, .012 * Math.sin(q * 9 + t * 5) + t * .02, k], [.1, 0, 1], col.map(c => c * (.84 + ray * .24)), [.2 + R() * .14, .04 + R() * .03]);
  });
  for (const sd of [-1, 1]) { // 胸鳍、腹鳍
    fin(2, 4600, (u, v, k) => { const t = Math.sqrt(u), a = .35 + v * 1.15, r = t * (.25 + .05 * Math.sin(v * 3)); const ray = Math.sin(v * 60) * .5 + .5;
      S.add([.235 + Math.sin(a) * r * .82, sd * (.115 + Math.cos(a) * r * 1.0), -.045 - t * .02, k], [0, sd * .2, 1], mixc(fc[0], fc[1], t * .7 + ray * .15).map(c => c * (.82 + ray * .26)), [.16 + R() * .1, .04], [Math.sin(a), sd * Math.cos(a), 0]); });
    fin(2, 1500, (u, v, k) => { const t = Math.sqrt(u), a = .7 + v * .9, r = t * .13;
      S.add([.56 + Math.sin(a) * r, sd * (.075 + Math.cos(a) * r), -.06, k], [0, sd * .2, 1], mixc(fc[0], fc[1], t).map(c => c * (.85 + R() * .2)), [.14, .04], [Math.sin(a), sd * Math.cos(a), 0]); });
  }
  fin(3, 5200, (u, v, k) => { const s = .33 + u * .40, hh = .115 * Math.pow(Math.sin(clamp(u * .93 + .07) * Math.PI), .5) * (1 - u * .45), w = widthAt(s), ray = Math.sin(u * 90) * .5 + .5;
    S.add([s + v * .075, .004 * (R() - .5), w * .95 + v * hh, k], [0, .55, .8], mixc(pat(s, 1.57), fc[1], v * .65).map(c => c * (.8 + ray * .28)), [.15, .045], [.6, 0, .8]); });
  return S;
}

// aA = (x,y,z, 部位) 部位 0 身体 1 裙摆 2 举起的右臂 3 头发 4 灯笼。女孩背对镜头
export function buildGirl() {
  const R = rng(7), S = new Splats();
  const dress = hex(0xfff6e6), skin = hex(0xf3b491), hair = hex(0x1b1c2b), red = hex(0xd8331f), lamp = hex(0xffc25a);
  const cone = (n, y0, y1, r0, r1, col, part, cx = 0, cz = 0, sz = [.1, .05]) => { for (let i = 0; i < n; i++) { const t = R(), a = R() * 6.283, r = r0 + (r1 - r0) * t, f = part === 1 ? 1 + .13 * Math.sin(a * 7) * t : 1; const j = .9 + R() * .16;
    S.add([cx + Math.cos(a) * r * f, y0 + (y1 - y0) * t, cz + Math.sin(a) * r * f * .85, part], [Math.cos(a), .25, Math.sin(a)], col.map(c => c * j * (part === 1 ? .93 + .1 * Math.sin(a * 7) : 1)), sz, [0, 1, 0]); } };
  const ball = (n, c, r, col, part, sq = [1, 1, 1], sz = [.09, .05]) => { for (let i = 0; i < n; i++) { const z = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - z * z), d = [Math.cos(a) * q, z, Math.sin(a) * q], j = .85 + R() * .3;
    S.add([c[0] + d[0] * r * sq[0], c[1] + d[1] * r * sq[1], c[2] + d[2] * r * sq[2], part], d, col.map(v => v * j), sz, [d[2], -.8, -d[0]]); } };
  const limb = (n, a, b, r, col, part) => { for (let i = 0; i < n; i++) { const t = R(), an = R() * 6.283; S.add([a[0] + (b[0] - a[0]) * t + Math.cos(an) * r, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t + Math.sin(an) * r, part], [Math.cos(an), .2, Math.sin(an)], col.map(v => v * (.92 + R() * .14)), [.08, .05], [b[0] - a[0], b[1] - a[1], b[2] - a[2]]); } };
  limb(500, [-.1, -.1, 0], [-.1, .65, 0], .055, skin, 0); limb(500, [.1, -.1, 0], [.1, .65, 0], .055, skin, 0);
  cone(5200, 1.2, .52, .15, .46, dress, 1); cone(1800, 1.58, 1.18, .17, .155, dress, 0);
  cone(420, 1.24, 1.17, .165, .17, red, 0); // 腰带
  ball(900, [0, 1.6, 0], .16, dress, 0, [1.1, .5, .8]);
  ball(500, [0, 1.9, -.05], .185, skin, 0);
  ball(2600, [0, 1.93, .03], .225, hair, 3, [1, 1, 1]); cone(1500, 1.95, 1.60, .215, .2, hair, 3, 0, .04);
  ball(160, [.15, 2.05, .13], .055, red, 3); // 发绳
  limb(700, [.17, 1.55, 0], [.36, 1.9, -.1], .05, dress, 2); limb(800, [.36, 1.9, -.1], [.44, 2.42, -.2], .042, skin, 2); ball(220, [.45, 2.46, -.21], .055, skin, 2);
  limb(700, [-.17, 1.53, 0], [-.36, 1.2, .03], .05, dress, 0); limb(500, [-.36, 1.2, .03], [-.52, 1.1, .05], .04, skin, 0);
  limb(130, [-.52, 1.12, .05], [-.62, .98, .06], .006, hair, 4);
  ball(1500, [-.62, .78, .06], .17, lamp, 4, [1, 1.08, 1], [.07, .05]); cone(160, 1.0, .95, .06, .075, red, 4, -.62, .06); cone(160, .62, .57, .075, .06, red, 4, -.62, .06); limb(80, [-.62, .57, .06], [-.62, .38, .06], .012, red, 4);
  return S;
}
