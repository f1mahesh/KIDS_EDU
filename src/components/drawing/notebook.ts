export const practice = [
  { word: 'cat', picture: '🐱' }, { word: 'dog', picture: '🐶' },
  { word: 'sun', picture: '☀️' }, { word: 'hat', picture: '🎩' },
  { word: 'pig', picture: '🐷' }, { word: 'bed', picture: '🛏️' },
  { word: 'Aa Bb Cc', picture: '🔤' }, { word: 'play', picture: '⚽' }
];

export const inks = {
  Pencil: '#50535b', Blue: '#245ed3', Green: '#138357', Red: '#d83746',
  Purple: '#8543c6', Highlighter: '#ffd132', Eraser: '#ffffff'
};
export const widths = { Fine: 3, Medium: 6, Thick: 11 };
export type Tool = keyof typeof inks;
export type Point = [x: number, y: number, pressure: number];
export type Stroke = { tool: Tool; width: number; points: Point[] };
export type Paper = 'Lines' | 'Grid' | 'Blank';
export type Sheet = { paper: Paper; strokes: Stroke[] };
type Change = Stroke | 'clear';
export type Page = { paper: Paper; history: Change[]; redo: Change[] };

export function visibleInk(history: Change[]): Stroke[] {
  return history.slice(history.lastIndexOf('clear') + 1) as Stroke[];
}

export function edit(page: Page, action: Change | Paper | 'undo' | 'redo'): Page {
  const { history, redo } = page;
  if (action === 'undo') {
    if (!history.length) return page;
    return { ...page, history: history.slice(0, -1), redo: [...redo, history.at(-1)!] };
  }
  if (action === 'redo') {
    if (!redo.length) return page;
    return { ...page, history: [...history, redo.at(-1)!], redo: redo.slice(0, -1) };
  }
  if (typeof action === 'string' && action !== 'clear') return { ...page, paper: action };
  return { ...page, history: [...history, action], redo: [] };
}

export type PaperSize = { width: number; height: number };
export const standardPaper = { width: 804, height: 450 };
// Bound a page even if the device is repeatedly rotated and written on at each edge.
const maxEdge = 2400;

// Extend the page into spare screen space without stretching the letters. Keep
// any part the child wrote on when returning to a smaller window or printing.
export function fitPaper(strokes: Stroke[], space?: PaperSize): PaperSize {
  let { width, height } = standardPaper;
  for (const stroke of strokes) {
    if (stroke.tool === 'Eraser') continue;
    for (const [x, y] of stroke.points) {
      width = Math.min(maxEdge, Math.max(width, Math.ceil(x)));
      height = Math.min(maxEdge, Math.max(height, Math.ceil(y)));
    }
  }
  if (!space?.width || !space.height) {
    return { width: width > standardPaper.width ? width + 20 : width,
      height: Math.ceil(height / 150) * 150 };
  }
  const scale = Math.min(space.width / width, space.height / height);
  return { width: Math.min(maxEdge, Math.round(space.width / scale)),
    height: Math.min(maxEdge, Math.round(space.height / scale)) };
}

// Store points in paper coordinates, independent of screen size and pixel density.
export function paperPoint(x: number, y: number, pressure: number, bounds: DOMRect, size = standardPaper): Point {
  const project = (ratio: number, length: number) => Math.round(Math.max(0, Math.min(1, ratio)) * length * 10) / 10;
  return [project((x - bounds.left) / bounds.width, size.width),
    project((y - bounds.top) / bounds.height, size.height),
    pressure ? Math.round(pressure * 100) / 100 : .5];
}

export function readPage(key: string): Page {
  const raw = localStorage.getItem(key);
  if (!raw) return { paper: 'Lines', history: [], redo: [] };
  const sheet: Sheet = JSON.parse(raw);
  if (!['Lines', 'Grid', 'Blank'].includes(sheet.paper) || !Array.isArray(sheet.strokes) ||
      !sheet.strokes.every(s => Object.hasOwn(inks, s.tool) && Number.isFinite(s.width) &&
        Array.isArray(s.points) && s.points.length && s.points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)))) {
    throw new Error('Invalid notebook page');
  }
  return { paper: sheet.paper, history: sheet.strokes, redo: [] };
}

export function savePage(key: string, page: Page) {
  // Cleared ink is recoverable via Undo in the open notebook, but not kept on disk.
  const sheet: Sheet = { paper: page.paper, strokes: visibleInk(page.history) };
  localStorage.setItem(key, JSON.stringify(sheet));
}
