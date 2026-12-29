// Loads the shared website styles and mounts AyuMitra in the browser.

import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import '@fontsource/instrument-serif/latin-400.css';
import 'ayu-heading-font.css';
import './styles/tailwind.css';
import './styles/mobile.css';
import { App } from './app/App';

// This kind of router lets the profile page ask about unsaved changes before someone leaves it.
const router = createBrowserRouter([{ path: '*', element: <App /> }]);

createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />);
