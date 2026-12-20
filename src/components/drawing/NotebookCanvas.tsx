import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { inks, paperPoint, type PaperSize, type Point, type Stroke, type Tool } from './notebook';

function paint(ctx: CanvasRenderingContext2D, { tool, width, points }: Stroke, resolution: number) {
  const pencil = tool === 'Pencil';
  const marker = tool === 'Highlighter';
  const size = tool === 'Eraser' ? width * 4 : marker ? width * 3 : width;
  ctx.save();
  ctx.scale(resolution, resolution);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = tool === 'Eraser' ? 'destination-out' : 'source-over';
  ctx.strokeStyle = ctx.fillStyle = inks[tool];
  ctx.globalAlpha = marker ? .5 : 1;
  ctx.lineWidth = size;
  const [x, y] = points[0];
  ctx.beginPath();
  if (points.length === 1) {
    ctx.arc(x, y, size * (pencil ? .36 : .5), 0, 2 * Math.PI);
    ctx.fill();
  } else {
    ctx.moveTo(x, y);
    for (let i = 1; i < points.length; i++) {
      const [px, py] = points[i - 1];
      const [nx, ny, pressure] = points[i];
      const last = i === points.length - 1;
      const endX = last ? nx : (px + nx) / 2;
      const endY = last ? ny : (py + ny) / 2;
      ctx.quadraticCurveTo(px, py, endX, endY);
      // Graphite varies with stylus pressure. Pens lay down an even line.
      if (pencil) {
        ctx.lineWidth = size * (.36 + .74 * pressure);
        ctx.strokeStyle = `hsl(225 7% ${48 - 28 * pressure}%)`;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(endX, endY);
      }
    }
    if (!pencil) ctx.stroke();
  }
  ctx.restore();
}

type ActiveStroke = { pointer: number | 'keyboard'; stroke: Stroke };

export function NotebookCanvas({ strokes, tool, width, size, onWrite }: {
  strokes: Stroke[]; tool: Tool; width: number; size: PaperSize; onWrite: (stroke: Stroke) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const backing = useRef<HTMLCanvasElement>(null);
  const active = useRef<ActiveStroke | null>(null);
  const justDrawn = useRef<Stroke | null>(null);
  const [cursor, setCursor] = useState<Point | null>(null);
  const resolution = Math.min(2, 2400 / Math.max(size.width, size.height));

  useLayoutEffect(() => {
    const ctx = canvas.current!.getContext('2d')!;
    active.current = null;
    const sameSize = backing.current?.width === ctx.canvas.width && backing.current.height === ctx.canvas.height;
    if (!sameSize) backing.current = null;
    if (sameSize && justDrawn.current === strokes.at(-1)) {
      justDrawn.current = null;
      return;
    }
    justDrawn.current = null;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (const stroke of strokes) paint(ctx, stroke, resolution);
  }, [strokes, size.width, size.height, resolution]);

  function start(pointer: ActiveStroke['pointer'], point: Point) {
    if (active.current) return;
    // Keep a copy of the existing ink so only the current line needs repainting
    // during movement. This also keeps highlighter strokes evenly translucent.
    const surface = canvas.current!;
    if (!backing.current) {
      backing.current = document.createElement('canvas');
      backing.current.width = surface.width;
      backing.current.height = surface.height;
    }
    const snapshot = backing.current.getContext('2d')!;
    snapshot.globalCompositeOperation = 'copy';
    snapshot.drawImage(surface, 0, 0);
    const stroke = { tool, width, points: [point] };
    active.current = { pointer, stroke };
    paint(surface.getContext('2d')!, stroke, resolution);
  }

  function draw(point: Point) {
    const current = active.current;
    if (!current) return;
    const [x, y] = current.stroke.points.at(-1)!;
    if (point[0] === x && point[1] === y) return;
    current.stroke.points.push(point);
    const ctx = canvas.current!.getContext('2d')!;
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.drawImage(backing.current!, 0, 0);
    paint(ctx, current.stroke, resolution);
  }

  function finish(pointer: ActiveStroke['pointer']) {
    const current = active.current;
    if (!current || current.pointer !== pointer) return;
    active.current = null;
    justDrawn.current = current.stroke;
    onWrite(current.stroke);
  }

  function point(e: PointerEvent<HTMLCanvasElement>) {
    return paperPoint(e.clientX, e.clientY, e.pointerType === 'pen' ? e.pressure : .5,
      e.currentTarget.getBoundingClientRect(), size);
  }

  function keyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const steps: Record<string, number[]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const position: Point = cursor ?? [80, 65, .5];
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (event.repeat) return;
      if (active.current) finish('keyboard');
      else start('keyboard', position);
    } else if (steps[event.key]) {
      event.preventDefault();
      const [dx, dy] = steps[event.key];
      const step = event.shiftKey ? 12 : 3;
      const next: Point = [Math.max(0, Math.min(size.width, position[0] + dx * step)),
        Math.max(0, Math.min(size.height, position[1] + dy * step)), .5];
      setCursor(next);
      if (active.current?.pointer === 'keyboard') draw(next);
    }
  }

  return <>
    <canvas ref={canvas} width={size.width * resolution} height={size.height * resolution}
      tabIndex={0} aria-label="Writing area. Use the arrow keys to move and Space to start or stop writing."
      onFocus={() => setCursor([80, 65, .5])} onKeyDown={keyDown}
      onBlur={() => { finish('keyboard'); setCursor(null); }}
      onPointerDown={event => {
        if (event.button !== 0 || active.current) return;
        event.preventDefault();
        setCursor(null);
        event.currentTarget.setPointerCapture(event.pointerId);
        start(event.pointerId, point(event));
      }}
      onPointerMove={event => { if (active.current?.pointer === event.pointerId) draw(point(event)); }}
      onPointerUp={event => {
        if (active.current?.pointer !== event.pointerId) return;
        draw(point(event));
        finish(event.pointerId);
      }}
      onLostPointerCapture={event => finish(event.pointerId)} onPointerCancel={event => finish(event.pointerId)}
    />
    {cursor && <span className="nb-cursor" style={{ left: `${100 * cursor[0] / size.width}%`,
      top: `${100 * cursor[1] / size.height}%` }} aria-hidden="true" />}
  </>;
}
