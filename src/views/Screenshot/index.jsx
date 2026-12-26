import React from 'react';

import '../../assets/scss/screenshot.scss';
import Busy from '../../components/Busy';
import { call, samplesUrl } from '../../screenshot/recognizer';
import ShotCard from './ShotCard';

const images = (files) => [...files].filter((f) => f.type.startsWith('image/'));

function statusText(r) {
  if (r.error) return `資料載入失敗（${r.error}）。`;
  const {
    icons, binBytes, fetchMs, parseMs, built, digits,
  } = r.info;
  const size = (binBytes / 1048576).toFixed(1);
  const digitsNote = digits ? '已載入' : '沒有（不讀數字）';
  return `頭像資料庫：${icons} 張最終型態頭像，${size} MiB（下載 ${fetchMs} ms、解析 ${parseMs} ms），`
    + `建立於 ${built.slice(0, 10)}；數字範本${digitsNote}`;
}

export default function Screenshot() {
  const [status, setStatus] = React.useState(null); // null while the icon DB loads
  const [samples, setSamples] = React.useState([]);
  const [layout, setLayout] = React.useState('auto');
  const [shots, setShots] = React.useState([]); // newest first: { key, file, layout }
  const [over, setOver] = React.useState(false);
  // eslint-disable-next-line react/hook-use-state -- the page's start time never changes
  const [loadStart] = React.useState(() => Date.now());
  const opts = React.useRef({ layout });
  React.useEffect(() => {
    opts.current = { layout };
  }, [layout]);

  const add = React.useCallback((files) => {
    const list = images(files).map((file) => ({
      key: `${Date.now()}-${Math.random()}`, file, ...opts.current,
    }));
    if (list.length) setShots((s) => [...list.reverse(), ...s]);
  }, []);

  React.useEffect(() => {
    call({ type: 'init' }).promise.then((r) => setStatus(statusText(r)));
    fetch(samplesUrl()).then((r) => (r.ok ? r.json() : [])).then(setSamples).catch(() => {});
    const onPaste = (e) => add(e.clipboardData.files);
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [add]);

  const loadSample = async (s) => {
    const blob = await (await fetch(samplesUrl(s.file))).blob();
    add([new File([blob], s.file, { type: blob.type })]);
  };

  return (
    <div className="screenshot-page">
      <form className="pure-form kit-bar" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="kit-layout">
          版面
          {' '}
          <select id="kit-layout" onChange={(e) => setLayout(e.target.value)} value={layout}>
            <option value="auto">自動（編組隊伍／通關隊伍一覽／詳情）</option>
            <option value="pages">持有卡列表（固定 5×3 格）</option>
            <option value="battle">戰鬥畫面（自己框選隊伍頭像）</option>
          </select>
        </label>
        <input
          multiple
          accept="image/*"
          type="file"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = '';
          }}
        />
        {shots.length > 0 && (
          <button
            className="pure-button button-error button-small"
            onClick={() => setShots([])}
            type="button"
          >
            全部移除
          </button>
        )}
        {samples.map((s) => (
          <button
            key={s.file}
            className="pure-button button-small"
            onClick={() => loadSample(s)}
            title={s.note ?? ''}
            type="button"
          >
            範例：
            {s.label}
          </button>
        ))}
      </form>
      <p className="kit-status">{status ?? <Busy since={loadStart}>載入頭像資料庫（約 6.5 MiB）…</Busy>}</p>
      <div
        className={`kit-drop${over ? ' over' : ''}`}
        onDragLeave={() => setOver(false)}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          add(e.dataTransfer.files);
        }}
      >
        把截圖拖到這裡，或直接貼上（Ctrl+V）
      </div>
      {shots.map((s) => (
        <ShotCard
          key={s.key}
          file={s.file}
          layout={s.layout}
          onRemove={() => setShots((all) => all.filter((x) => x.key !== s.key))}
        />
      ))}
      <p className="small">右邊的 wiki 頭像從 Fandom 的圖片 CDN 載入，只用來目視比對。</p>
    </div>
  );
}
