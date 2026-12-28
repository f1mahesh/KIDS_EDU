import { colors, type GlowString, type Point } from './strings';
import { along, type Round } from './challenges';
import type { World } from './World';

type Brush = CanvasRenderingContext2D;

function circle(ctx: Brush, p: Point, radius: number) {
  ctx.beginPath();
  ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
}

export function jewel(ctx: Brush, p: Point, color: string, radius: number, selected = false) {
  const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius * 3.6);
  glow.addColorStop(0, color);
  glow.addColorStop(.3, color + '99');
  glow.addColorStop(.6, color + '32');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  circle(ctx, p, radius * 3.6);
  ctx.fill();
  ctx.lineWidth = selected ? 3 : 1.5;
  ctx.strokeStyle = selected ? '#fff' : color;
  circle(ctx, p, radius * 1.26);
  ctx.stroke();

  const light = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
  light.addColorStop(0, '#fff');
  light.addColorStop(.34, '#fff');
  light.addColorStop(.77, color);
  light.addColorStop(1, color + '99');
  ctx.fillStyle = light;
  circle(ctx, p, radius);
  ctx.fill();
  ctx.strokeStyle = '#ffffffb0';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function sparkle(ctx: Brush, p: Point, size: number, color = '#fff') {
  ctx.beginPath();
  ctx.moveTo(p.x - size, p.y);
  ctx.quadraticCurveTo(p.x, p.y, p.x, p.y - size * 1.4);
  ctx.quadraticCurveTo(p.x, p.y, p.x + size, p.y);
  ctx.quadraticCurveTo(p.x, p.y, p.x, p.y + size * 1.4);
  ctx.quadraticCurveTo(p.x, p.y, p.x - size, p.y);
  ctx.fillStyle = color;
  ctx.fill();
}

export function drawSimpleString(ctx: Brush, string: GlowString, finger: number, radius: number, focus?: Point) {
  const color = colors[finger];
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(string.ends[0].x, string.ends[0].y);
  for (const node of string.nodes) if (node.held) ctx.lineTo(node.x, node.y);
  ctx.lineTo(string.ends[1].x, string.ends[1].y);
  ctx.strokeStyle = '#080c21b0';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.stroke();
  for (const node of string.nodes) {
    if (!node.held && !string.ends.includes(node)) continue;
    circle(ctx, node, radius);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = focus === node || node.held ? 3 : 1;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawString(
  ctx: Brush, string: GlowString, finger: number, radius: number, focus?: Point, dim = false
) {
  const { nodes, ends, tension } = string;
  const color = colors[finger];
  const active = nodes.some(p => p.held);
  ctx.save();
  const opacity = dim && !active && !ends.some(end => end === focus) ? .36 : 1;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(ends[0].x, ends[0].y);
  for (let i = 1; i < nodes.length - 1; i++) {
    const p = nodes[i], next = nodes[i + 1];
    if (p.held) ctx.lineTo(p.x, p.y);
    else ctx.quadraticCurveTo(p.x, p.y, (p.x + next.x) / 2, (p.y + next.y) / 2);
  }
  ctx.lineTo(ends[1].x, ends[1].y);

  // A narrow, hot core inside a softer halo. The thread thins under load.
  const strength = .32 + .68 * tension;
  const thickness = Math.max(.8, radius / 15) * (1.35 - .57 * tension);
  function layer(width: number, alpha: number, ink = color) {
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    ctx.globalAlpha = Math.min(1, alpha * (active ? 1.35 : 1)) * opacity;
    ctx.stroke();
  }
  for (let i = 10; i > 0; i--) layer((5 + .42 * i * i) * thickness, strength * .24 / i);
  layer(5 * thickness, .97);
  layer(2.3 * thickness, strength, '#fff');
  ctx.globalAlpha = opacity;
  const glint = [6, 16, 9, 18, 7][finger];
  sparkle(ctx, nodes[glint], thickness * (4 + 4 * tension));
  sparkle(ctx, nodes[(glint + 8) % 21 + 2], thickness * 3);
  for (const { t, direction, energy } of string.waves) {
    ctx.save();
    ctx.shadowBlur = 14;
    ctx.shadowColor = color;
    for (let i = 0; i < 7; i++) {
      ctx.globalAlpha = opacity * energy * (1 - i / 7);
      const p = along(nodes, t - direction * i * .012);
      circle(ctx, p, thickness * (7 - i * .65));
      ctx.fillStyle = i < 2 ? '#fff' : color;
      ctx.fill();
    }
    ctx.globalAlpha = opacity * energy;
    sparkle(ctx, along(nodes, t), thickness * 15);
    ctx.restore();
  }
  for (const node of nodes) {
    if (node.held || ends.includes(node)) {
      const selected = node.held || focus === node;
      jewel(ctx, node, color, radius * (selected ? 1.24 : 1), selected);
    }
  }
  ctx.restore();
}

function star(ctx: Brush, p: Point, radius: number, color: string) {
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI / 5;
    const r = radius * (i % 2 ? .54 : 1);
    ctx.lineTo(p.x + Math.sin(angle) * r, p.y - Math.cos(angle) * r);
  }
  ctx.closePath();
  ctx.shadowColor = color;
  ctx.shadowBlur = radius * .82;
  ctx.lineJoin = 'round';
  ctx.lineWidth = radius * .13;
  ctx.strokeStyle = 'white';
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawChallenge(ctx: Brush, round: Round, string: GlowString, r: number) {
  if (round.complete) return;
  ctx.save();
  if (round.mode === 'Star Catcher' && round.star) {
    const p = round.star;
    const color = colors[round.finger];
    circle(ctx, p, r * 1.38);
    ctx.fillStyle = '#110c35bb';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    star(ctx, p, r, color);
    for (const end of string.ends) star(ctx, end, r * .42, color);
  }
  if (round.mode === 'Gravity Ball') {
    const goal = along(string.nodes, round.goal);
    const ball = along(string.nodes, round.ball);
    goal.y -= r;
    ball.y -= r;
    ctx.lineWidth = r * .16;
    ctx.strokeStyle = '#fff0a9';
    ctx.setLineDash([r * .21, r * .25]);
    circle(ctx, goal, r * 1.6);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(goal.x, goal.y, r * 1.6, -Math.PI / 2, -Math.PI / 2 + round.balance * Math.PI * 4);
    ctx.strokeStyle = '#60ffad';
    ctx.stroke();
    const light = ctx.createRadialGradient(ball.x - r * .35, ball.y - r * .35, 0, ball.x, ball.y, r);
    light.addColorStop(0, '#fffdf1');
    light.addColorStop(.4, '#ffdf63');
    light.addColorStop(1, '#ff792d');
    circle(ctx, ball, r);
    ctx.shadowBlur = 22;
    ctx.shadowColor = '#ffc23b';
    ctx.fillStyle = light;
    ctx.fill();
    ctx.strokeStyle = '#fff9c3';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.translate(ball.x, ball.y);
    ctx.rotate(round.ball * 25);
    sparkle(ctx, { x: 0, y: 0 }, r * .49);
  }
  ctx.restore();
}

export type Burst = { at: Point; color: string; age: number };
export function drawBurst(ctx: Brush, burst: Burst, world: World) {
  const { at, color, age } = burst;
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - age);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, d = (1 - (1 - age) ** 3) * (42 + i % 3 * 21);
    const p = { x: at.x + d * Math.cos(a), y: at.y + d * Math.sin(a) - age * 32 };
    if (world === 'Galaxy') sparkle(ctx, p, 7, i % 2 ? '#fff' : color);
    else if (world === 'Ocean') {
      circle(ctx, p, 4 + i % 4);
      ctx.stroke();
    } else if (world === 'Forest') {
      ctx.shadowColor = ctx.fillStyle = '#e0ff6c';
      ctx.shadowBlur = 12;
      circle(ctx, p, 3);
      ctx.fill();
    } else ctx.fillRect(p.x - 4, p.y - 4, 8, 8);
  }
  ctx.restore();
}
