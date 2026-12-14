import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WorksheetMaker } from './WorksheetMaker';
import { SchoolProjectIdeas } from './SchoolProjectIdeas';
import '../index.css';
import '../playroom.css';
import './studio.css';

const form = document.getElementById('worksheet-form')!;
const page = form.dataset.page;
const group = page === 'pictures' || page === 'practice' ? page : undefined;
const titles = {
  pictures: 'Picture Creation',
  practice: 'Puzzles & School Practice',
  projects: 'School Project Ideas'
};
const content = page === 'projects' ? <SchoolProjectIdeas /> : <WorksheetMaker group={group} />;

createRoot(form).render(
  <StrictMode>
    {group || page === 'projects' ? <div className="ps-app">
      <header className="ps-top"><div className="ps-top-inner">
        <a className="ps-brand" href="./#playroom-worksheets" aria-label="Back to AI Worksheet Maker">
          <span aria-hidden="true">‹</span><span>PlaySpark</span>
        </a>
      </div></header>
      <main className="ps-content"><div className="ai-studio">
        <h1 className="ps-room-title">{titles[group ?? 'projects']}</h1>
        {content}
      </div></main>
    </div> : content}
  </StrictMode>
);
