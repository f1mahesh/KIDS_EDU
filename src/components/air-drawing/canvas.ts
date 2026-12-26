import { getKidApp } from '../../types/kidapp';
import { cameraFrame, trackHands } from '../handTracking';
import { Drawing, drawingTips, type Mark, type Point } from './drawing';

export function controlsFor(board: Drawing, ready = false, keyboard = false) {
  return {
    limit: board.limit, color: board.color, size: board.size, paused: board.paused,
    count: board.pens.size, empty: board.empty, canUndo: board.canUndo, ready, keyboard
  };
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const keyboardPen = -1;

export function mountCanvas(
  board: Drawing, canvas: HTMLCanvasElement, video: HTMLVideoElement, cursors: HTMLDivElement,
  camera: boolean, signal: AbortSignal, update: (state: ReturnType<typeof controlsFor>) => void,
  fallback: () => void
) {
  const ctx = canvas.getContext('2d')!;
  const rings = Array.from(cursors.children) as HTMLElement[];
  const detect = camera && trackHands(getKidApp()!, video, signal, fallback);
  let width = 0, height = 0, frame = 0, ready = false, keyboard = false;
  let pointer = { x: .5, y: .5 };
  let lastCount = -1;
  board.paused = false;

  function paint({ from, to, color, width: thickness, aspect }: Mark) {
    // Fit each gesture to the new canvas without stretching it on rotation.
    const w = Math.min(width, height * aspect), h = w / aspect;
    const x = (width - w) / 2, y = (height - h) / 2;
    ctx.beginPath();
    ctx.moveTo(x + from.x * w, y + from.y * h);
    ctx.lineTo(x + to.x * w, y + to.y * h);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.stroke();
  }

  function repaint() {
    ctx.clearRect(0, 0, width, height);
    board.replay(paint);
  }

  function refresh(force = false) {
    let i = 0;
    function ring(at: Point, color: string) {
      const el = rings[i++];
      el.hidden = false;
      el.style.color = color;
      el.style.transform = 'translate(' + at.x * width + 'px,' + at.y * height + 'px)';
    }
    for (const pen of board.pens.values()) ring(pen.at, pen.color);
    if (keyboard && !board.pens.size) ring(pointer, '#fff');
    while (i < rings.length) rings[i++].hidden = true;
    if (force || lastCount !== board.pens.size) {
      lastCount = board.pens.size;
      update(controlsFor(board, ready, keyboard));
    }
  }

  function lift() {
    board.pens.clear();
    refresh(true);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    board.aspect = width / height;
    const scale = Math.min(2, devicePixelRatio);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.lineCap = 'round';
    repaint();
    lift();
  }

  function draw(id: number, point: Point) {
    const mark = board.move(id, point, camera);
    if (mark) paint(mark);
  }

  function edit(action: 'undo' | 'clear') {
    board[action]();
    // Give camera players a chance to move away from the controls.
    if (camera) board.paused = true;
    repaint();
    refresh(true);
  }

  function change(settings: Partial<Pick<Drawing, 'limit' | 'paused' | 'color' | 'size'>>) {
    Object.assign(board, settings);
    lift();
  }

  if (detect) {
    const track = (now: number) => {
      frame = requestAnimationFrame(track);
      if (!width || !height || document.hidden || document.body.classList.contains('motion-rules-open') || board.paused) {
        if (board.pens.size) lift();
        return;
      }
      const hands = detect(now);
      if (!hands) {
        if (board.pens.size) lift();
        return;
      }
      if (!ready) {
        ready = true;
        refresh(true);
      }
      const bounds = cameraFrame(width, height, video);
      const tips = drawingTips(hands, now, board.limit, board.pens);
      for (const id of board.pens.keys()) if (!tips.has(id)) board.pens.delete(id);
      for (const [id, point] of tips) {
        draw(id, {
          x: (bounds.x + bounds.width * point.x) / width,
          y: (bounds.y + bounds.height * point.y) / height
        });
      }
      if (tips.size || lastCount) refresh();
    }
    frame = requestAnimationFrame(track);
  } else {
    function trace(event: PointerEvent) {
      const rect = canvas.getBoundingClientRect();
      draw(event.pointerId, {
        x: clamp((event.clientX - rect.left) / width),
        y: clamp((event.clientY - rect.top) / height)
      });
      refresh();
    }
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || board.paused) return;
      event.preventDefault();
      if (keyboard) {
        keyboard = false;
        board.pens.delete(keyboardPen);
        refresh(true);
      }
      if (board.pens.size >= board.limit) return;
      canvas.setPointerCapture(event.pointerId);
      trace(event);
    }, { signal });
    canvas.addEventListener('pointermove', event => {
      if (board.pens.has(event.pointerId)) trace(event);
    }, { signal });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      canvas.addEventListener(name, event => {
        if (board.pens.delete(event.pointerId)) refresh();
      }, { signal });
    }
    canvas.addEventListener('focus', () => { keyboard = true; refresh(true); }, { signal });
    canvas.addEventListener('blur', () => { keyboard = false; board.pens.delete(keyboardPen); refresh(true); }, { signal });
    canvas.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey) {
        if (event.key.toLowerCase() === 'z') {
          event.preventDefault();
          edit('undo');
        }
        return;
      }
      if (event.key === ' ') {
        if (!event.repeat && !board.pens.delete(keyboardPen)) draw(keyboardPen, pointer);
      } else {
        const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
        const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
        if (!dx && !dy) return;
        pointer = { x: clamp(pointer.x + dx * 9 / width), y: clamp(pointer.y + dy * 9 / height) };
        if (board.pens.has(keyboardPen)) draw(keyboardPen, pointer);
      }
      event.preventDefault();
      keyboard = true;
      refresh(true);
    }, { signal });
  }

  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  resize();
  document.addEventListener('visibilitychange', lift, { signal });
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    observer.disconnect();
    board.pens.clear();
  }, { once: true });
  return { change, edit };
}
