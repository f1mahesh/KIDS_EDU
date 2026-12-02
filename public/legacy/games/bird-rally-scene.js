/* Skywing Hunt canvas artwork. Positions in the scene use normalized coordinates. */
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
      this.reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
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
      const falling = bird.fallAge !== null;
      const flap = falling ? -0.46 : Math.sin(clock * 13 + bird.phase);
      ctx.save();
      ctx.translate(bird.x * this.width, bird.y * this.height);
      if (falling) {
        ctx.globalAlpha = 1 - Math.max(0, bird.fallAge - 0.50) / 0.32;
        ctx.rotate(bird.direction * Math.min(2.5, bird.fallAge * 4.5));
      }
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
      ellipse(ctx, '#25263c', 0.71, -0.28, 0.096, falling ? 0.025 : 0.107);
      if (!falling) ellipse(ctx, '#fff', 0.739, -0.313, 0.029, 0.028);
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
      ctx.restore();
      ctx.restore();
    }

    drawShot(shot, age) {
      const { ctx, width, height } = this;
      if (age >= 0.14) return;
      const opacity = Math.max(0, 1 - age / 0.14);
      const x = shot.x * width;
      const y = shot.y * height;
      const originX = (0.5 + (shot.x - 0.5) * 0.20) * width;
      const originY = height * 0.94;
      const radius = this.birdRadius();
      ctx.save();
      ctx.globalAlpha = opacity;
      const trace = ctx.createLinearGradient(originX, originY, x, y);
      trace.addColorStop(0, '#ffcd7d');
      trace.addColorStop(0.75, '#fff3bbd9');
      trace.addColorStop(1, '#fff6d166');
      ctx.strokeStyle = trace;
      ctx.lineWidth = Math.max(1.7, radius * 0.075);
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.lineTo(x, y);
      ctx.stroke();
      const flash = ctx.createRadialGradient(originX, originY, 0, originX, originY, radius * 0.92);
      flash.addColorStop(0, '#ffffdf');
      flash.addColorStop(0.34, '#ffd284d6');
      flash.addColorStop(1, '#ffc88200');
      ellipse(ctx, flash, originX, originY, radius * 0.92, radius * 0.92);
      if (shot.hit) {
        ctx.strokeStyle = '#fff7ce';
        for (let i = 0; i < 4; i++) {
          const angle = Math.PI * (0.25 + i / 2);
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(angle) * radius * 0.31, y + Math.sin(angle) * radius * 0.31);
          ctx.lineTo(x + Math.cos(angle) * radius * 0.55, y + Math.sin(angle) * radius * 0.55);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    render(game) {
      this.resize();
      const { ctx, width, height } = this;
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);
      const shotAge = game.shot ? game.clock - game.shot.at : Infinity;
      const radius = this.birdRadius();
      const kick = this.reduceMotion?.matches ? 0 : Math.max(0, 1 - shotAge / 0.14);
      ctx.save();
      if (kick) ctx.translate(radius * kick * 0.09, -radius * kick * 0.13);
      for (const bird of game.birds) this.drawBird(bird, game.clock);
      for (const feather of game.feathers) {
        ctx.globalAlpha = 1 - feather.age / 0.46;
        ellipse(ctx, feather.color, feather.x * width, feather.y * height, radius * 0.15, radius * 0.048, feather.angle + feather.age * 8);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      if (game.shot) this.drawShot(game.shot, shotAge);
      if (game.phase !== 'play' && !(game.phase === 'ready' && game.handAim)) return;
      const x = game.aim.x * width;
      const y = game.aim.y * height;
      ctx.save();
      ctx.translate(x, y - kick * radius * 0.4);
      ctx.lineWidth = radius * 0.105;
      ctx.strokeStyle = '#1f405ed0';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.61, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.3, radius * 0.052);
      ctx.strokeStyle = game.hasCamera && game.trigger.armed ? '#fff0a9' : '#ffffff';
      ctx.stroke();
      for (let axis = 0; axis < 4; axis++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(radius * 0.43, 0);
        ctx.lineTo(radius * 0.78, 0);
        ctx.stroke();
      }
      ellipse(ctx, '#fff7be', 0, 0, radius * 0.066, radius * 0.066);
      ctx.restore();
    }
  }

  app.BIRD_RALLY_SPECIES = BIRDS;
  app.BirdRallyScene = BirdRallyScene;
})(window.KidApp = window.KidApp || {});
