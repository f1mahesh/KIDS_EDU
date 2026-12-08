import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WorksheetMaker } from './WorksheetMaker';
import '../index.css';
import '../playroom.css';
import './studio.css';

createRoot(document.getElementById('worksheet-form')!).render(
  <StrictMode>
    <WorksheetMaker />
  </StrictMode>
);
