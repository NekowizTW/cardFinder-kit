import React from 'react';

import {
  Link, Outlet, ScrollRestoration, useLocation, useMatches,
} from 'react-router-dom';

const ExternalIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    <polyline points="15 3 21 3 21 9" />
    <line x1="10" x2="21" y1="14" y2="3" />
  </svg>
);

const LINKS = [
  { label: '卡片搜尋器', href: 'https://nekowiztw.github.io/cardFinder/#/' },
  { label: '黑貓wikia', href: 'https://nekowiz.fandom.com/zh' },
];

// cardFinder's side-menu layout (Pure.css "side-menu"), with the menu state and page title kept in React
// instead of the inline script of cardFinder's index.html.
export default function Layout({ tools }) {
  const [open, setOpen] = React.useState(false);
  const handle = useMatches().map((m) => m.handle).filter(Boolean).at(-1) ?? {};
  const title = handle.title ?? '';
  const { pathname } = useLocation();
  const active = open ? ' active' : '';

  React.useEffect(() => {
    document.title = `黑貓${title}器 - cardFinder-kit`;
  }, [title]);

  return (
    <div id="layout" className={active.trim()}>
      <ScrollRestoration />
      <a href="#menu" id="menuLink" className={`menu-link${active}`} aria-label="選單" onClick={(e) => { e.preventDefault(); setOpen(!open); }}>
        <span />
      </a>
      <div id="menu" className={active.trim()}>
        <div className="pure-menu">
          <a className="pure-menu-heading" href="http://nekowiztw.github.io/">NekowizTW</a>
          <ul className="pure-menu-list">
            {tools.map((t) => (
              <li key={t.path} className={`pure-menu-item${pathname === t.path ? ' pure-menu-selected menu-item-divided' : ''}`}>
                <Link to={t.path} className="pure-menu-link" onClick={() => setOpen(false)}>{t.title}</Link>
              </li>
            ))}
            {LINKS.map((l) => (
              <li key={l.href} className="pure-menu-item">
                <a className="pure-menu-link" href={l.href} target="_blank" rel="noreferrer">
                  {l.label}
                  {' '}
                  <ExternalIcon />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div id="main" onClick={() => open && setOpen(false)}>
        <div className="header">
          <h1>
            黑貓
            <span id="page-title">{title}</span>
            器
          </h1>
        </div>
        <div className={`content${handle.wide ? ' content-wide' : ''}`}>
          <Outlet />
        </div>
        <div className="footer">
          <div className="legal pure-g">
            <div className="pure-u-1">
              <p className="legal-license">圖示資料衍生自黑貓 wikia（Fandom），遵照其授權；截圖只在瀏覽器內處理，不會上傳。</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
