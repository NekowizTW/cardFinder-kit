import React from 'react';

import { createHashRouter, RouterProvider } from 'react-router-dom';

import Layout from './components/Layout';
import Screenshot from './views/Screenshot';

// Each tool is one route; `title` fills the header 「黑貓＿＿器」 and the menu entry, as in cardFinder.
// wide: the page needs more than cardFinder's 800 px content column (side-by-side preview and result tables).
export const TOOLS = [
  { path: '/', title: '隊伍辨識', wide: true, element: <Screenshot /> },
];

const router = createHashRouter([
  {
    path: '/',
    element: <Layout tools={TOOLS} />,
    children: TOOLS.map(({
      path, title, wide, element,
    }) => (path === '/' ? { index: true, element, handle: { title, wide } } : { path, element, handle: { title, wide } })),
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
