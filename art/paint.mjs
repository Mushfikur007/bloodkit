// Paints the scene as a picture of palette numbers. Every shape comes from noise and geometry, nothing is traced.
const BG = [8, 13, 20];
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + 0.5) / 16);
/** The dither pattern, 4 by 4 pixels. */
const bay = (x, y) => B[(y & 3) * 4 + (x & 3)];
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const mod = (a, n) => ((a % n) + n) % n;
/** The same number from 0 to 1 for the same place, so every run paints the same picture. */
function hash(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647 - 58);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y, s) {
  const i = Math.floor(x),
    j = Math.floor(y);
  let u = x - i,
    v = y - j;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  const a = hash(i, j, s),
    b = hash(i + 1, j, s),
    c = hash(i, j + 1, s),
    d = hash(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a + (a - b - c + d) * u) * v;
}
/** Noise of several sizes on top of each other. */
function fbm(x, y, s, o = 4) {
  let t = 0,
    a = 0.5,
    n = 0;
  for (let k = 0; k < o; k++) {
    t += a * noise(x, y, s + k);
    n += a;
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return t / n;
}
/** The same with sharp edges, for rock and mountains. */
const ridge = (x, y, s, o = 3) => {
  let t = 0,
    a = 0.5,
    n = 0;
  for (let k = 0; k < o; k++) {
    t += a * (1 - Math.abs(2 * noise(x, y, s + k) - 1));
    n += a;
    x *= 2.1;
    y *= 2.1;
    a *= 0.5;
  }
  return t / n;
};

/** A picture of palette numbers. A scene moves because its palette moves; the picture stays the same. */
class Pic {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h);
    this.pal = [];
    this.cycles = [];
    this.add([BG]);
  }
  add(cols) {
    const lo = this.pal.length;
    cols.forEach(c => this.pal.push(typeof c === "string" ? hex(c) : c));
    if (this.pal.length > 256) throw Error("The palette is full: " + this.pal.length);
    return { lo, n: cols.length };
  }
  /** n colors from the first stop to the last, dark to light. */
  ramp(stops, n) {
    const s = stops.map(hex),
      out = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * (s.length - 1),
        k = Math.min(Math.floor(t), s.length - 2),
        f = t - k;
      out.push([0, 1, 2].map(c => Math.round(s[k][c] + (s[k + 1][c] - s[k][c]) * f)));
    }
    return this.add(out);
  }
  // dir 1: a color moves to the next higher number
  cycle(cols, rate) {
    const r = this.add(cols);
    this.cycles.push({ lo: r.lo, n: r.n, rate });
    return r;
  }
  set(x, y, i) {
    x |= 0;
    y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = i;
  }
  /** Sets the color of a ramp for a brightness from 0 to 1, with a fixed dither pattern between two steps. */
  lev(x, y, r, v) {
    this.set(x, y, r.lo + clamp(Math.floor(v * (r.n - 1) + bay(x, y)), 0, r.n - 1));
  }
}
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** One pine tree. Its foot is at x, y. */
function pine(p, x, y, h, body, rim, s) {
  x |= 0;
  y |= 0;
  for (let i = 0; i < h; i++) {
    const T = h > 50 ? 8 : 5,
      tier = i % T,
      wide =
        i < 2 ? 0 : Math.round(i * (h > 50 ? 0.1 : 0.17) + tier * (h > 50 ? 0.6 : 0.6) + hash(x, i, s) * 1.6 - 0.8);
    for (let d = -wide; d <= wide; d++) p.set(x + d, y - h + i, body);
    if (rim != null && wide > 0 && hash(i, x, s + 9) > 0.35) {
      p.set(x + wide, y - h + i, rim);
      if (tier === T - 1 && wide > 2) p.set(x + wide - 1, y - h + i, rim);
    }
  }
  p.set(x, y, body);
  p.set(x, y + 1, body);
}
// Rock with upright cracks, lit from the right.
/** How bright a wall of rock is at one place. */
function rock(x, y, s, sx = 15, sy = 46) {
  const wob = fbm(x / 34, y / 40, s + 40, 2) * 0.55 + Math.floor(noise(x / 40, y / 15, s + 41) * 4) * 0.17;
  const f = (a, b) => ridge(a / sx + wob, b / sy, s) + 0.5 * ridge(a / 8, b / 7, s + 7, 2);
  const g = (f(x - 1, y) - f(x + 1.4, y)) * 1.9 + (f(x, y + 1) - f(x, y - 1)) * 1.1;
  return 0.42 + g + (fbm(x / 26, y / 34, s + 3, 2) - 0.5) * 0.5;
}
/** A dithered light on the ground. */
function glow(p, cx, cy, R, flat, g, keep) {
  for (let y = -R; y <= R; y++)
    for (let x = -R * 1.6; x <= R * 1.6; x++) {
      const d = Math.hypot(x / 1.6, y / flat) / R;
      if (d > 1) continue;
      const X = Math.round(cx + x),
        Y = Math.round(cy + y);
      if (keep && !keep(X, Y)) continue;
      if (bay(X, Y) < (1 - d) * (1 - d) * 0.95) p.set(X, Y, g.lo + (Math.floor(d * 15) % g.n));
    }
}

/** Sizes and places of the falls: for wide windows, for tall ones and for the README banner. */
const SHAPES = {
  wide: {
    w: 760,
    h: 300,
    cx: 380,
    moon: [536, 46, 15],
    rx: 122,
    top: 122,
    t: [131, 171, 207, 238],
    pit: 256,
    cols: [33, 34, 38],
    gap: [15, 20],
    valley: 150,
    quiet: 124,
  },
  tall: {
    w: 360,
    h: 440,
    cx: 180,
    moon: [246, 172, 12],
    rx: 88,
    top: 196,
    t: [204, 250, 292, 326],
    pit: 346,
    cols: [23, 25, 30],
    gap: [10, 15],
    valley: 96,
    quiet: 176,
  },
  banner: {
    w: 427,
    h: 147,
    cx: 306,
    moon: [400, 20, 9],
    rx: 82,
    top: 24,
    t: [30, 58, 84, 106],
    pit: 120,
    cols: [22, 23, 25],
    gap: [10, 13],
    valley: 92,
    left: 176,
  },
};
/** The first screen: water falls over three ledges, and tables, rows and a red bug fall with it. */
export function falls(shape) {
  const L = SHAPES[shape],
    { w, h, cx, t, rx, pit } = L,
    p = new Pic(w, h),
    k = shape === "banner" ? 0.62 : 1;
  const sky = p.ramp(["#070c16", "#0b1830", "#113048", "#215a6b", "#57989a"], 15);
  const far = p.ramp(["#102838", "#1b4252", "#2f6470", "#4f8a8c"], 7);
  const r1 = p.ramp(["#0c1a26", "#163546", "#2b5b68", "#549093", "#a2cfc2"], 13);
  const r2 = p.ramp(["#0a1520", "#122a39", "#22495a", "#437a82", "#86b8ac"], 12);
  const r3 = p.ramp(["#080f18", "#0e202d", "#1a3a49", "#326069", "#6a9c93"], 11);
  const gnd = p.ramp(["#080d14", "#0c1721", "#142a37", "#28535f", "#4f8f93", "#a5d6cc"], 15);
  const moonC = p.add(["#f4efdc", "#dbd7c2", "#b3bab0"]),
    black = p.add(["#050910", "#0b1620"]);
  const star = p.cycle(
    ["#eef6f4", "#a4c3c6", "#55808c", "#2a5060", "#2a5060", "#2a5060", "#55808c", "#a4c3c6", "#2a5060", "#2a5060"],
    3,
  );
  // Water: long soft streaks. Neighboring columns start at nearly the same number, so they fall together.
  const streak = (n, lo, mid, hi, s) =>
    p.cycle(
      Array.from({ length: n }, (_, i) => {
        const a = (i / n) * 2 * Math.PI,
          v = clamp(0.44 + 0.26 * Math.sin(a + s) + 0.2 * Math.sin(3 * a + s * 2) + 0.17 * Math.sin(7 * a + s * 3));
        return v < 0.5 ? mix(hex(lo), hex(mid), v * 2) : mix(hex(mid), hex(hi), v * 2 - 1);
      }),
      40,
    );
  const wA = streak(36, "#3b7d8b", "#8ccac8", "#f4fdf9", 0.4),
    wB = streak(30, "#1f5264", "#438894", "#9fd6d1", 1.9);
  const lane = (c, n) => {
    const on = hex(c),
      deep = hex("#235566"),
      m = hex("#4b8d97");
    return p.cycle(
      Array.from({ length: n }, (_, i) =>
        i < 1
          ? mix(on, deep, 0.55)
          : i < 4
            ? on
            : i < 5
              ? mix(on, [255, 255, 255], 0.35)
              : mix(deep, m, 0.3 + 0.3 * Math.sin((i / n) * 4 * Math.PI)),
      ),
      40,
    );
  };
  const block = lane("#f6fbf8", 26),
    bug = lane("#ff3a55", 34);
  const calm = p.add(["#1d3a4a", "#2c5261"]);
  const mist = p.cycle(
    ["#c4e4dc", "#9fcac6", "#78aeb0", "#568f97", "#3c7180", "#2f6070", "#3c7180", "#568f97", "#78aeb0", "#9fcac6"],
    9,
  );
  const wave = p.cycle(
    [
      "#a5d6cc",
      "#549098",
      "#28576a",
      "#17394a",
      "#102a38",
      "#102a38",
      "#102a38",
      "#17394a",
      "#28576a",
      "#17394a",
      "#102a38",
      "#102a38",
    ],
    8,
  );
  const gl = p.cycle(["#a3243c", "#7e1f35", "#5f1a2d", "#431725", "#33131f", "#431725", "#5f1a2d", "#7e1f35"], 6);
  const red = {
    hi: p.add(["#ff7d90"]).lo,
    mid: p.add(["#db2b45"]).lo,
    lo: p.add(["#7c1029"]).lo,
    line: p.add(["#ffc0c8"]).lo,
  };

  // sky, clouds, stars, moon
  const sh = t[1] + 8;
  const skyAt = (x, y) =>
    clamp(y / sh) ** 1.5 * 0.96 +
    (fbm(x / 70, y / 13, 5, 4) - 0.5) * 0.3 * clamp(y / sh + 0.15) +
    clamp(1 - Math.abs(x - cx) / (rx * 1.9)) ** 2 * clamp(y / sh) * 0.16;
  for (let y = 0; y < sh + 30; y++) for (let x = 0; x < w; x++) p.lev(x, y, sky, skyAt(x, y));
  for (let i = 0; i < w * 0.55; i++) {
    const x = hash(i, 1, 2) * w,
      y = hash(i, 2, 2) ** 1.4 * L.top * 1.02;
    // Behind the words the stars stand still: no text on moving pixels.
    if (!L.left && Math.abs(x - cx) < 116 && y < L.quiet) {
      p.set(x, y, calm.lo + (i & 1));
      continue;
    }
    const n = star.lo + ((hash(i, 3, 2) * star.n) | 0);
    p.set(x, y, n);
    if (hash(i, 4, 2) > 0.955) {
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        p.set(x + a, y + b, n);
    }
  }
  const [mx, my, mr] = L.moon;
  for (let y = -mr * 4; y <= mr * 4; y++)
    for (let x = -mr * 4; x <= mr * 4; x++) {
      const d = Math.hypot(x, y);
      if (d <= mr + 0.3) {
        const q = fbm((x + 50) / (mr * 0.5), (y + 50) / (mr * 0.5), 77, 3);
        p.set(mx + x, my + y, moonC.lo + (q > 0.58 ? 2 : q > 0.47 ? 1 : 0));
      } else if (d < mr * 4 && my + y >= 0) {
        const g = (1 - d / (mr * 4)) ** 2;
        if (g > 0.03) p.lev(mx + x, my + y, sky, skyAt(mx + x, my + y) + g * 0.55);
      }
    }
  // far mountains in mist
  for (const [base, amp, sc, s, v] of [
    [L.top + 22, 56, 74, 11, 0.8],
    [L.top + 40, 44, 46, 23, 0.38],
  ])
    for (let x = 0; x < w; x++) {
      const top = base - amp * k * (ridge(x / (sc * k), 0, s, 4) * 1.5 - 0.6);
      for (let y = Math.ceil(top); y < t[1] + 30; y++)
        p.lev(x, y, far, v + (rock(x, y, s, 11, 16) - 0.42) * 0.55 + (y - top) / 110);
    }
  // the source: a flat mountain, shaped like a database drum
  const ry = rx * 0.085,
    bands = 3,
    faceH = t[1] + 10 - L.top;
  for (let x = -rx - 4; x <= rx + 4; x++) {
    const jag = (fbm(x / 7, 3, 31, 3) - 0.5) * 6 * k,
      u = x / (rx + jag * 0.4);
    if (Math.abs(u) > 1) continue;
    const c = Math.sqrt(1 - u * u),
      front = L.top + ry * c + jag * 0.2,
      back = L.top - ry * c;
    for (let y = Math.floor(back); y < t[1] + 18; y++) {
      const X = cx + x;
      if (y < front) {
        p.lev(X, y, r1, 0.66 + 0.16 * u + (fbm(x / 9, y / 2, 8, 2) - 0.5) * 0.3);
        continue;
      }
      const q = ((y - front) / faceH) * bands,
        b = q - Math.floor(q);
      let v = rock(X, y, 51, 12, 30) * 0.9 - 0.06 - (1 - c) * 0.22;
      if (b < 0.08) v -= 0.34;
      else if (b < 0.17) v += 0.3;
      p.lev(X, y, r1, v);
    }
  }
  // cliffs: two shelves that open around the falls and climb at the sides
  const shelf = (yb, yn, ramp, s, half, climb) => {
    const top = x => {
      const d = Math.abs(x - cx),
        o = Math.max(0, d - half);
      return (
        yb +
        (fbm(x / 11, 1, s, 3) - 0.5) * 9 * k * Math.min(1, d / half) -
        climb * o -
        (0.0016 / k) * o * o +
        Math.max(0, o - L.valley) * climb * 0.8
      );
    };
    for (let x = 0; x < w; x++) {
      const y0 = Math.floor(top(x)),
        lit = clamp(1 - (Math.abs(x - cx) - half) / (rx * 1.5));
      for (let y = Math.max(0, y0); y < yn; y++) {
        const q = y - y0;
        let v = rock(x, y, s, 15, 34) * 0.92 - 0.2 + lit * 0.1;
        if (q < 2) v += 0.34;
        else if (q < 5) v += 0.12;
        p.lev(x, y, ramp, v - q / 420);
      }
    }
    return top;
  };
  const trees = (top, ramp, n, s, lo, hi, half) => {
    for (let i = 0; i < n; i++) {
      const x = hash(i, 5, s) * w,
        d = Math.abs(x - cx);
      if (d < half) continue;
      pine(
        p,
        x,
        top(x) + 2,
        (lo + hash(i, 6, s) * (hi - lo)) * k,
        ramp.lo + (hash(i, 7, s) > 0.5 ? 1 : 0),
        ramp.lo + Math.floor(ramp.n * 0.52),
        s,
      );
    }
  };
  const fall = (x0, wd, y0, y1, s, bugs) => {
    for (let x = -5; x < wd + 5; x++) {
      const out = x < 0 ? -x : x >= wd ? x - wd + 1 : 0,
        edge = Math.min(x, wd - 1 - x),
        body = fbm(x / 4.5, 0.5, s, 2);
      const off = Math.round(fbm(x / 6, 4, s + 2, 2) * 70 + hash(x >> 1, 4, s) * 7),
        a = y0 + Math.round((noise(x / 4, 2, s) - 0.5) * 3);
      for (let y = a; y < y1 + 2; y++) {
        const q = (y - y0) / (y1 - y0);
        if (out && bay(x0 + x, y) > 0.9 - out / 6 + q * 0.3) continue;
        const bright = clamp(body * 1.5 - 0.32 + (edge < 2 ? -0.35 : 0) + (q > 0.8 ? (q - 0.8) * 2 : 0));
        const c = hash(x, 9, s) * 0.5 + 0.18 < bright ? wA : wB;
        p.set(x0 + x, y, c.lo + mod(y + off, c.n));
      }
    }
    for (let x = -2; x < wd + 2; x++) {
      p.set(x0 + x, y0 - 1, mist.lo + ((hash(x >> 1, 3, s) * 3) | 0));
      if (hash(x, 4, s) > 0.4) p.set(x0 + x, y0, mist.lo + ((hash(x >> 1, 5, s) * 3) | 0));
    }
    const size = k < 1 ? 3 : 4;
    for (const [fx, kind, o] of bugs)
      for (let y = y0 + 2; y < y1 - 1; y++)
        for (let i = 0; i < size; i++) p.set(x0 + Math.round(fx * (wd - size)) + i, y, kind.lo + mod(y + o, kind.n));
  };
  const spray = (x0, x1, y, H, s, f = 1) => {
    for (let x = x0 - 16; x < x1 + 16; x++)
      for (let j = -H; j < 6; j++) {
        const e = clamp(Math.min(x - x0 + 16, x1 + 16 - x) / 18),
          v = e * (1 - Math.abs(j + 1) / (H + 1)) * (0.35 + 1.15 * fbm(x / 8, (y + j) / 5, s, 3)) * f;
        if (bay(x, y + j) < v * 0.95)
          p.set(x, y + j, mist.lo + mod(((fbm(x / 9, (y + j) / 6, s + 5, 2) * 26) | 0) - j, mist.n));
      }
  };
  const river = (x0, wd) => {
    for (let y = L.top - Math.floor(ry * 0.5); y < t[0]; y++) {
      const q = (y - L.top + ry * 0.5) / (t[0] - L.top + ry * 0.5),
        hw = 4 + q * (wd / 2 - 3),
        mid = cx + (x0 + wd / 2 - cx) * (0.6 + 0.4 * q);
      for (let x = Math.round(mid - hw); x < mid + hw; x++)
        p.set(x, y, wave.lo + mod(Math.round(-y * 2 + fbm(x / 7, y, 4, 2) * 14), wave.n));
    }
  };
  const streams = (n, wd, gap, y0, y1, s, bugs) => {
    const tot = n * wd + (n - 1) * gap,
      x0 = Math.round(cx - tot / 2);
    for (let i = 0; i < n; i++) fall(x0 + i * (wd + gap), wd, y0, y1, s + i * 7, bugs[i]);
    return [x0, x0 + tot];
  };
  const [c1, c2, c3] = L.cols;
  {
    const tot = 3 * c1 + 2 * L.gap[0];
    for (let i = 0; i < 3; i++) river(Math.round(cx - tot / 2) + i * (c1 + L.gap[0]), c1);
  }
  let e = streams(3, c1, L.gap[0], t[0], t[1] + 2, 3, [
    [
      [0.05, block, 0],
      [0.5, block, 14],
      [0.9, block, 6],
    ],
    [
      [0.1, block, 20],
      [0.5, bug, 0],
      [0.92, block, 11],
    ],
    [
      [0.08, block, 9],
      [0.48, block, 23],
      [0.9, block, 2],
    ],
  ]);
  const s2 = shelf(t[1], t[2] + 16, r2, 61, (e[1] - e[0]) / 2 + 2, 0.3);
  trees(s2, r2, 110, 71, 12, 26, (e[1] - e[0]) / 2 + 6);
  spray(e[0], e[1], t[1] + 1, 13 * k, 91);
  e = streams(2, c2, L.gap[1], t[1] + 4, t[2] + 2, 5, [
    [
      [0.15, block, 4],
      [0.85, bug, 12],
    ],
    [
      [0.2, block, 17],
      [0.8, block, 7],
    ],
  ]);
  const s3 = shelf(t[2], t[3] + 14, r3, 83, (e[1] - e[0]) / 2 + 3, 0.42);
  trees(s3, r3, 96, 75, 16, 36, (e[1] - e[0]) / 2 + 8);
  spray(e[0], e[1], t[2] + 1, 12 * k, 93, 0.95);
  e = streams(1, c3, 0, t[2] + 4, t[3] + 1, 9, [[[0.5, bug, 20]]]);
  // the pool
  const half = rx * 1.05;
  for (let y = t[3] - 1; y < pit + 8; y++) {
    const q = (y - t[3]) / (pit - t[3]),
      hw = half * (0.7 + q * 0.5) + (fbm(y / 3, 4, 12, 2) - 0.5) * 16;
    for (let x = Math.floor(cx - hw); x < cx + hw; x++) {
      const d = Math.hypot(x - cx, (y - t[3]) * 5),
        n = fbm(x / (13 + q * 10), y * 0.9, 19, 2),
        near = clamp(1 - d / half);
      p.lev(x, y, gnd, 0.2 + near * 0.42 + (fbm(x / 20, y / 3, 15, 2) - 0.5) * 0.4);
      if (n > 0.56 - near * 0.12) p.set(x, y, wave.lo + mod(Math.round(-d / 6 + n * 20), wave.n));
    }
  }
  spray(e[0] + 2, e[1] - 2, t[3] + 1, 11 * k, 95, 1);
  // the ground in front, lit by the falls
  const gy = x =>
    pit +
    (fbm(x / 15, 9, 33, 3) - 0.5) * 7 * k -
    (Math.abs(x - cx) > half ? Math.min(46 * k, (Math.abs(x - cx) - half) * 0.3) : 0);
  const slab = (x, y) => {
    const q = (y - pit + 6) / (h - pit + 6),
      sy = Math.pow(clamp(q), 0.62) * 7,
      r = Math.floor(sy),
      sx = (x - cx) / (15 + 34 * clamp(q)) + hash(r, 2, 8) * 3 + 50,
      c = Math.floor(sx);
    return { v: hash(c, r, 12), a: sy - r, b: sx - c, q };
  };
  for (let x = 0; x < w; x++)
    for (let y = Math.floor(gy(x)); y < h; y++) {
      const s = slab(x, y),
        d = Math.hypot((x - cx) / (rx * 1.15), (y - pit) / (h - pit) / 0.95),
        lit = clamp(1 - d) ** 1.3;
      let v = lit * 1.02 + (s.v - 0.5) * 0.2 * (0.35 + lit) + (fbm(x / 6, y / 3, 27, 3) - 0.5) * 0.3 * (0.3 + lit);
      if (s.a < 0.16) v += 0.16 * lit;
      if (s.a > 0.86 || s.b < 0.05) v -= 0.2;
      if (y - gy(x) < 2) v += 0.12 + 0.2 * lit;
      p.lev(x, y, gnd, clamp(v) * (1 - clamp((y - h + 26 * k) / (22 * k)) * 0.9));
    }
  // two small tables and the key between them
  const T = k < 1 ? { w: 20, h: 15, d: 36 } : { w: 27, h: 21, d: shape === "tall" ? 54 : 66 },
    ty = pit + Math.round(5 * k);
  for (const sgn of [-1, 1]) glow(p, cx + sgn * T.d, ty + 1, Math.round(30 * k), 0.42, gl, (x, y) => y > t[3] + 2);
  for (let x = cx - T.d; x <= cx + T.d; x++) {
    const y = ty - (T.h >> 1) + Math.round(Math.sin(((x - cx + T.d) / (2 * T.d)) * Math.PI) * 7 * k);
    p.set(x, y, red.line);
    p.set(x, y + 1, red.mid);
  }
  for (const sgn of [-1, 1]) {
    const x0 = Math.round(cx + sgn * T.d - T.w / 2),
      y0 = ty - T.h;
    for (let j = 0; j < T.h; j++)
      for (let i = 0; i < T.w; i++) {
        const edge = i === 0 || j === 0 || i === T.w - 1 || j === T.h - 1,
          head = j < T.h * 0.3,
          col = i === Math.round(T.w / 3) || i === Math.round((T.w * 2) / 3),
          row = j === Math.round(T.h * 0.3) || j === Math.round(T.h * 0.65);
        p.set(
          x0 + i,
          y0 + j,
          edge ? red.hi : row || (col && !head) ? red.hi : head ? red.mid : j > T.h * 0.65 ? black.lo + 1 : red.lo,
        );
      }
    for (let j = 0; j < 9 * k; j++)
      for (let i = 0; i < T.w; i++)
        if (hash((x0 + i) >> 2, ty + j, 6) > 0.3 + j / 14) p.set(x0 + i, ty + 1 + j, gl.lo + mod(j + (i >> 2), gl.n));
  }
  // dark rocks and trees close to us
  const side = s => {
    for (let i = 0; i < 40; i++) {
      const a = hash(i, s, 3),
        m = Math.min(185, w * 0.4),
        x = cx + s * (m + (1 - a) * (w - cx - m + 8));
      pine(
        p,
        x,
        h - 6 + hash(i, 4, 9) * 10 - a * 16,
        (60 + hash(i, 9, 3) * 96 * (1 - a * 0.6)) * k,
        black.lo,
        hash(i, 2, 7) > 0.4 ? black.lo + 1 : null,
        13,
      );
    }
  };
  if (!L.left) {
    side(-1);
    side(1);
  } else side(1);
  for (let y = h - 22; y < h; y++)
    for (let x = 0; x < w; x++) if (bay(x, y) < ((y - h + 23) / 20) ** 1.4) p.set(x, y, 0);
  if (L.left)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < L.left + 70; x++)
        if (bay(x, y) < 1 - (x - L.left + 20 + (fbm(y / 16, 2, 5, 3) - 0.5) * 40) / 70) p.set(x, y, 0);
  return p;
}
/** The end of the page: a still lake at night, with the moon's path on the water. */
export function lake() {
  const w = 760,
    h = 250,
    hz = 138,
    mx = 380,
    p = new Pic(w, h);
  const sky = p.ramp(["#080d14", "#0a1526", "#102b42", "#1d5163", "#4a8a8f"], 16),
    far = p.ramp(["#123040", "#1f4b5a", "#346a74"], 7),
    mid = p.ramp(["#0a1722", "#112a38", "#1d4250"], 6),
    wood = p.ramp(["#070d15", "#0c1a25", "#1a3947"], 5),
    sea = p.ramp(["#080f18", "#0d1f2d", "#163b4b", "#2b6472"], 12);
  const gnd = p.ramp(["#080d14", "#0c1721", "#142a37", "#28535f", "#4f8f93"], 11),
    moonC = p.add(["#f4efdc", "#dbd7c2", "#b3bab0"]);
  const star = p.cycle(
    ["#eef6f4", "#a4c3c6", "#55808c", "#2a5060", "#2a5060", "#2a5060", "#55808c", "#a4c3c6", "#2a5060", "#2a5060"],
    3,
  );
  const shine = p.cycle(
      ["#f4efdc", "#c9d3c6", "#7fa9a8", "#3f7480", "#24505f", "#1a3f4f", "#1a3f4f", "#24505f", "#3f7480", "#7fa9a8"],
      7,
    ),
    rip = p.cycle(["#3f7e88", "#28576a", "#183c4c", "#122f3d", "#122f3d", "#122f3d", "#183c4c", "#28576a"], 5);
  const my = 92,
    mr = 17,
    at = (x, y) =>
      clamp(y / hz) ** 1.9 * 0.8 +
      (fbm(x / 80, y / 9, 15, 4) - 0.5) * 0.34 * clamp(y / hz) +
      0.5 * clamp(1 - Math.hypot(x - mx, y - my) / 90) ** 2;
  for (let y = 0; y < hz; y++) for (let x = 0; x < w; x++) p.lev(x, y, sky, at(x, y));
  for (let i = 0; i < 420; i++) {
    const x = hash(i, 1, 4) * w,
      y = 8 + hash(i, 2, 4) * hz * 0.7;
    if (Math.abs(x - mx) < 112 && y < 66) continue;
    const n = star.lo + ((hash(i, 3, 4) * star.n) | 0);
    p.set(x, y, n);
    if (hash(i, 4, 4) > 0.95)
      for (const [a, b] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        p.set(x + a, y + b, n);
  }
  for (let y = -mr; y <= mr; y++)
    for (let x = -mr; x <= mr; x++)
      if (Math.hypot(x, y) <= mr + 0.3) {
        const q = fbm((x + 50) / 8, (y + 50) / 8, 77, 3);
        p.set(mx + x, my + y, moonC.lo + (q > 0.58 ? 2 : q > 0.47 ? 1 : 0));
      }
  for (const [r, base, amp, sc, s, v] of [
    [far, hz - 4, 52, 90, 11, 0.62],
    [mid, hz, 34, 52, 29, 0.5],
  ])
    for (let x = 0; x < w; x++) {
      const d = Math.abs(x - mx) / (w / 2),
        top = base - amp * (0.18 + d) * (ridge(x / sc, 0, s, 4) * 1.5 - 0.5);
      for (let y = Math.ceil(top); y < hz; y++) p.lev(x, y, r, v + (rock(x, y, s, 11, 16) - 0.42) * 0.55);
    }
  for (let i = 0; i < 260; i++) {
    const x = hash(i, 1, 8) * w,
      d = Math.abs(x - mx) / (w / 2);
    if (d < 0.1) continue;
    pine(p, x, hz + 1, 5 + (8 + 22 * hash(i, 2, 8)) * d, wood.lo + (i & 1), wood.lo + 3, 8);
  }
  for (let y = hz; y < h; y++)
    for (let x = 0; x < w; x++) {
      const q = (y - hz) / (h - hz),
        n = fbm((x - mx) / (14 + q * 20) + 60, y * 0.8, 19, 2),
        d = Math.abs(x - mx) / (12 + q * 46);
      p.lev(x, y, sea, 0.62 - q * 0.5 + (n - 0.5) * 0.5);
      if (n > 0.6) p.set(x, y, rip.lo + mod(Math.round(n * 40 + y), rip.n));
      if (d < 1 && n > 0.36 + d * 0.3) p.set(x, y, shine.lo + mod(Math.round(n * 44 - y * 1.5), shine.n));
    }
  const bank = x => 214 + (fbm(x / 22, 5, 33, 3) - 0.5) * 10 - (Math.abs(x - mx) / (w / 2)) ** 2 * 44;
  for (let x = 0; x < w; x++)
    for (let y = Math.floor(bank(x)); y < h; y++) {
      const q = y - bank(x),
        lit = clamp(1 - Math.abs(x - mx) / 130);
      p.lev(
        x,
        y,
        gnd,
        clamp((q < 2 ? 0.3 + 0.45 * lit : 0.1 + 0.34 * lit) + (fbm(x / 5, y / 2.5, 27, 3) - 0.5) * 0.3 * (0.3 + lit)) *
          clamp((h - y) / 26),
      );
    }
  for (const s of [-1, 1])
    for (let i = 0; i < 46; i++) {
      const a = hash(i, s, 6),
        x = mx + s * (150 + a * 240);
      pine(p, x, bank(x) + 3, 26 + hash(i, 3, 6) * 46 + a * 50, wood.lo, hash(i, 2, 7) > 0.4 ? wood.lo + 1 : null, 13);
    }
  for (let y = h - 12; y < h; y++) for (let x = 0; x < w; x++) if (bay(x, y) < (y - h + 13) / 11) p.set(x, y, 0);
  return p;
}
