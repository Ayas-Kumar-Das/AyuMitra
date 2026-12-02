// Loads the shared website styles and mounts AyuMitra in the browser.

import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/instrument-serif/latin-400.css';
import 'ayu-heading-font.css';
import './styles/tailwind.css';
import './styles/mobile.css';
import { App } from './app/App';

createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
