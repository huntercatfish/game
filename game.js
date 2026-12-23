'use strict';

const CONFIG = {
  width: 800,
  height: 560,
  paddleWidth: 120,
  paddleHeight: 16,
  paddleY: 522,
  paddleSpeed: 580,
  ballRadius: 8,
  ballSpeed: 420,
  maxBounceAngle: Math.PI / 3,
  minVyRatio: 0.28,
  initialLives: 3,
  normalScore: 10,
  specialScore: 20,
  targetMultiBalls: 3,
  pierceDuration: 6,
  powerupWidth: 46,
  powerupHeight: 22,
  powerupSpeed: 170,
  brickRows: 5,
  brickCols: 10,
  brickTop: 58,
  brickSide: 32,
  brickGap: 8,
  brickHeight: 26,
  maxSubstepDist: 4,
  highScoreKey: 'breakout_high_score_v1',
};

const ROW_COLORS = ['#f43f5e', '#fb923c', '#facc15', '#4ade80', '#38bdf8'];

// 對稱配置 10 塊特殊磚塊（5 塊多球 ×3、5 塊穿透 ⚡）
const SPECIAL_LAYOUT = {
  '0,2': 'pierce',
  '0,7': 'pierce',
  '1,4': 'multi',
  '1,5': 'multi',
  '2,1': 'multi',
  '2,8': 'multi',
  '3,3': 'pierce',
  '3,6': 'pierce',
  '4,4': 'pierce',
  '4,5': 'multi',
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function normalizeBallVelocity(vx, vy, speed) {
  const len = Math.hypot(vx, vy) || 1;
  let nx = vx / len;
  let ny = vy / len;

  // 避免球幾乎水平來回彈跳卡住
  if (Math.abs(ny) < CONFIG.minVyRatio) {
    ny = (ny < 0 ? -1 : 1) * CONFIG.minVyRatio;
    const remain = Math.sqrt(Math.max(0.01, 1 - ny * ny));
    nx = (nx < 0 ? -1 : 1) * remain;
  }

  return { vx: nx * speed, vy: ny * speed };
}

function buildBricks() {
  const bricks = [];
  const totalGap = CONFIG.brickGap * (CONFIG.brickCols - 1);
  const brickWidth = (CONFIG.width - CONFIG.brickSide * 2 - totalGap) / CONFIG.brickCols;

  for (let row = 0; row < CONFIG.brickRows; row++) {
    for (let col = 0; col < CONFIG.brickCols; col++) {
      const powerup = SPECIAL_LAYOUT[`${row},${col}`] || null;
      bricks.push({
        row,
        col,
        x: CONFIG.brickSide + col * (brickWidth + CONFIG.brickGap),
        y: CONFIG.brickTop + row * (CONFIG.brickHeight + CONFIG.brickGap),
        width: brickWidth,
        height: CONFIG.brickHeight,
        alive: true,
        color: ROW_COLORS[row % ROW_COLORS.length],
        special: powerup !== null,
        powerup,
      });
    }
  }

  return bricks;
}

function createParkedBall(paddle) {
  return {
    x: paddle.x + paddle.width / 2,
    y: paddle.y - CONFIG.ballRadius - 1,
    vx: 0,
    vy: 0,
    radius: CONFIG.ballRadius,
  };
}

function createGameState(highScore = 0) {
  const paddle = {
    x: (CONFIG.width - CONFIG.paddleWidth) / 2,
    y: CONFIG.paddleY,
    width: CONFIG.paddleWidth,
    height: CONFIG.paddleHeight,
  };

  return {
    status: 'ready', // 'ready' | 'playing' | 'paused' | 'won' | 'gameover'
    resumeStatus: 'playing',
    score: 0,
    highScore: Math.max(0, Number(highScore) || 0),
    lives: CONFIG.initialLives,
    pierceTimer: 0,
    paddle,
    balls: [createParkedBall(paddle)],
    bricks: buildBricks(),
    powerups: [],
    particles: [],
  };
}

function launchBalls(state) {
  if (state.status !== 'ready') return false;
  const angle = -Math.PI / 2 + (Math.random() * 0.5 - 0.25);
  state.balls.forEach((ball) => {
    const vel = normalizeBallVelocity(Math.cos(angle), Math.sin(angle), CONFIG.ballSpeed);
    ball.vx = vel.vx;
    ball.vy = vel.vy;
  });
  state.status = 'playing';
  return true;
}

function togglePause(state) {
  if (state.status === 'playing' || state.status === 'ready') {
    state.resumeStatus = state.status;
    state.status = 'paused';
    return true;
  }
  if (state.status === 'paused') {
    state.status = state.resumeStatus || 'playing';
    return true;
  }
  return false;
}

function applyPowerup(state, type) {
  if (type === 'pierce') {
    state.pierceTimer = CONFIG.pierceDuration;
    return;
  }

  if (type === 'multi') {
    const needed = CONFIG.targetMultiBalls - state.balls.length;
    if (needed <= 0) return;

    const base = state.balls[0] || createParkedBall(state.paddle);
    const baseAngle =
      base.vx === 0 && base.vy === 0 ? -Math.PI / 2 : Math.atan2(base.vy, base.vx);
    const offsets = [0.38, -0.38, 0.68, -0.68];

    for (let i = 0; i < needed; i++) {
      const angle = baseAngle + offsets[i % offsets.length];
      const vel = normalizeBallVelocity(Math.cos(angle), Math.sin(angle), CONFIG.ballSpeed);
      state.balls.push({
        x: clamp(base.x, CONFIG.ballRadius + 2, CONFIG.width - CONFIG.ballRadius - 2),
        y: clamp(base.y, CONFIG.ballRadius + 2, CONFIG.paddleY - CONFIG.ballRadius - 4),
        vx: vel.vx,
        vy: vel.vy,
        radius: CONFIG.ballRadius,
      });
    }
  }
}

function spawnParticles(state, x, y, color, count = 8) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 70 + Math.random() * 140;
    state.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.2,
      maxLife: 0.55,
      color,
      size: 3 + Math.random() * 3,
    });
  }
}

function circleIntersectsRect(ball, rect) {
  const closestX = clamp(ball.x, rect.x, rect.x + rect.width);
  const closestY = clamp(ball.y, rect.y, rect.y + rect.height);
  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  return dx * dx + dy * dy <= ball.radius * ball.radius;
}

function rectsIntersect(a, b) {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function updatePaddle(state, dt, input) {
  const paddle = state.paddle;
  const moveDir = (input.right ? 1 : 0) - (input.left ? 1 : 0);

  if (moveDir !== 0) {
    paddle.x += moveDir * CONFIG.paddleSpeed * dt;
  } else if (typeof input.pointerX === 'number') {
    paddle.x = input.pointerX - paddle.width / 2;
  }

  paddle.x = clamp(paddle.x, 0, CONFIG.width - paddle.width);
}

function stepGame(state, rawDt, input = {}) {
  const events = [];
  if (state.status !== 'playing' && state.status !== 'ready') {
    return events;
  }

  const dt = clamp(rawDt, 0, 0.05);
  updatePaddle(state, dt, input);

  // 更新視覺粒子
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }

  // 待發球狀態：球跟著平台移動
  if (state.status === 'ready') {
    state.balls.forEach((ball) => {
      ball.x = state.paddle.x + state.paddle.width / 2;
      ball.y = state.paddle.y - ball.radius - 1;
    });
    return events;
  }

  // 穿透計時倒數
  if (state.pierceTimer > 0) {
    state.pierceTimer = Math.max(0, state.pierceTimer - dt);
  }

  // 子步進更新球的位置與碰撞，避免穿牆或穿磚
  const maxStep = CONFIG.ballSpeed * dt;
  const steps = Math.max(1, Math.ceil(maxStep / CONFIG.maxSubstepDist));
  const subDt = dt / steps;

  for (let s = 0; s < steps; s++) {
    for (let i = state.balls.length - 1; i >= 0; i--) {
      const ball = state.balls[i];
      ball.x += ball.vx * subDt;
      ball.y += ball.vy * subDt;

      // 左右牆反彈
      if (ball.x - ball.radius <= 0) {
        ball.x = ball.radius;
        ball.vx = Math.abs(ball.vx);
        events.push('wall');
      } else if (ball.x + ball.radius >= CONFIG.width) {
        ball.x = CONFIG.width - ball.radius;
        ball.vx = -Math.abs(ball.vx);
        events.push('wall');
      }

      // 上牆反彈
      if (ball.y - ball.radius <= 0) {
        ball.y = ball.radius;
        ball.vy = Math.abs(ball.vy);
        events.push('wall');
      }

      // 平台反彈
      if (ball.vy > 0 && circleIntersectsRect(ball, state.paddle)) {
        const paddleCenter = state.paddle.x + state.paddle.width / 2;
        const hitOffset = clamp((ball.x - paddleCenter) / (state.paddle.width / 2), -1, 1);
        const angle = hitOffset * CONFIG.maxBounceAngle;
        const vel = normalizeBallVelocity(
          Math.sin(angle),
          -Math.cos(angle),
          CONFIG.ballSpeed
        );
        ball.vx = vel.vx;
        ball.vy = vel.vy;
        ball.y = state.paddle.y - ball.radius - 0.5;
        events.push('paddle');
      }

      // 磚塊碰撞
      let bouncedBrickThisStep = false;
      const isPiercing = state.pierceTimer > 0;

      for (let b = 0; b < state.bricks.length; b++) {
        const brick = state.bricks[b];
        if (!brick.alive || !circleIntersectsRect(ball, brick)) continue;

        brick.alive = false;
        state.score += brick.special ? CONFIG.specialScore : CONFIG.normalScore;
        if (state.score > state.highScore) {
          state.highScore = state.score;
        }
        events.push('brick');
        spawnParticles(
          state,
          brick.x + brick.width / 2,
          brick.y + brick.height / 2,
          brick.special ? (brick.powerup === 'multi' ? '#34d399' : '#fbbf24') : brick.color
        );

        // 特殊磚塊掉落道具
        if (brick.special && brick.powerup) {
          state.powerups.push({
            type: brick.powerup,
            x: brick.x + brick.width / 2 - CONFIG.powerupWidth / 2,
            y: brick.y + brick.height / 2 - CONFIG.powerupHeight / 2,
            width: CONFIG.powerupWidth,
            height: CONFIG.powerupHeight,
            vy: CONFIG.powerupSpeed,
          });
        }

        // 非穿透狀態才反彈，且每個子步只反彈一次
        if (!isPiercing && !bouncedBrickThisStep) {
          const overlapLeft = ball.x + ball.radius - brick.x;
          const overlapRight = brick.x + brick.width - (ball.x - ball.radius);
          const overlapTop = ball.y + ball.radius - brick.y;
          const overlapBottom = brick.y + brick.height - (ball.y - ball.radius);
          const minOverlapX = Math.min(overlapLeft, overlapRight);
          const minOverlapY = Math.min(overlapTop, overlapBottom);

          if (minOverlapX < minOverlapY) {
            ball.vx = -ball.vx;
          } else {
            ball.vy = -ball.vy;
          }
          bouncedBrickThisStep = true;
          break;
        }
      }

      // 球掉出底部
      if (ball.y - ball.radius > CONFIG.height) {
        state.balls.splice(i, 1);
      }
    }

    // 過關檢查：所有磚塊消除
    if (state.bricks.every((brick) => !brick.alive)) {
      state.status = 'won';
      state.powerups = [];
      events.push('win');
      return events;
    }

    // 扣命檢查：所有球都漏接
    if (state.balls.length === 0) {
      state.lives -= 1;
      state.pierceTimer = 0;
      state.powerups = [];
      if (state.lives <= 0) {
        state.lives = 0;
        state.status = 'gameover';
        events.push('gameover');
      } else {
        state.status = 'ready';
        state.balls = [createParkedBall(state.paddle)];
        events.push('loseLife');
      }
      return events;
    }
  }

  // 更新掉落中的道具
  for (let i = state.powerups.length - 1; i >= 0; i--) {
    const item = state.powerups[i];
    item.y += item.vy * dt;

    if (rectsIntersect(item, state.paddle)) {
      applyPowerup(state, item.type);
      state.powerups.splice(i, 1);
      events.push('powerup');
    } else if (item.y > CONFIG.height) {
      state.powerups.splice(i, 1);
    }
  }

  return events;
}

// ---------------- 瀏覽器層（渲染、輸入、音效） ----------------

function createSoundPlayer() {
  let ctx = null;
  let muted = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'sine', gainPeak = 0.08, delay = 0) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isMuted: () => muted,
    toggleMute: () => {
      muted = !muted;
      return muted;
    },
    play(event) {
      switch (event) {
        case 'wall':
          tone(300, 0.05, 'triangle', 0.05);
          break;
        case 'paddle':
          tone(440, 0.07, 'triangle', 0.07);
          break;
        case 'brick':
          tone(620, 0.07, 'square', 0.045);
          break;
        case 'powerup':
          tone(587, 0.08, 'sine', 0.08, 0);
          tone(880, 0.12, 'sine', 0.08, 0.07);
          break;
        case 'loseLife':
          tone(220, 0.18, 'sawtooth', 0.06, 0);
          tone(155, 0.24, 'sawtooth', 0.06, 0.14);
          break;
        case 'gameover':
          tone(240, 0.18, 'sawtooth', 0.06, 0);
          tone(180, 0.18, 'sawtooth', 0.06, 0.16);
          tone(120, 0.35, 'sawtooth', 0.06, 0.32);
          break;
        case 'win':
          tone(523, 0.12, 'triangle', 0.08, 0);
          tone(659, 0.12, 'triangle', 0.08, 0.11);
          tone(784, 0.12, 'triangle', 0.08, 0.22);
          tone(1046, 0.28, 'triangle', 0.09, 0.33);
          break;
      }
    },
  };
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function renderGame(ctx, state) {
  ctx.clearRect(0, 0, CONFIG.width, CONFIG.height);

  // 背景微弱網格
  const bg = ctx.createLinearGradient(0, 0, 0, CONFIG.height);
  bg.addColorStop(0, '#0f172a');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);

  // 磚塊
  for (const brick of state.bricks) {
    if (!brick.alive) continue;

    drawRoundedRect(ctx, brick.x, brick.y, brick.width, brick.height, 6);
    if (brick.special) {
      const isMulti = brick.powerup === 'multi';
      ctx.fillStyle = isMulti ? '#065f46' : '#78350f';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = isMulti ? '#34d399' : '#fbbf24';
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 13px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isMulti ? '×3' : '⚡', brick.x + brick.width / 2, brick.y + brick.height / 2 + 0.5);
    } else {
      ctx.fillStyle = brick.color;
      ctx.fill();
      // 上緣高光
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(brick.x + 4, brick.y + 3, brick.width - 8, 4);
    }
  }

  // 掉落道具
  for (const item of state.powerups) {
    const isMulti = item.type === 'multi';
    drawRoundedRect(ctx, item.x, item.y, item.width, item.height, 11);
    ctx.fillStyle = isMulti ? '#10b981' : '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fefce8';
    ctx.stroke();

    ctx.fillStyle = '#020617';
    ctx.font = 'bold 12px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(isMulti ? '×3' : '⚡', item.x + item.width / 2, item.y + item.height / 2 + 0.5);
  }

  // 粒子
  for (const p of state.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;

  // 平台
  const paddle = state.paddle;
  const paddleGrad = ctx.createLinearGradient(paddle.x, paddle.y, paddle.x, paddle.y + paddle.height);
  paddleGrad.addColorStop(0, '#7dd3fc');
  paddleGrad.addColorStop(1, '#0284c7');
  drawRoundedRect(ctx, paddle.x, paddle.y, paddle.width, paddle.height, 8);
  ctx.fillStyle = paddleGrad;
  ctx.fill();

  // 球
  const isPiercing = state.pierceTimer > 0;
  for (const ball of state.balls) {
    ctx.save();
    if (isPiercing) {
      ctx.shadowColor = '#fbbf24';
      ctx.shadowBlur = 16;
    } else {
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 8;
    }
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = isPiercing ? '#fde047' : '#f8fafc';
    ctx.fill();
    ctx.restore();
  }

  // 待發球提示字
  if (state.status === 'ready') {
    ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
    ctx.font = '600 18px "Segoe UI", "Microsoft JhengHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('點擊畫面或按空白鍵發球', CONFIG.width / 2, CONFIG.height * 0.68);
  }
}

function loadHighScore() {
  try {
    return Number(localStorage.getItem(CONFIG.highScoreKey)) || 0;
  } catch {
    return 0;
  }
}

function saveHighScore(value) {
  try {
    localStorage.setItem(CONFIG.highScoreKey, String(value));
  } catch {
    // 忽略無痕或儲存空間受限錯誤
  }
}

function initBrowserGame() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const highScoreEl = document.getElementById('high-score');
  const livesEl = document.getElementById('lives');
  const pierceBadge = document.getElementById('pierce-badge');
  const pierceTimerEl = document.getElementById('pierce-timer');
  const pauseBtn = document.getElementById('pause-btn');
  const muteBtn = document.getElementById('mute-btn');
  const leaderboardBtn = document.getElementById('leaderboard-btn');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayMessage = document.getElementById('overlay-message');
  const overlayBtn = document.getElementById('overlay-btn');
  const overlayRankBtn = document.getElementById('overlay-rank-btn');
  const submitScoreForm = document.getElementById('submit-score-form');
  const playerNameInput = document.getElementById('player-name-input');
  const submitScoreBtn = document.getElementById('submit-score-btn');
  const submitStatus = document.getElementById('submit-status');
  const leaderboardModal = document.getElementById('leaderboard-modal');
  const leaderboardRefreshBtn = document.getElementById('leaderboard-refresh-btn');
  const leaderboardCloseBtn = document.getElementById('leaderboard-close-btn');
  const leaderboardStatus = document.getElementById('leaderboard-status');
  const leaderboardTable = document.getElementById('leaderboard-table');
  const leaderboardBody = document.getElementById('leaderboard-body');

  const sound = createSoundPlayer();
  const leaderboard = window.Leaderboard || null;
  let state = createGameState(loadHighScore());
  let savedHighScore = state.highScore;
  let scoreSubmitted = false;
  let lastOverlayStatus = '';

  if (leaderboard && playerNameInput) {
    playerNameInput.value = leaderboard.loadSavedName();
  }

  const input = { left: false, right: false, pointerX: null };

  function syncHud() {
    scoreEl.textContent = String(state.score);
    highScoreEl.textContent = String(state.highScore);
    if (state.highScore > savedHighScore) {
      savedHighScore = state.highScore;
      saveHighScore(savedHighScore);
    }

    const hearts = '❤️'.repeat(state.lives) + '🖤'.repeat(CONFIG.initialLives - state.lives);
    livesEl.textContent = hearts;
    livesEl.setAttribute('aria-label', `剩餘 ${state.lives} 條命`);

    if (state.pierceTimer > 0) {
      pierceBadge.classList.remove('hidden');
      pierceTimerEl.textContent = state.pierceTimer.toFixed(1);
    } else {
      pierceBadge.classList.add('hidden');
    }

    pauseBtn.textContent = state.status === 'paused' ? '繼續 (P)' : '暫停 (P)';
    pauseBtn.disabled = state.status === 'won' || state.status === 'gameover';

    if (state.status !== lastOverlayStatus) {
      lastOverlayStatus = state.status;
      const isResult = state.status === 'won' || state.status === 'gameover';
      if (isResult) {
        scoreSubmitted = false;
        submitScoreForm.classList.remove('hidden');
        overlayRankBtn.classList.remove('hidden');
        submitScoreBtn.disabled = false;
        submitScoreBtn.textContent = '送出';
        playerNameInput.disabled = false;
        submitStatus.textContent = '';
        submitStatus.className = 'submit-status';
      } else {
        submitScoreForm.classList.add('hidden');
        overlayRankBtn.classList.add('hidden');
      }
    }

    if (state.status === 'paused') {
      overlayTitle.textContent = '遊戲暫停';
      overlayMessage.textContent = '按 P 或點擊下方按鈕繼續遊戲。';
      overlayBtn.textContent = '繼續遊戲';
      overlay.classList.remove('hidden');
    } else if (state.status === 'won') {
      overlayTitle.textContent = '🎉 恭喜過關！';
      overlayMessage.textContent = `最終分數：${state.score}\n最高紀錄：${state.highScore}`;
      overlayBtn.textContent = '再玩一次';
      overlay.classList.remove('hidden');
    } else if (state.status === 'gameover') {
      overlayTitle.textContent = '遊戲結束';
      overlayMessage.textContent = `最終分數：${state.score}\n最高紀錄：${state.highScore}`;
      overlayBtn.textContent = '再玩一次';
      overlay.classList.remove('hidden');
    } else {
      overlay.classList.add('hidden');
    }
  }

  function setSubmitMessage(text, kind = '') {
    submitStatus.textContent = text;
    submitStatus.className = kind ? `submit-status is-${kind}` : 'submit-status';
  }

  async function loadLeaderboard() {
    if (!leaderboard) {
      leaderboardTable.classList.add('hidden');
      leaderboardStatus.textContent = '排行榜模組尚未載入';
      leaderboardStatus.className = 'leaderboard-status is-error';
      leaderboardStatus.classList.remove('hidden');
      return;
    }

    leaderboardTable.classList.add('hidden');
    leaderboardStatus.textContent = '正在讀取全服 Top 10...';
    leaderboardStatus.className = 'leaderboard-status';
    leaderboardStatus.classList.remove('hidden');

    try {
      const rows = await leaderboard.fetchTopScores();
      leaderboardBody.textContent = '';

      if (rows.length === 0) {
        leaderboardStatus.textContent = '目前還沒有紀錄，快來當第一名！';
        return;
      }

      const medals = ['🥇', '🥈', '🥉'];
      for (const row of rows) {
        const tr = document.createElement('tr');

        const tdRank = document.createElement('td');
        tdRank.textContent = medals[row.rank - 1] || String(row.rank);

        const tdName = document.createElement('td');
        tdName.textContent = row.name;

        const tdScore = document.createElement('td');
        tdScore.textContent = String(row.score);

        const tdWon = document.createElement('td');
        tdWon.textContent = row.won ? '過關' : '挑戰';
        tdWon.className = row.won ? 'tag-win' : 'tag-lose';

        tr.append(tdRank, tdName, tdScore, tdWon);
        leaderboardBody.appendChild(tr);
      }

      leaderboardStatus.classList.add('hidden');
      leaderboardTable.classList.remove('hidden');
    } catch (err) {
      leaderboardTable.classList.add('hidden');
      leaderboardStatus.textContent = `讀取失敗：${err.message || '請檢查網路或 Firebase 規則'}`;
      leaderboardStatus.className = 'leaderboard-status is-error';
      leaderboardStatus.classList.remove('hidden');
    }
  }

  function openLeaderboard() {
    if (state.status === 'playing') {
      togglePause(state);
      syncHud();
    }
    leaderboardModal.classList.remove('hidden');
    loadLeaderboard();
  }

  function closeLeaderboard() {
    leaderboardModal.classList.add('hidden');
  }

  function restartGame() {
    state = createGameState(state.highScore);
    scoreSubmitted = false;
    lastOverlayStatus = '';
    syncHud();
  }

  function toCanvasX(clientX) {
    const rect = canvas.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * CONFIG.width;
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) {
      return;
    }

    if (!leaderboardModal.classList.contains('hidden')) {
      if (e.key === 'Escape') {
        closeLeaderboard();
      }
      return;
    }

    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      input.left = true;
      input.pointerX = null;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      input.right = true;
      input.pointerX = null;
    } else if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (state.status === 'ready') {
        launchBalls(state);
        sound.play('paddle');
        syncHud();
      } else if (state.status === 'won' || state.status === 'gameover') {
        restartGame();
      }
    } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
      if (togglePause(state)) syncHud();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      input.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      input.right = false;
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    input.pointerX = toCanvasX(e.clientX);
  });

  canvas.addEventListener('pointerdown', (e) => {
    input.pointerX = toCanvasX(e.clientX);
    if (state.status === 'ready') {
      launchBalls(state);
      sound.play('paddle');
      syncHud();
    }
  });

  pauseBtn.addEventListener('click', () => {
    if (togglePause(state)) syncHud();
  });

  muteBtn.addEventListener('click', () => {
    const isMuted = sound.toggleMute();
    muteBtn.textContent = isMuted ? '🔇' : '🔊';
  });

  overlayBtn.addEventListener('click', () => {
    if (state.status === 'paused') {
      togglePause(state);
      syncHud();
    } else {
      restartGame();
    }
  });

  leaderboardBtn.addEventListener('click', openLeaderboard);
  overlayRankBtn.addEventListener('click', openLeaderboard);
  leaderboardRefreshBtn.addEventListener('click', loadLeaderboard);
  leaderboardCloseBtn.addEventListener('click', closeLeaderboard);
  leaderboardModal.addEventListener('click', (e) => {
    if (e.target === leaderboardModal) closeLeaderboard();
  });

  submitScoreForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (scoreSubmitted || !leaderboard) return;

    const name = playerNameInput.value;
    submitScoreBtn.disabled = true;
    playerNameInput.disabled = true;
    submitScoreBtn.textContent = '送出中...';
    setSubmitMessage('正在上傳分數...');

    try {
      await leaderboard.submitScore(name, state.score, state.status === 'won');
      scoreSubmitted = true;
      submitScoreBtn.textContent = '已送出';
      setSubmitMessage('已登錄全服排行榜！', 'success');
    } catch (err) {
      submitScoreBtn.disabled = false;
      playerNameInput.disabled = false;
      submitScoreBtn.textContent = '送出';
      setSubmitMessage(err.message || '送出失敗，請檢查網路或 Firebase 規則', 'error');
    }
  });

  let lastTime = performance.now();
  function loop(now) {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    const events = stepGame(state, dt, input);
    for (const ev of events) {
      sound.play(ev);
    }

    renderGame(ctx, state);
    syncHud();
    requestAnimationFrame(loop);
  }

  syncHud();
  requestAnimationFrame(loop);
}

if (typeof document !== 'undefined') {
  initBrowserGame();
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CONFIG,
    buildBricks,
    createGameState,
    launchBalls,
    togglePause,
    applyPowerup,
    stepGame,
  };
}
