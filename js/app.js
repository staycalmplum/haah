/* =====================================================================
   HAAH — A little warmth for someone.
   WebGL2 glass shader (Canvas 2D fallback), procedural
   film-like winter scenes, breath (mic / hold) & finger-wipe simulation,
   procedural Web Audio ambience, letter codec + sharing, and shared
   windows many people leave warmth on (Supabase).
   ---------------------------------------------------------------------
   Server settings: js/config.js (window.HAAH_CONFIG). Setup: SETUP.md.
   ===================================================================== */
'use strict';
const CONFIG = Object.assign({ supabaseUrl: '', supabaseAnonKey: '', oauthProviders: [] }, window.HAAH_CONFIG || {});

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
uniform float uTime, uZoom, uFogGain, uDropGain, uWarm, uFogBase, uAspect, uShift;
const vec2 D[8] = vec2[8](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893));
vec3 bgAt(vec2 uv, float lod){ vec2 u = (uv-.5)/uZoom + .5 + uCam; return textureLod(uBg, clamp(u,.002,.998), lod).rgb; }
vec3 blurBg(vec2 uv, float a){ float lod = 1.2 + a*3.; vec2 r = vec2(1./uAspect,1.)*(.004 + a*.026); vec3 c = vec3(0.);
  for(int i=0;i<8;i++) c += bgAt(uv + D[i]*r, lod); return c*.125; }
float fogAt(vec2 uv){ return texture(uFog,uv).a*(1.-texture(uClr,uv).a); }
void main(){
  vec2 uv = vec2(vUv.x + uShift, vUv.y);
  if (uv.x < 0. || uv.x > 1.) { // the wall between two windows while the gaze moves sideways
    float gw = texture(uNoise, gl_FragCoord.xy/256. + vec2(fract(uTime*12.97), fract(uTime*7.13))).r - .5;
    vec3 wall = vec3(.030,.043,.058) + vec3(.91,.78,.63)*.03*smoothstep(1.2,0.,length(vec2((vUv.x-.5)*uAspect, vUv.y-1.05)));
    o = vec4(wall + gw*.03, 1.); return;
  }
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
  vec2 vc = (vUv-.5)*vec2(uAspect,1.)/max(uAspect,1.);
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
    this.u = {}; for (const n of ['uBg', 'uFog', 'uClr', 'uDrop', 'uNoise', 'uRes', 'uFogPx', 'uCam', 'uTime', 'uZoom', 'uFogGain', 'uDropGain', 'uWarm', 'uFogBase', 'uAspect', 'uShift']) this.u[n] = gl.getUniformLocation(pr, n);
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
    gl.uniform1f(u.uWarm, S.warm); gl.uniform1f(u.uFogBase, S.fogBase); gl.uniform1f(u.uAspect, this.canvas.width / this.canvas.height); gl.uniform1f(u.uShift, S.shift || 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
class CanvasRenderer { // fallback when WebGL2 is unavailable
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.tmp = mk(2, 2); this.tx = this.tmp.getContext('2d'); this.small = mk(2, 2); this.sx = this.small.getContext('2d'); this.kind = 'canvas'; }
  resize(w, h) { this.canvas.width = w; this.canvas.height = h; this.vig = mk(w, h); const v = this.vig.getContext('2d'), g = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .6); g.addColorStop(0, 'rgba(6,12,20,0)'); g.addColorStop(1, 'rgba(6,12,20,.5)'); v.fillStyle = g; v.fillRect(0, 0, w, h); }
  render(S) {
    const c = this.ctx, W = this.canvas.width, H = this.canvas.height, g = S.glass, bg = S.bg, z = S.zoom, sh = S.shift || 0;
    if (sh) { c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#0a121a'; c.fillRect(0, 0, W, H); c.setTransform(1, 0, 0, 1, -sh * W, 0); }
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
    c.setTransform(1, 0, 0, 1, 0, 0);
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
    while (st.length) { const [a, b] = st.pop(); let md = 0, mi = -1; const ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1], L = Math.hypot(bx - ax, by - ay); // closed loops (start = end) measure from the start point
      for (let i = a + 1; i < b; i++) { const d = L < 1e-6 ? Math.hypot(p[i * 2] - ax, p[i * 2 + 1] - ay) : Math.abs((bx - ax) * (ay - p[i * 2 + 1]) - (ax - p[i * 2]) * (by - ay)) / L; if (d > md) { md = d; mi = i; } }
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
  rpc(fn, body) { return Api.call(fn, body, false); },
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
function renderStill(sceneIdx, W, H, paintMask) {
  const sc = SCENES[sceneIdx], d = buildScene(sceneIdx, W, H), out = mk(W, H), c = out.getContext('2d');
  c.drawImage(d.canvas, 0, 0); if (sc.dyn) sc.dyn(c, W, H, 3.2, d.st, d.N);
  const R = mulberry32(5); for (let i = 0; i < 160; i++) { const z = R() * R(), r = (1 + z * 8) * H / 900; c.globalAlpha = .45 * (z > .6 ? .4 : 1); c.drawImage(SOFT, R() * W - r, R() * H - r, r * 2, r * 2); } c.globalAlpha = 1;
  const fog = blurCanvas(out, W, H, 14), fx = fog.getContext('2d');
  const diff = blurCanvas(out, W, H, 40);
  fx.globalCompositeOperation = 'lighter'; fx.globalAlpha = .55; fx.drawImage(diff, 0, 0); fx.globalAlpha = 1;
  fx.globalCompositeOperation = 'source-over'; fx.fillStyle = `rgba(150,166,182,${.38 + sc.fogBase * .2})`; fx.fillRect(0, 0, W, H);
  const mask = mk(W, H), mx = mask.getContext('2d');
  if (paintMask) paintMask(mx);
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
  const W = 1080, H = 1350, { canvas, c } = renderStill(L.scene, W, H, mx => { const T = fitLetter(L.strokes, W, H, { cy: .46, mh: .56, mw: .82 }); L.strokes.forEach((s, i) => paintStroke(mx, T, s, i)); });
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
   SERVER — Supabase REST (PostgREST RPC + GoTrue auth), no SDK needed.
   Owners sign in (anonymously at first, by e-mail link / code or an
   OAuth provider to use other devices). Visitors never sign in.
   ===================================================================== */
const Auth = {
  K: 'haah.session', s: null,
  load() { try { this.s = JSON.parse(localStorage.getItem(this.K) || 'null'); } catch (e) { this.s = null; } },
  save(s) { this.s = s; try { s ? localStorage.setItem(this.K, JSON.stringify(s)) : localStorage.removeItem(this.K); } catch (e) { } },
  url(p) { return CONFIG.supabaseUrl.replace(/\/$/, '') + '/auth/v1' + p; },
  async req(p, { method = 'POST', body, token } = {}) {
    const r = await fetch(this.url(p), { method, headers: Object.assign({ apikey: CONFIG.supabaseAnonKey, 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: body ? JSON.stringify(body) : undefined });
    const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { }
    if (!r.ok) { const e = new Error((j && (j.msg || j.message || j.error_description || j.error)) || 'auth ' + r.status); e.status = r.status; e.code = j && (j.error_code || j.code); throw e; }
    return j;
  },
  keep(j) {
    if (!j || !j.access_token) throw new Error('no session');
    const u = j.user ? { id: j.user.id, email: j.user.email || '', anon: !!j.user.is_anonymous } : null;
    return this.save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: u }), this.s;
  },
  async token() {
    if (!this.s || !this.s.access_token) return null;
    if (this.s.expires_at - 60 > Date.now() / 1000) return this.s.access_token;
    if (!this._ref) this._ref = this.req('/token?grant_type=refresh_token', { body: { refresh_token: this.s.refresh_token } })
      .then(j => { const u = this.s && this.s.user; this.keep(j); if (!this.s.user) this.s.user = u, this.save(this.s); return this.s.access_token; },
        e => { if (e.status >= 400 && e.status < 500) this.save(null); return null; })
      .finally(() => { this._ref = null; });
    return this._ref;
  },
  async ensure() { // a session that may own windows: the current one, or a fresh anonymous one
    if (await this.token()) return this.s;
    try { return this.keep(await this.req('/signup', { body: { data: {} } })); }
    catch (e) { const er = new Error('needlogin'); er.cause = e; throw er; }
  },
  redirect() { return Store.base(); },
  sendLink(email) { return this.req('/otp?redirect_to=' + encodeURIComponent(this.redirect()), { body: { email, create_user: true } }); },
  async verify(email, code) { return this.keep(await this.req('/verify', { body: { type: 'email', email, token: code } })); },
  oauth(p) { location.href = this.url('/authorize?provider=' + encodeURIComponent(p) + '&redirect_to=' + encodeURIComponent(this.redirect())); },
  fromHash(h) { // implicit-flow redirect: #access_token=…&refresh_token=…
    const q = new URLSearchParams(h.replace(/^#/, '')); if (!q.get('access_token')) return false;
    this.keep({ access_token: q.get('access_token'), refresh_token: q.get('refresh_token'), expires_at: +q.get('expires_at') || 0, expires_in: +q.get('expires_in') || 3600 });
    return true;
  },
  async user() {
    const t = await this.token(); if (!t) return null;
    try { const u = await this.req('/user', { method: 'GET', token: t }); this.s.user = { id: u.id, email: u.email || '', anon: !!u.is_anonymous }; this.save(this.s); } catch (e) { }
    return this.s && this.s.user;
  },
  async logout() { const t = this.s && this.s.access_token; this.save(null); if (t) { try { await this.req('/logout', { token: t }); } catch (e) { } } },
  get signedIn() { return !!(this.s && this.s.user && this.s.user.id && !this.s.user.anon); },
  get email() { return (this.s && this.s.user && this.s.user.email) || ''; }
};
const Api = {
  async call(fn, body, withAuth = true) {
    const t = withAuth ? await Auth.token() : null;
    const send = tok => fetch(CONFIG.supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: CONFIG.supabaseAnonKey, Authorization: 'Bearer ' + (tok || CONFIG.supabaseAnonKey), 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
    let r;
    try { r = await send(t); if (r.status === 401 && t) r = await send(null); }
    catch (e) { const er = new Error('network'); er.code = 'network'; throw er; }
    const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { }
    if (!r.ok) { const m = (j && j.message) || ''; const code = (m.match(/^haah:(\w+)/) || [])[1] || (r.status === 401 || r.status === 403 ? 'auth' : 'server'); const e = new Error(code); e.code = code; e.detail = m; throw e; }
    return j;
  }
};
// windows created on this device, with the owner keys that prove it
const Mine = {
  K: 'haah.windows',
  all() { try { return JSON.parse(localStorage.getItem(this.K) || '[]'); } catch (e) { return []; } },
  get(id) { return this.all().find(x => x.id === id) || null; },
  add(o) { try { const a = this.all().filter(x => x.id !== o.id); a.unshift(o); localStorage.setItem(this.K, JSON.stringify(a.slice(0, 60))); } catch (e) { } },
  remove(id) { try { localStorage.setItem(this.K, JSON.stringify(this.all().filter(x => x.id !== id))); } catch (e) { } },
  async claim() {
    const a = this.all().filter(x => x.key); if (!a.length || !(await Auth.token())) return 0;
    try { return await Api.call('haah_claim', { p_items: a.slice(0, 50).map(x => ({ id: x.id, key: x.key })) }); } catch (e) { return 0; }
  }
};
const VISITOR = (() => { try { let v = localStorage.getItem('haah.visitor'); if (!v) { v = randomId(12); localStorage.setItem('haah.visitor', v); } return v; } catch (e) { return randomId(12); } })();
const ERR = {
  notfound: '창문을 찾을 수 없어요.', closed: '지금은 이 창문이 새 온기를 받지 않아요.',
  rate: '짧은 시간에 온기가 너무 많이 도착했어요. 잠시 후 다시 남겨주세요.', busy: '지금 이 창문에 온기가 몰리고 있어요. 잠시 후 다시 시도해 주세요.',
  full: '이 창문은 온기로 가득 찼어요.', date: '공개 날짜를 다시 확인해 주세요.', limit: '창문은 한 사람당 30개까지 만들 수 있어요.',
  auth: '이 창문을 관리할 권한이 없어요.', forbidden: '이 창문을 관리할 권한이 없어요.', bad: '온기를 읽을 수 없어요. 다시 남겨주세요.',
  network: '인터넷 연결을 확인해 주세요.', server: '서버와 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'
};
const errText = e => ERR[e && e.code] || ERR.server;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
function nextDate(m, d) { const now = new Date(); let t = new Date(now.getFullYear(), m - 1, d, 0, 0, 0); if (t - now < 10 * 60e3) t = new Date(now.getFullYear() + 1, m - 1, d, 0, 0, 0); return t; }
function fmtWhen(d, withTime) {
  if (!d) return ''; const now = new Date(), y = d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '년 ' : '';
  const hm = d.getHours() || d.getMinutes() ? ` ${d.getHours() < 12 ? '오전' : '오후'} ${(d.getHours() % 12) || 12}시${d.getMinutes() ? ' ' + d.getMinutes() + '분' : ''}` : (withTime ? ' 0시' : '');
  return `${y}${d.getMonth() + 1}월 ${d.getDate()}일${hm}`;
}
function fmtLeft(ms) { const s = Math.max(0, Math.floor(ms / 1000)), d = Math.floor(s / 86400); return (d ? d + '일 ' : '') + `${pad2(Math.floor(s % 86400 / 3600))}:${pad2(Math.floor(s % 3600 / 60))}:${pad2(s % 60)}`; }
function fmtStamp(iso) { const d = new Date(iso); return `${d.getMonth() + 1}월 ${d.getDate()}일 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; }
function parseWindow(o) {
  const w = { id: o.id, title: cleanText(o.title, 24), nick: cleanText(o.nickname, 16), frame: clamp(o.frame | 0, 0, 4), scene: clamp(o.scene | 0, 0, SCENES.length - 1), guide: cleanText(o.guide, 80),
    mode: o.mode === 'secret' ? 'secret' : 'open', revealAt: o.reveal_at ? new Date(o.reveal_at) : null, accepting: !!o.accepting, count: o.count | 0, isOwner: !!o.is_owner,
    revealed: !!o.revealed, newCount: o.new_count | 0, offset: o.now ? Date.parse(o.now) - Date.now() : 0, items: null, pages: 1 };
  if (Array.isArray(o.warmths)) {
    w.items = [];
    for (const m of o.warmths) { try { const strokes = Codec.decode(b64u.dec(m.drawing)), bb = strokeBounds(strokes); if (bb) w.items.push({ id: m.id, strokes, bb, bw: +m.bw, bh: +m.bh, page: m.page | 0, x: +m.x, y: +m.y, scale: +m.scale, nick: cleanText(m.nickname, 12), created: m.created_at }); } catch (e) { } }
    if (w.items.length) w.pages = Math.max(...w.items.map(m => m.page)) + 1;
  }
  return w;
}
const winLabel = w => [w.nick ? w.nick + '의 창문' : '', w.title].filter(Boolean).join(' · ') || '이름 없는 창문';

/* ---------------- window panes: where warmths sit on the glass ---------------- */
// square pane (css px) inside the frame opening, leaving room for the hint and the dock
function paneRect(g, topUI, botUI) { if (g.arch) topUI = Math.max(topUI, g.op.y + g.arch + 12); if (g.k === 1) topUI = Math.max(topUI, g.op.y + g.op.h * .12 + g.t + 10); const op = g.op, avail = g.H - topUI - botUI, side = Math.max(120, Math.min(op.w * .9, avail, op.h * .92)); return { x: op.x + op.w / 2 - side / 2, y: topUI + (avail - side) / 2, side }; }
function itemT(m, R) {
  const k = m.scale * R.side, cx = (m.bb.x0 + m.bb.x1) / 2, cy = (m.bb.y0 + m.bb.y1) / 2, w = m.bw * m.scale * R.side, h = m.bh * m.scale * R.side;
  return { k, ox: R.x + m.x * R.side - cx * k, oy: R.y + m.y * R.side - cy * k, rect: [R.x + m.x * R.side - w / 2, R.y + m.y * R.side - h / 2, w, h] };
}
// each drawing is clipped to the space it was given, so none can spill over another
function paintItems(ctx, items, R, s) {
  items.forEach((m, i) => {
    const T = itemT(m, R), pd = 4; ctx.save(); ctx.beginPath(); ctx.rect((T.rect[0] - pd) * s, (T.rect[1] - pd) * s, (T.rect[2] + pd * 2) * s, (T.rect[3] + pd * 2) * s); ctx.clip();
    m.strokes.forEach((st, j) => paintStroke(ctx, { k: T.k * s, ox: T.ox * s, oy: T.oy * s }, st, i * 37 + j)); ctx.restore();
  });
}

/* =====================================================================
   FRAMES — five window frames, painted in front of the glass
   ===================================================================== */
const FRAMES = [
  { id: 'cabin', name: '나무로 된 오두막 창문', short: '오두막', icon: '<path d="M4 4h16v15H4zM7 7h10v9H7zM3 19.5h18"/>' },
  { id: 'apartment', name: '도시 아파트의 넓은 창문', short: '아파트', icon: '<path d="M2.5 6h19v12h-19zM2.5 9h19M20 12.5v2.5"/>' },
  { id: 'train', name: '오래된 기차 창문', short: '기차', icon: '<path d="M4 4h16v16H4zM9 7h6a3 3 0 0 1 3 3v3a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3v-3a3 3 0 0 1 3-3z"/>' },
  { id: 'arch', name: '아치형 카페 창문', short: '아치 카페', icon: '<path d="M6 20V10a6 6 0 0 1 12 0v10zM6 10.5h12M12 4v6.5M8 6.2l4 4.3 4-4.3"/>' },
  { id: 'simple', name: '심플한 사각형 창문', short: '심플', icon: '<path d="M5 5h14v14H5z"/>' }
];
const FRAME_MAT = [[[60, 51, 46], [33, 28, 25]], [[78, 88, 100], [44, 52, 62]], [[42, 56, 58], [21, 31, 33]], [[38, 50, 62], [19, 27, 36]], [[26, 38, 52], [13, 21, 31]]];
function frameGeom(k, W, H) {
  const M = Math.min(W, H); let t, top, bot, r = 0, arch = 0;
  if (k === 0) { t = clamp(M * .055, 18, 62); top = t; bot = t * 1.75; }
  else if (k === 1) { t = clamp(M * .022, 8, 22); top = t; bot = t * 1.4; }
  else if (k === 2) { t = clamp(M * .07, 22, 72); top = t * 1.1; bot = t * 1.5; r = M * .085; }
  else if (k === 3) { t = clamp(M * .04, 14, 42); top = t; bot = t * 1.35; }
  else { t = clamp(M * .016, 6, 16); top = t; bot = t; }
  const op = { x: t, y: top, w: W - t * 2, h: H - top - bot };
  if (k === 3) arch = Math.min(op.w / 2, op.h * .3);
  return { k, t, top, bot, r, arch, op, W, H, M };
}
function rrPath(c, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath(); }
function openingPath(c, g) {
  const { x, y, w, h } = g.op;
  if (g.arch) { const a = g.arch; c.moveTo(x, y + h); c.lineTo(x, y + a); c.ellipse(x + w / 2, y + a, w / 2, a, 0, Math.PI, 2 * Math.PI); c.lineTo(x + w, y + h); c.closePath(); }
  else if (g.r) rrPath(c, x, y, w, h, g.r);
  else c.rect(x, y, w, h);
}
function drawFrame(c, g) {
  const { W, H, M, op, k, t } = g, R = mulberry32(400 + k), [m0, m1] = FRAME_MAT[k];
  c.save();
  c.beginPath(); c.rect(0, 0, W, H); openingPath(c, g); c.clip('evenodd');
  const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, rgba(m1)); gr.addColorStop(.5, rgba(m0)); gr.addColorStop(1, rgba(m1)); c.fillStyle = gr; c.fillRect(0, 0, W, H);
  const gx = c.createLinearGradient(0, 0, W, 0); gx.addColorStop(0, 'rgba(0,0,0,.3)'); gx.addColorStop(.1, 'rgba(0,0,0,0)'); gx.addColorStop(.9, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,.34)'); c.fillStyle = gx; c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter'; glow(c, W * .06, H * 1.04, M * .95, WARM, .06); c.globalCompositeOperation = 'source-over';
  if (k === 0) { // wood grain + mitred corners
    c.lineWidth = 1;
    for (let i = 0; i < 240; i++) {
      const a = .03 + R() * .06, side = R(); c.strokeStyle = R() < .55 ? `rgba(0,0,0,${a * 1.7})` : `rgba(233,198,160,${a * .45})`; c.beginPath();
      if (side < .5) { const x = side < .25 ? R() * t : W - R() * t; c.moveTo(x, 0); c.bezierCurveTo(x + (R() - .5) * 6, H * .3, x + (R() - .5) * 6, H * .7, x + (R() - .5) * 4, H); }
      else { const y = side < .75 ? R() * g.top : H - R() * g.bot; c.moveTo(0, y); c.bezierCurveTo(W * .3, y + (R() - .5) * 5, W * .7, y + (R() - .5) * 5, W, y + (R() - .5) * 3); }
      c.stroke();
    }
    c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1.5; c.beginPath();
    c.moveTo(0, 0); c.lineTo(op.x, op.y); c.moveTo(W, 0); c.lineTo(op.x + op.w, op.y); c.moveTo(0, H); c.lineTo(op.x, op.y + op.h); c.moveTo(W, H); c.lineTo(op.x + op.w, op.y + op.h); c.stroke();
  }
  if (k === 1) { // brushed aluminium + latch
    for (let i = 0; i < 110; i++) { c.fillStyle = `rgba(232,239,243,${.012 + R() * .03})`; c.fillRect(0, R() * H, W, 1); }
    const lx = op.x + op.w + t * .22, ly = op.y + op.h * .52; c.fillStyle = 'rgba(16,21,27,.92)'; c.fillRect(lx, ly - t * 1.7, t * .56, t * 3.4); c.fillStyle = 'rgba(232,239,243,.14)'; c.fillRect(lx, ly - t * 1.7, 1, t * 3.4);
  }
  if (k === 2) { // painted steel panel, rivets, window latches
    const ri = Math.max(1.3, t * .045), m = t * .42;
    const dots = (x0, y0, x1, y1) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / (t * 1.15))); for (let i = 0; i <= n; i++) { const x = lerp(x0, x1, i / n), y = lerp(y0, y1, i / n); c.fillStyle = 'rgba(0,0,0,.42)'; c.beginPath(); c.arc(x + .7, y + .9, ri, 0, 7); c.fill(); c.fillStyle = 'rgba(200,214,222,.17)'; c.beginPath(); c.arc(x, y, ri, 0, 7); c.fill(); } };
    dots(m, m, W - m, m); dots(m, H - m, W - m, H - m); dots(m, m, m, H - m); dots(W - m, m, W - m, H - m);
    for (const fx of [.28, .72]) { const x = op.x + op.w * fx, y = op.y + op.h + g.bot * .42; c.fillStyle = 'rgba(8,12,14,.88)'; c.beginPath(); rrPath(c, x - t * .55, y - t * .15, t * 1.1, t * .3, t * .15); c.fill(); c.fillStyle = 'rgba(220,230,236,.16)'; c.fillRect(x - t * .4, y - t * .15, t * .8, 1); }
  }
  c.restore();
  c.save(); c.beginPath(); openingPath(c, g); c.lineWidth = Math.max(2, t * .14); c.strokeStyle = 'rgba(3,6,10,.72)'; c.stroke(); c.restore();
  c.save(); c.translate(0, Math.max(1, t * .07)); c.beginPath(); openingPath(c, g); c.lineWidth = 1; c.strokeStyle = 'rgba(232,239,243,.07)'; c.stroke(); c.restore();
  const bar = (x, y, w, h) => { const b = c.createLinearGradient(x, y, x, y + h); b.addColorStop(0, rgba(m0)); b.addColorStop(1, rgba(m1)); c.fillStyle = b; c.fillRect(x, y, w, h); c.fillStyle = 'rgba(3,6,10,.45)'; c.fillRect(x, y + h, w, Math.max(1, h * .14)); c.fillStyle = 'rgba(232,239,243,.06)'; c.fillRect(x, y, w, 1); };
  if (k === 1) bar(op.x, op.y + op.h * .12, op.w, t * .8);
  if (k === 3) {
    const a = g.arch, cx = op.x + op.w / 2, by = op.y + a, bw = Math.max(3, t * .3);
    c.save(); c.beginPath(); openingPath(c, g); c.clip(); c.strokeStyle = rgba(m0); c.lineWidth = bw;
    for (const an of [.2, .4, .6, .8]) { c.beginPath(); c.moveTo(cx, by); c.lineTo(cx - Math.cos(an * Math.PI) * op.w, by - Math.sin(an * Math.PI) * a * 2.2); c.stroke(); }
    c.restore(); bar(op.x, by - bw / 2, op.w, bw);
  }
  // depth: the frame's shadow on the glass
  c.save(); c.beginPath(); openingPath(c, g); c.clip(); c.shadowColor = 'rgba(2,5,9,.75)'; c.shadowBlur = Math.max(10, t * .9); c.lineWidth = Math.max(6, t * .5); c.strokeStyle = 'rgba(2,5,9,.5)'; c.beginPath(); openingPath(c, g); c.stroke(); c.restore();
}

/* ---------------- images for windows ---------------- */
const IMG_FONT = '"Pretendard Variable",Pretendard,-apple-system,"Apple SD Gothic Neo","Noto Sans KR",sans-serif';
function spaced(c, text, x, y, sp) { if ('letterSpacing' in c) { c.letterSpacing = sp + 'px'; c.fillText(text, x + sp / 2, y); c.letterSpacing = '0px'; } else c.fillText(text, x, y); }
// 1080×1920 Instagram story: the window and its winter, with room left for the link sticker
function renderStory(w) {
  const W = 1080, H = 1920, g = frameGeom(w.frame, W, H), { canvas, c } = renderStill(w.scene, W, H, null);
  drawFrame(c, g);
  c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.shadowColor = 'rgba(8,16,26,.55)'; c.shadowBlur = 26;
  c.fillStyle = 'rgba(232,239,243,.86)'; c.font = `200 34px ${IMG_FONT}`; spaced(c, 'HAAH', W / 2, g.top + 150, 20);
  c.fillStyle = 'rgba(232,239,243,.96)'; c.font = `300 66px ${IMG_FONT}`; c.fillText('내 창문에', W / 2, 560); c.fillText('너의 입김을 남겨줘.', W / 2, 654);
  c.fillStyle = 'rgba(186,201,212,.92)'; c.font = `300 31px ${IMG_FONT}`; c.fillText('글씨도, 그림도, 아무 말도 좋아.', W / 2, 760);
  c.fillStyle = 'rgba(186,201,212,.72)'; c.font = `300 25px ${IMG_FONT}`; spaced(c, winLabel(w), W / 2, 846, 3);
  // ~1000–1500px stays empty on purpose: space for Instagram's link sticker
  if (w.mode === 'secret' && w.revealAt) {
    c.fillStyle = 'rgba(232,239,243,.88)'; c.font = `300 30px ${IMG_FONT}`; c.fillText(`${fmtWhen(w.revealAt)}, 이 창문이 열려요`, W / 2, 1626);
    c.fillStyle = 'rgba(186,201,212,.78)'; c.font = `300 25px ${IMG_FONT}`; c.fillText(`지금까지 ${w.count | 0}개의 온기가 모였어요`, W / 2, 1680);
  }
  c.fillStyle = 'rgba(186,201,212,.5)'; c.font = `300 21px ${IMG_FONT}`; c.fillText('A little warmth for someone.', W / 2, H - g.bot - 64);
  c.shadowBlur = 0; return canvas;
}
// 1080×1350 keepsake of one pane of a window, with every warmth wiped into the fog
function renderWindowImage(w, page) {
  const W = 1080, H = 1350, g = frameGeom(w.frame, W, H), R = paneRect(g, g.top + 150, g.bot + 120), items = (w.items || []).filter(m => m.page === page);
  const { canvas, c } = renderStill(w.scene, W, H, mx => paintItems(mx, items, R, 1));
  drawFrame(c, g);
  c.textAlign = 'center'; c.shadowColor = 'rgba(8,16,26,.55)'; c.shadowBlur = 20;
  c.fillStyle = 'rgba(232,239,243,.84)'; c.font = `200 28px ${IMG_FONT}`; spaced(c, 'HAAH', W / 2, g.top + 74, 16);
  c.fillStyle = 'rgba(186,201,212,.8)'; c.font = `300 22px ${IMG_FONT}`; spaced(c, winLabel(w), W / 2, g.top + 116, 2);
  c.fillStyle = 'rgba(186,201,212,.6)'; c.font = `300 19px ${IMG_FONT}`; c.fillText(`${items.length}개의 온기${w.pages > 1 ? ` · ${page + 1} / ${w.pages}번째 창` : ''}`, W / 2, H - g.bot - 44);
  c.shadowBlur = 0; return canvas;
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
  state: 'boot', scene: 0, strokes: [], widthIdx: 1, letter: null, link: null, mode: 'letter', win: null, page: 0, wframe: -1, shift: 0, warmB: 0,
  zoom: 1, zoomFrom: 1, zoomTo: 1, zoomT: 1, cam: [0, 0],
  holdI: 0, holding: false, timers: { evap: 0, fade: 0, sample: 0, cond: 0 },
  init() {
    this.canvas = $('#glass'); Auth.load();
    addEventListener('storage', e => { if (e.key === Auth.K) Auth.load(); });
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
    this.redrawTrace(); this.drawFrameLayer(); if (this.capItem) this.showCap(this.capItem);
  },
  async route() {
    const h = location.hash; let m;
    if (/[#&](access_token|error_description)=/.test(h)) return this.authReturn(h);
    if ((m = h.match(/^#\/w\/([A-Za-z0-9_-]{22})$/))) return this.openWindow(m[1]);
    if (h === '#/make') return this.toMake();
    if (h === '#/me') return this.toMine();
    if (h.startsWith('#/l/') || h.startsWith('#d=')) {
      this.leaveScene(); this.winMode(false);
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
  msg(html, btn, label, action) { $('#msgText').innerHTML = html; const b = $('#msgBtn'); b.style.display = btn ? '' : 'none'; b.textContent = label || '새로운 편지 쓰기'; this.msgAction = action || null; this.show('s-msg'); },
  zoomTo_(z, dur = 1.8) { this.zoomFrom = this.zoom; this.zoomTo = z; this.zoomT = 0; this.zoomDur = reduceMotion ? .01 : dur; },
  toLanding() {
    this.leaveScene(); this.winMode(false); this.mode = 'letter';
    $('#mineBtn').hidden = !(Store.server && (Mine.all().length || Auth.signedIn));
    this.setState('landing'); this.show('s-landing'); this.docks(null); $('#frame').classList.remove('away');
    this.glass.reset(); this.drops.clear(); this.strokes = []; this.letter = null; this.zoom = 1; this.zoomTo_(1, .01);
    this.back.setScene(0, true); this.scene = 0; this.sound.setScene(SCENES[0].sound);
    this.puffT = 1.2; const lg = $('#logo'); lg.classList.remove('breathe'); void lg.offsetWidth; lg.classList.add('breathe');
  },
  toSelect() {
    this.leaveScene(); this.winMode(false); this.mode = 'letter';
    this.setState('select'); this.show('s-select'); this.docks(null); $('#frame').classList.add('away');
    this.zoomTo_(1.07, 2); this.buildFilm(); this.pickScene(this.scene, false);
  },
  pickScene(i, fade = true) {
    this.scene = i; this.back.setScene(i, fade); this.sound.setScene(SCENES[i].sound);
    $$('.fr').forEach((f, k) => f.classList.toggle('on', k === i));
    const s = SCENES[i]; $('#caption').innerHTML = `<b>${String(i + 1).padStart(2, '0')}</b>${s.name}<i>${s.en}</i>`;
  },
  buildFilm(film = $('#film'), onPick = i => this.pickScene(i)) {
    if (film.children.length) return;
    SCENES.forEach((s, i) => {
      const b = document.createElement('button'); b.className = 'fr p'; b.setAttribute('aria-label', s.name);
      const d = buildScene(i, 192, 128); const c = d.canvas; if (s.dyn) s.dyn(c.getContext('2d'), 192, 128, 2, d.st, d.N);
      b.appendChild(c); const sp = document.createElement('span'); sp.textContent = String(i + 1).padStart(2, '0'); b.appendChild(sp);
      b.addEventListener('click', () => onPick(i)); film.appendChild(b);
    });
  },
  toBreathe() {
    this.setState('breathe'); this.show('s-glass'); this.docks('dockBreath');
    this.zoomTo_(1.11, 1.6); this.glass.reset(); this.drops.clear(); this.strokes = []; this.redrawTrace();
    this.hint('유리창에 입김을 불어보세요.', '버튼을 길게 누르거나, 마이크에 대고 \'하—\' 하고 불어보세요.');
  },
  toWrite() {
    this.setState('write'); this.docks('dockWrite'); $('#guide').textContent = ''; $('#cd').textContent = '';
    if (this.mode === 'visit') this.hint('글씨도, 그림도, 아무 말도 좋아요.', '손가락이나 마우스로 김을 닦아내듯 남겨보세요.');
    else this.hint('지금 떠오르는 마음을 남겨보세요.', '손가락이나 마우스로 김을 닦아내듯 써 보세요.');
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
    this.setState('share'); this.show('s-share'); this.docks(null); this.shareKind = 'letter'; this.shareButtons();
    $('#shTitle').textContent = '당신의 마음이 준비되었어요.'; $('#shSub').innerHTML = '상대방이 입김을 불면<br>당신이 남긴 마음이 나타날 거예요.';
    this.link = res.url; $('#linkText').textContent = res.url || '';
    const notes = [];
    if (res.mode === 'embedded') notes.push(res.fellBack ? '서버 저장에 실패해, 편지 내용을 링크 안에 담았어요. 이 링크만으로도 다른 기기에서 열려요.' : '편지 내용이 링크 안에 담겨 있어 서버 없이도 다른 기기에서 열려요. 링크가 길어 일부 메신저에서는 잘릴 수 있어요.');
    if (location.protocol === 'file:') notes.push('지금은 내 컴퓨터의 파일로 열려 있어요. 웹에 배포해야 다른 사람이 이 링크를 열 수 있어요.');
    const n = $('#shareNote'); n.textContent = notes.join(' '); n.classList.toggle('warn', location.protocol === 'file:' || !!res.fellBack);
    $('#nativeShareBtn').style.display = navigator.share ? '' : 'none';
    this.zoomTo_(1.04, 2);
  },
  startReceive(L) {
    this.leaveScene(); this.winMode(false); this.mode = 'letter';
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
    } else if (this.state === 'own' && this.win && this.win.items) {
      paintItems(g.traceX, this.paneItems(), this.pane(), g.s);
      g.traceX.globalCompositeOperation = 'destination-in'; g.traceX.fillStyle = 'rgba(0,0,0,.9)'; g.traceX.fillRect(0, 0, g.trace.width, g.trace.height); g.traceX.globalCompositeOperation = 'source-over';
    } else if (this.place) { // resized mid-flight: land the warmth right away
      const P = this.place; this.place = null; this.afterPlace(P);
    } else if ((this.state === 'vsaving' || this.state === 'vleft') && this.lastPlace) {
      const P = this.lastPlace; paintItems(g.traceX, [P.mine].concat(P.others), this.pane(), g.s);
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
    document.addEventListener('touchmove', e => { if (!e.target.closest('.strip,textarea,input,.sheet-in,#mineList')) e.preventDefault(); }, { passive: false });
    // owner: tap a warmth on the glass to see who left it (and remove / report it)
    cv.addEventListener('click', e => {
      if (this.state !== 'own' || !this.win || !this.win.items || this.pan) return;
      const R = this.pane(), hit = this.paneItems().slice().reverse().find(m => { const r = itemT(m, R).rect; return e.clientX >= r[0] - 6 && e.clientX <= r[0] + r[2] + 6 && e.clientY >= r[1] - 6 && e.clientY <= r[1] + r[3] + 6; });
      hit && hit !== this.capItem ? this.showCap(hit) : this.hideCap();
    });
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
    $('#doneBtn').addEventListener('click', () => this.mode === 'visit' ? this.toLeave() : this.toWrap());
    $('#backBtn').addEventListener('click', () => { this.setState('write'); this.show('s-glass'); this.docks('dockWrite'); });
    $('#wrapForm').addEventListener('submit', e => { e.preventDefault(); document.activeElement && document.activeElement.blur(); this.hideLetter(); });
    for (const [i, c, n] of [['#fTo', '#cTo', 20], ['#fFrom', '#cFrom', 20], ['#fMsg', '#cMsg', 120]]) $(i).addEventListener('input', () => $(c).textContent = `${$(i).value.length}/${n}`);
    $('#copyBtn').addEventListener('click', async () => { try { await navigator.clipboard.writeText(this.link); this.toast('링크를 복사했어요'); } catch (e) { const t = document.createElement('textarea'); t.value = this.link; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); this.toast(ok ? '링크를 복사했어요' : '복사하지 못했어요. 링크를 길게 눌러 복사해 주세요'); } });
    $('#nativeShareBtn').addEventListener('click', async () => { try { await navigator.share({ title: 'HAAH', text: this.shareKind === 'window' ? '내 창문에 너의 입김을 남겨줘. 글씨도, 그림도, 아무 말도 좋아.' : '누군가 당신에게 온기를 남겼어요. 유리창에 입김을 불어보세요.', url: this.link }); } catch (e) { } });
    $('#qrBtn').addEventListener('click', () => this.showQR());
    $('#qrClose').addEventListener('click', () => $('#qr').classList.remove('on'));
    $('#storyBtn').addEventListener('click', () => this.saveStory());
    $('#toWinBtn').addEventListener('click', () => this.win && this.go('#/w/' + this.win.id));
    $('#shareLogin').addEventListener('click', () => this.openLogin({ why: 'device' }));
    $('#saveImgBtn').addEventListener('click', async () => { this.toast('이미지를 만들고 있어요'); await new Promise(r => setTimeout(r, 30)); await saveCanvas(renderKeepsake(this.letter), 'haah-letter.png'); });
    $('#keepBtn').addEventListener('click', async () => { this.toast('편지를 이미지로 간직할게요'); await new Promise(r => setTimeout(r, 30)); await saveCanvas(renderKeepsake(this.letter), 'haah-letter.png'); });
    const fresh = () => { this.ownHash = true; history.replaceState(null, '', Store.base()); this.mode = 'letter'; $('#fTo').value = $('#fFrom').value = $('#fMsg').value = ''; ['#cTo', '#cFrom'].forEach(s => $(s).textContent = '0/20'); $('#cMsg').textContent = '0/120'; this.glass.reset(); this.drops.clear(); this.strokes = []; this.letter = null; this.toSelect(); };
    $('#newBtn').addEventListener('click', fresh); $('#replyBtn').addEventListener('click', fresh); $('#msgBtn').addEventListener('click', () => this.msgAction ? this.msgAction() : fresh());
    this.bindWindowUI();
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
  canBreathe() { return ['breathe', 'write', 'receive', 'own'].includes(this.state) && !this.sheetOpen; },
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
    this.stepWindow(dt); this.cam[0] -= this.shift * .62 / this.zoom;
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
      const recv = st === 'receive' || st === 'own', P = st === 'own' ? this.pane() : null;
      g.breathe(I, dt, this.W / 2, P ? P.y + P.side * .5 : recv ? this.H * .45 : this.H * .5, P ? 1.25 : recv ? 1.1 : 1, st === 'write');
      if (recv && this.revealed) this.afterReveal = 0;
      if (!recv) $('#hint').classList.toggle('dim', st === 'write');
    }
    if (st === 'breathe' && I < .01) { this.timers.evap += dt; if (this.timers.evap > .5) { this.timers.evap = 0; g.evaporate(.03); } }
    if (st === 'write') { this.timers.fade += dt; if (this.timers.fade > 1.2) { this.timers.fade = 0; g.refog(.012); } }
    if ((st === 'receive' || st === 'own') && this.revealed && I < .01) { this.afterReveal += dt; if (this.afterReveal > 8) { this.timers.evap += dt; if (this.timers.evap > .6) { this.timers.evap = 0; g.evaporate(.03); } } }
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
      if ((st === 'receive' || st === 'own') && this.revealed && g.avg(0, 0, 1, 1) < .05) { $('#hint').classList.remove('dim'); if (st === 'own') this.revealed = false; }
      if (st === 'own') {
        const P = this.pane(), d = g.avg(P.x / this.W, P.y / this.H, (P.x + P.side) / this.W, (P.y + P.side) / this.H);
        if (d > .15) $('#hint').classList.add('dim');
        if (d > .45) this.revealed = true;
      }
      // condensation droplets in thick fog + evaporation of droplets where fog vanished
      if (['write', 'receive', 'own', 'vleft'].includes(st)) {
        for (let k = 0; k < 2; k++) { const x = Math.random() * this.W, y = Math.random() * this.H; if (g.densityAt(x, y) > .7 && this.drops.beads.filter(b => b.kind === 'cond').length < 140) this.drops.addBead(x * g.s, y * g.s, g.s * this.M * (.0028 + Math.random() * .0055), -1, 'cond'); }
        for (const b of this.drops.beads) if (b.kind === 'cond' && !b.dying && g.densityAt(b.x / g.s, b.y / g.s) < .25) b.dying = true;
      }
    }
    this.drops.update(dt, t);
    const up = { fog: g.dirty.fog, clr: g.composeClr(), drop: this.drops.renderNormals() }; g.dirty.fog = false;
    this.back.update(t, dt);
    const sc = SCENES[this.back.idx];
    this.r.render({ bg: this.back.canvas, glass: g, drops: this.drops, up, t, zoom: this.zoom, cam: this.cam, warm: sc.warm + this.warmB, fogBase: sc.fogBase, shift: this.shift });
  }
};

/* =====================================================================
   APP — shared windows
   ===================================================================== */
const SVG = d => `<svg class="i" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const MI = {
  share: 'M10.2 13.8a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M13.8 10.2a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  story: 'M8 3.5h8a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V5A1.5 1.5 0 0 1 8 3.5zM10.5 17h3',
  image: 'M12 4.5v10M8 10.8l4 3.9 4-3.9M5.5 19h13', edit: 'M5 19h4l9.5-9.5a2.1 2.1 0 0 0-3-3L6 16v3zM13.5 8.5l2 2',
  list: 'M8 7h11M8 12h11M8 17h11M4.5 7h.01M4.5 12h.01M4.5 17h.01', pause: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM9 9l6 6',
  key: 'M14.5 4.5a5 5 0 1 1-4.3 7.5L4.5 17.7V20h2.3v-1.6h1.6v-1.6l1.8-1.8a5 5 0 0 1 4.3-10.5zM16.5 8.3h.01',
  windows: 'M5 4.5h14v15H5zM5 12h14M12 4.5v15', trash: 'M5.5 7h13M9.5 7V5h5v2M7 7l.8 12h8.4L17 7'
};
Object.assign(App, {
  /* ---------- plumbing ---------- */
  go(h) { if (location.hash === h) this.route(); else location.hash = h; },
  leaveScene() {
    this.stopWinTimers(); this.hideCap(); this.closeSheet(); this.place = this.spread = this.pan = this.lastPlace = null;
    this.shift = 0; $('#wframe').style.transform = ''; document.body.classList.remove('pages'); $('#recvLetter').classList.remove('on');
    this.glass.fogGain = 1; this.glass.dropGain = 1;
  },
  winMode(on) {
    document.body.classList.toggle('win', on);
    if (!on) { document.body.classList.remove('pages'); this.stopWinTimers(); $('#winHead').classList.remove('has'); $('#guide').textContent = ''; $('#cd').textContent = ''; this.hideCap(); }
  },
  stopWinTimers() { clearInterval(this.cdIV); clearInterval(this.pollIV); this.cdIV = this.pollIV = null; },
  setFrame(k) { this.wframe = k; this.drawFrameLayer(); },
  drawFrameLayer() {
    const cv = $('#wframe'); if (!cv) return; const d = Math.min(DPR, 2), W = this.W, H = this.H;
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const c = cv.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
    if (this.wframe < 0) return; c.setTransform(d, 0, 0, d, 0, 0); drawFrame(c, frameGeom(this.wframe, W, H)); c.setTransform(1, 0, 0, 1, 0, 0);
  },
  pane() { const sm = this.H < 640; return paneRect(frameGeom(this.wframe < 0 ? 4 : this.wframe, this.W, this.H), sm ? 92 : 118, sm ? 128 : 150); },
  paneItems() { return ((this.win && this.win.items) || []).filter(m => m.page === this.page); },
  needServer() {
    if (Store.server) return true;
    this.leaveScene(); this.winMode(false); this.setState('msg'); this.docks(null);
    this.msg('창문 기능은 데이터베이스 연결이 필요해요.<br>아직 이 사이트에는 서버가 연결되어 있지 않아요.', true, '입김 편지 보내기', () => { this.ownHash = true; history.replaceState(null, '', Store.base()); this.toSelect(); });
    return false;
  },
  shareButtons() {
    const win = this.shareKind === 'window';
    $('#storyBtn').style.display = win ? '' : 'none'; $('#toWinBtn').style.display = win ? '' : 'none';
    $('#saveImgBtn').style.display = win ? 'none' : ''; $('#newBtn').style.display = win ? 'none' : '';
    $('#shareLogin').hidden = !win || Auth.signedIn;
  },
  async authReturn(h) {
    const q = new URLSearchParams(h.replace(/^#/, ''));
    const back = (() => { try { const r = sessionStorage.getItem('haah.return'); sessionStorage.removeItem('haah.return'); return r; } catch (e) { return null; } })() || '#/me';
    this.ownHash = true; history.replaceState(null, '', Store.base() + back);
    if (q.get('error_description')) { this.toast('로그인하지 못했어요. 링크가 만료되었을 수 있어요'); return this.route(); }
    try { Auth.fromHash(h); await Auth.user(); const n = await Mine.claim(); this.toast(n ? `이 기기의 창문 ${n}개를 계정에 연결했어요` : '로그인했어요'); }
    catch (e) { this.toast('로그인하지 못했어요'); }
    this.route();
  },

  /* ---------- make / edit a window ---------- */
  toMake(edit) {
    if (!this.needServer()) return;
    this.leaveScene();
    const w = edit || null;
    this.mk = { step: 1, edit: w, frame: w ? w.frame : 0, scene: w ? w.scene : 3, mode: 'open', preset: 'xmas' };
    $('#fTitle').value = w ? w.title : ''; $('#fOwn').value = w ? w.nick : ''; $('#fGuide').value = w ? w.guide : '';
    [['#fTitle', '#cTitle', 24], ['#fOwn', '#cOwn', 16], ['#fGuide', '#cGuide', 80]].forEach(([i, c, n]) => $(c).textContent = `${$(i).value.length}/${n}`);
    this.setState('make'); this.show('s-make'); this.docks(null); $('#frame').classList.add('away'); this.winMode(true);
    this.glass.reset(); this.drops.clear(); this.strokes = []; this.redrawTrace(); this.zoomTo_(1.06, 2);
    this.buildFrameOpts(); this.buildFilm($('#film2'), i => this.mkScene(i));
    this.mkFrame(this.mk.frame); this.mkScene(this.mk.scene, !!w); this.mkSetMode('open'); this.mkPreset('xmas'); this.mkStep(1);
  },
  mkStep(n) {
    const total = this.mk.edit ? 2 : 3; this.mk.step = n;
    $$('.mk-step').forEach(e => e.classList.toggle('on', +e.dataset.step === n));
    const T = { 1: [this.mk.edit ? '창문을 다시 꾸며보세요.' : '창문을 골라보세요.', '창틀과 창밖의 겨울을 고르면 바로 보여요.'], 2: ['창문에 이름을 붙여주세요.', '모두 비워 두어도 괜찮아요.'], 3: ['창문을 어떻게 열어둘까요?', '비밀 창문은 정한 날이 오기 전까지 아무도 열어볼 수 없어요.'] }[n];
    $('#mkTitle').textContent = T[0]; $('#mkSub').textContent = T[1]; $('#mkStepN').textContent = `${n} / ${total}`;
    $('#mkBack').textContent = n === 1 ? '취소' : '이전'; $('#mkNext').textContent = n < total ? '다음' : this.mk.edit ? '저장하기' : '창문 만들기';
  },
  mkFrame(k) {
    this.mk.frame = k; this.setFrame(k);
    $$('.opt').forEach((o, i) => { o.classList.toggle('on', i === k); o.setAttribute('aria-checked', i === k); });
    $('#frCaption').innerHTML = `<b>창틀</b>${esc(FRAMES[k].name)}`;
  },
  mkScene(i, fade = true) {
    this.mk.scene = i; this.scene = i; this.back.setScene(i, fade); this.sound.setScene(SCENES[i].sound);
    $$('#film2 .fr').forEach((f, k) => f.classList.toggle('on', k === i)); $('#caption2').innerHTML = `<b>풍경</b>${esc(SCENES[i].name)}`;
  },
  buildFrameOpts() {
    const box = $('#frameOpts'); if (box.children.length) return;
    FRAMES.forEach((f, i) => { const b = document.createElement('button'); b.className = 'opt p'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', f.name); b.innerHTML = `<div class="c">${SVG('').replace('<path d=""/>', f.icon)}</div><span>${f.short}</span>`; b.addEventListener('click', () => this.mkFrame(i)); box.appendChild(b); });
  },
  mkSetMode(m) { this.mk.mode = m; $$('.segb').forEach(b => { b.classList.toggle('on', b.dataset.mode === m); b.setAttribute('aria-checked', b.dataset.mode === m); }); $('#secretOpts').classList.toggle('on', m === 'secret'); this.mkWhen(); },
  mkPreset(p) { this.mk.preset = p; $$('.chip').forEach(c => c.classList.toggle('on', c.dataset.preset === p)); $('#bdayField').classList.toggle('on', p === 'birthday'); $('#customField').classList.toggle('on', p === 'custom'); this.mkWhen(); },
  mkReveal() {
    const p = this.mk.preset;
    if (p === 'xmas') return nextDate(12, 25);
    if (p === 'newyear') return nextDate(1, 1);
    if (p === 'birthday') { const v = $('#fBday').value; if (!v) return null; const [, m, d] = v.split('-').map(Number); return m && d ? nextDate(m, d) : null; }
    const v = $('#fCustom').value; if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d;
  },
  mkWhen() {
    const t = $('#whenText'); if (this.mk.mode !== 'secret') { t.textContent = ''; return; }
    const d = this.mkReveal();
    t.textContent = !d ? (this.mk.preset === 'birthday' ? '생일을 알려주세요.' : '공개할 날짜와 시간을 골라주세요.') : d - Date.now() < 2 * 60e3 ? '조금 더 먼 미래의 날짜를 골라주세요.' : d - Date.now() > 399 * 864e5 ? '1년 안의 날짜를 골라주세요.' : `${fmtWhen(d, true)}, 창문이 열려요.`;
  },
  async mkSubmit() {
    const mk = this.mk, title = cleanText($('#fTitle').value, 24), nick = cleanText($('#fOwn').value, 16), guide = cleanText($('#fGuide').value, 80), btn = $('#mkNext');
    if (btn.disabled) return;
    if (mk.edit) {
      btn.disabled = true;
      try { await Api.call('haah_window_update', { p_id: mk.edit.id, p_title: title, p_nickname: nick, p_frame: mk.frame, p_scene: mk.scene, p_guide: guide }); const m = Mine.get(mk.edit.id); if (m) Mine.add(Object.assign(m, { title })); this.toast('창문을 새로 꾸몄어요'); this.go('#/w/' + mk.edit.id); }
      catch (e) { this.toast(errText(e)); } finally { btn.disabled = false; }
      return;
    }
    let reveal = null;
    if (mk.mode === 'secret') {
      reveal = this.mkReveal();
      if (!reveal || reveal - Date.now() < 2 * 60e3 || reveal - Date.now() > 399 * 864e5) { this.mkWhen(); this.toast('공개 날짜를 다시 확인해 주세요'); return; }
    }
    btn.disabled = true;
    try { await Auth.ensure(); }
    catch (e) { btn.disabled = false; this.openLogin({ why: 'create', after: () => this.mkSubmit() }); return; }
    try {
      const r = await Api.call('haah_window_create', { p_title: title, p_nickname: nick, p_frame: mk.frame, p_scene: mk.scene, p_guide: guide, p_mode: mk.mode, p_reveal_at: reveal ? reveal.toISOString() : null });
      Mine.add({ id: r.id, key: r.key, title });
      this.win = { id: r.id, title, nick, frame: mk.frame, scene: mk.scene, guide, mode: mk.mode, revealAt: reveal, count: 0, accepting: true, isOwner: true, items: mk.mode === 'open' ? [] : null, pages: 1 };
      this.toWShare(this.win, true);
    } catch (e) { this.toast(errText(e)); } finally { btn.disabled = false; }
  },

  /* ---------- share a window ---------- */
  toWShare(w, fresh) {
    this.leaveScene(); this.win = w; this.shareKind = 'window'; this.link = Store.base() + '#/w/' + w.id;
    this.ownHash = location.hash !== '#/w/' + w.id; history.replaceState(null, '', '#/w/' + w.id); this.ownHash = false;
    this.setState('share'); this.show('s-share'); this.docks(null); this.winMode(true); this.setFrame(w.frame); $('#winHead').classList.remove('has');
    $('#shTitle').textContent = fresh ? '당신의 창문이 준비되었어요.' : '창문 링크를 보내보세요.';
    $('#shSub').innerHTML = '링크를 받은 사람은 회원가입 없이<br>당신의 창문에 온기를 남길 수 있어요.' + (w.mode === 'secret' && w.revealAt ? `<br>${esc(fmtWhen(w.revealAt, true))}, 창문이 열려요.` : '');
    $('#linkText').textContent = this.link;
    const n = $('#shareNote'); n.textContent = location.protocol === 'file:' ? '지금은 내 컴퓨터의 파일로 열려 있어요. 웹에 배포해야 다른 사람이 이 링크를 열 수 있어요.' : !Auth.signedIn ? '지금은 이 기기에서만 창문을 관리할 수 있어요.' : '';
    n.classList.toggle('warn', location.protocol === 'file:');
    this.shareButtons(); $('#nativeShareBtn').style.display = navigator.share ? '' : 'none';
    this.zoomTo_(1.04, 2);
  },
  async saveStory() {
    if (!this.win) return; this.toast('스토리 이미지를 만들고 있어요'); await new Promise(r => setTimeout(r, 30));
    await saveCanvas(renderStory(this.win), 'haah-window-story.png');
  },

  /* ---------- open a window (owner or visitor) ---------- */
  async openWindow(id) {
    if (!this.needServer()) return;
    this.leaveScene(); this.setState('loading'); this.docks(null); this.msg('창가에 다가가는 중…', false);
    let w;
    try { w = parseWindow(await Api.call('haah_window_get', { p_id: id })); }
    catch (e) {
      this.winMode(false);
      this.msg(e.code === 'notfound' ? '창문을 찾을 수 없어요.<br>링크가 정확한지, 창문이 지워지지 않았는지 확인해 주세요.' : '창문을 여는 중 문제가 생겼어요.<br>' + esc(errText(e)), true, '나도 창문 만들기', () => this.go('#/make'));
      return;
    }
    this.win = w;
    if (w.isOwner) { const m = Mine.get(w.id); if (m && m.title !== w.title) Mine.add(Object.assign(m, { title: w.title })); }
    this.scene = w.scene; this.back.setScene(w.scene, true); this.sound.setScene(SCENES[w.scene].sound); this.setFrame(w.frame);
    $('#frame').classList.add('away'); this.winMode(true);
    $('#winHead').textContent = winLabel(w); $('#winHead').classList.add('has');
    w.isOwner ? this.toOwn() : this.toVisit();
  },

  /* ---------- visitor ---------- */
  toVisit() {
    const w = this.win; this.mode = 'visit';
    this.glass.reset(); this.drops.clear(); this.strokes = []; this.redrawTrace(); this.updateTools();
    this.zoom = 1.02; this.zoomTo_(1.08, 2.4); $('#fNick').value = ''; $('#cNick').textContent = '0/12';
    if (!w.accepting || (w.mode === 'secret' && w.revealed)) {
      this.setState('msg'); this.docks(null);
      this.msg(`${esc(winLabel(w))}<br><br>지금은 이 창문이 새 온기를 받지 않아요.<br>대신, 당신만의 창문을 만들어 보는 건 어때요?`, true, '나도 창문 만들기', () => this.go('#/make'));
      return;
    }
    this.setState('breathe'); this.show('s-glass'); this.docks('dockBreath');
    this.hint('누군가의 겨울 창문에 도착했어요.', '이곳에 당신의 온기를 남겨주세요.');
    $('#guide').textContent = w.guide ? `“${w.guide}”${w.nick ? '  — ' + w.nick : ''}` : '';
    $('#cd').textContent = w.mode === 'secret' ? `${fmtWhen(w.revealAt)}에 열리는 비밀 창문 · 지금까지 ${w.count}개의 온기` : w.count ? `지금까지 ${w.count}개의 온기가 머물렀어요` : '';
  },
  toLeave() {
    if (!this.strokes.length) { this.toast('먼저 유리창에 온기를 남겨주세요'); return; }
    this.setState('vconfirm'); this.show('s-leave'); this.docks(null);
  },
  async leaveWarmth() {
    if (this.state !== 'vconfirm' || !this.strokes.length) return;
    const strokes = this.strokes.map(s => ({ w: s.w, p: s.p.slice() })), bb = strokeBounds(strokes), drawing = b64u.enc(Codec.encode(strokes));
    if (drawing.length > 48000) { this.toast('그림이 너무 복잡해요. 조금만 덜어내 주세요'); return; }
    const btn = $('#leaveBtn'); btn.disabled = true;
    this.setState('vsaving'); this.show('s-glass'); this.docks(null); this.hint('창문에 온기를 머무르게 하는 중…', '');
    let r;
    try { r = await Api.call('haah_warmth_add', { p_window: this.win.id, p_drawing: drawing, p_bw: bb.x1 - bb.x0, p_bh: bb.y1 - bb.y0, p_nickname: cleanText($('#fNick').value, 12), p_visitor: VISITOR }, false); }
    catch (e) { btn.disabled = false; this.setState('vconfirm'); this.show('s-leave'); this.toast(errText(e)); return; }
    btn.disabled = false;
    const mine = { id: r.id, strokes, bb, bw: bb.x1 - bb.x0, bh: bb.y1 - bb.y0, page: r.page | 0, x: +r.x, y: +r.y, scale: +r.scale };
    this.win.count = r.count | 0;
    let others = [];
    if (this.win.mode === 'open') { // secret windows never send other people's warmth
      try { const w2 = parseWindow(await Api.call('haah_window_get', { p_id: this.win.id }, false)); others = (w2.items || []).filter(m => m.page === mine.page && m.id !== mine.id); } catch (e) { }
    }
    this.startPlace(mine, others);
  },
  startPlace(mine, others) {
    const g = this.glass, R = this.pane(), from = this.composeT(), s = g.s, to = itemT(mine, R);
    const snap = mk(g.trace.width, g.trace.height); snap.getContext('2d').drawImage(g.trace, 0, 0);
    g.fadeX.clearRect(0, 0, g.fade.width, g.fade.height); this.drops.clear(); clearTimeout(this.hintTO); $('#hint').classList.add('dim');
    this.place = { t: 0, snap, from, to: { k: to.k * s, ox: to.ox * s, oy: to.oy * s }, mine, others, R };
    this.lastPlace = { mine, others };
  },
  afterPlace(P) {
    const g = this.glass, s = g.s, R = this.pane();
    g.traceX.setTransform(1, 0, 0, 1, 0, 0); g.traceX.clearRect(0, 0, g.trace.width, g.trace.height); paintItems(g.traceX, [P.mine], R, s);
    if (P.others.length) {
      paintItems(g.traceX, P.others, R, s);
      const F = g.fadeX; F.fillStyle = '#fff'; F.fillRect(0, 0, g.fade.width, g.fade.height);
      F.globalCompositeOperation = 'destination-out'; paintItems(F, [P.mine], R, s); F.globalCompositeOperation = 'source-over';
      const T = itemT(P.mine, R); this.spread = { t: 0, x: (T.rect[0] + T.rect[2] / 2) * s, y: (T.rect[1] + T.rect[3] / 2) * s };
    }
    g.dirty.clr = true; this.setState('vleft'); this.vleftT = 0;
    const w = this.win;
    $('#leftNote').textContent = w.mode === 'secret' ? `비밀 창문이라 ${fmtWhen(w.revealAt)}이 오기 전까지는 창문 주인도 열어볼 수 없어요.` : `${w.nick || '창문 주인'}님이 입김을 불면 당신의 온기가 나타날 거예요.`;
    setTimeout(() => { if (this.state === 'vleft') this.show('s-left'); }, P.others.length ? 2800 : 1600);
  },

  /* ---------- owner ---------- */
  toOwn() {
    const w = this.win; this.mode = 'own'; this.page = 0;
    this.glass.reset(); this.drops.clear(); this.strokes = [];
    this.setState('own'); this.show('s-glass'); this.docks('dockOwn'); this.zoom = 1.02; this.zoomTo_(1.08, 2.4);
    this.revealed = false; this.afterReveal = 0; this.redrawTrace(); this.updatePager(); this.ownHints();
    $('#menuBtn').classList.toggle('new', w.newCount > 0);
    if (w.newCount && w.items) setTimeout(() => { if (this.win === w && this.state === 'own') this.toast(`새로운 온기 ${w.newCount}개가 도착했어요`); }, 1800);
    setTimeout(() => { if (this.win === w) Api.call('haah_window_seen', { p_id: w.id }).catch(() => { }); }, 5000);
    this.stopWinTimers();
    if (w.mode === 'secret' && !w.revealed) { this.cdIV = setInterval(() => this.tickCountdown(), 1000); this.tickCountdown(); }
    this.pollIV = setInterval(() => this.pollWindow(), 45000);
  },
  ownHints() {
    const w = this.win; $('#guide').textContent = ''; $('#cd').textContent = '';
    if (w.mode === 'secret' && !w.revealed) this.hint(w.count ? `당신의 창문에 ${w.count}개의 온기가 모였어요.` : '아직 창문에 도착한 온기가 없어요.', w.count ? `아직은 비밀이에요.\n${fmtWhen(w.revealAt)}, 당신의 창문이 열려요.` : `링크를 보내 친구들의 온기를 모아보세요.\n${fmtWhen(w.revealAt)}, 당신의 창문이 열려요.`);
    else if (w.mode === 'secret') this.hint('오래 기다렸어요.', w.count ? '당신을 위해 남겨진 온기를\n이제 만나볼 시간이에요.' : '이번 겨울엔 창문이 조용했어요.\n다음 겨울엔 더 많은 온기가 머물 거예요.');
    else if (!w.count) this.hint('아직 창문이 비어 있어요.', '링크를 보내 친구들의 온기를 모아보세요.');
    else this.hint(`${w.count}개의 온기가 모였어요.`, '유리창에 입김을 불면, 모인 마음들이 나타나요.');
  },
  tickCountdown() {
    const w = this.win; if (!w || w.mode !== 'secret' || w.revealed || this.state !== 'own') { clearInterval(this.cdIV); this.cdIV = null; return; }
    const left = w.revealAt - (Date.now() + w.offset);
    if (left > 0) { $('#cd').textContent = fmtLeft(left); return; }
    $('#cd').textContent = '';
    if (this.cdBusy) return; this.cdBusy = true;
    Api.call('haah_window_get', { p_id: w.id }).then(o => {
      const n = parseWindow(o);
      if (n.revealed && n.items && this.win === w) { clearInterval(this.cdIV); this.cdIV = null; this.win = n; this.toOwn(); }
    }).catch(() => { }).finally(() => setTimeout(() => { this.cdBusy = false; }, 5000));
  },
  async pollWindow() {
    const w = this.win; if (this.state !== 'own' || !w || this.sheetOpen) return;
    try {
      const n = parseWindow(await Api.call('haah_window_get', { p_id: w.id })); if (this.win !== w || this.state !== 'own') return;
      const added = n.count - w.count; this.win = n;
      if (added > 0) { $('#menuBtn').classList.add('new'); this.toast(`새로운 온기 ${added}개가 도착했어요`); }
      if (n.items && !this.pan && this.holdI < .02) { this.page = Math.min(this.page, n.pages - 1); this.redrawTrace(); this.updatePager(); }
      if (added && !this.revealed) this.ownHints();
    } catch (e) { }
  },
  updatePager() {
    const w = this.win, n = w && w.items ? w.pages : 1, on = this.state === 'own' && n > 1;
    document.body.classList.toggle('pages', on);
    $('#pgPrev').disabled = this.page <= 0; $('#pgNext').disabled = this.page >= n - 1; $('#pgNum').textContent = on ? `${this.page + 1} / ${n}` : '';
  },
  goPage(d) {
    const w = this.win; if (!w || !w.items || this.pan) return; const np = this.page + d;
    if (np < 0 || np >= w.pages) return;
    this.hideCap(); this.pan = { t: 0, dir: d, to: np, swapped: false };
  },
  // per-frame window animations: placing a new warmth, revealing neighbours, moving between panes
  stepWindow(dt) {
    const g = this.glass;
    if (this.pan) {
      const P = this.pan; P.t = Math.min(1, P.t + dt / (reduceMotion ? .5 : 1.6));
      if (P.t < .5) { const u = P.t * 2; this.shift = P.dir * 1.08 * u * u * u; }
      else {
        if (!P.swapped) { P.swapped = true; this.page = P.to; g.clearTrace(); this.drops.clear(); this.redrawTrace(); this.updatePager(); this.afterReveal = 0; }
        this.shift = -P.dir * 1.08 * (1 - easeOut((P.t - .5) * 2));
      }
      if (P.t >= 1) { this.shift = 0; this.pan = null; }
      $('#wframe').style.transform = this.shift ? `translate3d(${(-this.shift * this.W).toFixed(1)}px,0,0)` : '';
    }
    if (this.place) {
      const P = this.place; P.t = Math.min(1, P.t + dt / (reduceMotion ? .3 : 2.6)); const e = easeInOut(P.t);
      const k = lerp(P.from.k, P.to.k, e), ox = lerp(P.from.ox, P.to.ox, e), oy = lerp(P.from.oy, P.to.oy, e), a = k / P.from.k, X = g.traceX;
      X.setTransform(1, 0, 0, 1, 0, 0); X.clearRect(0, 0, g.trace.width, g.trace.height);
      X.setTransform(a, 0, 0, a, ox - P.from.ox * a, oy - P.from.oy * a); X.drawImage(P.snap, 0, 0); X.setTransform(1, 0, 0, 1, 0, 0); g.dirty.clr = true;
      if (P.t < .7) { const R = this.pane(); g.breathe(.45, dt, R.x + R.side / 2, R.y + R.side / 2, 1.35, false); } // keep the pane fogged so it can be seen
      if (P.t >= 1) { this.place = null; this.afterPlace(P); }
    }
    if (this.spread) {
      const S = this.spread; S.t += dt; const F = g.fadeX, r = g.M * g.s * (.06 + S.t * .5);
      F.globalCompositeOperation = 'destination-out'; const gr = F.createRadialGradient(S.x, S.y, 0, S.x, S.y, r); gr.addColorStop(0, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      F.fillStyle = gr; F.fillRect(S.x - r, S.y - r, r * 2, r * 2); F.globalCompositeOperation = 'source-over'; g.dirty.clr = true;
      if (S.t > 3.4) { F.clearRect(0, 0, g.fade.width, g.fade.height); this.spread = null; }
    }
    if (this.state === 'vleft' && this.win && this.win.mode === 'secret') { this.vleftT += dt; if (this.vleftT > 2.4 && this.vleftT < 7) g.refog(dt * .3); } // a secret: the glass keeps it
    const wt = this.state === 'own' && this.win && this.win.mode === 'secret' && this.win.revealed ? .24 : 0;
    this.warmB += (wt - this.warmB) * Math.min(1, dt * .4);
  },
  showCap(m) {
    const R = this.pane(), r = itemT(m, R).rect, cap = $('#wcap'); this.capItem = m;
    $('#wcapText').textContent = `${m.nick ? 'from. ' + m.nick : '익명의 온기'} · ${fmtStamp(m.created)}`;
    cap.classList.add('on'); const h = cap.offsetHeight || 34;
    let y = r[1] + r[3] + 10; if (y + h > this.H - 150) y = Math.max(70, r[1] - h - 10);
    cap.style.left = clamp(r[0] + r[2] / 2, 120, this.W - 120) + 'px'; cap.style.top = y + 'px';
  },
  hideCap() { this.capItem = null; const c = $('#wcap'); if (c) c.classList.remove('on'); },
  async deleteWarmth(id) {
    const w = this.win;
    try { await Api.call('haah_warmth_delete', { p_window: w.id, p_warmth: id }); }
    catch (e) { this.toast(errText(e)); return false; }
    if (w.items) { w.items = w.items.filter(m => m.id !== id); w.pages = w.items.length ? Math.max(...w.items.map(m => m.page)) + 1 : 1; this.page = Math.min(this.page, w.pages - 1); }
    w.count = Math.max(0, w.count - 1); this.hideCap(); this.redrawTrace(); this.updatePager(); this.toast('온기를 지웠어요');
    return true;
  },
  askReport(id) {
    const blind = !this.win.items;
    this.sheet(`<h3>이 온기를 신고할까요?</h3><p class="txt">${blind ? '비밀 창문이라 당신은 내용을 볼 수 없지만, 운영자는 신고된 온기 하나만 확인할 수 있어요.' : '운영자가 내용을 확인하고, 필요하면 지울게요.'} 남긴 사람에게는 누가 신고했는지 알려지지 않아요.</p>
      <div class="acts"><button class="btn ghost" data-a="close">취소</button><button class="btn" data-a="rep">신고하기</button><button class="btn" data-a="repdel">신고하고 지우기</button></div>`, {
      close: () => this.closeSheet(),
      rep: async () => { try { await Api.call('haah_report', { p_window: this.win.id, p_warmth: id, p_reason: 'owner-report' }); this.closeSheet(); this.toast('신고를 접수했어요. 운영자가 확인할게요'); } catch (e) { this.toast(errText(e)); } },
      repdel: async () => { try { await Api.call('haah_report', { p_window: this.win.id, p_warmth: id, p_reason: 'owner-report+removed' }); this.closeSheet(); await this.deleteWarmth(id); } catch (e) { this.toast(errText(e)); } }
    });
  },
  askDeleteWarmth(id) {
    this.sheet(`<h3>이 온기를 창문에서 지울까요?</h3><p class="txt">지운 온기는 되돌릴 수 없어요.</p><div class="acts"><button class="btn ghost" data-a="close">취소</button><button class="btn" data-a="del">지우기</button></div>`,
      { close: () => this.closeSheet(), del: async () => { if (await this.deleteWarmth(id)) this.closeSheet(); } });
  },

  /* ---------- sheet (menu, lists, login, confirm) ---------- */
  sheet(html, handlers = {}) {
    const box = $('#sheetIn'); box.innerHTML = html; this.sheetH = handlers;
    $('#sheet').classList.add('on'); this.sheetOpen = true; this.holding = false;
    const f = box.querySelector('input'); if (f && !IS_TOUCH) setTimeout(() => f.focus(), 300);
  },
  closeSheet() { const s = $('#sheet'); if (s) s.classList.remove('on'); this.sheetOpen = false; },
  openMenu() {
    const w = this.win; if (!w || !w.isOwner) return; this.hideCap();
    const row = (a, label, icon, v, cls) => `<li><button class="r${cls ? ' ' + cls : ''}" data-a="${a}">${SVG(icon)}<span>${label}</span>${v ? `<span class="v">${esc(v)}</span>` : ''}</button></li>`;
    const meta = [`온기 ${w.count}개${w.newCount ? ` · 새로 도착한 온기 ${w.newCount}개` : ''}`,
      w.mode === 'secret' ? `비밀 창문 · ${fmtWhen(w.revealAt, true)}${w.revealed ? '에 열렸어요' : '에 열려요'}` : '일반 창문 · 남겨진 온기를 언제든 볼 수 있어요',
      w.accepting ? '' : '지금은 새 온기를 받지 않고 있어요'].filter(Boolean).map(esc).join('<br>');
    this.sheet(`<h3>${esc(winLabel(w))}</h3><p class="meta">${meta}</p><ul class="rows">
      ${row('share', '창문 링크 공유하기', MI.share)}${row('story', '스토리 이미지 저장', MI.story)}
      ${w.items && w.items.length ? row('image', '지금 보이는 창문 이미지 저장', MI.image) : ''}
      ${row('edit', '창문 이름 · 창틀 · 풍경 바꾸기', MI.edit)}${row('arrivals', '도착한 온기 정리', MI.list, w.count ? w.count + '개' : '')}
      ${row('accept', '새 온기 받기', MI.pause, w.accepting ? '켜짐' : '꺼짐')}
      ${row('login', Auth.signedIn ? '로그인 정보' : '다른 기기에서도 열기', MI.key, Auth.signedIn ? Auth.email : '간편 로그인')}
      ${row('mine', '나의 다른 창문', MI.windows)}${row('delete', '창문 지우기', MI.trash, '', 'warn')}</ul>`, {
      share: () => this.toWShare(w, false),
      story: () => { this.closeSheet(); this.saveStory(); },
      image: async () => { this.closeSheet(); this.toast('창문 이미지를 만들고 있어요'); await new Promise(r => setTimeout(r, 30)); await saveCanvas(renderWindowImage(w, this.page), 'haah-window.png'); },
      edit: () => { this.closeSheet(); this.toMake(w); },
      arrivals: () => this.openArrivals(),
      accept: async b => { try { w.accepting = await Api.call('haah_window_set_accepting', { p_id: w.id, p_on: !w.accepting }); b.querySelector('.v').textContent = w.accepting ? '켜짐' : '꺼짐'; this.toast(w.accepting ? '다시 새 온기를 받아요' : '이제 새 온기를 받지 않아요'); } catch (e) { this.toast(errText(e)); } },
      login: () => Auth.signedIn ? this.openAccount() : this.openLogin({ why: 'device' }),
      mine: () => this.go('#/me'),
      delete: () => this.sheet(`<h3>이 창문을 지울까요?</h3><p class="txt">모인 온기 ${w.count}개도 함께 사라지고, 되돌릴 수 없어요.</p><div class="acts"><button class="btn ghost" data-a="close">취소</button><button class="btn" data-a="del">창문 지우기</button></div>`, {
        close: () => this.closeSheet(),
        del: async () => { try { await Api.call('haah_window_delete', { p_id: w.id }); Mine.remove(w.id); this.closeSheet(); this.toast('창문을 지웠어요'); this.go('#/me'); } catch (e) { this.toast(errText(e)); } }
      })
    });
    $('#menuBtn').classList.remove('new'); w.newCount = 0;
  },
  async openArrivals() {
    const w = this.win; let list;
    try { list = await Api.call('haah_window_arrivals', { p_id: w.id }); } catch (e) { this.toast(errText(e)); return; }
    const blind = w.mode === 'secret' && !w.revealed;
    const lines = list.slice(0, 120).map(m => `<li class="line"><span>${esc(fmtStamp(m.created_at))}${blind ? '' : ' · ' + esc(m.nickname || '익명')}</span><button data-a="rep:${m.id}">신고</button><button data-a="del:${m.id}">지우기</button></li>`).join('');
    this.sheet(`<h3>도착한 온기 ${list.length}개</h3><p class="txt">${blind ? '비밀 창문은 열리기 전까지 당신도 내용을 볼 수 없어요. 원치 않는 온기가 의심되면 도착한 시각을 보고 지우거나, 운영자에게 검토를 요청할 수 있어요. 운영자는 신고된 온기만 확인해요.' : '창문에 남은 온기를 눌러도 누가 남겼는지 보고, 지우거나 신고할 수 있어요.'}</p>
      <ul class="rows">${lines || '<li class="line"><span>아직 도착한 온기가 없어요.</span></li>'}</ul>
      <div class="acts">${blind && list.length ? '<button class="btn ghost" data-a="review">창문 전체 검토 요청</button>' : ''}<button class="btn" data-a="close">닫기</button></div>`, {
      close: () => this.closeSheet(),
      review: async () => { try { await Api.call('haah_report', { p_window: w.id, p_warmth: null, p_reason: 'window-review' }); this.toast('검토를 요청했어요. 운영자가 확인할게요'); } catch (e) { this.toast(errText(e)); } },
      rep: id => this.askReport(id), del: id => this.askDeleteWarmth(id)
    });
  },
  openLogin(opt = {}) {
    if (!Store.server) return;
    const prov = (CONFIG.oauthProviders || []).filter(p => ['kakao', 'google', 'apple', 'github'].includes(p));
    const names = { kakao: '카카오로 계속하기', google: 'Google로 계속하기', apple: 'Apple로 계속하기', github: 'GitHub로 계속하기' };
    this.loginAfter = opt.after || null;
    const why = opt.why === 'create' ? '창문을 만들려면 간편 로그인이 필요해요.' : '로그인하면 다른 기기에서도 내 창문을 열고 관리할 수 있어요.';
    this.sheet(`<h3>간편 로그인</h3><p class="txt">${why} 비밀번호는 필요 없어요. 이 기기에서 만든 창문은 로그인한 계정으로 옮겨져요.</p>
      <div id="lgA"><label class="field"><small><span>이메일</span></small><input id="lgEmail" type="email" inputmode="email" autocomplete="email" placeholder="you@example.com" enterkeyhint="send"></label>
      <div class="acts"><button class="btn ghost" data-a="close">닫기</button><button class="btn" data-a="send">로그인 링크 받기</button></div>
      ${prov.length ? `<div class="acts">${prov.map(p => `<button class="btn ghost" data-a="oa:${p}">${names[p]}</button>`).join('')}</div>` : ''}</div>
      <div id="lgB" hidden><p class="txt">메일함을 확인해 주세요. 메일의 링크를 누르면 로그인돼요. 메일에 6자리 코드가 적혀 있다면 여기에 입력해도 돼요.</p>
      <label class="field"><small><span>코드</span></small><input id="lgCode" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456"></label>
      <div class="acts"><button class="btn ghost" data-a="close">닫기</button><button class="btn" data-a="verify">확인</button></div></div>`, {
      close: () => this.closeSheet(),
      send: async b => {
        const email = $('#lgEmail').value.trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { this.toast('이메일 주소를 확인해 주세요'); return; }
        b.disabled = true; try { sessionStorage.setItem('haah.return', location.hash && !location.hash.includes('token') ? location.hash : '#/me'); } catch (e) { }
        try { await Auth.sendLink(email); this.lgEmail = email; $('#lgA').hidden = true; $('#lgB').hidden = false; }
        catch (e) { this.toast(e.status === 429 ? '잠시 후 다시 시도해 주세요' : '메일을 보내지 못했어요'); } finally { b.disabled = false; }
      },
      verify: async b => {
        const code = $('#lgCode').value.replace(/\s/g, ''); if (!code) return; b.disabled = true;
        try { await Auth.verify(this.lgEmail, code); await this.afterLogin(); } catch (e) { this.toast('코드가 맞지 않거나 만료되었어요'); } finally { b.disabled = false; }
      },
      oa: p => { try { sessionStorage.setItem('haah.return', location.hash || '#/me'); } catch (e) { } Auth.oauth(p); }
    });
  },
  async afterLogin() {
    await Auth.user(); const n = await Mine.claim(); this.closeSheet();
    this.toast(n ? `이 기기의 창문 ${n}개를 계정에 연결했어요` : '로그인했어요');
    const f = this.loginAfter; this.loginAfter = null; f ? f() : this.route();
  },
  openAccount() {
    this.sheet(`<h3>로그인 정보</h3><p class="txt">${esc(Auth.email)} 계정으로 로그인되어 있어요. 같은 이메일로 로그인하면 어느 기기에서든 내 창문을 열 수 있어요.</p>
      <div class="acts"><button class="btn ghost" data-a="out">로그아웃</button><button class="btn" data-a="close">닫기</button></div>`, {
      close: () => this.closeSheet(),
      out: async () => { await Auth.logout(); this.closeSheet(); this.toast('로그아웃했어요'); this.route(); }
    });
  },

  /* ---------- my windows ---------- */
  async toMine() {
    if (!this.needServer()) return;
    this.leaveScene(); this.winMode(false); this.mode = 'letter';
    this.setState('mine'); this.show('s-mine'); this.docks(null); $('#frame').classList.add('away'); this.zoomTo_(1.05, 2);
    const list = $('#mineList'), note = $('#mineNote'); list.innerHTML = ''; note.textContent = '창문을 불러오는 중…';
    $('#mineAuth').textContent = Auth.signedIn ? `${Auth.email} · 로그아웃` : '다른 기기에서 만든 창문이 있다면, 간편 로그인';
    let rows = [];
    if (await Auth.token()) { await Mine.claim(); try { rows = await Api.call('haah_my_windows', {}); } catch (e) { note.textContent = errText(e); return; } }
    if (this.state !== 'mine') return;
    note.textContent = rows.length ? '' : Mine.all().length && !Auth.s ? '이 기기에서 만든 창문의 로그인 정보가 사라졌어요. 간편 로그인으로 다시 연결해 주세요.' : '아직 만든 창문이 없어요.';
    rows.forEach(r => {
      const li = document.createElement('li'), b = document.createElement('button'), d = r.reveal_at ? new Date(r.reveal_at) : null;
      const meta = r.mode === 'secret' ? `비밀 창문 · ${fmtWhen(d)}${d < new Date() ? '에 열렸어요' : '에 열려요'}` : '일반 창문';
      b.innerHTML = `<span><b>${esc(r.title || (r.nickname ? r.nickname + '의 창문' : '이름 없는 창문'))}</b><small>${esc(meta)}${r.accepting ? '' : ' · 받기 멈춤'}</small></span><em class="${r.new_count ? 'new' : ''}">온기 ${r.count | 0}${r.new_count ? ` · 새 ${r.new_count}` : ''}</em>`;
      b.addEventListener('click', () => this.go('#/w/' + r.id)); li.appendChild(b); list.appendChild(li);
    });
  },

  bindWindowUI() {
    $('#makeBtn').addEventListener('click', () => this.go('#/make'));
    $('#mineBtn').addEventListener('click', () => this.go('#/me'));
    $('#ownMakeBtn').addEventListener('click', () => this.go('#/make'));
    $('#mineNew').addEventListener('click', () => this.go('#/make'));
    $('#mineAuth').addEventListener('click', async () => { if (Auth.signedIn) { await Auth.logout(); this.toast('로그아웃했어요'); this.toMine(); } else this.openLogin({ why: 'device' }); });
    $('#menuBtn').addEventListener('click', () => this.openMenu());
    $('#ownShareBtn').addEventListener('click', () => this.win && this.toWShare(this.win, false));
    $('#pgPrev').addEventListener('click', () => this.goPage(-1)); $('#pgNext').addEventListener('click', () => this.goPage(1));
    $('#wcapDel').addEventListener('click', e => { e.stopPropagation(); this.capItem && this.askDeleteWarmth(this.capItem.id); });
    $('#wcapReport').addEventListener('click', e => { e.stopPropagation(); this.capItem && this.askReport(this.capItem.id); });
    $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') this.closeSheet(); });
    $('#sheetIn').addEventListener('click', e => {
      const b = e.target.closest('[data-a]'); if (!b || !this.sheetH) return; const [k, arg] = b.dataset.a.split(/:(.+)/);
      const f = this.sheetH[k]; if (f) f(arg !== undefined ? arg : b);
    });
    $('#sheetIn').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); const b = e.target.closest('div').parentElement.querySelector('.acts .btn:not(.ghost)'); b && b.click(); } });
    addEventListener('keydown', e => { if (e.key === 'Escape' && this.sheetOpen) this.closeSheet(); if (this.state === 'own' && !this.sheetOpen && !e.target.closest('input,textarea')) { if (e.key === 'ArrowLeft') this.goPage(-1); if (e.key === 'ArrowRight') this.goPage(1); } });
    // swipe between panes (owner view only — visitors draw)
    let sx = null; this.canvas.addEventListener('pointerdown', e => { if (this.state === 'own') sx = [e.clientX, e.clientY, performance.now()]; });
    this.canvas.addEventListener('pointerup', e => { if (!sx || this.state !== 'own') return; const dx = e.clientX - sx[0], dy = e.clientY - sx[1], dt = performance.now() - sx[2]; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && dt < 700) { this.swiped = true; this.goPage(dx < 0 ? 1 : -1); setTimeout(() => this.swiped = false, 50); } });
    // make
    $('#mkNext').addEventListener('click', () => { const total = this.mk.edit ? 2 : 3; if (this.mk.step < total) this.mkStep(this.mk.step + 1); else this.mkSubmit(); });
    $('#mkBack').addEventListener('click', () => { if (this.mk.step > 1) this.mkStep(this.mk.step - 1); else if (this.mk.edit) this.go('#/w/' + this.mk.edit.id); else { this.ownHash = true; history.replaceState(null, '', Store.base()); this.toLanding(); } });
    $$('.segb').forEach(b => b.addEventListener('click', () => this.mkSetMode(b.dataset.mode)));
    $$('.chip').forEach(b => b.addEventListener('click', () => this.mkPreset(b.dataset.preset)));
    $('#fBday').addEventListener('input', () => this.mkWhen()); $('#fCustom').addEventListener('input', () => this.mkWhen());
    for (const [i, c, n] of [['#fTitle', '#cTitle', 24], ['#fOwn', '#cOwn', 16], ['#fGuide', '#cGuide', 80], ['#fNick', '#cNick', 12]]) $(i).addEventListener('input', () => $(c).textContent = `${$(i).value.length}/${n}`);
    // visitor
    $('#leaveForm').addEventListener('submit', e => { e.preventDefault(); document.activeElement && document.activeElement.blur(); this.leaveWarmth(); });
    $('#leaveBack').addEventListener('click', () => { this.setState('write'); this.show('s-glass'); this.docks('dockWrite'); });
  }
});

window.HAAH = App; // handy for debugging in devtools
App.init();

/* =====================================================================
   SERVER SETUP — see SETUP.md (step by step) and supabase/schema.sql.
   Settings live in js/config.js. Without them the 1:1 breath letter
   still works (packed into the link); shared windows need the server.
   ===================================================================== */
