import { echoAge, echoCapacity, type StudioSettings } from './settings';

type Context = CanvasRenderingContext2D;
type Frame = CanvasImageSource & { width: number; height: number };

export function canvas2d(width = 1, height = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas is unavailable');
  return context;
}

function drawCover(ctx: Context, image: Frame, width: number, height: number, flip = false) {
  const scale = Math.max(width / image.width, height / image.height);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  ctx.save();
  if (flip) {
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(image, (image.width - sourceWidth) / 2, (image.height - sourceHeight) / 2,
    sourceWidth, sourceHeight, 0, 0, width, height);
  ctx.restore();
}

export class EchoFrames {
  private frames: Context[] = [];
  private next = 0;
  private length = 0;

  push(frame: HTMLCanvasElement) {
    // The pool grows on demand. At 4:3, a full history is about 16 MB of pixels.
    const scale = Math.min(1, 300 / Math.max(frame.width, frame.height));
    const width = Math.max(1, Math.round(frame.width * scale));
    const height = Math.max(1, Math.round(frame.height * scale));
    const ctx = this.frames[this.next] ??= canvas2d(width, height);
    if (ctx.canvas.width !== width) ctx.canvas.width = width;
    if (ctx.canvas.height !== height) ctx.canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(frame, 0, 0, width, height);
    this.next = (this.next + 1) % echoCapacity;
    this.length = Math.min(echoCapacity, this.length + 1);
  }

  get(age: number) {
    if (age <= 0 || !this.length) return undefined;
    const index = (this.next - 1 - Math.min(age, this.length - 1) + echoCapacity) % echoCapacity;
    return this.frames[index].canvas;
  }

  clear() {
    for (const { canvas } of this.frames) canvas.width = canvas.height = 1;
    this.frames = [];
    this.next = this.length = 0;
  }
}

type Placement = { x: number; baseline: number; height: number; flip: boolean; step: number; original: boolean };

export function clonePositions(settings: StudioSettings, width: number, height: number, aspect: number) {
  const { count, layout } = settings;
  const back = layout === 'pyramid' && count > 1 ? Math.ceil((count - 1) * .55) : 0;
  const front = count - back;
  const positions: Placement[] = [];
  const usableWidth = width * .85;

  function row(size: number, behind: boolean) {
    if (!size) return;
    const middle = behind ? (size - 1) / 2 : Math.floor((size - 1) / 2);
    const spacing = usableWidth / Math.max(size, 2 * (size - 1 - middle) + .4);
    for (let i = 0; i < size; i++) {
      const offset = i - middle;
      const original = !behind && offset === 0;
      const scale = original ? 1 : behind ? .70 : .85;
      positions.push({
        x: width / 2 + offset * spacing,
        baseline: height * (behind ? .67 : original ? .99 : .95),
        height: Math.min(height * .87, spacing * 2.5 / aspect) * scale,
        // For an odd group the side pairs face opposite ways across the center.
        flip: layout === 'mirror' && !original && (size % 2 === 0 ? (i + middle) % 2 === 1 : (i % 2 === 1) !== (offset > 0)),
        step: 0,
        original,
      });
    }
  }

  row(back, true);
  const backRow = positions.length;
  row(front, false);
  const nearToFar = [...positions].sort((a, b) => Number(b.original) - Number(a.original)
    || Math.abs(a.x - width / 2) - Math.abs(b.x - width / 2));
  nearToFar.forEach((position, step) => { position.step = step; });
  // Paint the back row first and the undelayed lead last.
  return [...positions.slice(0, backRow), ...positions.slice(backRow).sort((a, b) => b.step - a.step)];
}

const stars = Array.from({ length: 95 }, (_, i) => ({
  x: ((i * 367 + 39) % 947) / 947, y: ((i * 577 + 87) % 1039) / 1039, r: i % 9 === 0 ? 2 : .85,
}));

function ellipse(ctx: Context, x: number, y: number, rx: number, ry: number, color: string | CanvasGradient) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function glow(ctx: Context, w: number, h: number, x: number, y: number, radius: number, tint: string) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, tint);
  gradient.addColorStop(1, 'transparent');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, w, h);
}

export function paintBackdrop(ctx: Context, backdrop: StudioSettings['backdrop'], time: number, photo?: HTMLCanvasElement,
  room?: HTMLCanvasElement, flip = false) {
  const { width: w, height: h } = ctx.canvas;
  const image = backdrop === 'photo' ? photo : backdrop === 'none' ? room : undefined;
  if (image) {
    drawCover(ctx, image, w, h, backdrop === 'none' && flip);
    return;
  }

  const shade = ctx.createLinearGradient(0, 0, w * .25, h);
  const palette = {
    studio: ['#17143d', '#262056'], peach: ['#ffded3', '#f4a18b'], aurora: ['#162556', '#262060'],
    space: ['#101230', '#282253'], neon: ['#201237', '#28185f'], park: ['#c1edcf', '#73cab1'],
  };
  const [top, bottom] = backdrop === 'photo' || backdrop === 'none' ? palette.studio : palette[backdrop];
  shade.addColorStop(0, top);
  shade.addColorStop(1, bottom);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  if (backdrop === 'park') {
    ellipse(ctx, w * .22, h * .23, h * .08, h * .08, '#fff1b5');
    ellipse(ctx, w * .12, h * 1.14, w * .86, h * .56, '#67ae93');
    ellipse(ctx, w * .83, h * 1.09, w * .72, h * .38, '#8cd37e');
    return;
  }
  if (backdrop === 'peach') return;
  if (backdrop === 'space') {
    glow(ctx, w, h, w * .76, h * .66, w * .6, '#735bc46b');
    for (const star of stars) ellipse(ctx, star.x * w, star.y * h, star.r * w / 750, star.r * w / 750, '#e5dfff');
    return;
  }
  if (backdrop === 'aurora') {
    const drift = Math.sin(time / 3500) * .14;
    glow(ctx, w, h, w * (.25 + drift), h * .32, w * .58, '#2cdebda6');
    glow(ctx, w, h, w * (.87 - drift), h * .65, w * .62, '#bd70efb8');
    return;
  }

  const neon = backdrop === 'neon';
  glow(ctx, w, h, w / 2, h * .66, Math.max(w * .48, h * .60), neon ? '#b249db94' : '#574bb7a6');
  ctx.lineWidth = Math.max(1, w / 1000);
  ctx.strokeStyle = neon ? '#fd9bfa69' : '#a59af244';
  for (const radius of [.35, .42, .50]) {
    ctx.beginPath();
    ctx.ellipse(w / 2, h * .81, w * radius, h * radius * .40, 0, 0, 2 * Math.PI);
    ctx.stroke();
  }
  if (neon) {
    for (const x of [.08, .18, .82, .92]) {
      ctx.beginPath();
      ctx.moveTo(w * .5, h * .62);
      ctx.lineTo(w * x, h);
      ctx.stroke();
    }
  }
}

export function previewFigure() {
  // An illustrated stand-in lets the controls preview the layout before camera permission.
  const ctx = canvas2d(472, 472);
  ctx.scale(2, 2);
  const colors = ['#a99af9', '#efe8ff', '#80e2ce'];
  const figures = colors.map((color) => {
    ctx.clearRect(0, 0, 236, 236);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = color;
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.moveTo(102, 115);
    ctx.lineTo(76, 118);
    ctx.lineTo(43, 84);
    ctx.moveTo(134, 111);
    ctx.lineTo(157, 94);
    ctx.lineTo(172, 54);
    ctx.moveTo(111, 161);
    ctx.lineTo(100, 199);
    ctx.moveTo(126, 161);
    ctx.lineTo(139, 199);
    ctx.stroke();
    ellipse(ctx, 118, 74, 19, 19, color);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(92, 101, 52, 67, 22);
    ctx.fill();
    ctx.fillStyle = '#29235d';
    ctx.beginPath();
    ctx.moveTo(120, 116);
    ctx.lineTo(112, 132);
    ctx.lineTo(120, 132);
    ctx.lineTo(116, 146);
    ctx.lineTo(128, 127);
    ctx.lineTo(120, 127);
    ctx.closePath();
    ctx.fill();
    const copy = canvas2d(472, 472);
    copy.drawImage(ctx.canvas, 0, 0);
    return copy.canvas;
  });
  return figures;
}

export function paintClones(ctx: Context, settings: StudioSettings, cutout: HTMLCanvasElement | undefined,
  figures: HTMLCanvasElement[], history: EchoFrames, mirrorCamera: boolean, room: boolean) {
  const source = cutout ?? figures[0];
  for (const clone of clonePositions(settings, ctx.canvas.width, ctx.canvas.height, source.width / source.height)) {
    if (room && clone.original) continue; // The live room already includes the lead.
    const age = echoAge(clone.step, settings.count, settings.delay);
    const frame = cutout
      ? (settings.echo ? history.get(age) : undefined) ?? cutout
      : figures[clone.original ? 1 : clone.x < ctx.canvas.width / 2 ? 0 : 2];
    const width = clone.height * source.width / source.height;
    ctx.save();
    ctx.translate(clone.x, clone.baseline - clone.height);
    if (clone.flip !== (Boolean(cutout) && mirrorCamera)) ctx.scale(-1, 1);
    ctx.drawImage(frame, -width / 2, 0, width, clone.height);
    ctx.restore();
  }
}

export function paintMagic(ctx: Context, elapsed: number, reducedMotion: boolean) {
  const progress = elapsed / 1350;
  const { width: w, height: h } = ctx.canvas;
  if (progress >= 1) return;
  const colors = ['#fff1a4', '#85f4dc', '#ffaeeb', '#ada1ff'];
  const size = Math.min(w, h);
  ctx.save();
  ctx.globalAlpha = reducedMotion ? 1 : Math.min(1, (1 - progress) * 3);
  for (let i = 0; i < 28; i++) {
    const angle = i * 2.399963;
    const speed = (i % 5 + 4) / 12;
    const travel = reducedMotion ? .5 : .15 + progress;
    const x = w / 2 + Math.cos(angle) * w * speed * travel;
    const y = h * .47 + Math.sin(angle) * h * speed * travel + (reducedMotion ? 0 : h * .25 * progress ** 2);
    const radius = size * (.007 + (i % 3) * .003);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle + (reducedMotion ? 0 : progress * 2));
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-radius, -radius / 2, radius * 2, radius);
    ctx.restore();
  }
  ctx.restore();
}
