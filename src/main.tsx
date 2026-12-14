import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { registerJungleExplorer } from './jungle/register';
import { registerSpaceExplorer } from './space/register';
import { registerRooftopRescue } from './rooftop/register';
import './index.css';

registerJungleExplorer();
registerSpaceExplorer();
registerRooftopRescue();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
