import '@fontsource/cinzel/latin-500.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-700.css';
import './index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';

// Broken content fails loudly while developing. The same checks run in the test suite.
if (import.meta.env.DEV) {
  void import('./content/schema').then(({ validateContent }) => {
    const errors = validateContent();
    if (errors.length > 0) throw new Error(`Invalid content:\n${errors.join('\n')}`);
  });
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
