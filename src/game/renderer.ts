import { BALL_RADIUS, PITCH } from './constants';
import { Ball, Club, Particle, PenaltyState, Player } from './types';

export interface RenderState {
  homeClub: Club;
  awayClub: Club;
  players: Player[];
  ball: Ball;
  particles: Particle[];
  controlledId: string;
  cameraX: number;
  cameraY: number;
  netRippleTop: number;
  netRippleBottom: number;
  shotPower: number;
  isChargingShot: boolean;
  penalty: PenaltyState | null;
  goalFlashTimer: number;
}

// Deterministic pixel grass blades & wear spots
const GRASS_SPECKS: Array<{ x: number; y: number; shade: string }> = [];
for (let i = 0; i < 240; i++) {
  const rx = ((i * 73 + 19) % 480) + 10;
  const ry = ((i * 137 + 41) % 700) + 10;
  GRASS_SPECKS.push({
    x: rx,
    y: ry,
    shade: i % 3 === 0 ? '#5c9c15' : '#80c829',
  });
}

const WORN_PATCHES: Array<{ x: number; y: number; rx: number; ry: number }> = [
  // Top wings outside penalty box (just like reference screenshot)
  { x: 56, y: 26, rx: 28, ry: 16 },
  { x: 444, y: 26, rx: 28, ry: 16 },
  // Bottom wings outside penalty box
  { x: 56, y: PITCH.height - 26, rx: 28, ry: 16 },
  { x: 444, y: PITCH.height - 26, rx: 28, ry: 16 },
  // Subtle goalmouth wear
  { x: PITCH.width / 2, y: 18, rx: 32, ry: 10 },
  { x: PITCH.width / 2, y: PITCH.height - 18, rx: 32, ry: 10 },
];

export function renderGame(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  state: RenderState
) {
  ctx.imageSmoothingEnabled = false;

  // Background outside world
  ctx.fillStyle = '#365314';
  ctx.fillRect(0, 0, viewW, viewH);

  const offsetX = Math.round(viewW / 2 - state.cameraX);
  const offsetY = Math.round(viewH / 2 - state.cameraY);

  ctx.save();
  ctx.translate(offsetX, offsetY);

  drawPitchSurroundings(ctx);
  drawPitchTurf(ctx);
  drawPitchLines(ctx);

  // Top goal back net behind players inside goal
  drawGoalBack(ctx, 'top', state.netRippleTop);

  // Depth-sort entities by ground Y coordinate
  type DrawItem =
    | { kind: 'player'; y: number; player: Player }
    | { kind: 'ball'; y: number };

  const items: DrawItem[] = state.players.map((p) => ({
    kind: 'player',
    y: p.y,
    player: p,
  }));
  items.push({ kind: 'ball', y: state.ball.y });
  items.sort((a, b) => a.y - b.y);

  // Draw ground shadows first so overlapping sprites stay clean
  for (const p of state.players) {
    drawPlayerShadow(ctx, p, p.id === state.controlledId);
  }
  drawBallShadow(ctx, state.ball);

  // Draw penalty aim indicator on turf if active
  if (state.penalty && state.penalty.turn === 'home' && state.penalty.step === 'AIMING') {
    drawPenaltyAimTarget(ctx, state.penalty);
  }

  // Draw sorted players & ball
  for (const item of items) {
    if (item.kind === 'ball') {
      drawBall(ctx, state.ball);
    } else {
      const p = item.player;
      const club = p.team === 'home' ? state.homeClub : state.awayClub;
      drawPlayerSprite(
        ctx,
        p,
        club,
        p.id === state.controlledId,
        state.isChargingShot && p.id === state.controlledId ? state.shotPower : 0
      );
    }
  }

  // Draw goal front posts & crossbars over players inside goal mouth
  drawGoalFrame(ctx, 'top', state.netRippleTop);
  drawGoalBack(ctx, 'bottom', state.netRippleBottom);
  drawGoalFrame(ctx, 'bottom', state.netRippleBottom);

  // Particles (grass dust, confetti, kick sparks)
  drawParticles(ctx, state.particles);

  ctx.restore();

  // Subtle goal camera flash
  if (state.goalFlashTimer > 0) {
    const alpha = Math.min(0.28, state.goalFlashTimer * 0.45);
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }
}

function drawPitchSurroundings(ctx: CanvasRenderingContext2D) {
  const { width, height, marginX, marginY } = PITCH;

  // Outer grass apron
  ctx.fillStyle = '#4d7c0f';
  ctx.fillRect(-marginX, -marginY, width + marginX * 2, height + marginY * 2);

  // Concrete / stadium track strip along top and bottom (matching reference screenshot)
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-marginX, -42, width + marginX * 2, 16);
  ctx.fillRect(-marginX, height + 26, width + marginX * 2, 16);

  ctx.fillStyle = '#64748b';
  ctx.fillRect(-marginX, -28, width + marginX * 2, 2);
  ctx.fillRect(-marginX, height + 26, width + marginX * 2, 2);

  // Dark stadium hedge / trees behind top track
  ctx.fillStyle = '#365314';
  ctx.fillRect(-marginX, -marginY, width + marginX * 2, 38);
  const bushPositions = [35, 118, 295, 390, 465];
  for (const bx of bushPositions) {
    ctx.fillStyle = '#2d4a0e';
    ctx.fillRect(bx - 14, -56, 28, 18);
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(bx - 10, -60, 20, 14);
  }

  // Perimeter advertising boards along top & bottom goal lines
  const boardColors = ['#e2e8f0', '#2563eb', '#eab308', '#16a34a', '#f8fafc', '#dc2626'];
  const boardW = 50;
  for (let x = -20, idx = 0; x < width + 20; x += boardW, idx++) {
    const bg = boardColors[idx % boardColors.length];
    // Top board
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, -22, boardW, 11);
    ctx.fillStyle = bg;
    ctx.fillRect(x + 1, -21, boardW - 2, 9);
    ctx.fillStyle = bg === '#e2e8f0' || bg === '#f8fafc' || bg === '#eab308' ? '#1e293b' : '#f8fafc';
    ctx.fillRect(x + 8, -18, boardW - 18, 3);

    // Bottom board
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(x, height + 11, boardW, 11);
    ctx.fillStyle = bg;
    ctx.fillRect(x + 1, height + 12, boardW - 2, 9);
    ctx.fillStyle = bg === '#e2e8f0' || bg === '#f8fafc' || bg === '#eab308' ? '#1e293b' : '#f8fafc';
    ctx.fillRect(x + 8, height + 15, boardW - 18, 3);
  }

  // Side perimeter boards
  for (let y = 0, idx = 0; y < height; y += 60, idx++) {
    const bg = boardColors[(idx + 2) % boardColors.length];
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-18, y, 8, 58);
    ctx.fillStyle = bg;
    ctx.fillRect(-17, y + 1, 6, 56);

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(width + 10, y, 8, 58);
    ctx.fillStyle = bg;
    ctx.fillRect(width + 11, y + 1, 6, 56);
  }
}

function drawPitchTurf(ctx: CanvasRenderingContext2D) {
  const { width, height } = PITCH;
  const bandH = 40;

  // Pitch apron grass
  ctx.fillStyle = '#65a818';
  ctx.fillRect(-10, -10, width + 20, height + 20);

  // Alternating mowed green stripes (vivid arcade grass)
  for (let y = 0; y < height; y += bandH) {
    const isLight = Math.floor(y / bandH) % 2 === 0;
    ctx.fillStyle = isLight ? '#73bc20' : '#68ad1a';
    ctx.fillRect(0, y, width, Math.min(bandH, height - y));
  }

  // Worn brownish turf patches matching the screenshot
  for (const patch of WORN_PATCHES) {
    ctx.fillStyle = 'rgba(138, 96, 50, 0.36)';
    ctx.beginPath();
    ctx.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(155, 110, 62, 0.25)';
    ctx.beginPath();
    ctx.ellipse(patch.x - 3, patch.y - 1, patch.rx * 0.65, patch.ry * 0.65, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle pixel turf flecks
  for (const s of GRASS_SPECKS) {
    ctx.fillStyle = s.shade;
    ctx.fillRect(s.x, s.y, 2, 1);
  }
}

function drawPitchLines(ctx: CanvasRenderingContext2D) {
  const {
    width,
    height,
    penAreaWidth,
    penAreaDepth,
    goalAreaWidth,
    goalAreaDepth,
    centerCircleR,
    penSpotDist,
  } = PITCH;

  ctx.strokeStyle = '#f8fafc';
  ctx.fillStyle = '#f8fafc';
  ctx.lineWidth = 2;

  // Outer pitch boundary
  ctx.strokeRect(0, 0, width, height);

  // Halfway line
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  // Center circle & spot
  ctx.beginPath();
  ctx.arc(width / 2, height / 2, centerCircleR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillRect(width / 2 - 2, height / 2 - 2, 4, 4);

  // Top penalty area (Grande Área) & 6-yard box (Pequena Área)
  const penX = (width - penAreaWidth) / 2;
  const goalAreaX = (width - goalAreaWidth) / 2;
  ctx.strokeRect(penX, 0, penAreaWidth, penAreaDepth);
  ctx.strokeRect(goalAreaX, 0, goalAreaWidth, goalAreaDepth);
  ctx.fillRect(width / 2 - 2, penSpotDist - 2, 4, 4);
  ctx.beginPath();
  ctx.arc(width / 2, penSpotDist, 38, 0.22 * Math.PI, 0.78 * Math.PI);
  ctx.stroke();

  // Bottom penalty area & 6-yard box
  ctx.strokeRect(penX, height - penAreaDepth, penAreaWidth, penAreaDepth);
  ctx.strokeRect(goalAreaX, height - goalAreaDepth, goalAreaWidth, goalAreaDepth);
  ctx.fillRect(width / 2 - 2, height - penSpotDist - 2, 4, 4);
  ctx.beginPath();
  ctx.arc(width / 2, height - penSpotDist, 38, 1.22 * Math.PI, 1.78 * Math.PI);
  ctx.stroke();

  // Corner arcs
  const cr = 12;
  ctx.beginPath();
  ctx.arc(0, 0, cr, 0, Math.PI * 0.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width, 0, cr, Math.PI * 0.5, Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, height, cr, -Math.PI * 0.5, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width, height, cr, Math.PI, Math.PI * 1.5);
  ctx.stroke();
}

function drawGoalBack(ctx: CanvasRenderingContext2D, side: 'top' | 'bottom', ripple: number) {
  const { width, height, goalWidth, goalDepth, goalHeight } = PITCH;
  const gx = (width - goalWidth) / 2;
  const gx2 = gx + goalWidth;
  const wobble = ripple > 0 ? Math.sin(ripple * 38) * Math.min(3, ripple * 5) : 0;

  if (side === 'top') {
    const lineY = 0;
    const backY = -goalDepth + wobble;
    const topY = -goalHeight;

    // Subtle shadowed turf inside the goal
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.fillRect(gx, backY, goalWidth, goalDepth);

    // Back & roof netting grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1;
    for (let x = gx + 6; x < gx2; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x, lineY - 2);
      ctx.stroke();
    }
    for (let y = backY; y <= lineY; y += 5) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx2, y);
      ctx.stroke();
    }
  } else {
    const lineY = height;
    const backY = height + goalDepth + wobble;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.fillRect(gx, lineY, goalWidth, goalDepth);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = 1;
    for (let x = gx + 6; x < gx2; x += 6) {
      ctx.beginPath();
      ctx.moveTo(x, lineY);
      ctx.lineTo(x, backY);
      ctx.stroke();
    }
    for (let y = lineY; y <= backY; y += 5) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.lineTo(gx2, y);
      ctx.stroke();
    }
  }
}

function drawGoalFrame(ctx: CanvasRenderingContext2D, side: 'top' | 'bottom', ripple: number) {
  const { width, height, goalWidth, goalDepth, goalHeight } = PITCH;
  const gx = (width - goalWidth) / 2;
  const gx2 = gx + goalWidth;
  const wobble = ripple > 0 ? Math.sin(ripple * 38) * Math.min(3, ripple * 5) : 0;

  if (side === 'top') {
    const lineY = 0;
    const topY = -goalHeight;
    const backY = -goalDepth + wobble;

    // Back ground bar & side net stanchions
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, lineY);
    ctx.lineTo(gx + 3, backY);
    ctx.lineTo(gx2 - 3, backY);
    ctx.lineTo(gx2, lineY);
    ctx.stroke();

    // Side net mesh lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      ctx.beginPath();
      ctx.moveTo(gx, topY + t * goalHeight);
      ctx.lineTo(gx + 3, backY + t * (goalDepth * 0.7));
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(gx2, topY + t * goalHeight);
      ctx.lineTo(gx2 - 3, backY + t * (goalDepth * 0.7));
      ctx.stroke();
    }

    // Crisp white posts & crossbar with dark outline
    ctx.fillStyle = '#334155';
    ctx.fillRect(gx - 2, topY - 1, 5, goalHeight + 2);
    ctx.fillRect(gx2 - 3, topY - 1, 5, goalHeight + 2);
    ctx.fillRect(gx - 2, topY - 2, goalWidth + 4, 5);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 1, topY, 3, goalHeight);
    ctx.fillRect(gx2 - 2, topY, 3, goalHeight);
    ctx.fillRect(gx - 1, topY - 1, goalWidth + 2, 3);
  } else {
    const lineY = height;
    const topY = height - goalHeight + 4;
    const backY = height + goalDepth + wobble;

    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(gx, lineY);
    ctx.lineTo(gx + 3, backY);
    ctx.lineTo(gx2 - 3, backY);
    ctx.lineTo(gx2, lineY);
    ctx.stroke();

    // Posts & crossbar
    ctx.fillStyle = '#334155';
    ctx.fillRect(gx - 2, topY - 1, 5, goalHeight - 2);
    ctx.fillRect(gx2 - 3, topY - 1, 5, goalHeight - 2);
    ctx.fillRect(gx - 2, topY - 2, goalWidth + 4, 5);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(gx - 1, topY, 3, goalHeight - 4);
    ctx.fillRect(gx2 - 2, topY, 3, goalHeight - 4);
    ctx.fillRect(gx - 1, topY - 1, goalWidth + 2, 3);
  }
}

function shadeHex(hex: string, delta: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const num = parseInt(clean, 16);
  const r = Math.max(0, Math.min(255, ((num >> 16) & 0xff) + delta));
  const g = Math.max(0, Math.min(255, ((num >> 8) & 0xff) + delta));
  const b = Math.max(0, Math.min(255, (num & 0xff) + delta));
  return `rgb(${r},${g},${b})`;
}

function drawPlayerShadow(ctx: CanvasRenderingContext2D, p: Player, isControlled: boolean) {
  const sx = Math.round(p.x);
  const sy = Math.round(p.y + 1);

  // Soft layered oval ground shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, p.diveTimer > 0 ? 14 : 9, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
  ctx.beginPath();
  ctx.ellipse(sx, sy, p.diveTimer > 0 ? 10 : 6.2, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Thin discreet ring on the turf beneath the controlled player
  if (isControlled) {
    ctx.strokeStyle = (p.feintTimer ?? 0) > 0 ? 'rgba(56, 189, 248, 0.95)' : 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = (p.feintTimer ?? 0) > 0 ? 1.5 : 1;
    ctx.beginPath();
    ctx.ellipse(sx, sy, (p.feintTimer ?? 0) > 0 ? 12.5 : 10, (p.feintTimer ?? 0) > 0 ? 5.6 : 4.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawPlayerSprite(
  ctx: CanvasRenderingContext2D,
  p: Player,
  club: Club,
  isControlled: boolean,
  shotPower: number
) {
  const px = Math.round(p.x);
  const py = Math.round(p.y);
  const isGK = p.role === 'GK';
  const primary = isGK ? club.kit.gkPrimary : club.kit.primary;
  const secondary = isGK ? club.kit.gkSecondary : club.kit.secondary;
  const accent = isGK ? '#ffffff' : club.kit.accent;
  const shortsColor = isGK ? '#1e293b' : club.kit.shorts;
  const socksColor = isGK ? club.kit.gkPrimary : club.kit.socks;

  // Clean modern pixel shading (no heavy retro black outline)
  const shirtShadow = shadeHex(primary, -30);
  const shirtHighlight = shadeHex(primary, 20);
  const shortsShadow = shadeHex(shortsColor, -26);
  const skinShadow = shadeHex(p.skinColor, -26);
  const skinHighlight = shadeHex(p.skinColor, 14);
  const hairShadow = shadeHex(p.hairColor, -24);
  const hairHighlight = shadeHex(p.hairColor, 22);

  ctx.save();
  ctx.translate(px, py);

  // Diving GK or sliding tackle pose
  if (p.diveTimer > 0 && isGK) {
    ctx.translate(0, -6);
    ctx.rotate((p.diveDir || 1) * 1.2);
    ctx.translate(0, 6);
  } else if (p.slideTimer > 0) {
    const angle = Math.atan2(p.slideDirY, p.slideDirX);
    ctx.translate(0, -4);
    ctx.rotate(angle * 0.4);
    ctx.translate(0, 4);
  }

  const speedMag = Math.hypot(p.vx, p.vy);
  const stridePhase = p.animFrame * 0.38;
  const stride = speedMag > 8 ? Math.sin(stridePhase) * 2.1 : 0;
  const legLiftL = speedMag > 8 ? Math.max(0, -Math.sin(stridePhase)) * 1.3 : 0;
  const legLiftR = speedMag > 8 ? Math.max(0, Math.sin(stridePhase)) * 1.3 : 0;
  const facingUp = p.dirY < -0.25;
  const bobI = speedMag > 8 ? Math.round(Math.abs(Math.cos(stridePhase)) * 0.9) : 0;

  // --- Short Articulated Chibi Legs & Boots ---
  const drawLeg = (lx: number, strideOffset: number, lift: number, isBackLeg: boolean) => {
    const hipY = -6 - bobI;
    const footY = -1 + Math.round(strideOffset - lift);

    // Short leg skin + sock
    ctx.fillStyle = isBackLeg ? skinShadow : p.skinColor;
    ctx.fillRect(lx, hipY, 3, 2);

    ctx.fillStyle = isBackLeg ? shadeHex(socksColor, -22) : socksColor;
    ctx.fillRect(lx, Math.max(hipY + 1, footY - 2), 3, 2);

    // Compact football boot
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx, footY, 3, 2);
    ctx.fillStyle = isGK ? '#38bdf8' : '#cbd5e1';
    ctx.fillRect(lx + 1, footY, 2, 1);
  };

  const kickExtra = p.kickTimer > 0 ? (facingUp ? -2.2 : 2.2) : 0;
  drawLeg(-4, stride + kickExtra, legLiftL, stride < 0);
  drawLeg(1, -stride, legLiftR, stride >= 0);

  // --- Short Shorts ---
  const shortsY = -8 - bobI;
  ctx.fillStyle = shortsColor;
  ctx.fillRect(-5, shortsY, 10, 3);
  ctx.fillStyle = shortsShadow;
  ctx.fillRect(-5, shortsY + 2, 10, 1);
  // Subtle split between legs
  ctx.fillRect(-1, shortsY + 1, 2, 2);

  // --- Short Compact Shirt / Torso (10x6, stepped shoulder corners) ---
  const torsoTop = -14 - bobI;
  ctx.fillStyle = primary;
  ctx.fillRect(-4, torsoTop, 8, 1);
  ctx.fillRect(-5, torsoTop + 1, 10, 5);

  // Subtle cel-shading on shirt
  ctx.fillStyle = shirtHighlight;
  ctx.fillRect(-3, torsoTop, 5, 1);
  ctx.fillStyle = shirtShadow;
  ctx.fillRect(-5, torsoTop + 5, 10, 1);
  ctx.fillRect(4, torsoTop + 1, 1, 4);

  // Club kit patterns mapped onto compact 10x6 jersey
  if (!isGK) {
    const pat = club.kit.pattern;
    if (pat === 'stripes') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-3, torsoTop + 1, 2, 5);
      ctx.fillRect(1, torsoTop + 1, 2, 5);
    } else if (pat === 'hoops') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-5, torsoTop + 1, 10, 2);
      ctx.fillRect(-5, torsoTop + 4, 10, 2);
    } else if (pat === 'band') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-5, torsoTop + 2, 10, 2);
      ctx.fillStyle = accent;
      ctx.fillRect(-5, torsoTop + 4, 10, 1);
    } else if (pat === 'sash') {
      ctx.fillStyle = secondary;
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(-4 + i * 1.5, torsoTop + 1 + i, 2, 1);
      }
    } else if (pat === 'sleeves') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-5, torsoTop + 1, 2, 3);
      ctx.fillRect(3, torsoTop + 1, 2, 3);
    } else if (pat === 'half') {
      ctx.fillStyle = secondary;
      ctx.fillRect(0, torsoTop, 4, 1);
      ctx.fillRect(0, torsoTop + 1, 5, 5);
    }
  } else {
    ctx.fillStyle = secondary;
    ctx.fillRect(-3, torsoTop, 6, 2);
  }

  // Collar detail
  ctx.fillStyle = accent;
  ctx.fillRect(-2, torsoTop, 4, 1);

  // Compact jersey number on back (when facing up) or front
  if (facingUp) {
    ctx.fillStyle = isGK ? '#ffffff' : club.kit.numberColor;
    ctx.font = 'bold 5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(p.number), 0, torsoTop + 1);
  }

  // --- Short Arms with Natural Swing ---
  const armSwing = Math.round(stride * 0.75);
  const sleeveColor = !isGK && club.kit.pattern === 'sleeves' ? secondary : primary;
  const sleeveShade = shadeHex(sleeveColor, -26);

  const drawArm = (ax: number, swingY: number, isShaded: boolean) => {
    const ay = torsoTop + 1 + swingY;
    ctx.fillStyle = isShaded ? sleeveShade : sleeveColor;
    ctx.fillRect(ax, ay, 2, 2);
    ctx.fillStyle = isGK ? '#e0f2fe' : isShaded ? skinShadow : p.skinColor;
    ctx.fillRect(ax, ay + 2, 2, 2);
    if (isGK) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(ax, ay + 2, 2, 1);
    }
  };

  if (p.diveTimer > 0 && isGK) {
    drawArm(-7, -3, false);
    drawArm(5, -3, false);
  } else {
    drawArm(-7, armSwing, false);
    drawArm(5, -armSwing, true);
  }

  // --- Wide Stepped-Corner Chibi Head (12px wide x 9px tall) ---
  const headTop = torsoTop - 9;

  // Stepped pixel silhouette:
  // row 0: 8px (-4..+3)
  // row 1: 10px (-5..+4)
  // rows 2..6: 12px (-6..+5) wide chibi cheeks
  // row 7: 10px (-5..+4)
  // row 8: 8px (-4..+3) soft chin
  ctx.fillStyle = p.skinColor;
  ctx.fillRect(-4, headTop, 8, 9);
  ctx.fillRect(-5, headTop + 1, 10, 7);
  ctx.fillRect(-6, headTop + 2, 12, 5);

  // Subtle face shading & highlight
  ctx.fillStyle = skinHighlight;
  ctx.fillRect(-3, headTop + 2, 6, 2);
  ctx.fillStyle = skinShadow;
  ctx.fillRect(-4, headTop + 8, 8, 1);
  ctx.fillRect(-5, headTop + 7, 1, 1);
  ctx.fillRect(4, headTop + 7, 1, 1);

  if (facingUp) {
    // Back of wide head covered in stepped pixel hair
    ctx.fillStyle = p.hairColor;
    ctx.fillRect(-4, headTop - 1, 8, 1);
    ctx.fillRect(-5, headTop, 10, 7);
    ctx.fillRect(-6, headTop + 1, 12, 5);
    ctx.fillStyle = hairHighlight;
    ctx.fillRect(-3, headTop, 6, 1);
    ctx.fillStyle = hairShadow;
    ctx.fillRect(-5, headTop + 6, 10, 2);

    if (p.hairStyle === 'afro') {
      ctx.fillStyle = p.hairColor;
      ctx.fillRect(-5, headTop - 2, 10, 2);
      ctx.fillRect(-7, headTop, 14, 5);
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-5, headTop + 5, 10, 2);
    } else if (p.hairStyle === 'long') {
      ctx.fillStyle = p.hairColor;
      ctx.fillRect(-2, headTop + 7, 4, 2);
    }
  } else {
    const lookX = p.dirX > 0.35 ? 1 : p.dirX < -0.35 ? -1 : 0;
    const eyeY = headTop + 4;
    const leftEyeX = -4 + lookX;
    const rightEyeX = 2 + lookX;

    // Big expressive eyes (2x3 / 2x2 dark + crisp white catchlight)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(leftEyeX, eyeY, 2, 3);
    ctx.fillRect(rightEyeX, eyeY, 2, 3);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(leftEyeX, eyeY, 1, 1);
    ctx.fillRect(rightEyeX, eyeY, 1, 1);

    // Marked dark eyebrows above eyes
    ctx.fillStyle = hairShadow;
    ctx.fillRect(leftEyeX, eyeY - 2, 3, 1);
    ctx.fillRect(rightEyeX - 1, eyeY - 2, 3, 1);

    // Optional beard along wide stepped chin
    if (p.hasBeard) {
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-5, headTop + 7, 10, 1);
      ctx.fillRect(-4, headTop + 8, 8, 1);
    }

    // Stepped dark/club hair silhouettes with well-defined pixel steps
    ctx.fillStyle = p.hairColor;
    if (p.hairStyle === 'afro') {
      ctx.fillRect(-5, headTop - 2, 10, 2);
      ctx.fillRect(-6, headTop - 1, 12, 3);
      ctx.fillRect(-7, headTop + 1, 14, 2);
      ctx.fillRect(-6, headTop + 3, 1, 2);
      ctx.fillRect(5, headTop + 3, 1, 2);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-3, headTop - 1, 5, 1);
    } else if (p.hairStyle === 'spiky') {
      ctx.fillRect(-4, headTop - 1, 8, 2);
      ctx.fillRect(-5, headTop, 10, 2);
      ctx.fillRect(-3, headTop - 2, 2, 1);
      ctx.fillRect(0, headTop - 3, 2, 2);
      ctx.fillRect(3, headTop - 2, 2, 1);
      ctx.fillRect(-6, headTop + 1, 1, 3);
      ctx.fillRect(5, headTop + 1, 1, 3);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(0, headTop - 2, 2, 1);
    } else if (p.hairStyle === 'fade') {
      // Stepped top crown + clean side steps
      ctx.fillRect(-4, headTop - 1, 8, 2);
      ctx.fillRect(-5, headTop, 10, 2);
      ctx.fillRect(-6, headTop + 2, 1, 2);
      ctx.fillRect(5, headTop + 2, 1, 2);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-2, headTop - 1, 4, 1);
    } else if (p.hairStyle === 'long') {
      // Top knot + stepped side locks
      ctx.fillRect(-2, headTop - 2, 4, 1);
      ctx.fillRect(-4, headTop - 1, 8, 2);
      ctx.fillRect(-5, headTop, 10, 2);
      ctx.fillRect(-6, headTop + 1, 2, 4);
      ctx.fillRect(4, headTop + 1, 2, 4);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-3, headTop, 6, 1);
    } else if (p.hairStyle === 'buzz') {
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-4, headTop, 8, 1);
      ctx.fillRect(-5, headTop + 1, 10, 1);
      ctx.fillRect(-6, headTop + 2, 1, 1);
      ctx.fillRect(5, headTop + 2, 1, 1);
    } else {
      // 'short': classic stepped pixel-art hair with clean temple steps & side fringe
      ctx.fillRect(-4, headTop - 1, 8, 2);
      ctx.fillRect(-5, headTop, 10, 2);
      ctx.fillRect(-6, headTop + 1, 2, 3);
      ctx.fillRect(4, headTop + 1, 2, 3);
      // Stepped fringe notch
      ctx.fillRect(-3, headTop + 2, 3, 1);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-3, headTop, 5, 1);
    }
  }

  ctx.restore();

  // Compact shot power bar beneath feet when charging
  if (isControlled && shotPower > 0) {
    const barW = 20;
    const barX = px - barW / 2;
    const barY = Math.round(py + 6);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
    ctx.fillRect(barX - 1, barY - 1, barW + 2, 4);
    ctx.fillStyle = '#334155';
    ctx.fillRect(barX, barY, barW, 2);
    const fillW = Math.round(barW * Math.min(1, shotPower));
    ctx.fillStyle = shotPower > 0.8 ? '#ef4444' : shotPower > 0.45 ? '#facc15' : '#22c55e';
    ctx.fillRect(barX, barY, fillW, 2);
  }
}

function drawBallShadow(ctx: CanvasRenderingContext2D, ball: Ball) {
  const r = Math.max(2.5, BALL_RADIUS - ball.z * 0.08);
  ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.beginPath();
  ctx.ellipse(Math.round(ball.x), Math.round(ball.y + 2), r + 1, r * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawBall(ctx: CanvasRenderingContext2D, ball: Ball) {
  const bx = Math.round(ball.x);
  const by = Math.round(ball.y - ball.z);

  // Dark pixel outline
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bx - 4, by - 4, 8, 8);

  // White ball body
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(bx - 3, by - 3, 6, 6);

  // Spinning pixel pentagon patches
  const patchShift = Math.floor(ball.spin) % 3;
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(bx - 1 + (patchShift - 1), by - 2, 2, 2);
  ctx.fillRect(bx - 3 + patchShift, by + 1, 2, 1);
  ctx.fillRect(bx + 1 - patchShift, by + 1, 1, 2);
}

function drawPenaltyAimTarget(ctx: CanvasRenderingContext2D, penalty: PenaltyState) {
  const tx = Math.round(penalty.aimX);
  const ty = 4;
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(tx - 5, ty - 5, 10, 10);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(tx - 4, ty - 4, 8, 8);
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(tx - 2, ty - 2, 4, 4);
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]) {
  for (const pt of particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y - pt.z), pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
}
