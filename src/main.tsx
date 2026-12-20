import { Agentation } from 'agentation';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArenaProvider } from './context/ArenaContext';
import App from './App';
import '@fontsource-variable/manrope';
import '@fontsource-variable/bricolage-grotesque';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ArenaProvider>
      <App />
    </ArenaProvider>
    {import.meta.env.DEV && <Agentation className="arena-feedback" endpoint="http://127.0.0.1:4748" />}
  </StrictMode>
);
