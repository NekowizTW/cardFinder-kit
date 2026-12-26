// Image primitives shared by the browser and Node: RGBA pixels in, integral-image area sampling
// out. An "image" here is { w, h, data } with data = RGBA bytes (canvas ImageData layout).

// Largest side the pipeline works on; bigger screenshots are area-downscaled first (keeps Uint32
// sums safe).
export const MAX_SIDE = 2600;

// Per-channel integral image (RGB) with (w+1) x (h+1) entries. Uint32 holds 255 * 2600 * 2600
// without overflow.
export function integral({ w, h, data }) {
  const W = w + 1;
  const S = [0, 1, 2].map(() => new Uint32Array(W * (h + 1)));
  for (let c = 0; c < 3; c++) {
    const s = S[c];
    for (let y = 0; y < h; y++) {
      let row = 0;
      const o = y * w * 4 + c;
      const a = y * W;
      const b = (y + 1) * W;
      for (let x = 0; x < w; x++) {
        row += data[o + 4 * x];
        s[b + x + 1] = s[a + x + 1] + row;
      }
    }
  }
  return { w, h, S };
}

// Integral at a fractional point (exact for piecewise-constant pixels).
function at(s, W, x, y) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const a = s[y0 * W + x0];
  if (!fx && !fy) return a;
  const b = fx ? s[y0 * W + x0 + 1] : a;
  const c = fy ? s[(y0 + 1) * W + x0] : a;
  let d = fx ? b : c;
  if (fx && fy) d = s[(y0 + 1) * W + x0 + 1];
  return a + fx * (b - a) + fy * (c - a) + fx * fy * (d - b - c + a);
}

// Area-average RGB of region [fx0,fx1) x [fy0,fy1) (fractions of the box x, y, s) on a gw x gh
// grid. Returns Float32Array(gw * gh * 3), interleaved RGB.
export function sampleBox(
  ii,
  x,
  y,
  s,
  [fx0, fy0, fx1, fy1],
  gw,
  gh,
  out = new Float32Array(gw * gh * 3),
) {
  const { w, h, S } = ii;
  const W = w + 1;
  const X0 = x + fx0 * s;
  const Y0 = y + fy0 * s;
  const cw = ((fx1 - fx0) * s) / gw;
  const ch = ((fy1 - fy0) * s) / gh;
  const cl = (v, m) => Math.min(m, Math.max(0, v));
  for (let j = 0; j < gh; j++) {
    let ya = cl(Y0 + j * ch, h);
    let yb = cl(Y0 + (j + 1) * ch, h);
    if (yb - ya < 0.01) {
      if (yb >= h) ya = yb - 0.01;
      else yb = ya + 0.01;
    }
    for (let i = 0; i < gw; i++) {
      let xa = cl(X0 + i * cw, w);
      let xb = cl(X0 + (i + 1) * cw, w);
      if (xb - xa < 0.01) {
        if (xb >= w) xa = xb - 0.01;
        else xb = xa + 0.01;
      }
      const A = (xb - xa) * (yb - ya);
      const o = (j * gw + i) * 3;
      for (let c = 0; c < 3; c++) {
        const t = S[c];
        const boxSum = at(t, W, xb, yb) - at(t, W, xa, yb) - at(t, W, xb, ya) + at(t, W, xa, ya);
        out[o + c] = boxSum / A;
      }
    }
  }
  return out;
}

// Area-resample a rectangle [x, y, rw, rh] of the image to ow x oh RGB bytes (used for downscaling
// and crops).
export function resampleRect(ii, [x, y, rw, rh], ow, oh) {
  const v = sampleBox(ii, x, y, rw, [0, 0, 1, rh / rw], ow, oh);
  const out = new Uint8Array(ow * oh * 3);
  for (let i = 0; i < v.length; i++) out[i] = Math.round(v[i]);
  return out;
}

// RGB triplets -> RGBA image object.
export function rgbToImage(rgb, w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; i < w * h; i++, j += 3) {
    data[4 * i] = rgb[j];
    data[4 * i + 1] = rgb[j + 1];
    data[4 * i + 2] = rgb[j + 2];
    data[4 * i + 3] = 255;
  }
  return { w, h, data };
}

// Working copy of a screenshot: downscaled to MAX_SIDE if needed, with integral image and grey
// plane. scale = original px per working px (boxes are reported in working px and multiplied back
// by the caller).
export function prepare(image) {
  let img = image;
  let scale = 1;
  if (Math.max(image.w, image.h) > MAX_SIDE) {
    scale = Math.max(image.w, image.h) / MAX_SIDE;
    const w = Math.round(image.w / scale);
    const h = Math.round(image.h / scale);
    img = rgbToImage(resampleRect(integral(image), [0, 0, image.w, image.h], w, h), w, h);
  }
  const { w, h, data } = img;
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    gray[i] = 0.299 * data[4 * i] + 0.587 * data[4 * i + 1] + 0.114 * data[4 * i + 2];
  }
  return {
    w, h, data, gray, ii: integral(img), scale,
  };
}

// Per-channel z-normalisation of interleaved RGB.
export function znorm(v) {
  const o = new Float32Array(v.length);
  for (let c = 0; c < 3; c++) {
    let s = 0;
    let s2 = 0;
    let n = 0;
    for (let i = c; i < v.length; i += 3) {
      s += v[i];
      s2 += v[i] * v[i];
      n++;
    }
    const m = s / n;
    const sd = Math.sqrt(Math.max(s2 / n - m * m, 1));
    for (let i = c; i < v.length; i += 3) o[i] = (v[i] - m) / sd;
  }
  return o;
}

export const mean = (v) => {
  let s = 0;
  for (const t of v) s += t;
  return s / v.length;
};
export const mad = (a, b) => {
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  return d / a.length;
};
