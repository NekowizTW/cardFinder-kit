// Canvas drawing for the result preview and the frame editor.
// regions: focus frames (image px); drag: a frame being drawn; active: index of the frame being edited (gets handles).
export function drawPreview(canvas, bmp, result, regions = [], drag = null, active = -1, maxW = 680) {
  const k = Math.min(1, maxW / bmp.width);
  canvas.width = Math.round(bmp.width * k); canvas.height = Math.round(bmp.height * k);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const all = drag ? [...regions, drag] : regions;
  if (all.length) {
    // darken everything outside the frames: that is what the locator sees (outside painted black)
    ctx.beginPath(); ctx.rect(0, 0, canvas.width, canvas.height);
    for (const r of all) ctx.rect(r.x * k, r.y * k, r.w * k, r.h * k);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)'; ctx.fill('evenodd');
  }
  ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.strokeStyle = '#1e64d0';
  for (const r of all) ctx.strokeRect(r.x * k, r.y * k, r.w * k, r.h * k);
  ctx.setLineDash([]);
  const r = regions[active];
  if (r) {
    // handles: corners and edge midpoints, sized for fingers (scaled to the displayed canvas size)
    const css = canvas.getBoundingClientRect().width || canvas.width, hs = Math.max(8, 14 * canvas.width / css);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1e64d0'; ctx.lineWidth = 2;
    const L = r.x * k, T = r.y * k, R = (r.x + r.w) * k, B = (r.y + r.h) * k, mx = (L + R) / 2, my = (T + B) / 2;
    for (const [x, y] of [[L, T], [mx, T], [R, T], [R, my], [R, B], [mx, B], [L, B], [L, my]]) {
      ctx.fillRect(x - hs / 2, y - hs / 2, hs, hs); ctx.strokeRect(x - hs / 2, y - hs / 2, hs, hs);
    }
  }
  ctx.lineWidth = 2; ctx.font = `${Math.max(12, Math.round(18 * k * 2))}px sans-serif`;
  for (const o of result.icons) {
    const [x, y, s] = o.refined.map((v) => v * k);
    ctx.strokeStyle = { high: '#1a8f3c', mid: '#d19a00', low: '#e05a00', none: '#888' }[o.level];
    ctx.strokeRect(x, y, s, s);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillText(`${o.team}-${o.slot}`, x + 3, y + s - 4);
  }
}

export function cropCanvas(canvas, bmp, box, size = 112) {
  canvas.width = canvas.height = size;
  const [x, y, s] = box;
  canvas.getContext('2d').drawImage(bmp, x, y, s, s, 0, 0, size, size);
}
