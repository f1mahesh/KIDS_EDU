export type Point = { x: number; y: number };

export type PowerUpType = 'wide' | 'multi' | 'fire';

export interface Brick {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  color: string;
  powerUp?: PowerUpType;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  fire: boolean;
  hue: number;
  trail: { x: number; y: number; hue: number }[];
}

export interface FallingPowerUp {
  x: number;
  y: number;
  vy: number;
  type: PowerUpType;
}

export interface BrickSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  duration: number;
}

export interface BrickCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  duration: number;
}

export interface StepEvents {
  paddleHit: boolean;
  smashHit: boolean;
  brickBroken: boolean;
  wallHit: boolean;
  powerUpCaught?: PowerUpType;
  lifeLost: boolean;
  levelCleared: boolean;
}

const BRICK_COLORS = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8', '#a855f7'];
const BASE_PADDLE_W = 0.22;
const WIDE_PADDLE_W = 0.33;
const PADDLE_H = 0.028;
const PADDLE_Y = 0.84;
const BALL_RADIUS = 0.018;
const BASE_BALL_SPEED = 0.56;
const GESTURE_HOLD_SEC = 0.85;
const EXIT_HOLD_SEC = 1.0;

// Distinct 7-column level layouts (0=empty, 1=normal, 2=gold 2-hit, 3=titanium 3-hit)
const LEVEL_PATTERNS: number[][][] = [
  // Level 1: Classic Rainbow
  [
    [1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
    [1, 1, 1, 1, 1, 1, 1]
  ],
  // Level 2: Twin Towers
  [
    [2, 1, 0, 1, 0, 1, 2],
    [1, 1, 0, 2, 0, 1, 1],
    [1, 1, 1, 1, 1, 1, 1],
    [0, 1, 1, 1, 1, 1, 0]
  ],
  // Level 3: Diamond Fortress
  [
    [0, 0, 1, 2, 1, 0, 0],
    [0, 1, 2, 1, 2, 1, 0],
    [1, 2, 1, 2, 1, 2, 1],
    [0, 1, 1, 1, 1, 1, 0]
  ],
  // Level 4: Zig-Zag Wave
  [
    [2, 0, 2, 0, 2, 0, 2],
    [1, 2, 1, 2, 1, 2, 1],
    [0, 1, 1, 1, 1, 1, 0],
    [1, 0, 1, 2, 1, 0, 1],
    [1, 1, 0, 1, 0, 1, 1]
  ],
  // Level 5: Pyramid Shield
  [
    [0, 0, 0, 3, 0, 0, 0],
    [0, 0, 2, 1, 2, 0, 0],
    [0, 2, 1, 2, 1, 2, 0],
    [2, 1, 1, 1, 1, 1, 2],
    [1, 1, 1, 1, 1, 1, 1]
  ],
  // Level 6: Checkerboard Armor
  [
    [3, 1, 3, 1, 3, 1, 3],
    [1, 2, 1, 2, 1, 2, 1],
    [2, 1, 2, 1, 2, 1, 2],
    [1, 1, 1, 1, 1, 1, 1],
    [0, 2, 0, 2, 0, 2, 0]
  ],
  // Level 7: Crown Invader
  [
    [2, 0, 0, 3, 0, 0, 2],
    [2, 1, 0, 2, 0, 1, 2],
    [1, 2, 2, 3, 2, 2, 1],
    [1, 1, 1, 2, 1, 1, 1],
    [0, 1, 0, 1, 0, 1, 0]
  ],
  // Level 8: Titanium Vault
  [
    [3, 2, 3, 2, 3, 2, 3],
    [2, 1, 2, 1, 2, 1, 2],
    [1, 2, 1, 3, 1, 2, 1],
    [1, 1, 1, 2, 1, 1, 1],
    [2, 0, 2, 1, 2, 0, 2]
  ]
];

export class BrickBreakerEngine {
  level = 1;
  score = 0;
  bestScore = 0;
  lives = 3;
  combo = 0;
  gameOver = false;
  awaitingNextLevel = false;
  paused = false;

  paddleX = 0.5;
  paddleTargetX = 0.5;
  paddleW = BASE_PADDLE_W;
  paddleVy = 0;
  paddleVz = 0;
  paddleFlash = 0;

  gestureProgress = 0;
  exitProgress = 0;

  wideUntil = 0;
  fireUntil = 0;

  bricks: Brick[] = [];
  balls: Ball[] = [];
  powerUps: FallingPowerUp[] = [];
  sparks: BrickSpark[] = [];
  callouts: BrickCallout[] = [];

  private nextBrickId = 1;
  private handMem: { x: number; y: number; smoothSpan?: number; seen: number } | null = null;

  constructor() {
    this.buildLevel(1);
    this.spawnBall();
  }

  buildLevel(level: number) {
    this.level = level;
    this.bricks = [];
    this.powerUps = [];
    const pattern = LEVEL_PATTERNS[(level - 1) % LEVEL_PATTERNS.length];
    const extraArmor = Math.floor((level - 1) / LEVEL_PATTERNS.length);
    const cols = 7;
    const marginX = 0.06;
    const gapX = 0.012;
    const gapY = 0.014;
    const totalW = 1 - marginX * 2;
    const brickW = (totalW - gapX * (cols - 1)) / cols;
    const brickH = 0.042;
    const startY = 0.13;

    for (let r = 0; r < pattern.length; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = pattern[r][c];
        if (!cell) continue;
        const hp = Math.min(3, cell + (r === 0 ? extraArmor : 0));
        let powerUp: PowerUpType | undefined;
        if ((r + c + level) % 8 === 2) powerUp = 'multi';
        else if ((r + c + level) % 10 === 5) powerUp = 'wide';
        else if ((r + c + level) % 12 === 7) powerUp = 'fire';

        const color =
          hp >= 3 ? '#e2e8f0' : hp === 2 ? '#fbbf24' : BRICK_COLORS[(r + level - 1) % BRICK_COLORS.length];

        this.bricks.push({
          id: this.nextBrickId++,
          x: marginX + c * (brickW + gapX),
          y: startY + r * (brickH + gapY),
          w: brickW,
          h: brickH,
          hp,
          maxHp: hp,
          color,
          powerUp
        });
      }
    }
  }

  spawnBall(offsetX = 0) {
    const angle = (Math.random() - 0.5) * 0.5;
    const speed = Math.min(0.88, BASE_BALL_SPEED + (this.level - 1) * 0.032);
    this.balls.push({
      x: Math.max(0.1, Math.min(0.9, this.paddleX + offsetX)),
      y: PADDLE_Y - BALL_RADIUS - 0.02,
      vx: Math.sin(angle) * speed,
      vy: -Math.cos(angle) * speed,
      radius: BALL_RADIUS,
      fire: false,
      hue: Math.floor(Math.random() * 360),
      trail: []
    });
  }

  startNextLevel() {
    if (!this.awaitingNextLevel) return;
    this.awaitingNextLevel = false;
    this.gestureProgress = 0;
    this.exitProgress = 0;
    this.combo = 0;
    this.balls = [];
    this.buildLevel(this.level + 1);
    this.spawnBall();
  }

  resetGame() {
    this.score = 0;
    this.lives = 3;
    this.combo = 0;
    this.gameOver = false;
    this.awaitingNextLevel = false;
    this.paused = false;
    this.gestureProgress = 0;
    this.exitProgress = 0;
    this.paddleX = 0.5;
    this.paddleTargetX = 0.5;
    this.paddleW = BASE_PADDLE_W;
    this.wideUntil = 0;
    this.fireUntil = 0;
    this.balls = [];
    this.sparks = [];
    this.callouts = [];
    this.buildLevel(1);
    this.spawnBall();
  }

  /**
   * Hold both hands as closed fists steady for 1s to exit back to Home hands-free.
   */
  updateExitGesture(bothFists: boolean, dt: number): boolean {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (bothFists) {
      this.exitProgress = Math.min(1, this.exitProgress + safeDt / EXIT_HOLD_SEC);
      if (this.exitProgress >= 1) {
        this.exitProgress = 0;
        return true;
      }
    } else {
      this.exitProgress = Math.max(0, this.exitProgress - safeDt * 2.0);
    }
    return false;
  }

  /**
   * Hold an open palm steady when a round ends (Level Complete or Game Over)
   * to advance or replay hands-free.
   */
  updateMenuGesture(openHand: boolean, dt: number): 'next' | 'replay' | null {
    if (!this.gameOver && !this.awaitingNextLevel) {
      this.gestureProgress = 0;
    this.exitProgress = 0;
      return null;
    }
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (openHand) {
      this.gestureProgress = Math.min(1, this.gestureProgress + safeDt / GESTURE_HOLD_SEC);
      if (this.gestureProgress >= 1) {
        this.gestureProgress = 0;
    this.exitProgress = 0;
        if (this.gameOver) {
          this.resetGame();
          return 'replay';
        }
        this.startNextLevel();
        return 'next';
      }
    } else {
      this.gestureProgress = Math.max(0, this.gestureProgress - safeDt * 1.8);
    }
    return null;
  }

  /**
   * Smoothly update paddle target and smash velocity from tracked hand.
   */
  updateHand(palm: Point | undefined, now: number, span?: number, handSeen?: number) {
    if (!palm) {
      this.paddleVy *= 0.8;
      this.paddleVz *= 0.8;
      return;
    }

    const clampedX = Math.max(this.paddleW * 0.5, Math.min(1 - this.paddleW * 0.5, palm.x));
    // Deadzone + gentle smoothing suppresses camera micro-jitter
    if (Math.abs(clampedX - this.paddleTargetX) > 0.0035) {
      this.paddleTargetX = this.paddleTargetX * 0.25 + clampedX * 0.75;
    }

    if (!this.handMem || now - this.handMem.seen > 150) {
      this.handMem = { x: palm.x, y: palm.y, smoothSpan: span, seen: now };
      return;
    }
    if (handSeen !== undefined && handSeen === this.handMem.seen) {
      return;
    }

    const dt = Math.max(0.012, (now - this.handMem.seen) / 1000);
    const vy = (palm.y - this.handMem.y) / dt;

    let vz = 0;
    if (span !== undefined) {
      if (this.handMem.smoothSpan !== undefined) {
        const nextSmooth = this.handMem.smoothSpan * 0.6 + span * 0.4;
        const growth = nextSmooth - this.handMem.smoothSpan;
        if (growth > 0.006) {
          vz = (growth / dt) * 4.0;
        }
        this.handMem.smoothSpan = nextSmooth;
      } else {
        this.handMem.smoothSpan = span;
      }
    }

    this.paddleVy = this.paddleVy * 0.35 + vy * 0.65;
    this.paddleVz = this.paddleVz * 0.35 + vz * 0.65;
    this.handMem.x = palm.x;
    this.handMem.y = palm.y;
    this.handMem.seen = handSeen ?? now;
  }

  setPointerX(nx: number, vy = 0) {
    this.paddleTargetX = Math.max(this.paddleW * 0.5, Math.min(1 - this.paddleW * 0.5, nx));
    this.paddleVy = vy;
  }

  private addSparks(x: number, y: number, color: string, count = 8) {
    for (let i = 0; i < count; i++) {
      const theta = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 0.2 + Math.random() * 0.45;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(theta) * spd,
        vy: Math.sin(theta) * spd,
        color,
        size: 3 + Math.random() * 3.5,
        age: 0,
        duration: 0.42 + Math.random() * 0.18
      });
    }
  }

  private addCallout(x: number, y: number, text: string, color: string) {
    this.callouts.push({ x, y, text, color, age: 0, duration: 0.75 });
  }

  step(dt: number, now: number): StepEvents {
    const events: StepEvents = {
      paddleHit: false,
      smashHit: false,
      brickBroken: false,
      wallHit: false,
      lifeLost: false,
      levelCleared: false
    };

    const safeDt = Math.min(0.04, Math.max(0.001, dt));

    // Keep sparks & callouts animating even during Level Complete banner
    this.sparks = this.sparks.filter((sp) => {
      sp.age += safeDt;
      sp.x += sp.vx * safeDt;
      sp.y += sp.vy * safeDt;
      return sp.age < sp.duration;
    });

    this.callouts = this.callouts.filter((c) => {
      c.age += safeDt;
      return c.age < c.duration;
    });

    if (this.gameOver || this.awaitingNextLevel || this.paused) return events;

    this.paddleW = now < this.wideUntil ? WIDE_PADDLE_W : BASE_PADDLE_W;
    const globalFire = now < this.fireUntil;

    // Velocity-adaptive exponential smoothing for silky 60fps paddle glide
    const diff = this.paddleTargetX - this.paddleX;
    const followRate = Math.abs(diff) > 0.08 ? 26 : 16;
    this.paddleX += diff * Math.min(1, safeDt * followRate);
    this.paddleX = Math.max(this.paddleW * 0.5, Math.min(1 - this.paddleW * 0.5, this.paddleX));
    this.paddleFlash = Math.max(0, this.paddleFlash - safeDt * 4);

    // Continuously cycle ball hue
    for (const ball of this.balls) {
      ball.hue = (ball.hue + safeDt * 140) % 360;
    }

    const subSteps = 3;
    const subDt = safeDt / subSteps;

    for (let s = 0; s < subSteps; s++) {
      for (const ball of this.balls) {
        ball.x += ball.vx * subDt;
        ball.y += ball.vy * subDt;

        if (ball.x - ball.radius < 0) {
          ball.x = ball.radius;
          ball.vx = Math.abs(ball.vx);
          ball.hue = (ball.hue + 40) % 360;
          events.wallHit = true;
        } else if (ball.x + ball.radius > 1) {
          ball.x = 1 - ball.radius;
          ball.vx = -Math.abs(ball.vx);
          ball.hue = (ball.hue + 40) % 360;
          events.wallHit = true;
        }
        if (ball.y - ball.radius < 0.06) {
          ball.y = 0.06 + ball.radius;
          ball.vy = Math.abs(ball.vy);
          ball.hue = (ball.hue + 40) % 360;
          events.wallHit = true;
        }

        const pLeft = this.paddleX - this.paddleW * 0.5;
        const pRight = this.paddleX + this.paddleW * 0.5;
        if (
          ball.vy > 0 &&
          ball.y + ball.radius >= PADDLE_Y - PADDLE_H * 0.5 &&
          ball.y - ball.radius <= PADDLE_Y + PADDLE_H * 0.5 &&
          ball.x >= pLeft - ball.radius * 0.5 &&
          ball.x <= pRight + ball.radius * 0.5
        ) {
          const hitNorm = Math.max(-1, Math.min(1, (ball.x - this.paddleX) / (this.paddleW * 0.5)));
          const bounceAngle = hitNorm * 1.05;
          const isSmash = this.paddleVy < -0.55 || this.paddleVz > 0.7;
          const baseSpd = Math.min(0.88, BASE_BALL_SPEED + (this.level - 1) * 0.032);
          const speed = isSmash ? baseSpd * 1.42 : baseSpd;

          ball.vx = Math.sin(bounceAngle) * speed;
          ball.vy = -Math.cos(bounceAngle) * speed;
          ball.y = PADDLE_Y - PADDLE_H * 0.5 - ball.radius - 0.002;
          ball.fire = isSmash || globalFire;
          ball.hue = (ball.hue + 55) % 360;

          this.combo = 0;
          this.paddleFlash = 1;
          events.paddleHit = true;
          if (isSmash) {
            events.smashHit = true;
            this.addCallout(ball.x, PADDLE_Y - 0.05, 'SMASH!', '#fb923c');
            this.addSparks(ball.x, PADDLE_Y, '#fb923c', 10);
          }
        }

        for (let i = this.bricks.length - 1; i >= 0; i--) {
          const b = this.bricks[i];
          const closestX = Math.max(b.x, Math.min(ball.x, b.x + b.w));
          const closestY = Math.max(b.y, Math.min(ball.y, b.y + b.h));
          const dx = ball.x - closestX;
          const dy = ball.y - closestY;
          if (dx * dx + dy * dy <= ball.radius * ball.radius) {
            b.hp -= ball.fire ? 2 : 1;
            ball.hue = (ball.hue + 65) % 360;
            events.brickBroken = true;

            if (!ball.fire) {
              if (Math.abs(dx) > Math.abs(dy)) {
                ball.vx = -ball.vx;
              } else {
                ball.vy = -ball.vy;
              }
            }

            if (b.hp <= 0) {
              this.bricks.splice(i, 1);
              this.combo += 1;
              const pts = (b.maxHp >= 3 ? 40 : b.maxHp === 2 ? 25 : 10) + Math.min(20, this.combo * 2);
              this.score += pts;
              this.bestScore = Math.max(this.bestScore, this.score);
              this.addSparks(b.x + b.w * 0.5, b.y + b.h * 0.5, b.color, 9);
              this.addCallout(b.x + b.w * 0.5, b.y + b.h * 0.5, `+${pts}`, b.color);

              if (b.powerUp) {
                this.powerUps.push({
                  x: b.x + b.w * 0.5,
                  y: b.y + b.h * 0.5,
                  vy: 0.24,
                  type: b.powerUp
                });
              }
            } else {
              this.addSparks(closestX, closestY, '#fde047', 5);
            }
            break;
          }
        }
      }
    }

    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      ball.trail.push({ x: ball.x, y: ball.y, hue: ball.hue });
      if (ball.trail.length > 10) ball.trail.shift();

      if (ball.y - ball.radius > 1.03) {
        this.balls.splice(i, 1);
      }
    }

    if (this.balls.length === 0) {
      this.lives -= 1;
      this.combo = 0;
      events.lifeLost = true;
      if (this.lives <= 0) {
        this.gameOver = true;
      } else {
        this.spawnBall();
      }
    }

    const pLeft = this.paddleX - this.paddleW * 0.5;
    const pRight = this.paddleX + this.paddleW * 0.5;
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const p = this.powerUps[i];
      p.y += p.vy * safeDt;
      if (
        p.y >= PADDLE_Y - PADDLE_H &&
        p.y <= PADDLE_Y + PADDLE_H &&
        p.x >= pLeft - 0.02 &&
        p.x <= pRight + 0.02
      ) {
        events.powerUpCaught = p.type;
        if (p.type === 'wide') {
          this.wideUntil = now + 9000;
          this.addCallout(p.x, PADDLE_Y - 0.05, 'WIDE PADDLE!', '#38bdf8');
        } else if (p.type === 'fire') {
          this.fireUntil = now + 7000;
          for (const b of this.balls) b.fire = true;
          this.addCallout(p.x, PADDLE_Y - 0.05, 'FIREBALL!', '#fb923c');
        } else if (p.type === 'multi') {
          this.spawnBall(-0.04);
          this.spawnBall(0.04);
          this.addCallout(p.x, PADDLE_Y - 0.05, 'MULTI-BALL!', '#4ade80');
        }
        this.powerUps.splice(i, 1);
      } else if (p.y > 1.04) {
        this.powerUps.splice(i, 1);
      }
    }

    if (this.bricks.length === 0 && !this.gameOver) {
      events.levelCleared = true;
      this.score += 100;
      this.bestScore = Math.max(this.bestScore, this.score);
      this.awaitingNextLevel = true;
      this.gestureProgress = 0;
    this.exitProgress = 0;
      this.addCallout(0.5, 0.4, `LEVEL ${this.level} CLEAR!`, '#fde047');
    }

    return events;
  }
}
