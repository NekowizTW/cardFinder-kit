import React from 'react';

import Busy from '../../components/Busy';
import CardFinderLinks from './CardFinderLinks';
import FrameEditor from './FrameEditor';
import ResultTable from './ResultTable';
import { drawPreview } from '../../screenshot/preview';
import { call } from '../../screenshot/recognizer';
import { pickKey, pickedTeams, teamJson } from '../../screenshot/teams.mjs';

const SCREEN = {
  edit: '編組隊伍', detail: '通關隊伍詳情', list: '通關隊伍一覽', pages: '持有卡列表', other: '其他（依列分組）', manual: '手動框選',
};

// One screenshot: preview with the found icons, manual focus frames, result tables, cardFinder links and JSON.
// run = { regions, flip }: the options of the analysis on screen; changing it re-runs the worker.
export default function ShotCard({
  file, layout, onRemove,
}) {
  const [bmp, setBmp] = React.useState(null);
  const [run, setRun] = React.useState({ regions: [], flip: false });
  const [n, setN] = React.useState(0);
  const [out, setOut] = React.useState({ busy: Date.now() }); // { busy: start ms } | { error } | { result }
  const [picks, setPicks] = React.useState({});
  const [editing, setEditing] = React.useState(null); // null | { flip }: the editor and its 法則反轉 default
  const preview = React.useRef(null);
  const fixedN = run.regions.length ? n : 0; // 固定張數 only applies to frames

  React.useEffect(() => {
    let live = true;
    let bitmap = null;
    createImageBitmap(file).then((b) => {
      bitmap = b;
      if (live) setBmp(b); else b.close();
    });
    return () => { live = false; bitmap?.close(); };
  }, [file]);

  React.useEffect(() => {
    let live = true;
    setOut({ busy: Date.now() });
    const regions = run.regions.map((r) => (fixedN > 0 ? { ...r, n: fixedN } : r));
    const msg = regions.length ? { layout: 'auto', regions } : { layout };
    call({ type: 'analyze', blob: file, flip: run.flip, ...msg }).then((res) => {
      if (!live) return;
      setOut(res.error ? { error: res.error } : { result: res.result });
      setPicks({});
    });
    return () => { live = false; };
  }, [file, layout, run, fixedN]);

  const { result } = out;
  const teams = React.useMemo(() => (result ? pickedTeams(result, picks) : []), [result, picks]);
  const json = React.useMemo(() => (result ? JSON.stringify(teamJson(result, teams), null, 1) : ''), [result, teams]);

  React.useEffect(() => {
    // the screenshot shows as soon as it is decoded; the icon boxes follow with the result
    if (bmp && preview.current) drawPreview(preview.current, bmp, result ?? { icons: [] }, run.regions);
  }, [bmp, result, run.regions]);

  const setFlip = (flip) => setRun((r) => ({ ...r, flip }));
  // most icons unconfident: maybe a battle screenshot under 法則反轉 (art upside down). Flipping alone rarely helps
  // there because the locator also misses the icons on a battle screen, so the offer opens the frame editor flipped.
  const doubtful = result && !run.flip && result.icons.length > 0
    && result.icons.filter((o) => o.level === 'low' || o.level === 'none').length * 2 >= result.icons.length;
  const pick = (team, slot, i) => setPicks((p) => ({ ...p, [pickKey(team, slot)]: i }));
  const t = result?.timing;
  const hasNum = (k) => teams.some((tm) => tm.members.some((m) => k in m));
  const cols = ['hp', 'atk', 'cost'].filter(hasNum);

  return (
    <div className="kit-shot">
      <div className="kit-shot-head">
        <span className="kit-shot-name">{file.name || '貼上的圖片'}</span>
        <button type="button" className="pure-button button-error button-small" onClick={onRemove}>✕ 移除</button>
      </div>
      <div className="kit-shot-side">
        <div className={`kit-preview-wrap${out.busy ? ' busy' : ''}`}>
          <canvas ref={preview} className="kit-preview" onClick={() => result && setEditing({ flip: run.flip })} />
        </div>
        <div className="small kit-manual">
          沒抓到或抓錯時：點圖或按「框選」，在全螢幕畫面把框縮到罩住頭像。
          <div className="kit-btns">
            <button type="button" className="pure-button button-small" disabled={!result} onClick={() => setEditing({ flip: run.flip })}>框選</button>
            <button type="button" className="pure-button button-small" disabled={!run.regions.length} onClick={() => setRun((r) => ({ ...r, regions: [] }))}>清除框</button>
          </div>
          <label htmlFor={`flip-${file.name}`} className="kit-flip" title="戰鬥中的法則反轉：人物圖上下顛倒、外框不變">
            <input id={`flip-${file.name}`} type="checkbox" checked={run.flip} onChange={(e) => setFlip(e.target.checked)} />
            {' 法則反轉（人物圖上下顛倒）'}
          </label>
          <label htmlFor={`n-${file.name}`}>
            固定張數
            {' '}
            <input id={`n-${file.name}`} type="number" className="kit-n" min="0" max="10" value={n} onChange={(e) => setN(+e.target.value)} />
          </label>
          （0＝自動找）
          {run.regions.length ? ` 已框 ${run.regions.length} 個` : ''}
        </div>
      </div>
      <div className="kit-result">
        {out.busy && (
          <p>
            <Busy since={out.busy}>{run.regions.length ? '依框選重新辨識中…' : '辨識中…'}</Busy>
            <span className="small">　多張截圖會依序處理</span>
          </p>
        )}
        {out.error && <p>{`失敗：${out.error}`}</p>}
        {result && bmp && (
          <>
            <div className="kit-meta">
              {`${result.size.join('×')} · 判定版面：`}
              <b>{SCREEN[result.screen]}</b>
              {` · ${result.icons.length} 個頭像 · 解碼 ${t.decodeMs} ms、定位 ${t.locateMs} ms、辨識 ${t.identifyMs} ms、數字 ${t.digitsMs} ms（合計 ${t.decodeMs + t.totalMs} ms）`}
            </div>
            {doubtful && (
              <div className="kit-flip-hint">
                多數頭像信心偏低。如果是戰鬥中「法則反轉」的截圖（人物圖上下顛倒），請框住隊伍頭像，並以翻轉後辨識：
                {' '}
                <button type="button" className="pure-button button-warning button-small" onClick={() => setEditing({ flip: true })}>框選並開啟法則反轉</button>
              </div>
            )}
            <p className="small">認錯的卡可在「卡片」的下拉選單改選其他候選卡。</p>
            {teams.map((tm) => (
              <React.Fragment key={tm.team}>
                <ResultTable bmp={bmp} result={result} team={tm} cols={cols} many={teams.length > 1} picks={picks} onPick={pick} />
                <CardFinderLinks result={result} team={tm} />
              </React.Fragment>
            ))}
            <p><button type="button" className="pure-button button-small" onClick={() => navigator.clipboard.writeText(json)}>複製 JSON</button></p>
            <textarea className="kit-json" readOnly value={json} />
          </>
        )}
      </div>
      {editing && (
        <FrameEditor
          bmp={bmp}
          result={result}
          regions={run.regions}
          flip={editing.flip}
          onCancel={() => setEditing(null)}
          onDone={(regions, flip) => { setEditing(null); setRun({ regions, flip }); }}
        />
      )}
    </div>
  );
}
