import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadSetup } from './later';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

/**
 * Right after the first paint, fetch everything that isn't on the first screen and start the file
 * reader. From then on the page needs no network at all, which is what the privacy promise means.
 */
requestAnimationFrame(() =>
  setTimeout(() => {
    void loadSetup();
    void import('./import/client').then(({ startWorker }) => startWorker()).catch(() => undefined);
    // Fonts load only when first used, so ask for both files now.
    void document.fonts.load('16px "Martian Mono Variable"');
    void document.fonts.load('16px "Instrument Sans Variable"');
  }, 0),
);
