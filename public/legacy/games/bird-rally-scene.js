/* Bird Photo Safari canvas artwork. Positions in the scene use normalized coordinates. */
(function (app) {
  'use strict';

  const BIRDS = [
    { name: 'Sunwing', glyph: '✦', body: '#f8aa4e', wing: '#ce5343', shadow: '#ae5033', pale: '#fff1b4' },
    { name: 'Leafwing', glyph: '◆', body: '#57d5a6', wing: '#238174', shadow: '#19685d', pale: '#e3ffd0' },
    { name: 'Moonwing', glyph: '☾', body: '#b498f6', wing: '#6c56ac', shadow: '#654797', pale: '#fff0ff' }
  ];
  const wetland = new URL('./assets/bird-rally-wetland.jpg', document.currentScript.src).href;

  function ellipse(ctx, fill, x, y, rx, ry, rotation = 0) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
    ctx.fill();
  }

  class BirdRallyScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      canvas.closest('.arcade-fullscreen')?.style.setProperty('--bird-landscape', `url("${wetland}")`);
      this.width = 0;
      this.height = 0;
    }

    resize() {
      const w = this.canvas.clientWidth;
      const h = this.canvas.clientHeight;
      if (w < 1 || h < 1) return;
      const density = Math.min(window.devicePixelRatio || 1, 1.6, 1600 / w, 1000 / h);
      const width = Math.round(w * density);
      const height = Math.round(h * density);
      if (width === this.width && height === this.height) return;
      this.width = this.canvas.width = width;
      this.height = this.canvas.height = height;
    }

    birdRadius() {
      return Math.max(22, Math.min(43, Math.min(this.width, this.height) * 0.055));
    }

    wing(color, flap, forward) {
      const { ctx } = this;
      ctx.save();
      ctx.translate(forward ? 0.02 : 0.13, forward ? -0.03 : -0.18);
      ctx.rotate(flap);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0.27, 0.08);
      ctx.bezierCurveTo(0.12, -0.58, -0.49, -0.95, -1.02, -0.71);
      ctx.quadraticCurveTo(-0.88, -0.57, -0.69, -0.42);
      ctx.quadraticCurveTo(-0.85, -0.43, -0.91, -0.31);
      ctx.quadraticCurveTo(-0.62, -0.22, -0.55, -0.08);
      ctx.quadraticCurveTo(-0.28, 0.29, 0.27, 0.08);
      ctx.fill();
      if (forward) {
        ctx.strokeStyle = '#ffffff65';
        ctx.lineWidth = 0.055;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-0.63, -0.57);
        ctx.quadraticCurveTo(-0.22, -0.54, 0.09, -0.14);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawBird(bird, clock) {
      const { ctx } = this;
      const kind = BIRDS[bird.kind];
      const radius = this.birdRadius();
      const flap = Math.sin(clock * 13 + bird.phase);
      ctx.save();
      ctx.translate(bird.x * this.width, bird.y * this.height);
      ctx.scale(radius * bird.direction, radius);
      this.wing(kind.shadow, 0.22 - flap * 0.75, false);

      ctx.fillStyle = kind.wing;
      ctx.beginPath();
      ctx.moveTo(-0.52, -0.05);
      ctx.quadraticCurveTo(-1.12, -0.37, -1.48, -0.30);
      ctx.lineTo(-1.19, 0.05);
      ctx.lineTo(-1.45, 0.14);
      ctx.quadraticCurveTo(-1.02, 0.31, -0.61, 0.22);
      ctx.closePath();
      ctx.fill();

      const paint = ctx.createLinearGradient(-0.4, -0.56, 0.2, 0.59);
      paint.addColorStop(0, kind.pale);
      paint.addColorStop(0.36, kind.body);
      paint.addColorStop(1, kind.shadow);
      ellipse(ctx, paint, -0.14, 0.05, 0.87, 0.48, -0.15);
      ellipse(ctx, kind.pale, 0.33, 0.21, 0.39, 0.30, -0.29);
      ellipse(ctx, kind.body, 0.53, -0.21, 0.45, 0.40, 0.12);
      ellipse(ctx, kind.pale, 0.65, -0.05, 0.26, 0.23);
      ctx.fillStyle = '#ed9137';
      ctx.beginPath();
      ctx.moveTo(0.85, -0.16);
      ctx.quadraticCurveTo(1.11, -0.19, 1.2, -0.015);
      ctx.lineTo(0.88, 0.08);
      ctx.closePath();
      ctx.fill();
      this.wing(kind.wing, 0.64 + flap * 0.8, true);
      ellipse(ctx, '#25263c', 0.71, -0.28, 0.096, 0.107);
      ellipse(ctx, '#fff', 0.739, -0.313, 0.029, 0.028);
      ctx.save();
      ctx.translate(-0.22, 0.13);
      ctx.scale(bird.direction, 1);
      ctx.font = '900 0.60px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 0.085;
      ctx.strokeStyle = kind.shadow;
      ctx.strokeText(kind.glyph, 0, 0);
      ctx.fillStyle = kind.pale;
      ctx.fillText(kind.glyph, 0, 0);
      if (bird.photographed) {
        ellipse(ctx, '#17452f', 0, -0.86, 0.30, 0.30);
        ctx.fillStyle = '#fff';
        ctx.font = '900 0.42px system-ui, sans-serif';
        ctx.fillText('✓', 0, -0.86);
      }
      ctx.restore();
      ctx.restore();
    }

    render(game) {
      this.resize();
      const { ctx, width, height } = this;
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);
      for (const bird of game.birds) this.drawBird(bird, game.clock);
      if (game.phase !== 'play' && !(game.phase === 'ready' && game.handAim)) return;
      const photo = game.photo && game.clock - game.photo.at < 0.24 ? game.photo : null;
      const aim = photo ?? game.aim;
      const size = this.birdRadius() * 0.91;
      ctx.save();
      ctx.translate(aim.x * width, aim.y * height);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let corner = 0; corner < 4; corner++) {
        ctx.rotate(Math.PI / 2);
        ctx.moveTo(-size, -size * 0.48);
        ctx.lineTo(-size, -size);
        ctx.lineTo(-size * 0.48, -size);
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#1f405e';
      ctx.stroke();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = photo?.match ? '#a7ffbb' : photo || (game.hasCamera && game.trigger.armed) ? '#fff0a9' : '#fff';
      ctx.stroke();
      ctx.restore();
    }
  }

  app.BIRD_RALLY_SPECIES = BIRDS;
  app.BirdRallyScene = BirdRallyScene;
})(window.KidApp = window.KidApp || {});
