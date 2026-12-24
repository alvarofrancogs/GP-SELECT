import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import '@fontsource-variable/archivo/wdth.css';
import { App } from './App';
import { preloadPublicPage } from './lib/publicPages';
import './styles/tokens.css';
import './styles/global.css';
import './styles/scenes.css';
// Shared by most pages, and here so that each page's own stylesheet always comes after them. Imported by the pages,
// the build loaded them last: their general rules won and cropped the catalogue's photographs.
import './styles/select.css';
import './styles/interiors.css';

// A data router (instead of <BrowserRouter>) so the admin editor can block navigation with unsaved changes.
const router = createBrowserRouter([{
  path: '*', element: <App />,
  // Wait for the destination's JS and CSS before committing navigation. The current page stays in place;
  // on a direct visit the hidden server content remains until the complete layout can mount.
  loader: async ({ request }) => { await preloadPublicPage(new URL(request.url).pathname); return null; },
  // Nothing to show while the first loader runs; an empty element (null is read as missing) keeps React Router quiet.
  hydrateFallbackElement: <></>,
}]);

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
