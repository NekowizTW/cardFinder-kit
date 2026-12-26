import React from 'react';

import { createPortal } from 'react-dom';

import { dragFrame, hitTest, initialFrame } from '../../screenshot/lib/cropframe.mjs';
import { drawPreview } from '../../screenshot/preview';

const rect = (a, b) => ({
  x: Math.min(a[0], b[0]),
  y: Math.min(a[1], b[1]),
  w: Math.abs(b[0] - a[0]),
  h: Math.abs(b[1] - a[1]),
});

// Full-screen focus-frame editor (mobile-style crop): the screenshot is fitted to the screen, the
// page cannot scroll underneath, and the handles stay on screen. 「加一個框」 starts a frame around the
// confident icons (or the whole image); drag edges / corners inward, drag inside to move. A mouse
// can also drag on empty space to draw a frame; touch cannot (fat-finger slips). Touch radius ~28
// CSS px.
export default function FrameEditor({
  bmp, result, regions: initial, start = null,
  flip: initialFlip, n: initialN, propSwap: initialPropSwap,
  onCancel, onDone,
}) {
  const W = bmp.width;
  const H = bmp.height;
  const [regions, setRegions] = React.useState(() => (
    initial.length ? initial.map((r) => ({ ...r })) : [start ?? initialFrame(result.icons, W, H)]));
  const [active, setActive] = React.useState(regions.length - 1);
  const [drawing, setDrawing] = React.useState(null);
  const [flip, setFlip] = React.useState(initialFlip);
  const [propSwap, setPropSwap] = React.useState(initialPropSwap);
  const [n, setN] = React.useState(initialN);
  const [scale, setScale] = React.useState(0); // canvas CSS scale: a new size redraws the canvas
  const canvas = React.useRef(null);
  const stage = React.useRef(null);
  const drag = React.useRef(null); // { mode, start, r0, index } | { draw: start }

  React.useLayoutEffect(() => {
    const fit = () => {
      const k = Math.min(stage.current.clientWidth / W, stage.current.clientHeight / H);
      canvas.current.style.width = `${Math.floor(W * k)}px`;
      canvas.current.style.height = `${Math.floor(H * k)}px`;
      setScale(k);
    };
    document.body.classList.add('kit-editing');
    window.addEventListener('resize', fit);
    fit();
    return () => {
      window.removeEventListener('resize', fit);
      document.body.classList.remove('kit-editing');
    };
  }, [W, H]);

  React.useEffect(() => {
    drawPreview(canvas.current, bmp, result, regions, drawing, active, 1200);
  }, [bmp, result, regions, drawing, active, scale]);

  const pxPerCss = () => W / canvas.current.getBoundingClientRect().width;
  const toImg = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
  };

  const down = (e) => {
    const p = toImg(e);
    const tol = (e.pointerType === 'mouse' ? 12 : 28) * pxPerCss();
    const order = [active, ...regions.map((_, i) => i).reverse()]
      .filter((i, j, a) => i >= 0 && a.indexOf(i) === j);
    drag.current = null;
    for (const i of order) {
      const mode = hitTest(regions[i], p, tol);
      if (mode) {
        setActive(i);
        drag.current = {
          mode, start: p, r0: { ...regions[i] }, index: i,
        };
        break;
      }
    }
    if (!drag.current && e.pointerType === 'mouse') drag.current = { draw: p };
    if (drag.current) {
      canvas.current.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const p = toImg(e);
    if (d.draw) {
      setDrawing(rect(d.draw, p));
      return;
    }
    const dx = p[0] - d.start[0];
    const dy = p[1] - d.start[1];
    const next = dragFrame(d.r0, d.mode, dx, dy, W, H, 24 * pxPerCss());
    setRegions((rs) => rs.map((r, i) => (i === d.index ? next : r)));
  };
  const up = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.draw) return;
    const r = rect(d.draw, toImg(e));
    setDrawing(null);
    if (r.w > 12 && r.h > 12) {
      setRegions((rs) => [...rs, r]);
      setActive(regions.length);
    }
  };
  const addFrame = () => {
    setRegions((rs) => [...rs, initialFrame(rs.length ? [] : result.icons, W, H)]);
    setActive(regions.length);
  };

  return createPortal(
    <div className="kit-editor">
      <div ref={stage} className="kit-stage">
        <canvas
          ref={canvas}
          onPointerCancel={up}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
        />
      </div>
      <div className="kit-tools">
        <span className="kit-hint">拖框的四邊／四角往內縮到罩住頭像；框鬆一點沒關係，盡量不要切到頭像外框</span>
        <label className="kit-flipopt" htmlFor="kit-editor-n" title="每個框裡的頭像數；0＝自動找">
          固定張數
          <input
            className="kit-editor-n"
            id="kit-editor-n"
            max="10"
            min="0"
            onChange={(e) => setN(Math.max(0, Math.min(10, +e.target.value || 0)))}
            type="number"
            value={n}
          />
          （0＝自動）
        </label>
        <label className="kit-flipopt" htmlFor="kit-editor-flip">
          <input
            checked={flip}
            id="kit-editor-flip"
            onChange={(e) => setFlip(e.target.checked)}
            type="checkbox"
          />
          法則反轉（人物圖上下顛倒）
        </label>
        <label className="kit-flipopt" htmlFor="kit-editor-propswap">
          <input
            checked={propSwap}
            id="kit-editor-propswap"
            onChange={(e) => setPropSwap(e.target.checked)}
            type="checkbox"
          />
          屬性反轉（主副屬性對調）
        </label>
        <button onClick={addFrame} type="button">加一個框</button>
        <button
          type="button"
          onClick={() => {
            setRegions([]);
            setActive(-1);
          }}
        >
          清除
        </button>
        <button onClick={onCancel} type="button">取消</button>
        <button
          className="kit-done"
          onClick={() => onDone(regions, flip, n, propSwap)}
          type="button"
        >
          完成並辨識
        </button>
      </div>
    </div>,
    document.body,
  );
}
