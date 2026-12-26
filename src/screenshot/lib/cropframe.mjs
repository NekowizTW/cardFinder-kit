// Crop-frame geometry for the manual focus boxes (pure; image px). Mobile-style editing: a frame
// with draggable edges and corners, shrunk inward from a generous start, instead of drawing a box
// from scratch.

const EDGES = {
  n: [0, 1, 0, 0], s: [0, 0, 0, 1], w: [1, 0, 0, 0], e: [0, 0, 1, 0],
}; // [left, top, right, bottom]

// Which part of frame r is under point p? tol = touch radius in image px. Corners win over edges,
// edges over inside.
export function hitTest(r, [px, py], tol) {
  const L = r.x;
  const T = r.y;
  const R = r.x + r.w;
  const B = r.y + r.h;
  const near = (a, b) => Math.abs(a - b) <= tol;
  const inX = px >= L - tol && px <= R + tol;
  const inY = py >= T - tol && py <= B + tol;
  if (!inX || !inY) return null;
  const side = (p, lo, hi, a, b) => {
    if (near(p, lo)) return a;
    return near(p, hi) ? b : '';
  };
  const v = side(py, T, B, 'n', 's');
  const h = side(px, L, R, 'w', 'e');
  if (v || h) return v + h;
  return px > L && px < R && py > T && py < B ? 'move' : null;
}

// Frame after dragging `mode` by (dx, dy) from the frame r0 at drag start; clamped to the image,
// never thinner than min.
export function dragFrame(r0, mode, dx, dy, W, H, min = 24) {
  let L = r0.x;
  let T = r0.y;
  let R = r0.x + r0.w;
  let B = r0.y + r0.h;
  if (mode === 'move') {
    const mx = Math.max(-L, Math.min(W - R, dx));
    const my = Math.max(-T, Math.min(H - B, dy));
    return { ...r0, x: L + mx, y: T + my };
  }
  for (const c of mode) {
    const [l, t, r, b] = EDGES[c];
    if (l) L = Math.max(0, Math.min(R - min, L + dx));
    if (r) R = Math.min(W, Math.max(L + min, R + dx));
    if (t) T = Math.max(0, Math.min(B - min, T + dy));
    if (b) B = Math.min(H, Math.max(T + min, B + dy));
  }
  return {
    ...r0, x: L, y: T, w: R - L, h: B - T,
  };
}

// Starting frame: around the confident icons (padded by half an icon) if there are any, else the
// whole image inset 3%. icons: [{ level, refined: [x, y, s] }] in image px.
export function initialFrame(icons, W, H) {
  const good = icons.filter((o) => o.level === 'high');
  if (!good.length) {
    return {
      x: W * 0.03, y: H * 0.03, w: W * 0.94, h: H * 0.94,
    };
  }
  const s = Math.max(...good.map((o) => o.refined[2]));
  const pad = s * 0.5;
  const L = Math.max(0, Math.min(...good.map((o) => o.refined[0])) - pad);
  const T = Math.max(0, Math.min(...good.map((o) => o.refined[1])) - pad);
  const R = Math.min(W, Math.max(...good.map((o) => o.refined[0] + o.refined[2])) + pad);
  const B = Math.min(H, Math.max(...good.map((o) => o.refined[1] + o.refined[2])) + pad);
  return {
    x: L, y: T, w: R - L, h: B - T,
  };
}
