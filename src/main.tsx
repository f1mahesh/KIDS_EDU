import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerJungleExplorer } from './jungle/register';
import './index.css';

registerJungleExplorer();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
