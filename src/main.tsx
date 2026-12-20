import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ArenaProvider } from './context/ArenaContext';
import App from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ArenaProvider>
      <App />
    </ArenaProvider>
  </StrictMode>
);
