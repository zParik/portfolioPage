/* ─── FLIGHT SPACE ─── */
/* The canvas behind the page elements: voxel dust, the PaleGuard byte volume and
   the capability wiring, all drawn through the same camera as the DOM. */

const PERSPECTIVE = 1000;
const TAU = Math.PI * 2;
const COLORS = { sys: 'rgb(148,163,184)', cv: 'rgb(167,139,250)', sec: 'rgb(45,212,191)' };

const DUST = 280;
const MAX_PIXELS = 1.3e6;          // soft specks do not need a full 1440p canvas
const DUST_DEPTH = 3400;
const GRID = 8;                    // 8 x 8 x 8 stands in for the 64-cubed volume
const CELL = 34;

/* Morton order: interleave the bits, as PaleGuard does, so neighbouring bytes
   land in neighbouring voxels. */
function mortonDecode(i) {
  let x = 0, y = 0, z = 0;
  for (let b = 0; b < 3; b++) {
    x |= ((i >> (3 * b)) & 1) << b;
    y |= ((i >> (3 * b + 1)) & 1) << b;
    z |= ((i >> (3 * b + 2)) & 1) << b;
  }
  return [x, y, z];
}

/* Deterministic noise keeps the volume identical on every visit. */
function hash(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}

const ease = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createSpace(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, cx = 0, cy = 0;

  const dust = Array.from({ length: DUST }, (_, i) => ({
    x: (hash(i + 1) - 0.5) * 3600,
    y: (hash(i + 501) - 0.5) * 2200,
    d: hash(i + 1001) * DUST_DEPTH,
    s: 1.2 + hash(i + 1501) * 2.6,
    c: hash(i + 2001) < 0.78 ? COLORS.cv : COLORS.sec,
    a: 0.25 + hash(i + 2501) * 0.55,
  }));

  const voxels = Array.from({ length: GRID ** 3 }, (_, i) => {
    const [x, y, z] = mortonDecode(i);
    const half = (GRID - 1) / 2;
    return {
      x: (x - half) * CELL, y: (y - half) * CELL, z: (z - half) * CELL,
      // where the byte sits before it is mapped: a flat 64-wide dump
      fx: ((i % 64) - 31.5) * 13, fy: (Math.floor(i / 64) - 3.5) * 22,
      v: hash(i * 3 + 7),
      t0: i / GRID ** 3,
    };
  });

  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(MAX_PIXELS / (W * H || 1)));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cx = W / 2;
    cy = H / 2 + 28;
  }

  function project(cam, x, y, d) {
    const s = PERSPECTIVE / (PERSPECTIVE + d - cam.d);
    return { x: cx + (x - cam.x) * s, y: cy + (y - cam.y) * s, s };
  }

  function drawDust(cam, now) {
    const streak = clamp(cam.v * 0.028, -240, 240);
    for (const p of dust) {
      const drift = now * 0.006 * (0.4 + p.a);
      let rel = (p.d - cam.d - drift) % DUST_DEPTH;
      if (rel < 0) rel += DUST_DEPTH;
      rel -= 700;
      const s = PERSPECTIVE / (PERSPECTIVE + rel);
      const x = cx + (p.x - cam.x * 0.6) * s;
      const y = cy + (p.y - cam.y * 0.6) * s;
      if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
      const fade = Math.min(1, (DUST_DEPTH - 700 - rel) / 1400) * Math.min(1, (rel + 700) / 260);
      const alpha = p.a * fade * 0.7;
      if (alpha < 0.02) continue;
      const size = Math.min(p.s * s, 7);
      if (Math.abs(streak) > 6) {
        const s2 = PERSPECTIVE / (PERSPECTIVE + Math.max(rel + streak, -900));
        ctx.strokeStyle = p.c; ctx.globalAlpha = alpha;
        ctx.lineWidth = size * 0.7;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(cx + (p.x - cam.x * 0.6) * s2, cy + (p.y - cam.y * 0.6) * s2);
        ctx.stroke();
      } else {
        ctx.fillStyle = p.c; ctx.globalAlpha = alpha;
        ctx.fillRect(x - size / 2, y - size / 2, size, size);
      }
    }
  }

  function drawVolume(cam, vol, now) {
    const rel = vol.d - cam.d;
    if (rel > 1950 || rel < -900) return;
    const build = clamp((1500 - rel) / 1250, 0, 1);
    const fade = clamp((1950 - rel) / 700, 0, 1) * clamp((rel + 800) / 500, 0, 1);
    const spin = 0.62 + now * 0.00012 - rel * 0.0006;
    const cs = Math.cos(spin), sn = Math.sin(spin);
    for (const v of voxels) {
      const t = ease(clamp(build * 1.7 - v.t0 * 0.7, 0, 1));
      const rx = v.x * cs - v.z * sn, rz = v.x * sn + v.z * cs;
      const ty = v.y + rz * 0.28;
      const p = project(cam, vol.x + v.fx + (rx - v.fx) * t, vol.y + v.fy + (ty - v.fy) * t, vol.d + rz * t);
      if (p.s <= 0 || p.s > 6) continue;
      const size = (3 + v.v * 10 * t + (1 - t) * 4) * p.s;
      const depth = 0.5 - (rz / (GRID * CELL)) * 0.6;
      const alpha = fade * (0.18 + v.v * 0.62) * (t < 1 ? 0.75 : clamp(depth, 0.18, 1));
      ctx.fillStyle = v.v > 0.86 ? COLORS.sec : COLORS.cv; ctx.globalAlpha = alpha;
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
  }

  function drawWires(cam, wires, now) {
    for (const w of wires) {
      const relA = w.a.d - cam.d, relB = w.b.d - cam.d;
      if (relB < -500 || relA > 2600) continue;
      const fade = clamp((2600 - relA) / 1200, 0, 1) * clamp((relB + 500) / 400, 0, 1);
      const color = COLORS[w.domain];
      const at = t => {
        const bow = Math.sin(t * Math.PI) * w.bow;
        return project(cam, w.a.x + (w.b.x - w.a.x) * t, w.a.y + (w.b.y - w.a.y) * t + bow, w.a.d + (w.b.d - w.a.d) * t);
      };
      // start where the wire is safely in front of the lens
      const span = w.b.d - w.a.d;
      const from = span > 0 ? clamp((-620 - relA) / span, 0, 1) : 0;
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const p = at(from + (1 - from) * (i / 28));
        if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
      }
      ctx.strokeStyle = color; ctx.globalAlpha = 0.5 * fade;
      ctx.lineWidth = 1.4;
      ctx.stroke();
      const t = (now * 0.00022 + w.phase) % 1;
      if (t > from) {
        const p = at(t);
        ctx.fillStyle = color; ctx.globalAlpha = fade;
        ctx.beginPath();
        ctx.arc(p.x, p.y, clamp(4 * p.s, 1.5, 9), 0, TAU);
        ctx.fill();
      }
    }
  }

  return {
    resize,
    draw(cam, scene, now) {
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, W, H);
      drawDust(cam, now);
      if (scene.volume) drawVolume(cam, scene.volume, now);
      drawWires(cam, scene.wires, now);
    },
  };
}
