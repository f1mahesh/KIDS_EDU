/* Perspective road, scenery and chase-camera car rendering. */
(function (app) {
  'use strict';

  const ROAD = 5.5;
  const STEP = 5;
  const DRAW_DISTANCE = 370;
  const TRACKS = {
    highway: { name: 'Copper Ridge', sky: '#294f70', haze: '#edb58c', ridge: '#685764', ground: '#8b624a', dark: '#604437', rail: '#a9a59d', marker: '#ffe5a7', bend: 1 },
    beach: { name: 'Pacific Point', sky: '#22799d', haze: '#b7ddd7', ridge: '#456c79', ground: '#b59e75', dark: '#777649', rail: '#d6d5bf', marker: '#fff7dd', bend: -1 },
    snow: { name: 'Alpine Pass', sky: '#3b638f', haze: '#d6e0ec', ridge: '#607891', ground: '#b7c8d2', dark: '#6f8b9e', rail: '#a2b5c5', marker: '#edf9ff', bend: 1.12 },
    neon: { name: 'Midnight Metro', sky: '#101529', haze: '#925c91', ridge: '#272945', ground: '#34344c', dark: '#222239', rail: '#868995', marker: '#8cefff', bend: -0.94 }
  };

  const CARS = {
    racer: { light: '#ffd3a4', paint: '#e96333', shade: '#632324', height: 0.96, width: 1.06, length: 1, lights: 'blade' },
    police: { light: '#dadffc', paint: '#7c84b6', shade: '#212b46', height: 1.05, width: 1.02, length: 1.06, lights: 'bars' },
    taxi: { light: '#fff4a3', paint: '#cf972c', shade: '#5e3c20', height: 1.18, width: 0.94, length: 0.98, lights: 'split' },
    rocket: { light: '#bcfff1', paint: '#36aa9c', shade: '#164052', height: 0.83, width: 1.12, length: 1.08, lights: 'loop' }
  };
  const TRAFFIC = [CARS.police, CARS.taxi, CARS.rocket, { light: '#edebdd', paint: '#aab2b0', shade: '#494f55', height: 1.14, width: 0.97, length: 1, lights: 'split' }];
  const TRAFFIC_ART = ['police', 'taxi', 'rocket', 'racer'];
  const ATLAS_URL = new URL('./assets/apex-supercars-v1.png', document.currentScript.src).href;
  // Crops and rear-axle anchors for the straight and angled render of each car.
  const CAR_ART = {
    racer: { straight: [52, 65, 435, 274, 217], turn: [562, 71, 498, 269, 303], outlets: [-0.058, 0.058], outletHeight: 0.17 },
    police: { straight: [47, 411, 443, 292, 221], turn: [561, 415, 509, 291, 307], outlets: [-0.055, 0.055], outletHeight: 0.15 },
    taxi: { straight: [52, 769, 433, 292, 216], turn: [555, 773, 505, 291, 304], outlets: [-0.29, 0.29], outletHeight: 0.18 },
    rocket: { straight: [45, 1129, 454, 274, 227], turn: [549, 1139, 513, 274, 307], outlets: [-0.08, 0.08], outletHeight: 0.23 }
  };
  const BLEND_X = 320;
  const BLEND_Y = 310;

  function roadCenter(z, track) {
    return track.bend * (77 * Math.sin(z / 210) + 32 * Math.sin(z / 105 + 0.7));
  }

  function grade(z) {
    return 5 * Math.sin(z / 106) + 2.4 * Math.sin(z / 51);
  }

  function hash(n) {
    const value = Math.sin(n * 73.53 + 18.1) * 43751.37;
    return value - Math.floor(value);
  }

  function shape(ctx, fill, points) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  class RacerScene {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.width = 0;
      this.height = 0;
      this.carAtlas = new Image();
      this.carAtlas.src = ATLAS_URL;
      this.carBlend = document.createElement('canvas');
      this.carBlend.width = 600;
      this.carBlend.height = 316;
      this.carBlendCtx = this.carBlend.getContext('2d');
    }

    resize() {
      const { clientWidth, clientHeight } = this.canvas;
      if (!clientWidth || !clientHeight) return false;
      const scale = Math.min(window.devicePixelRatio || 1, 1.75, 1800 / clientWidth, 1200 / clientHeight);
      const w = Math.round(clientWidth * scale);
      const h = Math.round(clientHeight * scale);
      if (this.width !== w || this.height !== h) {
        this.width = this.canvas.width = w;
        this.height = this.canvas.height = h;
      }
      return true;
    }

    project(x, z, lift = 0) {
      const depth = Math.max(0.52, z - this.cameraZ);
      const scale = this.focal / depth;
      const dx = roadCenter(z, this.track) - this.cameraCenter - this.tangent * depth;
      return [
        this.width / 2 + (dx + x - this.cameraX) * scale,
        this.horizon + (this.cameraY - grade(z) - lift) * scale,
        scale
      ];
    }

    strip(z1, z2, x1, x2, fill, lift = 0) {
      shape(this.ctx, fill, [
        this.project(x1, z1, lift), this.project(x2, z1, lift),
        this.project(x2, z2, lift), this.project(x1, z2, lift)
      ]);
    }

    backdrop(game) {
      const { ctx, width: w, height: h, track, horizon } = this;
      const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.18);
      sky.addColorStop(0, track.sky);
      sky.addColorStop(1, track.haze);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      const sunX = w * 0.78 - this.tangent * w * 0.12;
      const sunY = horizon * 0.56;
      const radius = h * 0.29;
      const flare = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, radius);
      flare.addColorStop(0, game.trackKey === 'neon' ? '#ffc2fb99' : '#ffe7b6dc');
      flare.addColorStop(1, '#ffdaa000');
      ctx.fillStyle = flare;
      ctx.fillRect(sunX - radius, sunY - radius, radius * 2, radius * 2);
      ctx.fillStyle = game.trackKey === 'neon' ? '#ffddfb' : '#fff0d1';
      ctx.beginPath();
      ctx.arc(sunX, sunY, h * 0.027, 0, Math.PI * 2);
      ctx.fill();

      for (let layer = 0; layer < 3; layer++) {
        const base = horizon + h * (0.04 + layer * 0.018);
        const span = Math.max(30, h * (0.11 - layer * 0.019));
        const shift = Math.floor((game.distance * (0.022 + layer * 0.025) + this.tangent * 150) / 2);
        const points = [[-span, base]];
        for (let i = -2; i <= w / span + 2; i++) {
          const x = i * span - shift % span;
          const height = (0.24 + hash(i + Math.floor(shift / span) + layer * 40) * 0.76) * h;
          const y = base - height * (0.19 - layer * 0.037);
          if (game.trackKey === 'neon') points.push([x, base], [x, y], [x + span * 0.6, y], [x + span * 0.6, base]);
          else points.push([x, y], [x + span * 0.35, y + span * 0.33]);
        }
        points.push([w + span, base], [w + span, h], [-span, h]);
        ctx.globalAlpha = [0.43, 0.68, 1][layer];
        shape(ctx, track.ridge, points);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = game.trackKey === 'beach' ? '#527d83' : track.ground;
      ctx.fillRect(0, horizon + h * 0.072, w, h);
    }

    scenery(z, side, index, trackKey) {
      const { ctx, track } = this;
      const edge = ROAD * side;
      const base = this.project(edge + 0.95 * side, z);
      const rail = this.project(edge + 0.95 * side, z, 0.78);
      ctx.strokeStyle = track.rail;
      ctx.lineWidth = Math.max(1, base[2] * 0.095);
      ctx.beginPath();
      ctx.moveTo(base[0], base[1]);
      ctx.lineTo(rail[0], rail[1]);
      ctx.stroke();

      if ((index + (side === 1 ? 5 : 0)) % 7 !== 0) return;
      const p = this.project(edge + side * (3.5 + hash(index) * 4), z);
      const [x, y, scale] = p;
      const size = (2.2 + hash(index + 91) * 3.4) * scale;
      if (trackKey === 'neon') {
        const bw = size * 0.55;
        shape(ctx, '#202333', [[x - bw, y], [x - bw, y - size * 1.4], [x + bw, y - size * 1.54], [x + bw, y]]);
        ctx.fillStyle = index % 2 ? '#f7acba' : '#8de2ef';
        for (let row = 1; row < 4; row++) ctx.fillRect(x - bw * 0.65, y - size * row * 0.32, bw * 1.25, size * 0.045);
      } else if (trackKey === 'beach') {
        shape(ctx, '#493b33', [[x, y], [x - size * 0.21, y - size], [x - size * 0.13, y - size], [x + size * 0.1, y]]);
        for (let branch = 0; branch < 5; branch++) {
          const dx = (branch - 2) * size * 0.35;
          shape(ctx, branch % 2 ? '#305451' : '#416b56', [[x - size * 0.18, y - size], [x + dx * 0.64, y - size * 1.19], [x + dx, y - size * 0.88], [x + dx * 0.46, y - size * 0.98]]);
        }
      } else if (trackKey === 'snow' || index % 3 === 0) {
        ctx.fillStyle = '#45383c';
        ctx.fillRect(x - size * 0.04, y - size * 0.36, size * 0.08, size * 0.36);
        for (let tier = 0; tier < 3; tier++) {
          const top = y - size * (0.72 + tier * 0.21);
          const wide = size * (0.32 - tier * 0.072);
          shape(ctx, trackKey === 'snow' && tier > 0 ? '#c2d8dd' : '#344846', [[x, top], [x + wide, top + size * 0.52], [x - wide, top + size * 0.52]]);
        }
      } else {
        shape(ctx, '#6e4940', [[x - size, y], [x - size * 0.9, y - size * 0.29], [x - size * 0.31, y - size * 0.48], [x + size * 0.24, y - size * 0.34], [x + size * 0.54, y]]);
        shape(ctx, '#aa7757', [[x - size * 0.9, y - size * 0.29], [x - size * 0.31, y - size * 0.48], [x + size * 0.24, y - size * 0.34], [x - size * 0.18, y - size * 0.21]]);
      }
    }

    road(game) {
      const { track } = this;
      const start = Math.floor((this.cameraZ + 0.6) / STEP);
      const end = Math.floor((this.cameraZ + DRAW_DISTANCE) / STEP);
      for (let i = end; i >= start; i--) {
        const a = Math.max(this.cameraZ + 0.6, i * STEP);
        const b = i * STEP + STEP + 0.025;
        const longStripe = Math.floor(i / 3) % 2 === 0;
        if (game.trackKey === 'beach') this.strip(a, b, -26, 19, track.ground);
        else this.strip(a, b, -95, 95, track.ground);
        this.strip(a, b, -ROAD - 1.2, ROAD + 1.2, track.dark);
        this.strip(a, b, -ROAD, ROAD, game.trackKey === 'neon' ? '#292d3a' : '#38373a');
        for (const lane of [-2, -0.5, 1.6, 3.8]) {
          const offset = (hash(i * 13 + lane) - 0.5) * 1.1;
          this.strip(a, b, lane + offset, lane + offset + 0.08, i % 2 ? '#45444a' : '#343439');
        }
        for (const side of [-1, 1]) {
          const edge = side * ROAD;
          this.strip(a, b, edge, edge - side * 0.07, track.marker);
          this.strip(a, b, edge + side * 0.12, edge + side * 0.37, longStripe ? '#dcdadd' : '#9f463f');
          this.strip(a, b, edge + side * 0.86, edge + side * 1.05, track.rail, 0.78);
          if (i % 2 === 0) this.scenery(a, side, i, game.trackKey);
          if (i % 3 === 0) this.strip(a, b, side * ROAD / 3 - 0.045, side * ROAD / 3 + 0.045, track.marker);
        }
      }

      const finish = game.length;
      if (finish > this.cameraZ + 1.2 && finish < this.cameraZ + DRAW_DISTANCE) {
        for (let i = 0; i < 14; i++) {
          const x = -ROAD + (2 * ROAD / 14) * i;
          const next = x + 2 * ROAD / 14;
          this.strip(finish, finish + 0.6, x, next, i % 2 ? '#272830' : '#fff2d9');
          this.strip(finish + 0.6, finish + 1.2, x, next, i % 2 ? '#fff2d9' : '#272830');
        }
      }
    }

    drawCarArt(x, z, yaw, carKey, braking, boost, clock) {
      if (!this.carAtlas.complete || !this.carAtlas.naturalWidth) return false;
      const { ctx } = this;
      const art = CAR_ART[carKey];
      const [rearX, rearY] = this.project(x - Math.sin(yaw) * 1.35, z - Math.cos(yaw) * 1.35);
      const [, , centerScale] = this.project(x, z);
      const width = Math.min(centerScale * 2.65 * CARS[carKey].width, this.width * 0.62);
      const scale = width / art.straight[2];
      if (rearX < -width || rearX > this.width + width || rearY > this.height + width) return true;

      const contact = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      contact.addColorStop(0, '#030509d9');
      contact.addColorStop(0.65, '#06081094');
      contact.addColorStop(1, '#06081000');
      ctx.save();
      ctx.translate(rearX, rearY - width * 0.044);
      ctx.scale(width * 0.58, width * 0.13);
      ctx.fillStyle = contact;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.restore();

      const blend = Math.min(1, Math.max(0, (Math.abs(yaw) - 0.06) / 0.28));
      const turnAmount = blend * blend * (3 - 2 * blend);
      const carHeight = art.straight[3] * scale;
      ctx.save();
      ctx.translate(rearX, rearY);
      if (braking || boost) this.exhaustLight(width, carHeight, art, yaw, braking, boost, clock);
      if (this.track === TRACKS.neon) ctx.filter = 'brightness(0.77) saturate(0.88)';
      ctx.scale(scale, scale);
      if (turnAmount > 0 && turnAmount < 1 && this.carBlendCtx) {
        // Blend inside a transparent buffer so the asphalt does not show through the body.
        const mix = this.carBlendCtx;
        mix.clearRect(0, 0, this.carBlend.width, this.carBlend.height);
        mix.globalAlpha = 1 - turnAmount;
        this.drawCarFrame(mix, art.straight, BLEND_X, BLEND_Y);
        mix.globalCompositeOperation = 'lighter';
        mix.globalAlpha = turnAmount;
        this.drawCarFrame(mix, art.turn, BLEND_X, BLEND_Y, yaw > 0);
        mix.globalAlpha = 1;
        mix.globalCompositeOperation = 'source-over';
        ctx.drawImage(this.carBlend, -BLEND_X, -BLEND_Y);
      } else {
        this.drawCarFrame(ctx, turnAmount >= 0.5 ? art.turn : art.straight, 0, 0, turnAmount >= 0.5 && yaw > 0);
      }
      ctx.restore();
      return true;
    }

    drawCarFrame(ctx, crop, x, y, mirror = false) {
      const [left, top, width, height, anchor] = crop;
      ctx.save();
      ctx.translate(x, y);
      if (mirror) ctx.scale(-1, 1);
      ctx.drawImage(this.carAtlas, left, top, width, height, -anchor, -height + 3, width, height);
      ctx.restore();
    }

    exhaustLight(width, height, art, yaw, braking, boost, clock) {
      const { ctx } = this;
      if (braking) {
        const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
        glow.addColorStop(0, '#ff375b66');
        glow.addColorStop(1, '#ff375b00');
        ctx.save();
        ctx.translate(0, width * 0.055);
        ctx.scale(width * 0.53, width * 0.16);
        ctx.fillStyle = glow;
        ctx.fillRect(-1, -1, 2, 2);
        ctx.restore();
      }
      if (!boost) return;
      for (const side of art.outlets) {
        const outlet = side * width;
        const y = -height * art.outletHeight;
        const endX = outlet - Math.sin(yaw) * width * 0.15;
        const tail = width * (0.16 + Math.sin(clock * 53 + side * 7) * 0.038);
        const plume = ctx.createLinearGradient(outlet, y, endX, y + tail);
        plume.addColorStop(0, '#edfbff');
        plume.addColorStop(0.44, '#4de3fae8');
        plume.addColorStop(1, '#4387ff00');
        ctx.shadowBlur = width * 0.036;
        ctx.shadowColor = '#49c6ff';
        shape(ctx, plume, [[outlet - width * 0.032, y], [outlet + width * 0.032, y], [endX, y + tail]]);
      }
      ctx.shadowBlur = 0;
    }

    fallbackCar(x, z, yaw, paint, braking, boost, playerKey = '') {
      const { ctx } = this;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const project = ([xx, yy, zz]) => {
        const width = xx * paint.width;
        const length = zz * paint.length;
        return this.project(x + width * cos + length * sin, z + length * cos - width * sin, yy);
      };
      const panel = (fill, points) => shape(ctx, fill, points.map(project));
      const [cx, cy, scale] = this.project(x, z);
      const detailed = scale > 16;
      const gradient = (top, bottom, colors) => {
        const from = project(top);
        const to = project(bottom);
        const fill = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
        colors.forEach((color, index) => fill.addColorStop(index / (colors.length - 1), color));
        return fill;
      };
      ctx.fillStyle = '#0b0c1099';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 1.27 * scale, 0.68 * scale, 0, 0, Math.PI * 2);
      ctx.fill();

      for (const side of [-1, 1]) {
        for (const axle of [-1.39, 1.34]) {
          const outer = side * 1.02;
          panel('#141720', [[outer, 0.09, axle - 0.31], [outer, 0.09, axle + 0.31], [outer, 0.22, axle + 0.44], [outer, 0.54, axle + 0.44], [outer, 0.71, axle + 0.27], [outer, 0.71, axle - 0.27], [outer, 0.54, axle - 0.44], [outer, 0.22, axle - 0.44]]);
          panel('#0c111a', [[outer, 0.13, axle - 0.37], [outer - side * 0.31, 0.13, axle - 0.37], [outer - side * 0.31, 0.58, axle - 0.37], [outer, 0.58, axle - 0.37]]);
          if (detailed && side * yaw < -0.08) {
            const rim = (radius) => Array.from({ length: 10 }, (_, index) => {
              const angle = Math.PI * 2 * index / 10;
              return [outer, 0.39 + Math.sin(angle) * radius, axle + Math.cos(angle) * radius];
            });
            panel('#778492', rim(0.23));
            panel('#28313e', rim(0.17));
          }
        }
      }
      const noseL = [-0.94, 0.62, 2.22];
      const noseR = [0.94, 0.62, 2.22];
      const hoodL = [-1.04, 0.77, 0.88];
      const hoodR = [1.04, 0.77, 0.88];
      const rearL = [-1.12, 0.8, -1.97];
      const rearR = [1.12, 0.8, -1.97];
      const bumperL = [-0.94, 0.32, -2.19];
      const bumperR = [0.94, 0.32, -2.19];
      const roofL = [-0.63, 1.43 * paint.height, 0.43];
      const roofR = [0.63, 1.43 * paint.height, 0.43];
      const edgeL = [-0.68, 1.41 * paint.height, -0.46];
      const edgeR = [0.68, 1.41 * paint.height, -0.46];
      const glassL = [-0.84, 0.88, -1.47];
      const glassR = [0.84, 0.88, -1.47];
      panel(paint.shade, [noseL, hoodL, rearL, bumperL, [-0.93, 0.29, 2.16]]);
      panel(paint.shade, [noseR, hoodR, rearR, bumperR, [0.93, 0.29, 2.16]]);
      const metal = detailed ? gradient(hoodL, rearL, [paint.light, paint.paint, paint.shade, paint.paint]) : paint.paint;
      panel(metal, [noseL, noseR, hoodR, rearR, glassR, glassL, rearL, hoodL]);
      panel('#253342', [hoodL, hoodR, roofR, roofL]);
      panel('#1e2834', [hoodL, roofL, edgeL, glassL]);
      panel('#1e2834', [hoodR, roofR, edgeR, glassR]);
      panel(detailed ? gradient(roofL, edgeR, [paint.paint, paint.light, paint.paint]) : paint.light, [roofL, roofR, edgeR, edgeL]);
      panel(detailed ? gradient(edgeL, glassL, ['#94b0c3', '#304258', '#111925']) : '#1b2632', [edgeL, edgeR, glassR, glassL]);
      panel('#65798588', [[-0.57, edgeL[1] - 0.025, -0.51], [0.32, edgeR[1] - 0.025, -0.51], [0.72, 0.92, -1.40], [0.51, 0.92, -1.40]]);
      panel(metal, [glassL, glassR, rearR, rearL]);
      panel(detailed ? gradient(rearL, bumperL, [paint.light, paint.paint, paint.shade]) : paint.shade, [rearL, rearR, bumperR, bumperL]);
      panel('#151923', [[-0.96, 0.47, -2.14], [-0.73, 0.53, -2.14], [0.73, 0.53, -2.14], [0.96, 0.47, -2.14], [0.83, 0.31, -2.24], [-0.83, 0.31, -2.24]]);
      panel('#242b37', [[-0.85, 0.34, -2.24], [0.85, 0.34, -2.24], [0.96, 0.26, -2.33], [-0.96, 0.26, -2.33]]);
      panel('#201b26', [[-1.04, 0.74, -2.04], [1.04, 0.74, -2.04], [0.91, 0.55, -2.14], [-0.91, 0.55, -2.14]]);
      const led = braking ? '#ffb99c' : '#ff4765';
      if (detailed) {
        ctx.shadowColor = '#ff3d64';
        ctx.shadowBlur = scale * (braking ? 0.14 : 0.07);
      }
      if (paint.lights === 'blade' || paint.lights === 'loop') {
        panel(led, [[-0.99, 0.715, -2.065], [0.99, 0.715, -2.065], [0.89, 0.67, -2.11], [-0.89, 0.67, -2.11]]);
      }
      for (const side of [-1, 1]) {
        if (paint.lights === 'bars') {
          for (const offset of [0.61, 0.75, 0.89]) {
            panel(led, [[side * offset, 0.711, -2.08], [side * (offset + 0.07), 0.711, -2.08], [side * (offset + 0.04), 0.59, -2.125], [side * (offset - 0.03), 0.59, -2.125]]);
          }
        } else if (paint.lights !== 'blade') {
          const inner = paint.lights === 'loop' ? 0.67 : 0.43;
          panel(led, [[side * inner, 0.68, -2.105], [side * 0.91, 0.68, -2.105], [side * 0.81, 0.605, -2.13], [side * inner, 0.627, -2.13]]);
        }
      }
      ctx.shadowBlur = 0;
      for (const side of [-1, 1]) {
        panel('#818b9c', [[side * 0.61, 0.41, -2.21], [side * 0.88, 0.41, -2.21], [side * 0.82, 0.32, -2.25], [side * 0.64, 0.32, -2.25]]);
        panel('#141822', [[side * 0.65, 0.391, -2.22], [side * 0.83, 0.391, -2.22], [side * 0.80, 0.345, -2.26], [side * 0.66, 0.345, -2.26]]);
        if (boost) {
          ctx.shadowColor = '#4beaff';
          ctx.shadowBlur = scale * 0.16;
          panel('#37dcff', [[side * 0.69, 0.38, -2.22], [side * 0.88, 0.38, -2.22], [side * 0.78, 0.28, -2.84 - Math.random() * 0.42]]);
          ctx.shadowBlur = 0;
          panel('#e3fdff', [[side * 0.73, 0.37, -2.23], [side * 0.83, 0.37, -2.23], [side * 0.78, 0.29, -2.72]]);
        }
      }
      if (detailed) {
        for (const offset of [-0.41, -0.20, 0.2, 0.41]) {
          panel('#555d71', [[offset, 0.34, -2.24], [offset + 0.035, 0.34, -2.24], [offset + 0.045, 0.265, -2.34], [offset + 0.005, 0.265, -2.34]]);
        }
      }
      panel('#b8c8d6', [[-0.13, 0.54, -2.15], [0.13, 0.54, -2.15], [0.12, 0.48, -2.18], [-0.12, 0.48, -2.18]]);

      if (playerKey === 'racer') {
        for (const side of [-1, 1]) panel('#292b34', [[side * 0.63, 0.84, -1.82], [side * 0.69, 1.08, -1.82], [side * 0.78, 1.08, -1.59], [side * 0.72, 0.85, -1.59]]);
        panel('#252733', [[-1.1, 1.08, -1.87], [1.1, 1.08, -1.87], [1.02, 1.11, -1.6], [-1.02, 1.11, -1.6]]);
        panel(paint.light, [[-1.1, 1.08, -1.88], [1.1, 1.08, -1.88], [1.1, 1.035, -1.88], [-1.1, 1.035, -1.88]]);
      } else if (playerKey === 'rocket') {
        panel('#171d23', [[-1.08, 0.84, -1.91], [-0.97, 0.97, -1.77], [0.97, 0.97, -1.77], [1.08, 0.84, -1.91]]);
        panel(paint.light, [[-0.97, 0.97, -1.77], [0.97, 0.97, -1.77], [0.91, 0.99, -1.65], [-0.91, 0.99, -1.65]]);
      } else if (playerKey === 'police' || playerKey === 'taxi') {
        const y = 1.43 * paint.height;
        const light = playerKey === 'police' ? '#6bdfff' : '#ffe090';
        panel(light, [[-0.33, y + 0.10, -0.16], [0.33, y + 0.10, -0.16], [0.29, y, -0.16], [-0.29, y, -0.16]]);
      }
    }

    pickup(item, elapsed) {
      const { ctx } = this;
      const [x, y, scale] = this.project(item.x, item.z, 0.8 + Math.sin(elapsed * 4 + item.z) * 0.14);
      const r = scale * 0.47;
      const color = item.type === 'nitro' ? '#71f3ff' : item.type === 'star' ? '#ffdc70' : '#95ffbf';
      const wide = r * (0.45 + 0.55 * Math.abs(Math.cos(elapsed * 3 + item.z)));
      ctx.shadowBlur = Math.min(14, r);
      ctx.shadowColor = color;
      shape(ctx, color, [[x, y - r], [x + wide, y], [x, y + r], [x - wide, y]]);
      ctx.shadowBlur = 0;
      shape(ctx, '#ffffffb9', [[x, y - r], [x + wide, y], [x, y + r * 0.23], [x - wide, y]]);
    }

    render(game) {
      if (!this.resize()) return;
      const { ctx, width: w, height: h } = this;
      this.track = TRACKS[game.trackKey];
      const chase = 7.2 + game.speed * 0.022 + game.boostCamera * 1.4;
      this.cameraZ = game.distance - chase;
      this.cameraCenter = roadCenter(this.cameraZ, this.track);
      this.tangent = (roadCenter(game.distance + 6, this.track) - this.cameraCenter) / (chase + 6);
      this.cameraX = game.cameraX * 0.96;
      this.cameraY = grade(game.distance) + 3.13;
      this.focal = h * 0.81;
      this.horizon = h * 0.39;

      ctx.save();
      if (game.impact > 0.47) ctx.translate(Math.sin(game.wallClock * 63) * 3, 0);
      this.backdrop(game);
      this.road(game);
      const player = { z: game.distance };
      const visible = game.items.filter((item) => item.z > this.cameraZ + 3.4 && item.z < this.cameraZ + DRAW_DISTANCE && !item.collected);
      visible.push(player);
      visible.sort((a, b) => b.z - a.z);
      for (const item of visible) {
        if (item === player) {
          const boost = game.boost > 0;
          if (!this.drawCarArt(game.x, game.distance, game.yaw, game.carKey, game.braking, boost, game.wallClock)) {
            this.fallbackCar(game.x, game.distance, game.yaw, CARS[game.carKey], game.braking, boost, game.carKey);
          }
        } else if (item.type === 'traffic') {
          if (!this.drawCarArt(item.x, item.z, 0, TRAFFIC_ART[item.paint], false, false, game.wallClock)) {
            this.fallbackCar(item.x, item.z, 0, TRAFFIC[item.paint], false, false);
          }
        } else {
          this.pickup(item, game.wallClock);
        }
      }

      const shade = ctx.createLinearGradient(0, h * 0.5, 0, h);
      shade.addColorStop(0, '#0d111600');
      shade.addColorStop(1, '#080b1254');
      ctx.fillStyle = shade;
      ctx.fillRect(0, h * 0.5, w, h * 0.5);
      if (game.boost > 0) this.speedLines(game);
      ctx.restore();
    }

    speedLines(game) {
      const { ctx, width: w, height: h } = this;
      ctx.lineWidth = Math.max(1, h / 550);
      ctx.strokeStyle = '#a5efff86';
      ctx.beginPath();
      for (let i = 0; i < 19; i++) {
        const angle = i * 2.399;
        const spread = ((game.wallClock * 2.8 + hash(i)) % 1) ** 2;
        const dx = Math.cos(angle) * w;
        const dy = Math.sin(angle) * h;
        if (Math.abs(dx * spread) < w * 0.24) continue;
        ctx.moveTo(w / 2 + dx * spread, this.horizon + dy * spread);
        ctx.lineTo(w / 2 + dx * (spread + 0.065), this.horizon + dy * (spread + 0.065));
      }
      ctx.stroke();
    }
  }

  app.RacerScene = RacerScene;
  app.RacerTracks = TRACKS;
  app.RacerCars = CARS;
  app.racerRoadCenter = roadCenter;
})(window.KidApp = window.KidApp || {});
