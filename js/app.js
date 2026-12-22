/* =====================================================================
   HAAH — A little warmth for someone.
   WebGL2 glass shader (Canvas 2D fallback), procedural
   film-like winter scenes, breath (mic / hold) & finger-wipe simulation,
   procedural Web Audio ambience, letter codec + sharing.
   ---------------------------------------------------------------------
   Server sharing (optional, recommended): fill in Supabase below, or set
   window.HAAH_CONFIG before this script. SQL is in README section at the
   bottom of this file. Without it, the letter is packed into the link
   fragment (#d=...) — that link still opens on any device, but it is long.
   ===================================================================== */
'use strict';
const CONFIG = Object.assign({
  supabaseUrl: '',        // e.g. 'https://xxxx.supabase.co'
  supabaseAnonKey: ''     // the project's anon public key
}, window.HAAH_CONFIG || {});

/* ---------------- utils ---------------- */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeInOut = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const easeOut = t => 1 - Math.pow(1 - t, 3);
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function mk(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
const rgba = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DPR = Math.min(window.devicePixelRatio || 1, 2);
const LOW_END = (navigator.deviceMemory && navigator.deviceMemory <= 3) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 3);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
const WARM = [233, 198, 160];

/* ---------------- paint helpers ---------------- */
function vfill(c, x, y, w, h, stops) {
  const g = c.createLinearGradient(0, y, 0, y + h);
  for (const [o, col, a] of stops) g.addColorStop(o, rgba(col, a ?? 1));
  c.fillStyle = g; c.fillRect(x, y, w, h);
}
function glow(c, x, y, r, col, a, mid = .35) {
  if (r <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(mid, rgba(col, a * .32)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
}
function bokeh(c, x, y, r, col, a) {
  if (r <= 0) return;
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a * .62)); g.addColorStop(.72, rgba(col, a * .8)); g.addColorStop(.9, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill();
}
function poly(c, pts, fill) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); c.fillStyle = fill; c.fill(); }
function pine(c, x, base, hgt, wid, col, snow, R) {
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers, ty = base - hgt * (0.12 + t0 * .82), bw = wid * (1 - t0 * .78) * (0.9 + R() * .2);
    const y1 = ty + hgt * .3;
    poly(c, [[x, ty - hgt * .1], [x + bw / 2, y1], [x - bw / 2, y1]], col);
    if (snow) { c.strokeStyle = snow; c.lineWidth = Math.max(1, hgt * .012); c.beginPath(); c.moveTo(x - bw * .42, y1 - hgt * .01); c.quadraticCurveTo(x, y1 - hgt * .05, x + bw * .4, y1 - hgt * .01); c.stroke(); }
  }
  c.fillStyle = col; c.fillRect(x - wid * .03, base - hgt * .14, wid * .06, hgt * .14);
}
function wrapDraw(c, img, off, y, w) { let x = -(((off % img.width) + img.width) % img.width); while (x < w) { c.drawImage(img, x, y); x += img.width; } }

/* =====================================================================
   SCENES — procedural, painted at low resolution then upscaled so the
   world beyond the glass reads as out of focus (the lens focuses on the
   glass). Lights are drawn at full resolution as lens bokeh.
   ===================================================================== */
const SCENES = [
  {
    id: 'alley', name: '눈 내리는 밤의 골목', en: 'Snowy alley at night', sound: 'wind', warm: .38, fogBase: .44,
    snow: { n: 230, speed: 1, wind: .12 },
    paint(c, w, h, R, N) {
      const m = Math.min(w, h), vx = w * .5, vy = h * .57, a = m * .085;
      vfill(c, 0, 0, w, h, [[0, [8, 16, 28]], [.4, [20, 34, 52]], [.57, [44, 60, 80]], [.63, [32, 46, 62]], [1, [18, 28, 40]]]);
      glow(c, vx, vy - a, m * .75, [78, 98, 122], .4);
      c.fillStyle = rgba([17, 27, 40]);
      for (let i = -4; i <= 4; i++) { const bw = a * .7, bh = a * (1.1 + R() * 2); c.fillRect(vx + i * bw * .95 - bw / 2, vy + a * .32 - bh, bw * .96, bh); }
      for (let i = 0; i < 26; i++) { const x = vx + (R() - .5) * a * 6, y = vy - R() * a * 2.4; c.fillStyle = rgba(R() < .6 ? WARM : [200, 214, 224], .35 + R() * .4); c.fillRect(x, y, a * .07, a * .09); N.far.push([x / w, y / h]); }
      const walls = [
        { nx: 0, fx: vx - a, nt: -h * .05, ft: vy - a * 3.3, nb: h * .93, fb: vy + a * .32 },
        { nx: w, fx: vx + a, nt: h * .02, ft: vy - a * 2.7, nb: h * .91, fb: vy + a * .32 }];
      const wp = (W, u, v) => { const x = lerp(W.nx, W.fx, u); return [x, lerp(lerp(W.nt, W.ft, u), lerp(W.nb, W.fb, u), v)]; };
      // ground (snow)
      const gr = c.createLinearGradient(0, vy, 0, h); gr.addColorStop(0, rgba([62, 78, 98])); gr.addColorStop(.5, rgba([104, 120, 138])); gr.addColorStop(1, rgba([136, 150, 166]));
      poly(c, [[0, h * .93], [vx - a, vy + a * .32], [vx + a, vy + a * .32], [w, h * .91], [w, h], [0, h]], gr);
      c.strokeStyle = rgba([40, 54, 70], .35); c.lineWidth = m * .012;
      for (const s of [-1, 1]) { c.beginPath(); c.moveTo(vx + s * a * .25, vy + a * .34); c.lineTo(vx + s * w * .22, h); c.stroke(); }
      for (const [k, W] of walls.entries()) {
        const g = c.createLinearGradient(W.nx, 0, W.fx, 0); g.addColorStop(0, rgba([11, 19, 29])); g.addColorStop(1, rgba([30, 43, 58]));
        poly(c, [wp(W, 0, 0), wp(W, 1, 0), wp(W, 1, 1), wp(W, 0, 1)], g);
        for (let j = 1; j < 11; j++) {
          const u = 1 - Math.pow(.79, j), du = (1 - u) * .085;
          for (const [v0, v1] of [[.2, .3], [.42, .52], [.63, .7]]) {
            const p = [wp(W, u, v0), wp(W, u + du, v0), wp(W, u + du, v1), wp(W, u, v1)];
            const lit = R() < .32;
            poly(c, p, lit ? rgba(WARM, .62 + R() * .3) : rgba([34, 48, 64], .85));
            if (lit) { const cx = (p[0][0] + p[2][0]) / 2, cy = (p[0][1] + p[2][1]) / 2; N.lit.push([cx / w, cy / h, Math.abs(p[1][0] - p[0][0]) / m]); }
            c.strokeStyle = rgba([170, 186, 200], .5); c.lineWidth = Math.max(1, (1 - u) * m * .006);
            c.beginPath(); c.moveTo(p[3][0], p[3][1] + 2); c.lineTo(p[2][0], p[2][1] + 2); c.stroke();
          }
        }
        for (const u of k ? [.5] : [.28, .8]) {
          const gp = [lerp(W.nx, W.fx, u), lerp(W.nb, W.fb, u)], ph = (1 - u * .8) * h * .5, pw = Math.max(1, (1 - u) * m * .012);
          const px = gp[0] + (k ? -1 : 1) * (1 - u) * m * .14;
          c.strokeStyle = rgba([8, 13, 20]); c.lineWidth = pw; c.beginPath(); c.moveTo(px, gp[1] + (1 - u) * m * .03); c.lineTo(px, gp[1] - ph); c.lineTo(px + (k ? -1 : 1) * pw * 6, gp[1] - ph); c.stroke();
          N.lamps.push([(px + (k ? -1 : 1) * pw * 6) / w, (gp[1] - ph + pw * 2) / h, 1 - u * .65, px / w, (gp[1] + (1 - u) * m * .02) / h]);
        }
      }
      c.strokeStyle = rgba([6, 10, 16], .6); c.lineWidth = 1;
      for (let i = 0; i < 4; i++) { const y = h * (.05 + i * .07); c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(vx, y + h * (.05 + R() * .04), w, y - h * .02); c.stroke(); }
    },
    lights(c, w, h, R, N) {
      const m = Math.min(w, h);
      for (const [x, y, s] of N.lit) glow(c, x * w, y * h, Math.max(4, s * m * 2.6), WARM, .2);
      for (const [x, y, s, gx, gy] of N.lamps) {
        glow(c, x * w, y * h, m * .28 * s, WARM, .22);
        bokeh(c, x * w, y * h, m * .04 * s, WARM, .34);
        c.save(); c.translate(gx * w, gy * h); c.scale(1.6, .42); glow(c, 0, 0, m * .26 * s, WARM, .17); c.restore();
      }
      for (const [x, y] of N.far) if (R() < .35) bokeh(c, x * w, y * h, m * (.006 + R() * .012), R() < .7 ? WARM : [210, 222, 232], .25 + R() * .25);
    }
  },
  {
    id: 'sea', name: '겨울 바다', en: 'Winter sea', sound: 'sea', warm: .22, fogBase: .46,
    snow: { n: 120, speed: .8, wind: .45 },
    paint(c, w, h, R, N) {
      const m = Math.min(w, h), hz = h * .52, sh = h * .79;
      vfill(c, 0, 0, w, hz, [[0, [26, 40, 58]], [.5, [66, 84, 104]], [.86, [134, 150, 166]], [1, [176, 188, 198]]]);
      for (let i = 0; i < 12; i++) { c.globalAlpha = .05 + R() * .08; c.fillStyle = rgba(R() < .5 ? [196, 208, 218] : [34, 48, 66]); c.beginPath(); c.ellipse(R() * w, R() * hz * .8, w * (.2 + R() * .45), h * (.01 + R() * .035), 0, 0, 7); c.fill(); }
      c.globalAlpha = 1;
      c.fillStyle = rgba([46, 60, 76]); c.beginPath(); c.moveTo(w * .6, hz); c.bezierCurveTo(w * .7, hz - h * .01, w * .76, hz - h * .03, w * .84, hz - h * .034); c.lineTo(w, hz - h * .04); c.lineTo(w, hz); c.fill();
      c.fillStyle = rgba([66, 78, 92]); c.fillRect(w * .82 - m * .004, hz - h * .034 - m * .05, m * .008, m * .05);
      N.lamp = [w * .82 / w, (hz - h * .034 - m * .05) / h];
      vfill(c, 0, hz, w, sh - hz, [[0, [104, 120, 136]], [.12, [70, 86, 104]], [1, [40, 54, 70]]]);
      for (let i = 0; i < 340; i++) {
        const t = Math.pow(R(), 1.5), y = hz + t * (sh - hz), len = w * (.008 + R() * .05) * (.4 + t * 1.6);
        c.fillStyle = rgba([186, 200, 212], (.05 + R() * .13) * (1 - t * .45)); c.fillRect(R() * w, y, len, Math.max(1, t * h * .004));
      }
      vfill(c, 0, sh, w, h - sh, [[0, [152, 166, 180]], [.25, [130, 144, 160]], [1, [82, 96, 114]]]);
      c.strokeStyle = rgba([214, 224, 232], .55); c.lineWidth = Math.max(1, h * .006); c.beginPath();
      for (let x = 0; x <= w; x += 4) { const y = sh + Math.sin(x * .013) * h * .005 + Math.sin(x * .041) * h * .002; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      c.fillStyle = rgba([28, 38, 50]);
      for (let i = 0; i < 5; i++) { c.beginPath(); c.ellipse(w * (.02 + i * .07 + R() * .03), h * (.9 + R() * .06), m * (.04 + R() * .06), m * (.02 + R() * .03), 0, Math.PI, 0); c.fill(); }
    },
    lights(c, w, h, R, N) { const m = Math.min(w, h); glow(c, N.lamp[0] * w, N.lamp[1] * h, m * .03, WARM, .5); },
    dyn(c, w, h, t, st, N) {
      const m = Math.min(w, h), p = Math.pow(Math.max(0, Math.sin(t * 1.05)), 10);
      c.globalCompositeOperation = 'lighter';
      glow(c, N.lamp[0] * w, N.lamp[1] * h, m * .16, WARM, .32 * p + .04);
      c.globalCompositeOperation = 'source-over';
      const sh = h * .79;
      for (let k = 0; k < 3; k++) {
        const y0 = sh - h * (.012 + k * .018) + Math.sin(t * .45 + k * 2) * h * .006;
        c.strokeStyle = rgba([210, 222, 230], .14 - k * .035); c.lineWidth = Math.max(1, h * .004); c.beginPath();
        for (let x = 0; x <= w; x += 8) { const y = y0 + Math.sin(x * .011 + t * .3 + k) * h * .003; x ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke();
      }
    }
  },
  {
    id: 'train', name: '달리는 기차의 창문', en: 'Night train window', sound: 'train', warm: .95, fogBase: .44,
    snow: { n: 150, speed: .5, wind: 0, streak: true },
    paint(c, w, h, R) {
      const hz = h * .6, m = Math.min(w, h);
      vfill(c, 0, 0, w, hz, [[0, [8, 15, 26]], [.6, [24, 38, 56]], [1, [66, 82, 100]]]);
      vfill(c, 0, hz, w, h - hz, [[0, [80, 96, 114]], [.4, [60, 74, 92]], [1, [28, 38, 52]]]);
      glow(c, w * .74, h * .2, m * .34, [120, 140, 162], .28);
    },
    prepare(w, h, R) {
      const hz = h * .6, m = Math.min(w, h), st = {};
      const fw = Math.ceil(w * 2), fh = Math.ceil(h * .12), far = mk(fw, fh), fc = far.getContext('2d');
      fc.fillStyle = rgba([34, 47, 63]); fc.beginPath(); fc.moveTo(0, fh);
      const T = 6.2832 / fw;
      for (let x = 0; x <= fw; x += 4) fc.lineTo(x, fh * (.92 - (.35 + .25 * Math.sin(x * T * 2 + 1) + .15 * Math.sin(x * T * 5 + 2) + .07 * Math.sin(x * T * 11)) * .9));
      fc.lineTo(fw, fh); fc.fill();
      st.far = far; st.farY = hz - fh * .92;
      st.lights = []; for (let i = 0; i < 26; i++) { const cl = R() * fw; for (let j = 0; j < 2 + R() * 5; j++) st.lights.push({ x: cl + (R() - .5) * m * .12, y: hz - h * .004 + R() * h * .02, r: m * (.004 + R() * .01), warm: R() < .75, a: .3 + R() * .45 }); if (i > 9) break; }
      const mw = Math.ceil(w * 1.6), mh = Math.ceil(h * .14), mid = mk(mw, mh), mc = mid.getContext('2d'), base = mk(mw, mh), bc = base.getContext('2d');
      for (let i = 0; i < 40; i++) { const x = R() * mw, ht = m * (.03 + R() * .08); pine(bc, x, mh * .9, ht, ht * .5, rgba([22, 32, 44]), null, R); }
      for (let k = 0; k < 10; k++) { mc.globalAlpha = .14; mc.drawImage(base, k * m * .006, 0); mc.drawImage(base, k * m * .006 - mw, 0); }
      st.mid = mid; st.midY = hz + h * .04 - mh * .9;
      const gw = Math.ceil(w * 1.4), gh = Math.ceil(h * .24), gnd = mk(gw, gh), gc = gnd.getContext('2d');
      vfill(gc, 0, 0, gw, gh, [[0, [70, 86, 104], 0], [.25, [66, 80, 98]], [1, [36, 46, 60]]]);
      for (let i = 0; i < 220; i++) { gc.fillStyle = rgba(R() < .5 ? [130, 146, 162] : [24, 32, 44], .05 + R() * .12); gc.fillRect(R() * gw, gh * (.2 + R() * .8), w * (.05 + R() * .3), 1 + R() * 2.5); }
      st.gnd = gnd; st.gndY = h - gh;
      return st;
    },
    dyn(c, w, h, t, st) {
      const m = Math.min(w, h);
      wrapDraw(c, st.far, t * w * .012, st.farY, w);
      c.globalCompositeOperation = 'lighter';
      const fw = st.far.width, off = t * w * .016;
      for (const l of st.lights) { const x = ((l.x - off) % fw + fw) % fw; if (x < w + 20) bokeh(c, x, l.y, l.r, l.warm ? WARM : [208, 220, 230], l.a); }
      c.globalCompositeOperation = 'source-over';
      wrapDraw(c, st.mid, t * w * .11, st.midY, w);
      wrapDraw(c, st.gnd, t * w * 1.4, st.gndY, w);
      const sp = w * 1.25, ps = w * 1.15, base = (t * sp) % ps;
      const tops = [];
      for (let i = -1; i < 3; i++) {
        const x = i * ps - base + w * .3, wd = m * .09;
        const g = c.createLinearGradient(x - wd, 0, x + wd, 0); g.addColorStop(0, 'rgba(8,12,18,0)'); g.addColorStop(.5, 'rgba(8,12,18,.86)'); g.addColorStop(1, 'rgba(8,12,18,0)');
        c.fillStyle = g; c.fillRect(x - wd, h * .08, wd * 2, h); tops.push([x, h * .2]);
      }
      c.strokeStyle = 'rgba(6,10,16,.5)'; c.lineWidth = Math.max(1, m * .003);
      for (let i = 0; i < tops.length - 1; i++) for (let k = 0; k < 2; k++) { const [x0, y0] = tops[i], [x1] = tops[i + 1], y = y0 + k * h * .03; c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + h * .12, x1, y); c.stroke(); }
    }
  },
  {
    id: 'cabin', name: '눈 덮인 숲속 오두막', en: 'Cabin in the snowy woods', sound: 'fire', warm: .32, fogBase: .48,
    snow: { n: 300, speed: .75, wind: .06 },
    paint(c, w, h, R, N) {
      const m = Math.min(w, h), gy = h * .66;
      vfill(c, 0, 0, w, gy, [[0, [13, 24, 40]], [.6, [36, 54, 76]], [1, [84, 102, 122]]]);
      c.fillStyle = rgba([58, 76, 96]); c.beginPath(); c.moveTo(0, gy); for (let x = 0; x <= w; x += 6) c.lineTo(x, gy - h * (.05 + .03 * Math.sin(x / w * 5 + 1) + .02 * Math.sin(x / w * 13))); c.lineTo(w, gy); c.fill();
      for (let i = 0; i < 60; i++) { const x = R() * w, ht = m * (.05 + R() * .07); pine(c, x, gy - h * .01 + R() * h * .02, ht, ht * .45, rgba([60, 78, 98], .9), null, R); }
      vfill(c, 0, gy - h * .02, w, h - gy + h * .02, [[0, [126, 142, 158]], [.5, [112, 128, 146]], [1, [82, 98, 116]]]);
      const cx = w * .56, cw = m * .38, by = h * .76, wh = m * .17, rh = m * .13;
      c.fillStyle = rgba([24, 30, 40]); c.fillRect(cx - cw / 2, by - wh, cw, wh);
      c.fillStyle = rgba([32, 38, 48]); c.fillRect(cx + cw * .22, by - wh - rh * 1.1, cw * .08, rh * .9);
      poly(c, [[cx - cw * .58, by - wh + 2], [cx, by - wh - rh], [cx + cw * .58, by - wh + 2]], rgba([18, 24, 34]));
      poly(c, [[cx - cw * .6, by - wh + m * .006], [cx, by - wh - rh - m * .012], [cx + cw * .6, by - wh + m * .006], [cx + cw * .5, by - wh - m * .004], [cx, by - wh - rh + m * .012], [cx - cw * .5, by - wh - m * .004]], rgba([192, 204, 214]));
      const wins = [[cx - cw * .3, by - wh * .62, cw * .16, wh * .34], [cx + cw * .04, by - wh * .62, cw * .16, wh * .34]];
      for (const [x, y, ww, hh] of wins) { c.fillStyle = rgba(WARM, .92); c.fillRect(x, y, ww, hh); c.fillStyle = rgba([24, 30, 40]); c.fillRect(x + ww / 2 - 1, y, 2, hh); c.fillRect(x, y + hh / 2 - 1, ww, 2); N.win.push([(x + ww / 2) / w, (y + hh / 2) / h, ww / m]); }
      c.fillStyle = rgba([14, 18, 26]); c.fillRect(cx + cw * .3, by - wh * .7, cw * .12, wh * .7);
      N.chim = [(cx + cw * .26) / w, (by - wh - rh * 1.1) / h]; N.door = [(cx + cw * .36) / w, (by - wh * .78) / h]; N.base = by / h;
      c.fillStyle = rgba([200, 210, 220], .9); c.fillRect(cx - cw * .62, by - m * .004, cw * 1.24, m * .012);
      for (const side of [0, 1]) for (let i = 0; i < 4; i++) {
        const x = side ? w - R() * w * .2 : R() * w * .2, ht = m * (.45 + R() * .4);
        pine(c, x, h * (1.02 + R() * .05), ht, ht * .5, rgba([12, 20, 30]), rgba([150, 166, 182], .6), R);
      }
    },
    lights(c, w, h, R, N) {
      const m = Math.min(w, h);
      for (const [x, y, s] of N.win) { glow(c, x * w, y * h, s * m * 3, WARM, .3); c.save(); c.translate(x * w, N.base * h + m * .05); c.scale(1.4, .35); glow(c, 0, 0, s * m * 3.4, WARM, .2); c.restore(); }
      bokeh(c, N.door[0] * w, N.door[1] * h, m * .012, WARM, .55); glow(c, N.door[0] * w, N.door[1] * h, m * .08, WARM, .25);
    },
    prepare(w, h, R) { return { puffs: Array.from({ length: 16 }, (_, i) => ({ ph: i / 16, dx: (R() - .5), s: .6 + R() * .8 })) }; },
    dyn(c, w, h, t, st, N) {
      const m = Math.min(w, h), x0 = N.chim[0] * w, y0 = N.chim[1] * h;
      for (const p of st.puffs) {
        const k = (t * .07 + p.ph) % 1, x = x0 + k * m * .25 * (0.6 + p.dx) + Math.sin(t * .5 + p.ph * 9) * m * .015, y = y0 - k * m * .55;
        glow(c, x, y, m * (.02 + k * .1) * p.s, [150, 164, 180], .18 * (1 - k) * Math.min(1, k * 8), .5);
      }
      c.globalCompositeOperation = 'lighter';
      const fl = .05 + .04 * Math.sin(t * 7.3) * Math.sin(t * 3.1);
      for (const [x, y, s] of N.win) glow(c, x * w, y * h, s * m * 1.8, WARM, fl);
      c.globalCompositeOperation = 'source-over';
    }
  },
  {
    id: 'city', name: '크리스마스의 도시', en: 'City on Christmas', sound: 'city', warm: .35, fogBase: .48,
    snow: { n: 210, speed: .9, wind: .15 },
    paint(c, w, h, R, N) {
      const m = Math.min(w, h), sy = h * .8;
      vfill(c, 0, 0, w, h, [[0, [10, 18, 32]], [.55, [30, 44, 62]], [.8, [52, 64, 80]], [1, [84, 96, 112]]]);
      let x = -10;
      while (x < w) { const bw = m * (.08 + R() * .14), bh = h * (.18 + R() * .3); c.fillStyle = rgba([22, 33, 48]); c.fillRect(x, sy - bh, bw, bh);
        for (let yy = sy - bh + m * .02; yy < sy - m * .02; yy += m * .03) for (let xx = x + m * .012; xx < x + bw - m * .015; xx += m * .025) if (R() < .32) { c.fillStyle = rgba(R() < .7 ? WARM : [206, 218, 228], .25 + R() * .4); c.fillRect(xx, yy, m * .011, m * .014); if (R() < .15) N.win.push([xx / w, yy / h]); }
        x += bw + m * .006; }
      for (const s of [0, 1]) { const bw = w * .2; c.fillStyle = rgba([12, 20, 30]); c.fillRect(s ? w - bw : 0, 0, bw, sy);
        for (let yy = h * .06; yy < sy; yy += m * .07) for (let k = 0; k < 2; k++) if (R() < .4) { const xx = (s ? w - bw : 0) + bw * (.2 + k * .4); c.fillStyle = rgba(WARM, .3 + R() * .3); c.fillRect(xx, yy, bw * .18, m * .035); } }
      vfill(c, 0, sy, w, h - sy, [[0, [96, 108, 124]], [1, [130, 142, 156]]]);
      const tx = w * .5, tb = h * .86, th = h * .46, tw = Math.min(w * .5, m * .42);
      poly(c, [[tx, tb - th], [tx + tw / 2, tb], [tx - tw / 2, tb]], rgba([14, 26, 32]));
      N.tree = [tx / w, tb / h, th / h, tw / w];
    },
    lights(c, w, h, R, N) {
      const m = Math.min(w, h), [tx, tb, th, tw] = N.tree;
      for (let i = 0; i < 160; i++) { const k = Math.sqrt(R()), y = (tb - th + th * k) * h, half = tw * w / 2 * k * .92; const x = tx * w + (R() * 2 - 1) * half; bokeh(c, x, y, m * (.003 + R() * .006), R() < .8 ? WARM : [226, 232, 238], .4 + R() * .4); N.tl.push([x / w, y / h]); }
      glow(c, tx * w, (tb - th) * h, m * .09, WARM, .5); bokeh(c, tx * w, (tb - th) * h, m * .014, [255, 238, 214], .8);
      glow(c, tx * w, tb * h - th * h * .4, m * .5, WARM, .1);
      for (let r = 0; r < 3; r++) { const y0 = h * (.08 + r * .1), sag = h * .07;
        for (let i = 0; i <= 26; i++) { const u = i / 26, x = u * w, y = y0 + 4 * sag * u * (1 - u); bokeh(c, x, y, m * (.01 + R() * .006), R() < .75 ? WARM : [222, 230, 238], .26 + R() * .12); } }
      for (const [x, y] of N.win) glow(c, x * w, y * h, m * .03, WARM, .15);
      for (let i = 0; i < 26; i++) bokeh(c, R() * w, R() * h, m * (.03 + R() * .07), R() < .65 ? WARM : [210, 222, 232], .04 + R() * .08);
      for (const xx of [.15, .85]) { glow(c, xx * w, h * .62, m * .25, WARM, .2); bokeh(c, xx * w, h * .62, m * .03, WARM, .4); }
    },
    prepare(w, h, R) { return { tw: Array.from({ length: 50 }, () => ({ i: (R() * 1e6) | 0, f: .5 + R() * 2, p: R() * 7 })) }; },
    dyn(c, w, h, t, st, N) {
      if (!N.tl.length) return;
      const m = Math.min(w, h);
      c.globalCompositeOperation = 'lighter';
      for (const q of st.tw) { const [x, y] = N.tl[q.i % N.tl.length], a = Math.max(0, Math.sin(t * q.f + q.p)); if (a > .05) bokeh(c, x * w, y * h, m * .007, WARM, .4 * a * a); }
      c.globalCompositeOperation = 'source-over';
    }
  },
  {
    id: 'dawn', name: '새벽의 조용한 주택가', en: 'Quiet street at dawn', sound: 'dawn', warm: .26, fogBase: .46,
    snow: { n: 70, speed: .55, wind: .1 },
    paint(c, w, h, R, N) {
      const m = Math.min(w, h), hz = h * .64;
      vfill(c, 0, 0, w, hz, [[0, [20, 34, 52]], [.45, [58, 78, 100]], [.82, [132, 148, 164]], [.96, [190, 186, 182]], [1, [206, 196, 186]]]);
      c.globalCompositeOperation = 'lighter'; glow(c, w * .66, hz, m * .7, [120, 96, 76], .18); c.globalCompositeOperation = 'source-over';
      vfill(c, 0, hz - 1, w, h - hz + 1, [[0, [104, 118, 134]], [.5, [122, 136, 150]], [1, [104, 118, 134]]]);
      c.fillStyle = rgba([40, 54, 70]); c.beginPath(); c.moveTo(0, hz + 1); for (let x = 0; x <= w; x += 8) c.lineTo(x, hz - h * (.02 + .01 * Math.sin(x / w * 9))); c.lineTo(w, hz + 1); c.fill();
      for (let i = 0; i < 40; i++) { const x = R() * w, ht = m * (.03 + R() * .04); pine(c, x, hz + h * .01, ht, ht * .45, rgba([52, 66, 82], .85), null, R); }
      let x = -m * .05; const rowY = h * .8;
      while (x < w) {
        const hw = m * (.16 + R() * .14), hh = m * (.1 + R() * .07), rh = hw * (.3 + R() * .14), top = rowY - hh;
        c.fillStyle = rgba([30, 42, 56]); c.fillRect(x, top, hw, hh + h);
        poly(c, [[x - hw * .05, top + 1], [x + hw / 2, top - rh], [x + hw * 1.05, top + 1]], rgba([26, 36, 48]));
        c.strokeStyle = rgba([186, 198, 210], .85); c.lineWidth = Math.max(2, m * .012); c.beginPath(); c.moveTo(x - hw * .03, top + m * .003); c.lineTo(x + hw / 2, top - rh + m * .006); c.lineTo(x + hw * 1.03, top + m * .003); c.stroke();
        for (let k = 0; k < 2; k++) { const wx = x + hw * (.2 + k * .42), wy = top + hh * .3, ww = hw * .17, wh = hh * .3; const lit = R() < .22; c.fillStyle = lit ? rgba(WARM, .85) : rgba([46, 60, 76]); c.fillRect(wx, wy, ww, wh); if (lit) N.lit.push([(wx + ww / 2) / w, (wy + wh / 2) / h, ww / m]); }
        x += hw + m * (.03 + R() * .05);
      }
      vfill(c, 0, h * .86, w, h * .14, [[0, [112, 126, 142]], [1, [140, 152, 166]]]);
      c.fillStyle = rgba([22, 30, 40]);
      const poles = [w * .32, w * .86];
      for (const px of poles) c.fillRect(px - m * .005, h * .2, m * .01, h * .7);
      c.strokeStyle = rgba([18, 26, 36], .7); c.lineWidth = Math.max(1, m * .002);
      for (let k = 0; k < 3; k++) { const y = h * (.22 + k * .025); c.beginPath(); c.moveTo(0, y + h * .04); c.quadraticCurveTo(poles[0] * .5, y + h * .09, poles[0], y); c.quadraticCurveTo((poles[0] + poles[1]) / 2, y + h * .1, poles[1], y); c.quadraticCurveTo((poles[1] + w) / 2, y + h * .07, w + 10, y + h * .03); c.stroke(); }
      const branch = (x, y, len, ang, d) => { if (d > 7 || len < 2) return; const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len; c.lineWidth = Math.max(.7, (8 - d) * m * .0026); c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); branch(x2, y2, len * (.68 + R() * .12), ang - .35 - R() * .3, d + 1); branch(x2, y2, len * (.62 + R() * .14), ang + .3 + R() * .35, d + 1); };
      c.strokeStyle = rgba([18, 26, 36]); branch(w * .07, h, m * .2, -Math.PI / 2 + .08, 0);
      N.lamp = [w * .58 / w, h * .6 / h];
      c.fillStyle = rgba([20, 28, 38]); c.fillRect(w * .58 - m * .004, h * .6, m * .008, h * .3);
    },
    lights(c, w, h, R, N) {
      const m = Math.min(w, h);
      for (const [x, y, s] of N.lit) glow(c, x * w, y * h, s * m * 2.8, WARM, .22);
      glow(c, N.lamp[0] * w, N.lamp[1] * h, m * .22, WARM, .2); bokeh(c, N.lamp[0] * w, N.lamp[1] * h, m * .024, WARM, .4);
      c.save(); c.translate(N.lamp[0] * w, h * .92); c.scale(1.8, .35); glow(c, 0, 0, m * .2, WARM, .16); c.restore();
    }
  }
];

function buildScene(idx, w, h) {
  const sc = SCENES[idx], R = mulberry32(1000 + idx * 7919);
  const N = { lit: [], lamps: [], far: [], win: [], tl: [] };
  const lo = mk(w * .36, h * .36), lc = lo.getContext('2d'); lc.fillStyle = '#16263a'; lc.fillRect(0, 0, lo.width, lo.height);
  sc.paint(lc, lo.width, lo.height, R, N);
  const out = mk(w, h), oc = out.getContext('2d'); oc.fillStyle = '#16263a'; oc.fillRect(0, 0, w, h);
  oc.imageSmoothingQuality = 'high'; oc.drawImage(lo, 0, 0, out.width, out.height);
  if (sc.lights) { oc.globalCompositeOperation = 'lighter'; sc.lights(oc, out.width, out.height, R, N); oc.globalCompositeOperation = 'source-over'; }
  const st = sc.prepare ? sc.prepare(out.width, out.height, R) : {};
  return { canvas: out, N, st, sc };
}

/* ---------------- noise texture (tileable) ---------------- */
function makeNoise(size = 256) {
  const c = mk(size, size), x = c.getContext('2d'), img = x.createImageData(size, size), d = img.data, R = mulberry32(77);
  const lattice = p => { const g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = R(); return g; };
  const vn = (g, p, u, v) => { const fx = u * p / size, fy = v * p / size, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
    const a = g[(y0 % p) * p + x0 % p], b = g[(y0 % p) * p + (x0 + 1) % p], cc = g[((y0 + 1) % p) * p + x0 % p], dd = g[((y0 + 1) % p) * p + (x0 + 1) % p];
    return lerp(lerp(a, b, sx), lerp(cc, dd, sx), sy); };
  const g8 = lattice(8), g16 = lattice(16), g32 = lattice(32), g4 = lattice(4), g64 = lattice(64);
  for (let v = 0; v < size; v++) for (let u = 0; u < size; u++) {
    const i = (v * size + u) * 4;
    d[i] = R() * 255;
    d[i + 1] = (vn(g32, 32, u, v) * .6 + vn(g64, 64, u, v) * .4) * 255;
    d[i + 2] = (vn(g4, 4, u, v) * .55 + vn(g8, 8, u, v) * .3 + vn(g16, 16, u, v) * .15) * 255;
    d[i + 3] = (vn(g16, 16, u, v) * .5 + vn(g32, 32, u, v) * .5) * 255;
  }
  x.putImageData(img, 0, 0); return c;
}

/* ---------------- sprites ---------------- */
function makeBrushes() {
  const out = [];
  for (let v = 0; v < 5; v++) {
    const S = 96, c = mk(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data, R = mulberry32(31 + v * 13), ph = [R() * 7, R() * 7, R() * 7, R() * 7];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const dx = (i + .5 - S / 2) / (S / 2), dy = (j + .5 - S / 2) / (S / 2), r = Math.hypot(dx, dy), an = Math.atan2(dy, dx);
      const edge = .8 + .05 * Math.sin(an * 3 + ph[0]) + .035 * Math.sin(an * 7 + ph[1]) + .025 * Math.sin(an * 13 + ph[2]) + .02 * Math.sin(an * 23 + ph[3]) + (R() - .5) * .05;
      let a = 1 - smooth(edge - .2, edge + .03, r);
      if (r > edge - .14 && r < edge + .06) a *= .55 + R() * .45;
      const k = (j * S + i) * 4; d[k] = d[k + 1] = d[k + 2] = 255; d[k + 3] = clamp(a, 0, 1) * 255;
    }
    x.putImageData(img, 0, 0); out.push(c);
  }
  return out;
}
function makeDropSprite() {
  const S = 64, c = mk(S, S), x = c.getContext('2d'), img = x.createImageData(S, S), d = img.data;
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const nx = (i + .5 - S / 2) / (S / 2), ny = (j + .5 - S / 2) / (S / 2), r = Math.hypot(nx, ny), k = (j * S + i) * 4;
    if (r >= 1) { d[k + 3] = 0; continue; }
    const yy = ny + .12 * (1 - r);
    d[k] = (nx * .5 + .5) * 255; d[k + 1] = (clamp(yy, -1, 1) * .5 + .5) * 255; d[k + 2] = Math.sqrt(1 - r * r) * 255; d[k + 3] = smooth(1, .82, r) * 255;
  }
  x.putImageData(img, 0, 0); return c;
}
function makeDropLook() {
  const S = 64, c = mk(S, S), x = c.getContext('2d');
  const g = x.createRadialGradient(S * .5, S * .56, S * .1, S * .5, S * .5, S * .5);
  g.addColorStop(0, 'rgba(210,222,232,.10)'); g.addColorStop(.75, 'rgba(160,176,192,.16)'); g.addColorStop(.92, 'rgba(14,22,32,.45)'); g.addColorStop(1, 'rgba(14,22,32,0)');
  x.fillStyle = g; x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.fill();
  const s = x.createRadialGradient(S * .36, S * .32, 0, S * .36, S * .32, S * .14); s.addColorStop(0, 'rgba(255,255,255,.85)'); s.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = s; x.beginPath(); x.arc(S * .36, S * .32, S * .14, 0, 7); x.fill();
  return c;
}
function makeSoft() { const S = 64, c = mk(S, S), x = c.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.55, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); return c; }
const BRUSHES = makeBrushes(), DROP_N = makeDropSprite(), DROP_L = makeDropLook(), SOFT = makeSoft();

/* =====================================================================
   BACKDROP — the world beyond the glass (static scene + snow + motion)
   ===================================================================== */
class Backdrop {
  constructor() { this.canvas = mk(2, 2); this.ctx = this.canvas.getContext('2d'); this.idx = 0; this.data = null; this.prev = null; this.mix = 1; this.flakes = []; this.blur = mk(2, 2); }
  resize(W, H) {
    const s = Math.min(1, 1100 / Math.max(W, H)) * (LOW_END ? .8 : 1);
    this.canvas.width = Math.round(W * s); this.canvas.height = Math.round(H * s);
    this.data = buildScene(this.idx, this.canvas.width, this.canvas.height);
    this.initFlakes();
  }
  setScene(i, fade) {
    if (i === this.idx && this.data) return;
    if (fade && this.data) { this.prev = mk(this.canvas.width, this.canvas.height); this.prev.getContext('2d').drawImage(this.canvas, 0, 0); this.mix = 0; }
    this.idx = i; this.data = buildScene(i, this.canvas.width, this.canvas.height); this.initFlakes();
  }
  initFlakes() {
    const sn = SCENES[this.idx].snow, w = this.canvas.width, h = this.canvas.height, R = Math.random;
    const n = Math.round(sn.n * (w * h) / (900 * 700) * (reduceMotion ? .4 : 1) * (LOW_END ? .6 : 1));
    this.flakes = Array.from({ length: clamp(n, 20, 420) }, () => { const z = Math.pow(R(), 2.2); return { x: R() * w, y: R() * h, z, ph: R() * 7, a: .35 + R() * .5 }; });
  }
  update(t, dt) {
    const c = this.ctx, w = this.canvas.width, h = this.canvas.height, d = this.data, sc = d.sc, sn = sc.snow, sz = h / 800;
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    c.drawImage(d.canvas, 0, 0);
    if (sc.dyn) sc.dyn(c, w, h, reduceMotion ? t * .35 : t, d.st, d.N);
    const sp = reduceMotion ? .35 : 1;
    for (const f of this.flakes) {
      const z = f.z, r = (0.7 + z * 9) * sz;
      if (sn.streak) { f.x -= (w * (.35 + z * 2.4)) * dt * sp; f.y += (10 + z * 40) * sz * dt * sp; }
      else { f.y += (14 + z * 90) * sz * sn.speed * dt * sp; f.x += ((sn.wind * 60 * (0.4 + z)) + Math.sin(t * .7 + f.ph) * (6 + z * 18)) * sz * dt * sp; }
      if (f.y > h + r) { f.y = -r; f.x = Math.random() * w; } if (f.x < -r * 8) { f.x = w + r * 4; f.y = Math.random() * h; } if (f.x > w + r * 2) f.x = -r;
      c.globalAlpha = f.a * (z > .7 ? .32 : .75);
      if (sn.streak) c.drawImage(SOFT, f.x - r * 4, f.y - r * .6, r * (4 + z * 22), r * 1.2);
      else c.drawImage(SOFT, f.x - r, f.y - r, r * 2, r * 2);
    }
    c.globalAlpha = 1;
    if (this.mix < 1 && this.prev) {
      this.mix = Math.min(1, this.mix + dt / (reduceMotion ? .4 : 1.3));
      c.globalAlpha = 1 - easeInOut(this.mix); c.drawImage(this.prev, 0, 0); c.globalAlpha = 1;
      if (this.mix >= 1) this.prev = null;
    }
  }
}

/* =====================================================================
   GLASS — condensation fields at reduced resolution.
   fog   : breath density (alpha)
   trace : where a finger has wiped (alpha)
   fade  : how much the wiped trace has re-fogged (alpha)
   clr   : trace minus fade = visible clearing   (composited when dirty)
   drop  : droplet normal map (for the shader)
   visible condensation = fog * (1 - clr)
   ===================================================================== */
class Glass {
  constructor() {
    for (const k of ['fog', 'trace', 'fade', 'clr', 'drop']) { this[k] = mk(2, 2); this[k + 'X'] = this[k].getContext('2d'); }
    this.grid = mk(32, 32); this.gridX = this.grid.getContext('2d', { willReadFrequently: true }); this.gv = new Float32Array(32 * 32); this.gw = 32; this.gh = 32;
    this.dirty = { fog: true, clr: true, drop: true }; this.breath = { d: 0, idle: 9, seed: Math.random() * 10 };
    this.fogGain = 1; this.dropGain = 1;
  }
  resize(W, H) {
    this.W = W; this.H = H; this.M = Math.min(W, H);
    this.s = Math.min(1, 900 / Math.max(W, H)) * (LOW_END ? .8 : 1);
    const fw = Math.round(W * this.s), fh = Math.round(H * this.s);
    const old = this.fog.width > 2 ? (() => { const o = mk(this.fog.width, this.fog.height); o.getContext('2d').drawImage(this.fog, 0, 0); return o; })() : null;
    for (const k of ['fog', 'trace', 'fade', 'clr', 'drop']) { this[k].width = fw; this[k].height = fh; }
    if (old) this.fogX.drawImage(old, 0, 0, fw, fh);
    this.gw = 32; this.gh = clamp(Math.round(32 * H / W), 16, 64); this.grid.width = this.gw; this.grid.height = this.gh; this.gv = new Float32Array(this.gw * this.gh);
    this.dirty.fog = this.dirty.clr = this.dirty.drop = true;
  }
  reset() { for (const k of ['fog', 'trace', 'fade', 'clr', 'drop']) this[k + 'X'].clearRect(0, 0, this[k].width, this[k].height); this.gv.fill(0); this.fogGain = 1; this.dropGain = 1; this.dirty.fog = this.dirty.clr = this.dirty.drop = true; }
  clearTrace() { this.traceX.clearRect(0, 0, this.trace.width, this.trace.height); this.fadeX.clearRect(0, 0, this.fade.width, this.fade.height); this.dirty.clr = true; }
  /* breath: irregular, growing, condensing cloud */
  breathe(I, dt, cx, cy, radMul, revealFade) {
    const b = this.breath, X = this.fogX, s = this.s;
    if (b.idle > .7) { b.d = 0; b.seed = Math.random() * 10; }
    b.idle = 0; b.d += dt * (.6 + I * .7);
    const M = this.M * s, R = M * (.1 + .64 * (1 - Math.exp(-b.d / 2.1))) * (.72 + .38 * I) * radMul;
    const amt = Math.min(.5, I * dt * 1.7);
    const x0 = cx * s + Math.sin(b.d * .8 + b.seed) * M * .012, y0 = cy * s + Math.cos(b.d * .6 + b.seed) * M * .01;
    const blobs = [];
    for (let k = 0; k < 9; k++) {
      const an = k / 9 * 6.283 + Math.sin(b.d * .3 + k * 1.3 + b.seed) * 1.3 + b.seed;
      const off = R * (.2 + .2 * Math.sin(b.d * .9 + k * 2.1 + b.seed));
      const rr = R * (.42 + .26 * Math.sin(b.d * .6 + k * 1.7 + b.seed * 2) * Math.sin(k * 2.9 + b.seed));
      blobs.push([x0 + Math.cos(an) * off * 1.12, y0 + Math.sin(an) * off * .8, rr]);
    }
    blobs.push([x0, y0, R * .6]);
    X.globalCompositeOperation = 'source-over';
    for (const [x, y, r] of blobs) {
      const g = X.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,255,255,${amt * .62})`); g.addColorStop(.55, `rgba(255,255,255,${amt * .42})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      X.fillStyle = g; X.fillRect(x - r, y - r, r * 2, r * 2);
    }
    this.dirty.fog = true;
    if (revealFade) {
      const F = this.fadeX; F.globalCompositeOperation = 'destination-out';
      for (const [x, y, r] of blobs) { const g = F.createRadialGradient(x, y, 0, x, y, r * 1.05); g.addColorStop(0, `rgba(0,0,0,${Math.min(1, amt * 2.4)})`); g.addColorStop(1, 'rgba(0,0,0,0)'); F.fillStyle = g; F.fillRect(x - r * 1.1, y - r * 1.1, r * 2.2, r * 2.2); }
      F.globalCompositeOperation = 'source-over'; this.dirty.clr = true;
    }
  }
  tick(dt) { this.breath.idle += dt; }
  evaporate(a) { const X = this.fogX; X.globalCompositeOperation = 'destination-out'; X.fillStyle = `rgba(0,0,0,${a})`; X.fillRect(0, 0, this.fog.width, this.fog.height); X.globalCompositeOperation = 'source-over'; this.dirty.fog = true; }
  refog(a) { const X = this.fadeX; X.fillStyle = `rgba(255,255,255,${a})`; X.fillRect(0, 0, this.fade.width, this.fade.height); this.dirty.clr = true; }
  composeClr() {
    if (!this.dirty.clr) return false;
    const X = this.clrX; X.globalCompositeOperation = 'copy'; X.drawImage(this.trace, 0, 0);
    X.globalCompositeOperation = 'destination-out'; X.drawImage(this.fade, 0, 0); X.globalCompositeOperation = 'source-over';
    this.dirty.clr = false; return true;
  }
  sample() {
    const X = this.gridX; X.clearRect(0, 0, this.gw, this.gh); X.drawImage(this.fog, 0, 0, this.gw, this.gh);
    const d = X.getImageData(0, 0, this.gw, this.gh).data; for (let i = 0; i < this.gv.length; i++) this.gv[i] = d[i * 4 + 3] / 255;
  }
  avg(x0, y0, x1, y1) { // normalized rect
    const gx0 = clamp(Math.floor(x0 * this.gw), 0, this.gw - 1), gx1 = clamp(Math.ceil(x1 * this.gw), gx0 + 1, this.gw), gy0 = clamp(Math.floor(y0 * this.gh), 0, this.gh - 1), gy1 = clamp(Math.ceil(y1 * this.gh), gy0 + 1, this.gh);
    let s = 0, n = 0; for (let y = gy0; y < gy1; y++) for (let x = gx0; x < gx1; x++) { s += this.gv[y * this.gw + x]; n++; } return n ? s / n : 0;
  }
  densityAt(xCss, yCss) { const gx = clamp(Math.floor(xCss / this.W * this.gw), 0, this.gw - 1), gy = clamp(Math.floor(yCss / this.H * this.gh), 0, this.gh - 1); return this.gv[gy * this.gw + gx]; }
}

/* ---------------- stroke painter: midpoint-quadratic + stamped irregular brush ---------------- */
class StrokePainter {
  // T: {k, ox, oy} maps unit coords -> target px ; seed: deterministic per stroke
  constructor(ctx, T, wUnits, seed, opts = {}) {
    this.c = ctx; this.T = T; this.r = Math.max(1.2, wUnits * T.k); this.R = mulberry32(seed); this.o = opts;
    this.sp = Math.max(.7, this.r * .2); this.pts = []; this.last = null; this.prevDir = [1, 0];
  }
  px(u) { return [u[0] * this.T.k + this.T.ox, u[1] * this.T.k + this.T.oy]; }
  stamp(x, y, dx, dy) {
    const R = this.R, c = this.c, img = BRUSHES[(R() * BRUSHES.length) | 0], an = R() * 6.283, sc = this.r * (.9 + R() * .2) / 48;
    const co = Math.cos(an) * sc, si = Math.sin(an) * sc, jx = (R() - .5) * this.r * .08, jy = (R() - .5) * this.r * .08;
    c.setTransform(co, si, -si, co, x + jx, y + jy); c.globalAlpha = .56; c.drawImage(img, -48, -48);
    if (this.o.fade) { const f = this.o.fade; f.setTransform(co, si, -si, co, x + jx, y + jy); f.globalCompositeOperation = 'destination-out'; f.globalAlpha = .9; f.drawImage(img, -48, -48); f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1; f.setTransform(1, 0, 0, 1, 0, 0); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    if (this.o.onStamp) this.o.onStamp(x, y, this.r, dx, dy);
  }
  visit(x, y) {
    if (!this.last) { this.last = [x, y]; this.stamp(x, y, 1, 0); return; }
    const dx = x - this.last[0], dy = y - this.last[1], d = Math.hypot(dx, dy);
    if (d >= this.sp) { this.stamp(x, y, dx / d, dy / d); this.last = [x, y]; }
  }
  walkQuad(a, b, c) { // b = control
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.ceil(L / Math.max(.5, this.sp * .33)));
    for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; this.visit(u * u * a[0] + 2 * u * t * b[0] + t * t * c[0], u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]); }
  }
  begin(u) { const p = this.px(u); this.pts.push(p); this.visit(p[0], p[1]); }
  add(u) {
    const p = this.px(u), P = this.pts; P.push(p); const n = P.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (n === 2) { const m = mid(P[0], P[1]); this.walkQuad(P[0], mid(P[0], m), m); }
    else this.walkQuad(mid(P[n - 3], P[n - 2]), P[n - 2], mid(P[n - 2], P[n - 1]));
  }
  end() { const P = this.pts, n = P.length; if (n >= 2) { const m = [(P[n - 2][0] + P[n - 1][0]) / 2, (P[n - 2][1] + P[n - 1][1]) / 2]; this.walkQuad(m, [(m[0] + P[n - 1][0]) / 2, (m[1] + P[n - 1][1]) / 2], P[n - 1]); } }
}
function paintStroke(ctx, T, st, idx, opts) {
  const sp = new StrokePainter(ctx, T, st.w, 9001 + idx * 131, opts), p = st.p;
  sp.begin([p[0], p[1]]); for (let i = 2; i < p.length; i += 2) sp.add([p[i], p[i + 1]]); sp.end(); return sp;
}
function strokeBounds(strokes) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const s of strokes) for (let i = 0; i < s.p.length; i += 2) { a = Math.min(a, s.p[i] - s.w); c = Math.max(c, s.p[i] + s.w); b = Math.min(b, s.p[i + 1] - s.w); d = Math.max(d, s.p[i + 1] + s.w); }
  return a > c ? null : { x0: a, y0: b, x1: c, y1: d };
}
// fit letter (unit coords) into a W×H area without distortion or clipping
function fitLetter(strokes, W, H, opt = {}) {
  const bb = strokeBounds(strokes), M = Math.min(W, H);
  if (!bb) return { k: M, ox: W / 2, oy: H / 2, bb: null };
  const bw = bb.x1 - bb.x0, bh = bb.y1 - bb.y0;
  let k = M * (opt.scale || 1); k = Math.min(k, W * (opt.mw || .86) / bw, H * (opt.mh || .58) / bh);
  const cy = H * (opt.cy || .47);
  return { k, ox: W / 2 - (bb.x0 + bb.x1) / 2 * k, oy: cy - (bb.y0 + bb.y1) / 2 * k, bb };
}

/* ---------------- droplets ---------------- */
class Droplets {
  constructor(glass) { this.g = glass; this.beads = []; this.runners = []; }
  clear() { this.beads = []; this.runners = []; this.g.dirty.drop = true; }
  removeStroke(id) { this.beads = this.beads.filter(b => b.id !== id); this.runners = this.runners.filter(r => r.id !== id); this.g.dirty.drop = true; }
  addBead(x, y, r, id, kind = 'edge') { if (this.beads.length > 520) this.beads.splice(this.beads.findIndex(b => b.kind === 'cond') >= 0 ? this.beads.findIndex(b => b.kind === 'cond') : 0, 1); this.beads.push({ x, y, r, id, kind, life: 1 }); this.g.dirty.drop = true; }
  wipe(x, y, r) { // finger pushes condensation droplets away
    let ch = false; for (let i = this.beads.length - 1; i >= 0; i--) { const b = this.beads[i]; if (b.kind === 'cond' && (b.x - x) ** 2 + (b.y - y) ** 2 < r * r * .8) { this.beads.splice(i, 1); ch = true; } } if (ch) this.g.dirty.drop = true;
  }
  addRunner(x, y, r, id) { if (this.runners.length > 14) return; this.runners.push({ x, y, r, id, wait: .6 + Math.random() * 2.2, vy: 0, run: 0, stopAt: this.g.fog.height * (.08 + Math.random() * .4), seed: Math.random() * 9 }); }
  update(dt, t) {
    const g = this.g, H = g.fog.height;
    for (let i = this.runners.length - 1; i >= 0; i--) {
      const r = this.runners[i];
      if (r.wait > 0) { r.wait -= dt; continue; }
      const slip = .5 + .5 * Math.sin(t * 2.3 + r.seed) * Math.sin(t * 1.1 + r.seed * 2);
      const v = (H * .035 + r.r * 4) * (slip > .25 ? slip : .03);
      const dy = v * dt; r.y += dy; r.run += dy; r.x += Math.sin(t * 1.7 + r.seed) * dt * r.r * .3;
      const tr = g.traceX; tr.globalAlpha = .5; tr.drawImage(SOFT, r.x - r.r * .75, r.y - r.r * 1.1, r.r * 1.5, r.r * 1.6); tr.globalAlpha = 1;
      const f = g.fadeX; f.globalCompositeOperation = 'destination-out'; f.drawImage(SOFT, r.x - r.r * .8, r.y - r.r, r.r * 1.6, r.r * 1.6); f.globalCompositeOperation = 'source-over';
      g.dirty.clr = true; g.dirty.drop = true;
      if (Math.random() < dt * 1.2) this.addBead(r.x + (Math.random() - .5) * r.r * .4, r.y - r.r * 1.6, r.r * (.25 + Math.random() * .25), r.id, 'trail');
      r.r *= (1 - dt * .012);
      if (r.run > r.stopAt || r.y > H + r.r || r.r < 1) { this.runners.splice(i, 1); if (r.y < H) this.addBead(r.x, r.y, r.r * .9, r.id, 'trail'); }
    }
    for (let i = this.beads.length - 1; i >= 0; i--) { const b = this.beads[i]; if (b.dying) { b.life -= dt * .5; g.dirty.drop = true; if (b.life <= 0) this.beads.splice(i, 1); } }
  }
  renderNormals() {
    const g = this.g; if (!g.dirty.drop) return false;
    const X = g.dropX; X.clearRect(0, 0, g.drop.width, g.drop.height);
    for (const b of this.beads) { const r = b.r * b.life; X.drawImage(DROP_N, b.x - r, b.y - r, r * 2, r * 2); }
    for (const r of this.runners) X.drawImage(DROP_N, r.x - r.r, r.y - r.r * 1.25, r.r * 2, r.r * 2.4);
    g.dirty.drop = false; return true;
  }
  renderLook(ctx, k, alpha) {
    ctx.globalAlpha = alpha;
    for (const b of this.beads) { const r = b.r * b.life * k; ctx.drawImage(DROP_L, b.x * k - r, b.y * k - r, r * 2, r * 2); }
    for (const r of this.runners) ctx.drawImage(DROP_L, r.x * k - r.r * k, r.y * k - r.r * k * 1.25, r.r * k * 2, r.r * k * 2.4);
    ctx.globalAlpha = 1;
  }
}

/* =====================================================================
   RENDERERS
   ===================================================================== */
const VS = `#version 300 es
in vec2 p; out vec2 vUv; void main(){ vUv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uBg, uFog, uClr, uDrop, uNoise;
uniform vec2 uRes, uFogPx, uCam;
uniform float uTime, uZoom, uFogGain, uDropGain, uWarm, uFogBase, uAspect;
const vec2 D[8] = vec2[8](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893));
vec3 bgAt(vec2 uv, float lod){ vec2 u = (uv-.5)/uZoom + .5 + uCam; return textureLod(uBg, clamp(u,.002,.998), lod).rgb; }
vec3 blurBg(vec2 uv, float a){ float lod = 1.2 + a*3.; vec2 r = vec2(1./uAspect,1.)*(.004 + a*.026); vec3 c = vec3(0.);
  for(int i=0;i<8;i++) c += bgAt(uv + D[i]*r, lod); return c*.125; }
float fogAt(vec2 uv){ return texture(uFog,uv).a*(1.-texture(uClr,uv).a); }
void main(){
  vec2 uv = vUv;
  float fr = texture(uFog,uv).a*uFogGain, cl = texture(uClr,uv).a;
  float f0 = fr*(1.-cl);
  vec2 nuv = uv*vec2(uAspect,1.);
  vec4 nA = texture(uNoise, nuv*.9);
  vec4 nB = texture(uNoise, nuv*5.3+.37);
  vec4 nC = texture(uNoise, uv*uRes/280.);
  float th = .22 + (nA.b-.5)*1.5 + (nB.g-.5)*.34;
  float vis = smoothstep(th - .12, th + .3, f0) * smoothstep(0.02, .18, f0);
  vis *= mix(.86, 1., smoothstep(.3, 1., f0));
  vec2 e = uFogPx*1.6;
  vec2 g = vec2(fogAt(uv+vec2(e.x,0.))-fogAt(uv-vec2(e.x,0.)), fogAt(uv+vec2(0.,e.y))-fogAt(uv-vec2(0.,e.y)))*uFogGain;
  float edge = clamp(length(g)*2.4, 0., 1.);
  float wet = fr*cl;
  vec2 off = (nB.rg-.5)*.005*wet + g*.012;
  vec3 sharp = bgAt(uv+off, 0.);
  vec3 blurred = blurBg(uv+off*.5, vis);
  vec3 seen = mix(sharp, blurred, clamp(vis*1.5,0.,1.));
  vec3 diffuse = bgAt(uv, 6.);
  float warmIn = uWarm*smoothstep(1.15, 0., length((uv-vec2(.12,1.08))*vec2(uAspect,1.)));
  vec3 fogCol = vec3(.56,.63,.69)*uFogBase*.72 + diffuse*.85 + diffuse*diffuse*.6 + vec3(.91,.78,.63)*warmIn*.12;
  fogCol = fogCol / (1. + max(fogCol - .62, 0.)*1.4);
  float grain = mix(.78,1.08,nC.r)*mix(.86,1.06,nB.b);
  vec3 col = mix(seen, fogCol, clamp(vis*.84*grain,0.,1.));
  col += edge*(.018 + diffuse*.32);
  col *= 1. - edge*wet*.18;
  col += wet*.018*nB.a;
  vec4 d = texture(uDrop, uv);
  float dm = smoothstep(.06,.7,d.a)*uDropGain;
  if(dm > .001){
    vec2 dn = d.rg*2.-1.;
    vec3 through = bgAt(uv - dn*.03, .6)*1.06 + .015;
    float rim = smoothstep(.5, 1., length(dn));
    through *= 1. - rim*.6;
    vec3 N = normalize(vec3(dn*1.3, .55));
    float sp = pow(max(dot(N, normalize(vec3(-.45,-.62,.64))),0.), 42.);
    float sp2 = pow(max(dot(N, normalize(vec3(.4,.75,.5))),0.), 14.)*.3;
    through += sp*.95 + sp2*(diffuse*1.4+.06);
    col = mix(col, through, dm);
  }
  float refl = smoothstep(0.,1.,1.-abs(uv.x*.8+uv.y*.6-.62)*3.2);
  col += vec3(.75,.82,.88)*.016*refl + vec3(.91,.78,.63)*warmIn*.03;
  col = col*.96 + vec3(.010,.016,.026);
  float l = dot(col, vec3(.299,.587,.114)); col = mix(vec3(l), col, .9);
  vec2 vc = (uv-.5)*vec2(uAspect,1.)/max(uAspect,1.);
  col *= mix(1., .66, smoothstep(.32, .95, length(vc)*1.25));
  float gr = texture(uNoise, gl_FragCoord.xy/256. + vec2(fract(uTime*12.97), fract(uTime*7.13))).r - .5;
  col += gr*.045;
  o = vec4(col, 1.);
}`;
class GLRenderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl; this.canvas = canvas;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr); this.pr = pr;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; for (const n of ['uBg', 'uFog', 'uClr', 'uDrop', 'uNoise', 'uRes', 'uFogPx', 'uCam', 'uTime', 'uZoom', 'uFogGain', 'uDropGain', 'uWarm', 'uFogBase', 'uAspect']) this.u[n] = gl.getUniformLocation(pr, n);
    this.tex = {};
    ['bg', 'fog', 'clr', 'drop', 'noise'].forEach((k, i) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, k === 'bg' || k === 'noise' ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const wrap = k === 'noise' ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      this.tex[k] = { t, unit: i };
    });
    gl.uniform1i(this.u.uBg, 0); gl.uniform1i(this.u.uFog, 1); gl.uniform1i(this.u.uClr, 2); gl.uniform1i(this.u.uDrop, 3); gl.uniform1i(this.u.uNoise, 4);
    this.upload('noise', makeNoise(), true);
    this.kind = 'webgl';
  }
  upload(k, src, mip) { const gl = this.gl, T = this.tex[k]; gl.activeTexture(gl.TEXTURE0 + T.unit); gl.bindTexture(gl.TEXTURE_2D, T.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); }
  resize(w, h) { this.canvas.width = w; this.canvas.height = h; this.gl.viewport(0, 0, w, h); }
  render(S) {
    const gl = this.gl, u = this.u, g = S.glass;
    this.upload('bg', S.bg, true);
    if (S.up.fog) this.upload('fog', g.fog); if (S.up.clr) this.upload('clr', g.clr); if (S.up.drop) this.upload('drop', g.drop);
    gl.uniform2f(u.uRes, this.canvas.width, this.canvas.height); gl.uniform2f(u.uFogPx, 1 / g.fog.width, 1 / g.fog.height); gl.uniform2f(u.uCam, S.cam[0], S.cam[1]);
    gl.uniform1f(u.uTime, S.t % 100); gl.uniform1f(u.uZoom, S.zoom); gl.uniform1f(u.uFogGain, g.fogGain); gl.uniform1f(u.uDropGain, g.dropGain);
    gl.uniform1f(u.uWarm, S.warm); gl.uniform1f(u.uFogBase, S.fogBase); gl.uniform1f(u.uAspect, this.canvas.width / this.canvas.height);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
class CanvasRenderer { // fallback when WebGL2 is unavailable
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.tmp = mk(2, 2); this.tx = this.tmp.getContext('2d'); this.small = mk(2, 2); this.sx = this.small.getContext('2d'); this.kind = 'canvas'; }
  resize(w, h) { this.canvas.width = w; this.canvas.height = h; this.vig = mk(w, h); const v = this.vig.getContext('2d'), g = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .6); g.addColorStop(0, 'rgba(6,12,20,0)'); g.addColorStop(1, 'rgba(6,12,20,.5)'); v.fillStyle = g; v.fillRect(0, 0, w, h); }
  render(S) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height, g = S.glass, bg = S.bg, z = S.zoom;
    const bw = bg.width / z, bh = bg.height / z, bx = (bg.width - bw) / 2 + S.cam[0] * bg.width, by = (bg.height - bh) / 2 + S.cam[1] * bg.height;
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.drawImage(bg, bx, by, bw, bh, 0, 0, W, H);
    const fw = g.fog.width, fh = g.fog.height;
    if (this.tmp.width !== fw || this.tmp.height !== fh) { this.tmp.width = fw; this.tmp.height = fh; this.small.width = Math.max(2, fw >> 3); this.small.height = Math.max(2, fh >> 3); }
    const t = this.tx; t.globalCompositeOperation = 'copy'; t.drawImage(g.fog, 0, 0); t.globalCompositeOperation = 'destination-out'; t.drawImage(g.clr, 0, 0);
    this.sx.drawImage(bg, bx, by, bw, bh, 0, 0, this.small.width, this.small.height);
    t.globalCompositeOperation = 'source-in'; t.drawImage(this.small, 0, 0, fw, fh);
    t.globalCompositeOperation = 'source-atop'; t.fillStyle = `rgba(178,194,208,${.32 + S.fogBase * .25})`; t.fillRect(0, 0, fw, fh);
    t.globalCompositeOperation = 'source-over';
    c.globalAlpha = .92 * g.fogGain; c.drawImage(this.tmp, 0, 0, W, H); c.globalAlpha = 1;
    S.drops.renderLook(c, W / fw, g.dropGain);
    c.drawImage(this.vig, 0, 0);
  }
}

/* =====================================================================
   SOUND — everything is synthesized (no recorded audio, no licensing)
   ===================================================================== */
class Sound {
  constructor() { this.on = false; this.ctx = null; this.amb = null; this.scene = 'wind'; }
  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
    const mkNoise = (type) => { const len = ctx.sampleRate * 4, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0); let l = 0, b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1;
        if (type === 'brown') { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; }
        else if (type === 'pink') { b0 = .99765 * b0 + w * .099046; b1 = .963 * b1 + w * .2965164; b2 = .57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * .1848) * .18; }
        else d[i] = w * .5; }
      return b; };
    this.buf = { white: mkNoise('white'), pink: mkNoise('pink'), brown: mkNoise('brown') };
    this.bus = ctx.createGain(); this.bus.connect(this.master);
    // breath (button) and glass friction voices
    this.breath = this.voice('pink', 'bandpass', 950, .7); this.wipe = this.voice('white', 'bandpass', 2600, 1.3);
    return ctx;
  }
  src(type) { const s = this.ctx.createBufferSource(); s.buffer = this.buf[type]; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 3); return s; }
  voice(type, ft, f, q, dest) { const c = this.ctx, s = this.src(type), fl = c.createBiquadFilter(); fl.type = ft; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(dest || this.master); return { s, f: fl, g }; }
  lfo(param, rate, depth) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(param); o.start(); return o; }
  toggle() { this.setOn(!this.on); return this.on; }
  setOn(v) { const c = this.ensure(); if (!c) return; this.on = v; this.master.gain.setTargetAtTime(v ? .9 : 0, c.currentTime, .5); if (v && !this.amb) this.setScene(this.scene, true); }
  setScene(name, force) {
    this.scene = name; if (!this.ctx || (!this.on && !force)) return;
    const c = this.ctx, now = c.currentTime;
    if (this.amb) { const old = this.amb; old.out.gain.setTargetAtTime(0, now, .8); setTimeout(() => old.stop(), 4000); }
    this.amb = this.build(name); this.amb.out.gain.setValueAtTime(0, now); this.amb.out.gain.setTargetAtTime(1, now + .1, 1.2);
  }
  build(name) {
    const c = this.ctx, out = c.createGain(); out.connect(this.bus);
    const nodes = [], ev = [];
    const keep = (...n) => { nodes.push(...n); return n[0]; };
    const bed = (type, ft, f, q, gain) => { const v = this.voice(type, ft, f, q, out); v.g.gain.value = gain; keep(v.s); return v; };
    const burst = (t, dur, ft, f, q, gain, type = 'white') => { const s = c.createBufferSource(); s.buffer = this.buf[type]; const fl = c.createBiquadFilter(); fl.type = ft; fl.frequency.value = f; fl.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + Math.min(.004, dur * .2)); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * 3); s.stop(t + dur + .05); };
    const tone = (t, f, dur, gain, type = 'sine', f2) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * .6); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05); };
    const wind = (amt) => { const a = bed('pink', 'lowpass', 480, .6, .32 * amt); keep(this.lfo(a.f.frequency, .06, 260), this.lfo(a.g.gain, .09, .12 * amt)); const b = bed('pink', 'bandpass', 1300, 2.5, .025 * amt); keep(this.lfo(b.f.frequency, .045, 400)); };
    let next = 0;
    if (name === 'wind') wind(1);
    if (name === 'dawn') { wind(.45); ev.push(t => { if (t > next) { next = t + 5 + Math.random() * 8; const n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) tone(t + i * .16 + Math.random() * .05, 3400 + Math.random() * 900, .12, .025, 'sine', 2500 + Math.random() * 400); } }); }
    if (name === 'sea') {
      const s = bed('brown', 'lowpass', 520, .5, .08), h = bed('white', 'highpass', 2800, .5, .006);
      ev.push(t => { if (t > next) { const d = 5.5 + Math.random() * 3.5; s.g.gain.setTargetAtTime(.55 + Math.random() * .25, t, 1.1); s.g.gain.setTargetAtTime(.07, t + 2.3, 1.7); s.f.frequency.setTargetAtTime(1300, t + .8, .8); s.f.frequency.setTargetAtTime(480, t + 2.6, 1.4); h.g.gain.setTargetAtTime(.05, t + 1.6, .4); h.g.gain.setTargetAtTime(.004, t + 2.6, 1.2); next = t + d; } });
      wind(.25);
    }
    if (name === 'train') {
      bed('brown', 'lowpass', 150, .7, .6); const r = bed('pink', 'bandpass', 420, .8, .05); keep(this.lfo(r.g.gain, .3, .02));
      let k = 0;
      ev.push(t => { if (t > next) { const p = 1.12; for (const dt of [0, .13]) { burst(t + dt, .07, 'bandpass', 1900, .9, .12); tone(t + dt, 72, .12, .14); } next = t + (k++ % 2 ? p * .55 : p * .45); } });
    }
    if (name === 'fire') {
      bed('brown', 'lowpass', 380, .6, .16); wind(.3);
      ev.push((t, dt) => { const n = Math.random() < dt * 7 ? 1 + (Math.random() * 3 | 0) : 0; for (let i = 0; i < n; i++) burst(t + Math.random() * dt, .006 + Math.random() * .03, 'highpass', 900 + Math.random() * 2800, .7, .04 + Math.random() * .22); });
    }
    if (name === 'city') {
      bed('brown', 'bandpass', 260, .45, .32); bed('pink', 'lowpass', 1100, .5, .03);
      let bell = 0;
      ev.push(t => {
        if (t > next) { next = t + 7 + Math.random() * 8; const v = this.voice('pink', 'bandpass', 380, 1.2, out); keep(v.s); v.g.gain.setTargetAtTime(.12, t, 1); v.g.gain.setTargetAtTime(0, t + 2.2, .9); v.f.frequency.setTargetAtTime(900, t, 1.3); v.f.frequency.setTargetAtTime(340, t + 1.8, 1); setTimeout(() => { try { v.s.stop(); } catch (e) { } }, 9000); }
        if (t > bell) { bell = t + 13 + Math.random() * 12; const f = [523.25, 659.25, 783.99, 587.33][Math.random() * 4 | 0]; for (const [m, g] of [[1, .02], [2.76, .008], [5.4, .004]]) tone(t, f * m, 4.5, g); }
      });
    }
    let last = c.currentTime;
    const iv = setInterval(() => { const t = c.currentTime + .12, dt = t - last; last = t; for (const e of ev) e(t, dt); }, 100);
    return { out, stop: () => { clearInterval(iv); for (const n of nodes) { try { n.stop(); } catch (e) { } } out.disconnect(); } };
  }
  setBreath(v) { if (!this.ctx) return; this.breath.g.gain.setTargetAtTime(v * .55, this.ctx.currentTime, .08); }
  setWipe(v) { if (!this.ctx) return; this.wipe.g.gain.setTargetAtTime(v * .09, this.ctx.currentTime, .04); }
}

/* =====================================================================
   MIC BREATH DETECTOR — analysed live on-device, never recorded or sent.
   Breath = loud relative to the noise floor + noise-like (non-harmonic)
   spectrum + sustained. Voice/music (harmonic) and claps (short) rejected.
   ===================================================================== */
class MicBreath {
  constructor() { this.active = false; this.intensity = 0; this.level = 0; }
  static supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext !== false; }
  async start(ctx) {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false } });
    this.ctx = ctx; this.src = ctx.createMediaStreamSource(this.stream); this.an = ctx.createAnalyser(); this.an.fftSize = 2048; this.an.smoothingTimeConstant = .45;
    this.src.connect(this.an); // analyser only — never connected to output, never stored
    this.td = new Float32Array(this.an.fftSize); this.fd = new Float32Array(this.an.frequencyBinCount);
    this.floor = -60; this.calib = .6; this.on = 0; this.off = 0; this.active = true; this.breathing = false;
  }
  stop() { this.active = false; this.intensity = 0; this.level = 0; try { this.src.disconnect(); } catch (e) { } if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
  update(dt) {
    if (!this.active) return 0;
    this.an.getFloatTimeDomainData(this.td); let s = 0; for (let i = 0; i < this.td.length; i++) s += this.td[i] * this.td[i];
    const db = 10 * Math.log10(s / this.td.length + 1e-12);
    this.an.getFloatFrequencyData(this.fd);
    const hz = this.ctx.sampleRate / this.an.fftSize, b0 = Math.floor(200 / hz), b1 = Math.min(this.fd.length - 8, Math.floor(3200 / hz));
    // tonality: residual of spectrum (dB) against its local average — harmonic voices have tall peaks
    let res = 0, n = 0, lo = 0, hi = 0;
    for (let i = b0; i < b1; i++) { let m = 0; for (let k = -7; k <= 7; k++) m += this.fd[i + k]; m /= 15; const r = this.fd[i] - m; res += r * r; n++; }
    const tonal = Math.sqrt(res / Math.max(1, n));
    for (let i = 2; i < Math.floor(600 / hz); i++) lo += Math.pow(10, this.fd[i] / 10);
    for (let i = Math.floor(600 / hz); i < Math.floor(6000 / hz); i++) hi += Math.pow(10, this.fd[i] / 10);
    if (this.calib > 0) { this.calib -= dt; this.floor = Math.min(this.floor, db) * .3 + this.floor * .7; if (db < this.floor) this.floor = db; }
    else if (!this.breathing) this.floor = db < this.floor ? lerp(this.floor, db, .2) : lerp(this.floor, db, .004);
    const loud = db > this.floor + 9 && db > -62;
    const noisy = tonal < 6.8;
    const broad = hi > 0 && lo / (lo + hi) > .12;
    const cand = loud && noisy && broad && this.calib <= 0;
    if (cand) { this.on += dt; this.off = 0; } else { this.off += dt; this.on = Math.max(0, this.on - dt * 1.5); }
    if (!this.breathing && this.on > .14) this.breathing = true;
    if (this.breathing && this.off > .22) { this.breathing = false; this.on = 0; }
    this.level = clamp((db - this.floor - 6) / 28, 0, 1) * (cand ? 1 : .35);
    const target = this.breathing ? .35 + .65 * clamp((db - this.floor - 8) / 24, 0, 1) : 0;
    this.intensity += (target - this.intensity) * Math.min(1, dt * 8);
    return this.intensity;
  }
}

/* =====================================================================
   LETTER CODEC & STORAGE
   strokes: [{w, p:[x0,y0,x1,y1,...]}] in "units": (px - center) / min(W,H)
   ===================================================================== */
const Codec = {
  q: 1024,
  rdp(p, eps) { const n = p.length / 2; if (n < 3) return p.slice(); const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1; const st = [[0, n - 1]];
    while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1], L = Math.hypot(bx - ax, by - ay) || 1e-9;
      for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (ay - p[i * 2 + 1]) - (ax - p[i * 2]) * (by - ay)) / L; if (d > md) { md = d; mi = i; } }
      if (md > eps && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
    const o = []; for (let i = 0; i < n; i++) if (keep[i]) o.push(p[i * 2], p[i * 2 + 1]); return o; },
  encode(strokes) {
    const out = []; const vu = v => { v >>>= 0; while (v > 127) { out.push((v & 127) | 128); v >>>= 7; } out.push(v); }, zz = v => vu((v << 1) ^ (v >> 31));
    out.push(1); vu(strokes.length);
    for (const s of strokes) { const p = this.rdp(s.p, .0011); vu(Math.round(s.w * 4000)); vu(p.length / 2); let px = 0, py = 0;
      for (let i = 0; i < p.length; i += 2) { const x = Math.round(p[i] * this.q), y = Math.round(p[i + 1] * this.q); zz(x - px); zz(y - py); px = x; py = y; } }
    return new Uint8Array(out);
  },
  decode(bytes) {
    let i = 0; const vu = () => { let v = 0, s = 0, b; do { b = bytes[i++]; v |= (b & 127) << s; s += 7; } while (b & 128 && i < bytes.length); return v >>> 0; }, zz = () => { const v = vu(); return (v >>> 1) ^ -(v & 1); };
    if (bytes[i++] !== 1) throw new Error('bad version'); const n = vu(), out = [];
    if (n > 5000) throw new Error('too many strokes');
    for (let k = 0; k < n; k++) { const w = vu() / 4000, m = vu(); if (m > 20000) throw new Error('bad'); const p = new Array(m * 2); let x = 0, y = 0; for (let j = 0; j < m; j++) { x += zz(); y += zz(); p[j * 2] = x / this.q; p[j * 2 + 1] = y / this.q; } out.push({ w: clamp(w, .002, .2), p }); }
    return out;
  }
};
const b64u = {
  enc(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); },
  dec(str) { str = str.replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; const s = atob(str), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }
};
async function pipeBytes(bytes, stream) { const s = new Blob([bytes]).stream().pipeThrough(stream); return new Uint8Array(await new Response(s).arrayBuffer()); }
function randomId(n = 16) { const b = new Uint8Array(n); crypto.getRandomValues(b); return b64u.enc(b); }
const cleanText = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

const Store = {
  get server() { return !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey); },
  base() { return location.href.split('#')[0].split('?')[0]; },
  async rpc(fn, body) {
    const r = await fetch(CONFIG.supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: CONFIG.supabaseAnonKey, Authorization: 'Bearer ' + CONFIG.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error('server ' + r.status + ' ' + (await r.text()).slice(0, 200)); return r.json();
  },
  async save(L) {
    const drawing = b64u.enc(Codec.encode(L.strokes));
    if (this.server) {
      try { await this.rpc('haah_create_letter', { p_id: L.id, p_scene: L.scene, p_drawing: drawing, p_to: L.to, p_from: L.from, p_message: L.msg }); return { url: this.base() + '#/l/' + L.id, mode: 'server' }; }
      catch (e) { console.warn('[HAAH] server save failed, falling back to embedded link', e); const r = await this.embed(L, drawing); r.fellBack = true; return r; }
    }
    return this.embed(L, drawing);
  },
  async embed(L, drawing) {
    const json = new TextEncoder().encode(JSON.stringify({ v: 1, id: L.id, s: L.scene, to: L.to, fr: L.from, m: L.msg, t: L.created, d: drawing }));
    let data;
    if (window.CompressionStream) { try { data = 'z' + b64u.enc(await pipeBytes(json, new CompressionStream('deflate-raw'))); } catch (e) { } }
    if (!data) data = 'u' + b64u.enc(json);
    return { url: this.base() + '#d=' + data, mode: 'embedded' };
  },
  async load(hash) {
    let m;
    if ((m = hash.match(/^#\/l\/([A-Za-z0-9_-]{16,64})$/))) {
      if (!this.server) throw new Error('noserver');
      const rows = await this.rpc('haah_get_letter', { p_id: m[1] }); const r = Array.isArray(rows) ? rows[0] : rows; if (!r) throw new Error('notfound');
      return { id: m[1], scene: clamp(r.scene | 0, 0, SCENES.length - 1), strokes: Codec.decode(b64u.dec(r.drawing)), to: cleanText(r.to_name, 20), from: cleanText(r.from_name, 20), msg: cleanText(r.message, 120), created: r.created_at };
    }
    if ((m = hash.match(/^#d=([zu])([A-Za-z0-9_-]+)$/))) {
      let bytes = b64u.dec(m[2]);
      if (m[1] === 'z') { if (!window.DecompressionStream) throw new Error('nodecomp'); bytes = await pipeBytes(bytes, new DecompressionStream('deflate-raw')); }
      const o = JSON.parse(new TextDecoder().decode(bytes));
      return { id: cleanText(o.id, 40), scene: clamp(o.s | 0, 0, SCENES.length - 1), strokes: Codec.decode(b64u.dec(o.d)), to: cleanText(o.to, 20), from: cleanText(o.fr, 20), msg: cleanText(o.m, 120), created: o.t };
    }
    return null;
  }
};

/* =====================================================================
   KEEPSAKE IMAGE — a still of the fogged window with the letter
   ===================================================================== */
function blurCanvas(src, w, h, f = 12) { const s = mk(w / f, h / f), sx = s.getContext('2d'); sx.drawImage(src, 0, 0, s.width, s.height); const m = mk(w / (f / 2), h / (f / 2)), mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high'; mx.drawImage(s, 0, 0, m.width, m.height); const o = mk(w, h), ox = o.getContext('2d'); ox.imageSmoothingQuality = 'high'; ox.drawImage(m, 0, 0, w, h); return o; }
function renderStill(L, W, H, opt = {}) {
  const sc = SCENES[L.scene], d = buildScene(L.scene, W, H), out = mk(W, H), c = out.getContext('2d');
  c.drawImage(d.canvas, 0, 0); if (sc.dyn) sc.dyn(c, W, H, 3.2, d.st, d.N);
  const R = mulberry32(5); for (let i = 0; i < 160; i++) { const z = R() * R(), r = (1 + z * 8) * H / 900; c.globalAlpha = .45 * (z > .6 ? .4 : 1); c.drawImage(SOFT, R() * W - r, R() * H - r, r * 2, r * 2); } c.globalAlpha = 1;
  const fog = blurCanvas(out, W, H, 14), fx = fog.getContext('2d');
  const diff = blurCanvas(out, W, H, 40);
  fx.globalCompositeOperation = 'lighter'; fx.globalAlpha = .55; fx.drawImage(diff, 0, 0); fx.globalAlpha = 1;
  fx.globalCompositeOperation = 'source-over'; fx.fillStyle = `rgba(150,166,182,${.38 + sc.fogBase * .2})`; fx.fillRect(0, 0, W, H);
  const mask = mk(W, H), mx = mask.getContext('2d'), T = fitLetter(L.strokes, W, H, { cy: opt.cy || .46, mh: opt.mh || .56, mw: .82 });
  L.strokes.forEach((s, i) => paintStroke(mx, T, s, i));
  const shape = mk(W, H), sx = shape.getContext('2d'), g = sx.createRadialGradient(W / 2, H * .46, 0, W / 2, H * .46, Math.max(W, H) * .72);
  g.addColorStop(0, 'rgba(255,255,255,.94)'); g.addColorStop(.62, 'rgba(255,255,255,.86)'); g.addColorStop(1, 'rgba(255,255,255,.35)'); sx.fillStyle = g; sx.fillRect(0, 0, W, H);
  sx.globalCompositeOperation = 'destination-out'; sx.drawImage(mask, 0, 0);
  fx.globalCompositeOperation = 'destination-in'; fx.drawImage(shape, 0, 0); fx.globalCompositeOperation = 'source-over';
  c.drawImage(fog, 0, 0);
  const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.hypot(W, H) * .62); v.addColorStop(0, 'rgba(6,12,20,0)'); v.addColorStop(1, 'rgba(6,12,20,.55)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
  const gr = mk(256, 256), gx = gr.getContext('2d'), gi = gx.createImageData(256, 256); for (let i = 0; i < gi.data.length; i += 4) { const n = Math.random() * 255; gi.data[i] = gi.data[i + 1] = gi.data[i + 2] = n; gi.data[i + 3] = 18; } gx.putImageData(gi, 0, 0);
  c.fillStyle = c.createPattern(gr, 'repeat'); c.fillRect(0, 0, W, H);
  return { canvas: out, c };
}
function renderKeepsake(L) {
  const W = 1080, H = 1350, { canvas, c } = renderStill(L, W, H);
  const F = '"Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
  c.fillStyle = 'rgba(232,239,243,.82)'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  c.font = `200 30px ${F}`; if ('letterSpacing' in c) c.letterSpacing = '18px'; c.fillText('HAAH', W / 2 + 9, 96); if ('letterSpacing' in c) c.letterSpacing = '0px';
  let y = H - 170;
  c.font = `300 22px ${F}`; c.fillStyle = 'rgba(186,201,212,.9)';
  if (L.to) { c.fillText('To. ' + L.to, W / 2, y); y += 52; }
  if (L.msg) { c.font = `300 28px ${F}`; c.fillStyle = 'rgba(232,239,243,.92)'; const lines = wrapText(c, L.msg, W * .74); y = H - 210 - (lines.length - 1) * 40 + (L.to ? 52 : 0); lines.forEach((ln, i) => c.fillText(ln, W / 2, y + i * 40)); y += lines.length * 40 + 12; }
  c.font = `300 22px ${F}`; c.fillStyle = 'rgba(186,201,212,.9)'; c.fillText('From. ' + (L.from || '익명의 누군가'), W / 2, Math.min(H - 80, y + 10));
  c.font = `300 16px ${F}`; c.fillStyle = 'rgba(186,201,212,.5)'; c.fillText('A little warmth for someone.', W / 2, H - 40);
  return canvas;
}
function wrapText(c, text, max) { const out = []; for (const para of text.split('\n')) { let line = ''; for (const ch of para) { if (c.measureText(line + ch).width > max && line) { out.push(line); line = ch; } else line += ch; } out.push(line); } return out.slice(0, 4); }
async function saveCanvas(canvas, name) {
  const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  if (IS_TOUCH && navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'HAAH' }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000); return true;
}

/* =====================================================================
   APP
   ===================================================================== */
const ICON = {
  soundOn: '<svg class="i" viewBox="0 0 24 24"><path d="M4.5 9.8v4.4h3l4.2 3.6V6.2L7.5 9.8zM15.2 9.4a3.6 3.6 0 0 1 0 5.2M17.8 6.9a7.2 7.2 0 0 1 0 10.2"/></svg>',
  soundOff: '<svg class="i" viewBox="0 0 24 24"><path d="M4.5 9.8v4.4h3l4.2 3.6V6.2L7.5 9.8zM15.6 10l4 4M19.6 10l-4 4"/></svg>'
};
const WIDTHS = [{ w: .016, label: '가늘게', r: 2.2 }, { w: .027, label: '보통', r: 3.6 }, { w: .042, label: '굵게', r: 5.4 }];

const App = {
  state: 'boot', scene: 0, strokes: [], widthIdx: 1, letter: null, link: null,
  zoom: 1, zoomFrom: 1, zoomTo: 1, zoomT: 1, cam: [0, 0],
  holdI: 0, holding: false, timers: { evap: 0, fade: 0, sample: 0, cond: 0 },
  init() {
    this.canvas = $('#glass');
    this.back = new Backdrop(); this.glass = new Glass(); this.drops = new Droplets(this.glass); this.sound = new Sound(); this.mic = new MicBreath();
    try { this.r = new GLRenderer(this.canvas); } catch (e) { console.warn('[HAAH] WebGL2 unavailable — canvas fallback', e); this.r = new CanvasRenderer(this.canvas); }
    this.outScale = 1; this.ft = []; this.resize();
    addEventListener('resize', () => this.resize()); addEventListener('orientationchange', () => setTimeout(() => this.resize(), 250));
    this.bindUI(); this.bindDraw();
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.sound.ctx && this.sound.ctx.suspend(); } else { this.sound.on && this.sound.ctx && this.sound.ctx.resume(); this.last = performance.now(); } });
    this.last = performance.now(); requestAnimationFrame(t => this.frame(t));
    this.route();
    addEventListener('hashchange', () => { if (!this.ownHash) this.route(); this.ownHash = false; });
  },
  resize() {
    const W = innerWidth, H = innerHeight; this.W = W; this.H = H; this.M = Math.min(W, H);
    const px = W * H, cap = (LOW_END ? 1.3e6 : 2.6e6) * this.outScale, sc = Math.min(DPR, Math.sqrt(cap / px));
    this.r.resize(Math.round(W * sc), Math.round(H * sc));
    this.back.resize(W, H); this.glass.resize(W, H);
    this.redrawTrace();
  },
  async route() {
    const h = location.hash;
    if (h.startsWith('#/l/') || h.startsWith('#d=')) {
      this.setState('loading'); this.msg('창가에 다가가는 중…', false);
      try { const L = await Store.load(h); if (!L || !L.strokes.length) throw new Error('empty'); this.startReceive(L); }
      catch (e) {
        console.warn('[HAAH] load failed', e);
        const t = e.message === 'noserver' ? '이 편지는 서버에 보관되어 있지만,<br>현재 서버 연결 설정이 없어 열 수 없어요.' : e.message === 'nodecomp' ? '이 브라우저에서는 편지를 펼칠 수 없어요.<br>최신 Safari 또는 Chrome에서 열어주세요.' : e.message === 'notfound' ? '편지를 찾을 수 없어요.<br>링크가 정확한지 확인해 주세요.' : '편지를 여는 중 문제가 생겼어요.<br>링크가 잘렸을 수 있어요.';
        this.msg(t, true);
      }
    } else this.toLanding();
  },
  /* ---------- states ---------- */
  setState(s) { this.state = s; document.body.dataset.state = s; },
  show(id) { $$('.screen').forEach(e => e.classList.toggle('on', e.id === id)); },
  docks(id) { $$('.dock').forEach(e => e.classList.toggle('on', e.id === id)); },
  msg(html, btn) { $('#msgText').innerHTML = html; $('#msgBtn').style.display = btn ? '' : 'none'; this.show('s-msg'); },
  zoomTo_(z, dur = 1.8) { this.zoomFrom = this.zoom; this.zoomTo = z; this.zoomT = 0; this.zoomDur = reduceMotion ? .01 : dur; },
  toLanding() {
    this.setState('landing'); this.show('s-landing'); this.docks(null); $('#frame').classList.remove('away');
    this.glass.reset(); this.drops.clear(); this.strokes = []; this.letter = null; this.zoom = 1; this.zoomTo_(1, .01);
    this.back.setScene(0, true); this.scene = 0; this.sound.setScene(SCENES[0].sound);
    this.puffT = 1.2; const lg = $('#logo'); lg.classList.remove('breathe'); void lg.offsetWidth; lg.classList.add('breathe');
  },
  toSelect() {
    this.setState('select'); this.show('s-select'); this.docks(null); $('#frame').classList.add('away');
    this.zoomTo_(1.07, 2); this.buildFilm(); this.pickScene(this.scene, false);
  },
  pickScene(i, fade = true) {
    this.scene = i; this.back.setScene(i, fade); this.sound.setScene(SCENES[i].sound);
    $$('.fr').forEach((f, k) => f.classList.toggle('on', k === i));
    const s = SCENES[i]; $('#caption').innerHTML = `<b>${String(i + 1).padStart(2, '0')}</b>${s.name}<i>${s.en}</i>`;
  },
  buildFilm() {
    const film = $('#film'); if (film.children.length) return;
    SCENES.forEach((s, i) => {
      const b = document.createElement('button'); b.className = 'fr p'; b.setAttribute('aria-label', s.name);
      const d = buildScene(i, 192, 128); const c = d.canvas; if (s.dyn) s.dyn(c.getContext('2d'), 192, 128, 2, d.st, d.N);
      b.appendChild(c); const sp = document.createElement('span'); sp.textContent = String(i + 1).padStart(2, '0'); b.appendChild(sp);
      b.addEventListener('click', () => this.pickScene(i)); film.appendChild(b);
    });
  },
  toBreathe() {
    this.setState('breathe'); this.show('s-glass'); this.docks('dockBreath');
    this.zoomTo_(1.11, 1.6); this.glass.reset(); this.drops.clear(); this.strokes = []; this.redrawTrace();
    this.hint('유리창에 입김을 불어보세요.', '버튼을 길게 누르거나, 마이크에 대고 \'하—\' 하고 불어보세요.');
  },
  toWrite() {
    this.setState('write'); this.docks('dockWrite');
    this.hint('지금 떠오르는 마음을 남겨보세요.', '손가락이나 마우스로 김을 닦아내듯 써 보세요.');
    this.updateTools();
  },
  toWrap() {
    if (!this.strokes.length) { this.toast('먼저 유리창에 마음을 남겨주세요'); return; }
    this.setState('wrap'); this.show('s-wrap'); this.docks(null);
  },
  async hideLetter() {
    if (this.state !== 'wrap' || !this.strokes.length) return;
    const L = { id: randomId(16), scene: this.scene, strokes: this.strokes.map(s => ({ w: s.w, p: s.p.slice() })), to: cleanText($('#fTo').value, 20), from: cleanText($('#fFrom').value, 20), msg: cleanText($('#fMsg').value, 120), created: new Date().toISOString() };
    this.letter = L;
    this.setState('hiding'); this.show('s-glass'); this.docks(null); this.hint('당신의 온기를 잠시 숨겨둘게요.', '');
    this.hideT = 0; $('#hint').classList.remove('dim');
    const save = Store.save(L).then(r => r, e => ({ error: e }));
    await new Promise(r => setTimeout(r, reduceMotion ? 1200 : 6200));
    const res = await save;
    this.glass.reset(); this.drops.clear();
    this.toShare(res);
  },
  toShare(res) {
    this.setState('share'); this.show('s-share'); this.docks(null);
    this.link = res.url; $('#linkText').textContent = res.url || '';
    const notes = [];
    if (res.mode === 'embedded') notes.push(res.fellBack ? '서버 저장에 실패해, 편지 내용을 링크 안에 담았어요. 이 링크만으로도 다른 기기에서 열려요.' : '편지 내용이 링크 안에 담겨 있어 서버 없이도 다른 기기에서 열려요. 링크가 길어 일부 메신저에서는 잘릴 수 있어요.');
    if (location.protocol === 'file:') notes.push('지금은 내 컴퓨터의 파일로 열려 있어요. 웹에 배포해야 다른 사람이 이 링크를 열 수 있어요.');
    const n = $('#shareNote'); n.textContent = notes.join(' '); n.classList.toggle('warn', location.protocol === 'file:' || !!res.fellBack);
    $('#nativeShareBtn').style.display = navigator.share ? '' : 'none';
    this.zoomTo_(1.04, 2);
  },
  startReceive(L) {
    this.letter = L; this.scene = L.scene; this.back.setScene(L.scene, true); this.sound.setScene(SCENES[L.scene].sound);
    this.glass.reset(); this.drops.clear(); this.strokes = [];
    this.setState('receive'); this.show('s-glass'); this.docks('dockRecv'); this.revealed = false; this.revealT = 0; this.afterReveal = 0;
    $('#frame').classList.add('away'); this.zoom = 1.02; this.zoomTo_(1.1, 2.4);
    $('#recvLetter').classList.remove('on');
    const rt = $('#recvTo'); rt.textContent = L.to ? 'To. ' + L.to : ''; rt.classList.toggle('has', !!L.to);
    this.hint('누군가 당신에게 온기를 남겼어요.', '유리창에 입김을 불어보세요.');
    this.recvT = fitLetter(L.strokes, this.W, this.H, { cy: .45, mh: .5 });
    this.redrawTrace();
  },
  onRevealed() {
    this.revealed = true; const L = this.letter;
    $('#rlTo').textContent = ''; $('#rlMsg').textContent = L.msg || ''; $('#rlFrom').textContent = 'From. ' + (L.from || '익명의 누군가');
    setTimeout(() => { if (this.state !== 'receive') return; $('#recvLetter').classList.add('on'); this.docks('dockRecvDone'); }, 1600);
  },
  hint(a, b) {
    const h = $('#hint'); h.classList.add('swap'); clearTimeout(this.hintTO);
    this.hintTO = setTimeout(() => { $('#h1').textContent = a; $('#h2').textContent = b; $('#h2').style.display = b ? '' : 'none'; h.classList.remove('swap'); h.classList.remove('dim'); }, 450);
  },
  toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(this.toastTO); this.toastTO = setTimeout(() => e.classList.remove('on'), 2200); },
  /* ---------- trace ---------- */
  composeT() { const s = this.glass.s; return { k: this.M * s, ox: this.W / 2 * s, oy: this.H / 2 * s }; },
  redrawTrace() {
    const g = this.glass; g.traceX.clearRect(0, 0, g.trace.width, g.trace.height); g.dirty.clr = true;
    if (this.state === 'receive' && this.letter) {
      this.recvT = fitLetter(this.letter.strokes, this.W, this.H, { cy: .45, mh: .5 });
      const s = g.s, T = { k: this.recvT.k * s, ox: this.recvT.ox * s, oy: this.recvT.oy * s };
      g.traceX.globalAlpha = 1; this.letter.strokes.forEach((st, i) => paintStroke(g.traceX, T, st, i));
      g.traceX.globalCompositeOperation = 'destination-in'; g.traceX.fillStyle = 'rgba(0,0,0,.9)'; g.traceX.fillRect(0, 0, g.trace.width, g.trace.height); g.traceX.globalCompositeOperation = 'source-over';
    } else {
      const T = this.composeT(); this.strokes.forEach((st, i) => paintStroke(g.traceX, T, st, i));
    }
  },
  /* ---------- drawing ---------- */
  bindDraw() {
    const cv = this.canvas; let cur = null, pid = null, lastP = null, lastT = 0, speed = 0;
    const toU = (e) => [(e.clientX - this.W / 2) / this.M, (e.clientY - this.H / 2) / this.M];
    const onStamp = (x, y, r, dx, dy) => {
      this.drops.wipe(x, y, r);
      if (Math.random() < .07) { const side = Math.random() < .5 ? -1 : 1, rr = r * (.08 + Math.random() * .16), o = r * (.88 + Math.random() * .2); this.drops.addBead(x - dy * o * side, y + dx * o * side, rr, cur && cur.id, 'edge'); }
    };
    cv.addEventListener('pointerdown', e => {
      if (this.state !== 'write' || pid !== null) return; if (e.button && e.button !== 0) return;
      e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch (er) { }
      const u = toU(e), w = WIDTHS[this.widthIdx].w, idx = this.strokes.length;
      cur = { w, p: [u[0], u[1]], id: idx };
      cur.painter = new StrokePainter(this.glass.traceX, this.composeT(), w, 9001 + idx * 131, { fade: this.glass.fadeX, onStamp });
      cur.painter.begin(u); this.glass.dirty.clr = true; lastP = [e.clientX, e.clientY]; lastT = performance.now();
      $('#hint').classList.add('dim');
    });
    const move = e => {
      if (e.pointerId !== pid || !cur) return; e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of (evs.length ? evs : [e])) {
        const dx = ev.clientX - lastP[0], dy = ev.clientY - lastP[1]; if (dx * dx + dy * dy < .5) continue;
        const u = toU(ev); cur.p.push(u[0], u[1]); cur.painter.add(u); lastP = [ev.clientX, ev.clientY];
        const now = performance.now(), dt = Math.max(1, now - lastT); speed = lerp(speed, Math.hypot(dx, dy) / dt, .3); lastT = now;
      }
      this.glass.dirty.clr = true; this.sound.setWipe(clamp(speed * .9, 0, 1));
    };
    const up = e => {
      if (e.pointerId !== pid || !cur) return; pid = null;
      cur.painter.end(); this.glass.dirty.clr = true; this.sound.setWipe(0); speed = 0;
      const P = cur.painter.pts; let low = null; for (const p of P) if (!low || p[1] > low[1]) low = p;
      const r = cur.painter.r; if (low && Math.random() < .35 + this.widthIdx * .2) this.drops.addRunner(low[0] + (Math.random() - .5) * r * .4, low[1] + r * .55, r * (.24 + Math.random() * .1), cur.id);
      if (P.length > 25 && Math.random() < .3) { const q = P[(Math.random() * P.length) | 0]; this.drops.addRunner(q[0], q[1] + r * .5, r * .22, cur.id); }
      delete cur.painter; this.strokes.push({ w: cur.w, p: cur.p }); cur = null; this.updateTools();
    };
    cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up); cv.addEventListener('lostpointercapture', up);
    // no scroll / zoom / callout while writing
    document.addEventListener('touchmove', e => { if (!e.target.closest('.strip,textarea,input')) e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturestart', e => e.preventDefault());
    document.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); });
    document.addEventListener('dblclick', e => e.preventDefault());
  },
  undo() { if (!this.strokes.length) return; const id = this.strokes.length - 1; this.strokes.pop(); this.drops.removeStroke(id); this.redrawTrace(); this.updateTools(); },
  clearAll() { if (!this.strokes.length) return; this.strokes = []; this.drops.clear(); this.glass.clearTrace(); this.redrawTrace(); this.updateTools(); this.toast('유리창을 다시 흐리게 했어요'); },
  updateTools() { const has = this.strokes.length > 0; $('#undoBtn').disabled = !has; $('#clearBtn').disabled = !has; $('#doneBtn').disabled = !has; },
  /* ---------- UI bindings ---------- */
  bindUI() {
    const setSoundIcons = () => { $('#soundTop').innerHTML = this.sound.on ? ICON.soundOn : ICON.soundOff; $('#soundDock .c').innerHTML = this.sound.on ? ICON.soundOn : ICON.soundOff; $('#soundTop').setAttribute('aria-label', this.sound.on ? '환경음 끄기' : '환경음 켜기'); $('#soundDock').classList.toggle('act', this.sound.on); };
    setSoundIcons();
    const tg = () => { this.sound.setScene(SCENES[this.scene].sound); this.sound.toggle(); setSoundIcons(); this.toast(this.sound.on ? '환경음을 켰어요' : '환경음을 껐어요'); };
    $('#soundTop').addEventListener('click', tg); $('#soundDock').addEventListener('click', tg);
    $('#startBtn').addEventListener('click', () => this.toSelect());
    $('#pickBtn').addEventListener('click', () => this.toBreathe());
    $('#undoBtn').addEventListener('click', () => this.undo());
    $('#clearBtn').addEventListener('click', () => this.clearAll());
    $('#widthBtn').addEventListener('click', () => { this.widthIdx = (this.widthIdx + 1) % WIDTHS.length; const W = WIDTHS[this.widthIdx]; $('#widthDot').setAttribute('r', W.r); $('#widthLbl').textContent = W.label; });
    $('#doneBtn').addEventListener('click', () => this.toWrap());
    $('#backBtn').addEventListener('click', () => { this.setState('write'); this.show('s-glass'); this.docks('dockWrite'); });
    $('#wrapForm').addEventListener('submit', e => { e.preventDefault(); document.activeElement && document.activeElement.blur(); this.hideLetter(); });
    for (const [i, c, n] of [['#fTo', '#cTo', 20], ['#fFrom', '#cFrom', 20], ['#fMsg', '#cMsg', 120]]) $(i).addEventListener('input', () => $(c).textContent = `${$(i).value.length}/${n}`);
    $('#copyBtn').addEventListener('click', async () => { try { await navigator.clipboard.writeText(this.link); this.toast('링크를 복사했어요'); } catch (e) { const t = document.createElement('textarea'); t.value = this.link; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); this.toast(ok ? '링크를 복사했어요' : '복사하지 못했어요. 링크를 길게 눌러 복사해 주세요'); } });
    $('#nativeShareBtn').addEventListener('click', async () => { try { await navigator.share({ title: 'HAAH', text: '누군가 당신에게 온기를 남겼어요. 유리창에 입김을 불어보세요.', url: this.link }); } catch (e) { } });
    $('#qrBtn').addEventListener('click', () => this.showQR());
    $('#qrClose').addEventListener('click', () => $('#qr').classList.remove('on'));
    $('#saveImgBtn').addEventListener('click', async () => { this.toast('이미지를 만들고 있어요'); await new Promise(r => setTimeout(r, 30)); await saveCanvas(renderKeepsake(this.letter), 'haah-letter.png'); });
    $('#keepBtn').addEventListener('click', async () => { this.toast('편지를 이미지로 간직할게요'); await new Promise(r => setTimeout(r, 30)); await saveCanvas(renderKeepsake(this.letter), 'haah-letter.png'); });
    const fresh = () => { this.ownHash = true; history.replaceState(null, '', Store.base()); $('#fTo').value = $('#fFrom').value = $('#fMsg').value = ''; ['#cTo', '#cFrom'].forEach(s => $(s).textContent = '0/20'); $('#cMsg').textContent = '0/120'; this.glass.reset(); this.drops.clear(); this.strokes = []; this.letter = null; this.toSelect(); };
    $('#newBtn').addEventListener('click', fresh); $('#replyBtn').addEventListener('click', fresh); $('#msgBtn').addEventListener('click', fresh);
    // hold-to-breathe buttons
    $$('.hold').forEach(b => {
      b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (er) { } this.holding = true; b.classList.add('on'); this.sound.on && this.sound.ensure(); });
      const end = () => { this.holding = false; b.classList.remove('on'); };
      b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end); b.addEventListener('lostpointercapture', end);
      b.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.holding = true; b.classList.add('on'); } });
      b.addEventListener('keyup', e => { if (e.key === ' ' || e.key === 'Enter') end(); });
    });
    addEventListener('keydown', e => {
      if (e.target.closest && e.target.closest('input,textarea,button')) return;
      if (e.code === 'Space' && this.canBreathe()) { e.preventDefault(); this.holding = true; }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && this.state === 'write') { e.preventDefault(); this.undo(); }
    });
    addEventListener('keyup', e => { if (e.code === 'Space') this.holding = false; });
    // mic
    if (!MicBreath.supported()) $$('[data-act=mic]').forEach(b => b.style.visibility = 'hidden');
    $$('[data-act=mic]').forEach(b => b.addEventListener('click', () => this.toggleMic()));
  },
  async toggleMic() {
    const note = $('#micnote');
    if (this.mic.active) { this.mic.stop(); $$('[data-act=mic]').forEach(b => b.classList.remove('act')); note.classList.remove('on'); return; }
    const ctx = this.sound.ensure(); if (!ctx) return;
    try {
      await this.mic.start(ctx); $$('[data-act=mic]').forEach(b => b.classList.add('act'));
      note.textContent = '마이크에 가까이 대고 \'하—\' 하고 천천히 불어보세요. 소리는 기기 안에서만 분석되고 저장되지 않아요.'; note.classList.add('on');
      clearTimeout(this.noteTO); this.noteTO = setTimeout(() => note.classList.remove('on'), 6500);
    } catch (e) {
      console.warn('[HAAH] mic', e); note.textContent = '마이크를 사용할 수 없어요. 버튼을 길게 눌러 입김을 불어주세요.'; note.classList.add('on');
      clearTimeout(this.noteTO); this.noteTO = setTimeout(() => note.classList.remove('on'), 4500);
    }
  },
  async showQR() {
    const box = $('#qr'), cv = $('#qrCanvas'), note = $('#qrNote');
    const len = new TextEncoder().encode(this.link).length;
    if (len > 2300) { cv.style.display = 'none'; note.textContent = '편지가 링크 안에 담겨 있어 QR코드에 넣기엔 너무 길어요. 서버 저장을 연결하면 짧은 링크와 QR코드를 만들 수 있어요.'; box.classList.add('on'); return; }
    note.textContent = 'QR코드를 만드는 중…'; cv.style.display = 'none'; box.classList.add('on');
    try {
      if (!window.qrcode) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const q = window.qrcode(0, 'M'); q.addData(this.link, 'Byte'); q.make();
      const n = q.getModuleCount(), cell = Math.max(4, Math.floor(480 / (n + 8))), sz = cell * (n + 8); cv.width = cv.height = sz;
      const c = cv.getContext('2d'); c.fillStyle = '#E8EFF3'; c.fillRect(0, 0, sz, sz); c.fillStyle = '#192C40';
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) c.fillRect((x + 4) * cell, (y + 4) * cell, cell, cell);
      cv.style.display = ''; note.textContent = '휴대폰 카메라로 비추면 편지가 열려요.';
    } catch (e) { note.textContent = 'QR코드를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'; }
  },
  canBreathe() { return ['breathe', 'write', 'receive'].includes(this.state); },
  /* ---------- frame loop ---------- */
  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    const dt = Math.min(.05, Math.max(.001, (now - this.last) / 1000)); this.last = now; const t = now / 1000;
    const g = this.glass, st = this.state;
    // adaptive quality
    this.ft.push(dt); if (this.ft.length > 90) { const avg = this.ft.reduce((a, b) => a + b) / this.ft.length; this.ft = []; if (avg > .03 && this.outScale > .45 && this.r.kind === 'webgl') { this.outScale *= .75; this.resize(); } }
    // camera
    if (this.zoomT < 1) { this.zoomT = Math.min(1, this.zoomT + dt / this.zoomDur); this.zoom = lerp(this.zoomFrom, this.zoomTo, easeInOut(this.zoomT)); }
    this.cam[0] = reduceMotion ? 0 : Math.sin(t * .11) * .003; this.cam[1] = reduceMotion ? 0 : Math.cos(t * .08) * .002;
    // breath input
    this.holdI += ((this.holding && this.canBreathe() ? .85 : 0) - this.holdI) * Math.min(1, dt * (this.holding ? 3.5 : 6));
    const micI = this.mic.update(dt);
    let I = Math.max(this.holdI, this.canBreathe() ? micI : 0);
    this.sound.setBreath(this.canBreathe() ? this.holdI : 0);
    $$('.hold .ring').forEach(r => r.style.setProperty('--b', Math.max(this.holdI, micI).toFixed(3)));
    if (this.mic.active) $$('.tool.act .lvl').forEach(l => l.style.transform = `scale(${1 + this.mic.level * .5})`);
    g.tick(dt);
    if (st === 'landing') {
      this.puffT -= dt; if (this.puffT < 0) { this.puffT = 9; this.puffAge = 0; }
      if (this.puffAge !== undefined && this.puffAge < 1.5) { this.puffAge += dt; g.breathe(.55 * Math.sin(Math.PI * this.puffAge / 1.5), dt, this.W / 2, this.H * .36, .5, false); }
      this.timers.evap += dt; if (this.timers.evap > .25) { this.timers.evap = 0; if (this.puffAge > 3) g.evaporate(.05); }
    } else if (st === 'select') {
      this.timers.evap += dt; if (this.timers.evap > .25) { this.timers.evap = 0; g.evaporate(.08); }
    } else if (I > .01 && this.canBreathe()) {
      const recv = st === 'receive';
      g.breathe(I, dt, this.W / 2, recv ? this.H * .45 : this.H * .5, recv ? 1.1 : 1, st === 'write');
      if (recv && this.revealed) this.afterReveal = 0;
      if (!recv) $('#hint').classList.toggle('dim', st === 'write');
    }
    if (st === 'breathe' && I < .01) { this.timers.evap += dt; if (this.timers.evap > .5) { this.timers.evap = 0; g.evaporate(.03); } }
    if (st === 'write') { this.timers.fade += dt; if (this.timers.fade > 1.2) { this.timers.fade = 0; g.refog(.012); } }
    if (st === 'receive' && this.revealed && I < .01) { this.afterReveal += dt; if (this.afterReveal > 8) { this.timers.evap += dt; if (this.timers.evap > .6) { this.timers.evap = 0; g.evaporate(.03); } } }
    if (st === 'hiding') {
      this.hideT += dt; const T = this.hideT;
      if (T > .6 && T < 3.4) g.refog(.05);
      g.dropGain = clamp(1 - (T - .8) / 2.4, 0, 1);
      g.fogGain = T < 3.2 ? 1 : clamp(1 - easeInOut((T - 3.2) / 2.6), 0, 1);
    }
    // sampling
    this.timers.sample += dt;
    if (this.timers.sample > .25) {
      this.timers.sample = 0; g.sample();
      if (st === 'breathe' && g.avg(.25, .3, .75, .7) > .4) this.toWrite();
      if (st === 'receive' && !this.revealed && this.recvT && this.recvT.bb) {
        const T = this.recvT, b = T.bb, x0 = (b.x0 * T.k + T.ox) / this.W, x1 = (b.x1 * T.k + T.ox) / this.W, y0 = (b.y0 * T.k + T.oy) / this.H, y1 = (b.y1 * T.k + T.oy) / this.H;
        if (g.avg(x0, y0, x1, y1) > .55) { this.revealT += .25; if (this.revealT > .9) this.onRevealed(); }
        if (g.avg(.3, .3, .7, .7) > .15) $('#hint').classList.add('dim');
      }
      if (st === 'receive' && this.revealed && g.avg(0, 0, 1, 1) < .05) $('#hint').classList.remove('dim');
      // condensation droplets in thick fog + evaporation of droplets where fog vanished
      if (['write', 'receive'].includes(st)) {
        for (let k = 0; k < 2; k++) { const x = Math.random() * this.W, y = Math.random() * this.H; if (g.densityAt(x, y) > .7 && this.drops.beads.filter(b => b.kind === 'cond').length < 140) this.drops.addBead(x * g.s, y * g.s, g.s * this.M * (.0028 + Math.random() * .0055), -1, 'cond'); }
        for (const b of this.drops.beads) if (b.kind === 'cond' && !b.dying && g.densityAt(b.x / g.s, b.y / g.s) < .25) b.dying = true;
      }
    }
    this.drops.update(dt, t);
    const up = { fog: g.dirty.fog, clr: g.composeClr(), drop: this.drops.renderNormals() }; g.dirty.fog = false;
    this.back.update(t, dt);
    const sc = SCENES[this.back.idx];
    this.r.render({ bg: this.back.canvas, glass: g, drops: this.drops, up, t, zoom: this.zoom, cam: this.cam, warm: sc.warm, fogBase: sc.fogBase });
  }
};

window.HAAH = App; // handy for debugging in devtools
App.init();

/* =====================================================================
   README — enabling server-side sharing (Supabase, free tier is fine)
   ---------------------------------------------------------------------
   1) Create a Supabase project. In SQL Editor run:

   create table public.haah_letters (
     id         text primary key check (char_length(id) between 16 and 64),
     scene      smallint not null check (scene between 0 and 5),
     drawing    text not null check (char_length(drawing) < 300000),
     to_name    text check (char_length(to_name)   <= 20),
     from_name  text check (char_length(from_name) <= 20),
     message    text check (char_length(message)   <= 120),
     created_at timestamptz not null default now()
   );
   alter table public.haah_letters enable row level security;
   -- No RLS policies on purpose: the anon key cannot list or read the table
   -- directly. Letters are only reachable through these two functions, and
   -- only by someone who already knows the unguessable 128-bit id.

   create or replace function public.haah_create_letter(
     p_id text, p_scene int, p_drawing text, p_to text, p_from text, p_message text)
   returns text language sql security definer set search_path = public as $$
     insert into haah_letters (id, scene, drawing, to_name, from_name, message)
     values (p_id, p_scene, p_drawing, nullif(p_to,''), nullif(p_from,''), nullif(p_message,''))
     returning id;
   $$;

   create or replace function public.haah_get_letter(p_id text)
   returns table (scene smallint, drawing text, to_name text, from_name text, message text, created_at timestamptz)
   language sql stable security definer set search_path = public as $$
     select scene, drawing, to_name, from_name, message, created_at from haah_letters where id = p_id;
   $$;

   revoke all on function public.haah_create_letter(text,int,text,text,text,text) from public;
   revoke all on function public.haah_get_letter(text) from public;
   grant execute on function public.haah_create_letter(text,int,text,text,text,text) to anon;
   grant execute on function public.haah_get_letter(text) to anon;

   2) Put the project URL and anon key into CONFIG at the top of this script
      (Project Settings → API). The anon key is meant to be public.
   3) Deploy this folder (index.html, css/, js/, og.jpg) to any static host over HTTPS
      (Netlify, Vercel, GitHub Pages, Cloudflare Pages). HTTPS is required for
      the microphone. Set og:image to the absolute URL of og.jpg.
   ===================================================================== */
