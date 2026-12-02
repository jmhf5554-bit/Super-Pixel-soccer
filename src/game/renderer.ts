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
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 10, 4.6, 0, 0, Math.PI * 2);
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

  // HD-2D cel-shaded palette with crisp tonal separation
  const shirtShadow = shadeHex(primary, -34);
  const shirtHighlight = shadeHex(primary, 24);
  const shirtRim = shadeHex(primary, -65);
  const shortsShadow = shadeHex(shortsColor, -28);
  const skinShadow = shadeHex(p.skinColor, -28);
  const skinHighlight = shadeHex(p.skinColor, 14);
  const skinRim = shadeHex(p.skinColor, -68);
  const hairShadow = shadeHex(p.hairColor, -26);
  const hairHighlight = shadeHex(p.hairColor, 26);

  ctx.save();
  ctx.translate(px, py);

  // Diving GK or sliding tackle pose
  if (p.diveTimer > 0 && isGK) {
    ctx.translate(0, -8);
    ctx.rotate((p.diveDir || 1) * 1.25);
    ctx.translate(0, 8);
  } else if (p.slideTimer > 0) {
    const angle = Math.atan2(p.slideDirY, p.slideDirX);
    ctx.translate(0, -5);
    ctx.rotate(angle * 0.42);
    ctx.translate(0, 5);
  }

  const speedMag = Math.hypot(p.vx, p.vy);
  const stridePhase = p.animFrame * 0.36;
  const stride = speedMag > 8 ? Math.sin(stridePhase) * 2.8 : 0;
  const legLiftL = speedMag > 8 ? Math.max(0, -Math.sin(stridePhase)) * 1.8 : 0;
  const legLiftR = speedMag > 8 ? Math.max(0, Math.sin(stridePhase)) * 1.8 : 0;
  const facingUp = p.dirY < -0.25;
  const bob = speedMag > 8 ? Math.abs(Math.cos(stridePhase)) * 1.0 : 0;
  const bobI = Math.round(bob);

  // --- Articulated Legs with Clear Strides, Visible Socks & Football Boots ---
  const drawLeg = (lx: number, strideOffset: number, lift: number, isBackLeg: boolean) => {
    const hipY = -9 - bobI;
    const footY = -1 + Math.round(strideOffset - lift);

    // Shorts leg
    ctx.fillStyle = isBackLeg ? shortsShadow : shortsColor;
    ctx.fillRect(lx, hipY, 3, 3);

    // Knee / calf skin
    const kneeLen = Math.max(1, footY - (hipY + 3) - 3);
    ctx.fillStyle = isBackLeg ? skinShadow : p.skinColor;
    ctx.fillRect(lx, hipY + 3, 2, kneeLen);

    // Sock + clean top cuff stripe
    const sockTop = footY - 3;
    ctx.fillStyle = isBackLeg ? shadeHex(socksColor, -24) : socksColor;
    ctx.fillRect(lx, sockTop, 2, 3);
    ctx.fillStyle = isBackLeg ? shadeHex(accent, -28) : accent;
    ctx.fillRect(lx, sockTop, 2, 1);

    // Polished football boot with toe highlight
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(lx, footY, 3, 2);
    ctx.fillStyle = isGK ? '#38bdf8' : '#e2e8f0';
    ctx.fillRect(lx + 1, footY, 2, 1);
  };

  const kickExtra = p.kickTimer > 0 ? (facingUp ? -2.8 : 2.8) : 0;
  drawLeg(-4, stride + kickExtra, legLiftL, stride < 0);
  drawLeg(1, -stride, legLiftR, stride >= 0);

  // --- Sleek Tapered Shorts Waist ---
  const waistY = -10 - bobI;
  ctx.fillStyle = shortsColor;
  ctx.fillRect(-4, waistY, 8, 2);
  ctx.fillStyle = shortsShadow;
  ctx.fillRect(-4, waistY + 1, 8, 1);

  // --- Compact Athletic Torso (Charismatic HD-2D Proportion) ---
  const torsoTop = -18 - bobI;

  // Clean subtle tinted contour around torso
  ctx.fillStyle = shirtRim;
  ctx.fillRect(-4, torsoTop - 1, 8, 1);
  ctx.fillRect(-5, torsoTop, 1, 7);
  ctx.fillRect(4, torsoTop, 1, 7);

  // Rounded shoulder + slim waist torso fill
  ctx.fillStyle = primary;
  ctx.fillRect(-4, torsoTop, 8, 8);

  // Cel-shaded shoulder highlight & waist shadow
  ctx.fillStyle = shirtHighlight;
  ctx.fillRect(-3, torsoTop, 5, 1);
  ctx.fillStyle = shirtShadow;
  ctx.fillRect(-4, torsoTop + 7, 8, 1);
  ctx.fillRect(3, torsoTop + 1, 1, 6);

  // Preserve exact club kit patterns cleanly on torso
  if (!isGK) {
    const pat = club.kit.pattern;
    if (pat === 'stripes') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-3, torsoTop, 2, 8);
      ctx.fillRect(1, torsoTop, 2, 8);
    } else if (pat === 'hoops') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-4, torsoTop + 2, 8, 2);
      ctx.fillRect(-4, torsoTop + 5, 8, 2);
    } else if (pat === 'band') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-4, torsoTop + 2, 8, 2);
      ctx.fillStyle = accent;
      ctx.fillRect(-4, torsoTop + 4, 8, 1);
    } else if (pat === 'sash') {
      ctx.fillStyle = secondary;
      for (let i = 0; i < 6; i++) {
        ctx.fillRect(-3 + i, torsoTop + 1 + i, 2, 2);
      }
    } else if (pat === 'sleeves') {
      ctx.fillStyle = secondary;
      ctx.fillRect(-4, torsoTop, 1, 3);
      ctx.fillRect(3, torsoTop, 1, 3);
    } else if (pat === 'half') {
      ctx.fillStyle = secondary;
      ctx.fillRect(0, torsoTop, 4, 8);
    }
  } else {
    ctx.fillStyle = secondary;
    ctx.fillRect(-3, torsoTop, 6, 2);
  }

  // Collar / Neck
  ctx.fillStyle = accent;
  ctx.fillRect(-2, torsoTop, 4, 1);
  ctx.fillStyle = p.skinColor;
  ctx.fillRect(-2, torsoTop - 1, 4, 1);

  // Jersey number
  if (facingUp || !isGK) {
    ctx.fillStyle = isGK ? '#ffffff' : club.kit.numberColor;
    ctx.font = 'bold 5px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(String(p.number), 0, torsoTop + 2);
  }

  // --- Shoulders & Arms Slightly Separated with Natural Swing ---
  const armSwing = Math.round(stride * 0.9);
  const sleeveColor = !isGK && club.kit.pattern === 'sleeves' ? secondary : primary;
  const sleeveShade = shadeHex(sleeveColor, -28);

  const drawArm = (ax: number, swingY: number, isShaded: boolean) => {
    const ay = torsoTop + swingY;
    // Slight crease shadow between torso and arm for clear separation
    ctx.fillStyle = isShaded ? sleeveShade : sleeveColor;
    ctx.fillRect(ax, ay, 2, 3);
    ctx.fillStyle = isShaded ? skinShadow : p.skinColor;
    ctx.fillRect(ax, ay + 3, 2, 2);
    // Hand or padded GK glove
    ctx.fillStyle = isGK ? '#f0f9ff' : isShaded ? skinShadow : skinHighlight;
    ctx.fillRect(ax, ay + 5, 2, 2);
    if (isGK) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(ax, ay + 5, 2, 1);
    }
  };

  if (p.diveTimer > 0 && isGK) {
    drawArm(-7, -5, false);
    drawArm(5, -5, false);
  } else {
    // 1px visual gap from torso (-4..+3) by placing arms at -7..-5 and +5..+7 with rounded shoulder bridge
    ctx.fillStyle = sleeveColor;
    ctx.fillRect(-5, torsoTop + Math.max(0, armSwing), 1, 2);
    ctx.fillStyle = sleeveShade;
    ctx.fillRect(4, torsoTop + Math.max(0, -armSwing), 1, 2);
    drawArm(-7, armSwing, false);
    drawArm(5, -armSwing, true);
  }

  // --- Charismatic Larger HD-2D Head (10x10 rounded oval with ears, eyebrows & expressive eyes) ---
  const headTop = torsoTop - 11;

  // Soft tinted perimeter rim (never harsh black)
  ctx.fillStyle = skinRim;
  ctx.fillRect(-3, headTop - 1, 6, 1);
  ctx.fillRect(-5, headTop + 1, 1, 7);
  ctx.fillRect(4, headTop + 1, 1, 7);
  ctx.fillRect(-3, headTop + 9, 6, 1);

  // Ears
  ctx.fillStyle = skinShadow;
  ctx.fillRect(-6, headTop + 4, 1, 3);
  ctx.fillRect(5, headTop + 4, 1, 3);

  // Rounded face base
  ctx.fillStyle = p.skinColor;
  ctx.fillRect(-3, headTop, 6, 9);
  ctx.fillRect(-4, headTop + 1, 8, 7);

  // Subtle forehead highlight & jawline/cheek cel-shading
  ctx.fillStyle = skinHighlight;
  ctx.fillRect(-2, headTop + 2, 4, 2);
  ctx.fillStyle = skinShadow;
  ctx.fillRect(-3, headTop + 8, 6, 1);
  ctx.fillRect(3, headTop + 3, 1, 5);

  if (facingUp) {
    // Back of head: full voluminous hair with rounded highlight band
    ctx.fillStyle = p.hairColor;
    ctx.fillRect(-3, headTop - 1, 6, 1);
    ctx.fillRect(-4, headTop, 8, 7);
    ctx.fillRect(-5, headTop + 1, 10, 5);
    ctx.fillStyle = hairHighlight;
    ctx.fillRect(-3, headTop, 5, 1);
    ctx.fillRect(-4, headTop + 1, 2, 1);
    ctx.fillStyle = hairShadow;
    ctx.fillRect(-4, headTop + 6, 8, 2);

    if (p.hairStyle === 'afro') {
      ctx.fillStyle = p.hairColor;
      ctx.fillRect(-4, headTop - 3, 8, 3);
      ctx.fillRect(-6, headTop - 1, 12, 6);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-3, headTop - 2, 5, 1);
    } else if (p.hairStyle === 'long') {
      // Tied-back hair / ponytail
      ctx.fillStyle = p.hairColor;
      ctx.fillRect(-1, headTop + 7, 2, 3);
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-1, headTop + 6, 2, 1);
    } else if (p.hairStyle === 'spiky') {
      ctx.fillStyle = p.hairColor;
      ctx.fillRect(-3, headTop - 3, 2, 2);
      ctx.fillRect(0, headTop - 3, 2, 2);
      ctx.fillRect(2, headTop - 2, 2, 2);
    }
  } else {
    const lookX = p.dirX > 0.35 ? 1 : p.dirX < -0.35 ? -1 : 0;

    // Expressive eyes: crisp white sclera + dark pupil
    const leftEyeX = -3 + lookX;
    const rightEyeX = 1 + lookX;
    const eyeY = headTop + 4;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(leftEyeX, eyeY, 2, 2);
    ctx.fillRect(rightEyeX, eyeY, 2, 2);

    ctx.fillStyle = '#0f172a';
    const pupilShift = lookX >= 0 ? 1 : 0;
    ctx.fillRect(leftEyeX + pupilShift, eyeY, 1, 2);
    ctx.fillRect(rightEyeX + pupilShift, eyeY, 1, 2);

    // Distinct expressive eyebrows
    ctx.fillStyle = hairShadow;
    ctx.fillRect(leftEyeX, eyeY - 1, 2, 1);
    ctx.fillRect(rightEyeX, eyeY - 1, 2, 1);

    // Subtle rosy cheek / nose bridge
    ctx.fillStyle = skinShadow;
    ctx.fillRect(lookX, eyeY + 2, 1, 1);

    // Optional beard following rounded jaw
    if (p.hasBeard) {
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-4, headTop + 7, 8, 1);
      ctx.fillRect(-3, headTop + 8, 6, 1);
    }

    // Voluminous HD-2D front hairstyles
    ctx.fillStyle = p.hairColor;
    if (p.hairStyle === 'afro') {
      ctx.fillRect(-4, headTop - 3, 8, 3);
      ctx.fillRect(-6, headTop - 1, 12, 4);
      ctx.fillRect(-5, headTop + 2, 1, 2);
      ctx.fillRect(4, headTop + 2, 1, 2);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-3, headTop - 2, 4, 1);
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-4, headTop + 1, 8, 1);
    } else if (p.hairStyle === 'spiky') {
      ctx.fillRect(-4, headTop - 1, 8, 3);
      ctx.fillRect(-3, headTop - 3, 2, 2);
      ctx.fillRect(0, headTop - 4, 2, 3);
      ctx.fillRect(2, headTop - 2, 2, 2);
      ctx.fillRect(-5, headTop + 1, 1, 2);
      ctx.fillRect(4, headTop + 1, 1, 2);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(0, headTop - 3, 2, 1);
    } else if (p.hairStyle === 'fade') {
      // Tapered sides + styled topete volume
      ctx.fillRect(-3, headTop - 2, 6, 3);
      ctx.fillRect(-4, headTop, 8, 2);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-2, headTop - 2, 4, 1);
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-5, headTop + 1, 1, 3);
      ctx.fillRect(4, headTop + 1, 1, 3);
    } else if (p.hairStyle === 'long') {
      // Tied top-knot / man-bun + parted locks
      ctx.fillRect(-1, headTop - 3, 3, 2);
      ctx.fillRect(-4, headTop - 1, 8, 3);
      ctx.fillRect(-5, headTop + 1, 2, 3);
      ctx.fillRect(3, headTop + 1, 2, 3);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-2, headTop - 1, 4, 1);
    } else if (p.hairStyle === 'buzz') {
      ctx.fillStyle = hairShadow;
      ctx.fillRect(-3, headTop - 1, 6, 1);
      ctx.fillRect(-4, headTop, 8, 2);
    } else {
      // 'short': styled side-swept fringe with clean volume
      ctx.fillRect(-3, headTop - 2, 6, 2);
      ctx.fillRect(-4, headTop, 8, 2);
      ctx.fillRect(-5, headTop + 1, 1, 2);
      ctx.fillRect(4, headTop + 1, 1, 2);
      ctx.fillRect(-3, headTop + 2, 4, 1);
      ctx.fillStyle = hairHighlight;
      ctx.fillRect(-2, headTop - 1, 4, 1);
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
