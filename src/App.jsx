import React from 'react';

import { createHashRouter, RouterProvider } from 'react-router-dom';

import Layout from './components/Layout';
import Effects from './views/Effects';
import Screenshot from './views/Screenshot';

// Each tool is one route; `title` fills the header 「黑貓＿＿器」 and the menu entry, as in cardFinder.
// wide: the page needs more than cardFinder's 800 px content column (side-by-side preview and
// result tables). legal: the footer line, where the page's data comes from and what happens to the
// user's input.
const TOOLS = [
  {
    path: '/',
    title: '隊伍辨識',
    wide: true,
    element: <Screenshot />,
    legal: '圖示資料衍生自黑貓 wikia（Fandom），遵照其授權；截圖只在瀏覽器內處理，不會上傳。',
  },
  {
    path: '/effects',
    title: '效果篩選',
    wide: true,
    element: <Effects />,
    legal: '卡片資料與技能敘述來自黑貓 wikia（Fandom），依 CC BY-SA 授權使用；效果由規則自動解析，未經人工審核。',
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
