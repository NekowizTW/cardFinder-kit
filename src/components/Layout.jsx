import React from 'react';

import {
  Link, Outlet, ScrollRestoration, useLocation, useMatches,
} from 'react-router-dom';

import ExternalIcon from './ExternalIcon';

const LINKS = [
  { label: '卡片搜尋器', href: 'https://nekowiztw.github.io/cardFinder/#/' },
  { label: '黑貓wikia', href: 'https://nekowiz.fandom.com/zh' },
];

// cardFinder's side-menu layout (Pure.css "side-menu"), with the menu state and page title kept in
// React instead of the inline script of cardFinder's index.html.
const itemClass = (selected) => (
  `pure-menu-item${selected ? ' pure-menu-selected menu-item-divided' : ''}`
);

export default function Layout({ tools }) {
  const [open, setOpen] = React.useState(false);
  const handle = useMatches().map((m) => m.handle).filter(Boolean).at(-1) ?? {};
  const title = handle.title ?? '';
  const { pathname } = useLocation();
  const active = open ? ' active' : '';

  // Tab title: {功能}-cardFinder-kit-NekowizTW, the same pattern as cardFinder
  // ({功能}-cardFinder-NekowizTW).
  React.useEffect(() => {
    document.title = [title, 'cardFinder-kit', 'NekowizTW'].filter(Boolean).join('-');
  }, [title]);

  return (
    <div className={active.trim()} id="layout">
      <ScrollRestoration />
      <a
        aria-label="選單"
        className={`menu-link${active}`}
        href="#menu"
        id="menuLink"
        onClick={(e) => {
          e.preventDefault();
          setOpen(!open);
        }}
      >
        <span />
      </a>
      <div className={active.trim()} id="menu">
        <div className="pure-menu">
          <a className="pure-menu-heading" href="http://nekowiztw.github.io/">NekowizTW</a>
          <ul className="pure-menu-list">
            {tools.map((t) => (
              <li
                key={t.path}
                className={itemClass(pathname === t.path)}
              >
                <Link
                  className="pure-menu-link"
                  onClick={() => setOpen(false)}
                  to={t.path}
                >
                  {t.title}
                </Link>
              </li>
            ))}
            {LINKS.map((l) => (
              <li key={l.href} className="pure-menu-item">
                <a className="pure-menu-link" href={l.href} rel="noreferrer" target="_blank">
                  {l.label}
                  {' '}
                  <ExternalIcon />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {/* A tap on the page closes the menu on narrow screens; the menu button does the same for
          the keyboard. */}
      <div id="main" onClick={() => open && setOpen(false)} role="presentation">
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
              <p className="legal-license">{handle.legal}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
