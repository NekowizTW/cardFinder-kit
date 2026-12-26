import React from 'react';

// lucide icons: sliders-horizontal, rotate-ccw, arrow-up, plus
const PATHS = {
  filters: ['M21 4h-7', 'M10 4H3', 'M21 12h-9', 'M8 12H3', 'M21 20h-5', 'M12 20H3', 'M14 2v4', 'M8 10v4', 'M16 18v4'],
  reset: ['M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8', 'M3 3v5h5'],
  top: ['m5 12 7-7 7 7', 'M12 19V5'],
  more: ['M5 12h14', 'M12 5v14'],
};

export function Icon({ name }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {PATHS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

// Floating button at the bottom right of narrow screens, where the filter panel is folded away; opening it
// shows the actions above it. Wide screens show the panel and a plain back-to-top button instead.
export default function SpeedDial({ onFilters, onReset, onTop }) {
  const [open, setOpen] = React.useState(false);
  const actions = [
    { key: 'filters', label: '篩選條件', run: onFilters },
    { key: 'reset', label: '清除篩選', run: onReset },
    { key: 'top', label: '回到頂端', run: onTop },
  ];
  return (
    <div className={`kit-fx-dial${open ? ' open' : ''}`}>
      {open ? (
        <ul>
          {actions.map((a) => (
            <li key={a.key}>
              <span className="kit-fx-dial-label">{a.label}</span>
              <button
                type="button"
                className="kit-fx-dial-action"
                aria-label={a.label}
                onClick={() => {
                  setOpen(false);
                  a.run();
                }}
              >
                <Icon name={a.key} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <button type="button" className="kit-fx-dial-main" aria-expanded={open} aria-label={open ? '收起動作' : '更多動作'} onClick={() => setOpen(!open)}>
        <Icon name="more" />
      </button>
    </div>
  );
}
