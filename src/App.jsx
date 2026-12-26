import React from 'react';

import { createHashRouter, RouterProvider } from 'react-router-dom';

import Layout from './components/Layout';
import Screenshot from './views/Screenshot';

// Each tool is one route; `title` fills the header 「黑貓＿＿器」 and the menu entry, as in cardFinder.
// wide: the page needs more than cardFinder's 800 px content column (side-by-side preview and result tables).
// legal: the footer line, where the page's data comes from and what happens to the user's input.
export const TOOLS = [
  {
    path: '/', title: '隊伍辨識', wide: true, element: <Screenshot />,
    legal: '圖示資料衍生自黑貓 wikia（Fandom），遵照其授權；截圖只在瀏覽器內處理，不會上傳。',
  },
];

const router = createHashRouter([
  {
    path: '/',
    element: <Layout tools={TOOLS} />,
    children: TOOLS.map(({
      path, element, ...handle
    }) => (path === '/' ? { index: true, element, handle } : { path, element, handle })),
  },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
