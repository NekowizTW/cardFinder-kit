// Canvas drawing for the result preview and the frame editor.
// regions: focus frames (image px); drag: a frame being drawn; active: index of the frame being
// edited (gets handles). box: frame colour; text: label colour, lighter so it reads on the dark
// label plate
const LEVEL_COLOR = {
  high: { box: '#1a8f3c', text: '#6fe09a' },
  mid: { box: '#d19a00', text: '#ffd24d' },
  low: { box: '#e05a00', text: '#ff9a52' },
  none: { box: '#888', text: '#ddd' },
};

export function drawPreview(
  canvas,
  bmp,
  result,
  regions = [],
  drag = null,
  active = -1,
  maxW = 680,
) {
  const k = Math.min(1, maxW / bmp.width);
  canvas.width = Math.round(bmp.width * k);
  canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const all = drag ? [...regions, drag] : regions;
  if (all.length) {
    // darken everything outside the frames: that is what the locator sees (outside painted black)
    ctx.beginPath();
    ctx.rect(0, 0, canvas.width, canvas.height);
    for (const r of all) ctx.rect(r.x * k, r.y * k, r.w * k, r.h * k);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fill('evenodd');
  }
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#1e64d0';
  for (const r of all) ctx.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k);
  ctx.setLineDash([]);
  const r = regions[active];
  if (r) {
    // handles: corners and edge midpoints, sized for fingers (scaled to the displayed canvas size)
    const css = canvas.getBoundingClientRect().width || canvas.width;
    const hs = Math.max(8, (14 * canvas.width) / css);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#1e64d0';
    ctx.lineWidth = 2;
    const L = r.x * k;
    const T = r.y * k;
    const R = (r.x + r.w) * k;
    const B = (r.y + r.h) * k;
    const mx = (L + R) / 2;
    const my = (T + B) / 2;
    for (const [x, y] of [[L, T], [mx, T], [R, T], [R, my], [R, B], [mx, B], [L, B], [L, my]]) {
      ctx.fillRect(x - hs / 2, y - hs / 2, hs, hs);
      ctx.strokeRect(x - hs / 2, y - hs / 2, hs, hs);
    }
  }
  const size = Math.max(12, Math.round(18 * k * 2));
  ctx.font = `bold ${size}px sans-serif`;
  ctx.textBaseline = 'alphabetic';
  for (const o of result.icons) {
    const [x, y, s] = o.refined.map((v) => v * k);
    const { box, text } = LEVEL_COLOR[o.level];
    ctx.lineWidth = 2;
    ctx.strokeStyle = box;
    ctx.strokeRect(x, y, s, s);
    // label "team-slot": near-opaque dark plate with a border in the box colour, so it reads on
    // bright art and stays distinct from the translucent dark mask outside the focus frames
    const label = `${o.team}-${o.slot}`;
    const pad = Math.round(size * 0.2);
    const w = ctx.measureText(label).width + pad * 2;
    const h = size + pad;
    const lx = x + 2;
    const ly = y + s - h - 2;
    ctx.fillStyle = 'rgba(17, 17, 17, 0.88)';
    ctx.fillRect(lx, ly, w, h);
    ctx.lineWidth = 1;
    ctx.strokeRect(lx + 0.5, ly + 0.5, w - 1, h - 1);
    ctx.fillStyle = text;
    ctx.fillText(label, lx + pad, ly + h - pad * 0.9 - size * 0.12);
  }
}

export function cropCanvas(canvas, bmp, box, size = 112) {
  canvas.width = size;
  canvas.height = size;
  const [x, y, s] = box;
  canvas.getContext('2d').drawImage(bmp, x, y, s, s, 0, 0, size, size);
}
