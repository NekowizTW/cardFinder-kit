import React from 'react';

import ReactDOM from 'react-dom/client';

// Pure.css (same version as cardFinder) bundled instead of loaded from a CDN: no third-party request on page load
import 'purecss/build/pure-min.css';
import 'purecss/build/grids-responsive-min.css';
import App from './App';
import './assets/scss/main.scss';
import './assets/scss/side-menu.scss';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
