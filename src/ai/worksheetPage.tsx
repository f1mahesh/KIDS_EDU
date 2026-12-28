import { House } from 'lucide-react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { WorksheetMaker } from './WorksheetMaker';
import { SchoolProjectIdeas } from './SchoolProjectIdeas';
import { StoryStudio } from './StoryStudio';
import '../index.css';
import '../playroom.css';
import './studio.css';

const form = document.getElementById('worksheet-form')!;
const page = form.dataset.page;
const group = page === 'pictures' || page === 'practice' ? page : undefined;
const titles = {
  pictures: 'Picture Creation',
  practice: 'Puzzles & School Practice',
  projects: 'School Project Ideas',
  stories: 'Story Studio'
};
const standalonePage = page === 'projects' || page === 'stories' ? page : group;
const content = page === 'projects' ? <SchoolProjectIdeas />
  : page === 'stories' ? <StoryStudio /> : <WorksheetMaker group={group} />;

createRoot(form).render(
  <StrictMode>
    {standalonePage ? <div className="ps-app">
      <header className="ps-top"><div className="ps-top-inner">
        <a className="ps-control ps-home-button" href="./#playroom-worksheets" aria-label="Back to AI Activity Maker">
          <House aria-hidden="true"/>AI Activity Maker
        </a>
      </div></header>
      <main className="ps-content"><div className="ai-studio">
        <h1 className="ps-room-title">{titles[standalonePage]}</h1>
        {content}
      </div></main>
    </div> : content}
  </StrictMode>
);
