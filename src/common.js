// 小工具：缓动、滚轮/触摸翻页、渲染循环与自适应清晰度
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeIO = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeO = t => 1 - Math.pow(1 - t, 3);
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 每次滚动手势只触发一步
export function onStep(cb, cooldown = 900) {
  let last = 0, acc = 0, lastW = 0;
  const go = d => { const n = performance.now(); if (n - last < cooldown) return; last = n; acc = 0; cb(d); };
  addEventListener('wheel', e => {
    e.preventDefault(); const n = performance.now();
    if (n - lastW > 160) acc = 0; lastW = n; acc += e.deltaY + e.deltaX;
    if (Math.abs(acc) > 30) go(Math.sign(acc));
  }, { passive: false });
  addEventListener('keydown', e => {
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key)) go(1);
    if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) go(-1);
  });
  let x0, y0;
  addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', e => {
    const dy = y0 - e.changedTouches[0].clientY, dx = x0 - e.changedTouches[0].clientX;
    if (Math.abs(dy) > 60 && Math.abs(dy) > Math.abs(dx) * 1.3) go(Math.sign(dy));
  }, { passive: true });
}

// 连续滚动：返回 0..1 的进度，平滑跟随
export function scrollTrack(length = 9000, speed = 1) {
  const s = { target: 0, value: 0, vel: 0, to(v) { s.target = clamp(v); }, touched: false };
  const add = d => { s.target = clamp(s.target + d / length * speed); s.touched = true; };
  addEventListener('wheel', e => { e.preventDefault(); add(clamp(e.deltaY + e.deltaX, -220, 220)); }, { passive: false });
  addEventListener('keydown', e => {
    if (['ArrowDown', 'ArrowRight', 'PageDown', ' '].includes(e.key)) add(length * .06);
    if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) add(-length * .06);
  });
  let y0;
  addEventListener('touchstart', e => { y0 = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchmove', e => { const y = e.touches[0].clientY; add((y0 - y) * 4); y0 = y; }, { passive: true });
  s.update = dt => { const p = s.value; s.value = damp(s.value, s.target, 3.2, dt); s.vel = (s.value - p) / Math.max(dt, 1e-3); };
  return s;
}

export const pointer = { x: 0, y: 0, sx: 0, sy: 0, down: false, px: innerWidth / 2, py: innerHeight / 2 };
addEventListener('pointermove', e => { pointer.px = e.clientX; pointer.py = e.clientY; pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = 1 - e.clientY / innerHeight * 2; });
addEventListener('pointerdown', () => pointer.down = true);
addEventListener('pointerup', () => pointer.down = false);
addEventListener('pointercancel', () => pointer.down = false);

// 渲染循环。quality 在 .5~1 间自动调节：掉帧就降，富余就升
export function loop(frame, { onQuality } = {}) {
  let last = performance.now(), T = 0, acc = 0, n = 0, q = 1, bad = 0, good = 0;
  const fixed = /[?&]q=([\d.]+)/.exec(location.search); if (fixed) q = +fixed[1];
  function tick(now) {
    const raw = (now - last) / 1000; last = now;
    const dt = Math.min(raw, .05); T += dt;
    pointer.sx = damp(pointer.sx, pointer.x, 4, dt); pointer.sy = damp(pointer.sy, pointer.y, 4, dt);
    frame(T, dt);
    if (raw < .2 && onQuality && !fixed && T > 1.5) {
      acc += raw; n++;
      if (n >= 45) {
        const ms = acc / n * 1000; acc = n = 0;
        if (ms > 22) { good = 0; if (++bad >= 2 && q > .45) { q = Math.max(.45, q * .84); onQuality(q); bad = 0; } }
        else { bad = 0; if (ms < 17.5 && q < 1 && ++good > 12) { q = Math.min(1, q * 1.08); onQuality(q); good = 0; } }
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

export const NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*vn(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
`;
