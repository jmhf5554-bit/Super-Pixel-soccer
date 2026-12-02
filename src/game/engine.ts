import { sound } from './audio';
import { BALL_RADIUS, LOGICAL_VIEW_HEIGHT, PITCH, PLAYER_RADIUS } from './constants';
import { RenderState } from './renderer';
import {
  Ball,
  CareerMatchContext,
  Club,
  Difficulty,
  HairStyle,
  HudSnapshot,
  InputState,
  ManagerTactic,
  MatchMode,
  MatchPhase,
  MatchStats,
  Particle,
  PenaltyState,
  Player,
  PlayerMatchPerformance,
  PlayerRole,
} from './types';

const SKIN_TONES = ['#f5cba7', '#e0ac69', '#c68642', '#8d5524', '#fbdcc4'];
const HAIR_COLORS = ['#18181b', '#3f2a1d', '#78350f', '#eab308', '#52525b'];
const HAIR_STYLES: HairStyle[] = ['short', 'fade', 'spiky', 'afro', 'buzz', 'long'];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export class FootballEngine {
  public homeClub: Club;
  public awayClub: Club;
  public mode: MatchMode;
  public difficulty: Difficulty;
  public halfDurationSec: number;

  public players: Player[] = [];
  public ball: Ball;
  public particles: Particle[] = [];
  public controlledId = '';

  public homeScore = 0;
  public awayScore = 0;
  public half: 1 | 2 = 1;
  public clockSeconds = 0;
  public phase: MatchPhase = 'KICKOFF';
  private phaseTimer = 1.0;

  public bannerText: string | null = 'PONTAPÉ DE SAÍDA';
  public bannerSubtext: string | null = null;
  private transientBannerTimer = 0;

  public cameraX = PITCH.width / 2;
  public cameraY = PITCH.height / 2;
  public netRippleTop = 0;
  public netRippleBottom = 0;
  public goalFlashTimer = 0;

  public shotPower = 0;
  public isChargingShot = false;

  public stats: MatchStats = {
    homeShots: 0,
    awayShots: 0,
    homeOnTarget: 0,
    awayOnTarget: 0,
    homeSaves: 0,
    awaySaves: 0,
    homeTackles: 0,
    awayTackles: 0,
    homePossessionTicks: 0,
    awayPossessionTicks: 0,
  };

  public penalty: PenaltyState | null = null;
  private kickoffTeam: 'home' | 'away' = 'home';
  private ballCurveX = 0;
  private ballCurveY = 0;
  private ownedBallOffX = 0;
  private ownedBallOffY = -9;

  // Career mode runtime state (optional)
  private careerContext?: CareerMatchContext;
  private lockedPlayerId: string | null = null;
  private playerShotMult = 1;
  private playerPassMult = 1;
  private playerDribbleMult = 1;
  private playerStaminaDrainMult = 1;
  private managerTactic: ManagerTactic = 'balanced';
  private callForPassTimer = 0;
  private callForPassThrough = false;
  private lastHomeTouchId: string | null = null;
  private prevHomeTouchId: string | null = null;
  private playerGoals = 0;
  private playerAssists = 0;
  private playerTackles = 0;
  private playerDribbles = 0;
  private playerPasses = 0;
  private playerShots = 0;
  private feintCooldown = 0;
  private feintSide = 1;
  private styleDribbleTimer = 0;

  constructor(
    homeClub: Club,
    awayClub: Club,
    mode: MatchMode,
    difficulty: Difficulty,
    matchDurationSec = 120,
    careerContext?: CareerMatchContext
  ) {
    this.homeClub = homeClub;
    this.awayClub = awayClub;
    this.mode = mode;
    this.difficulty = difficulty;
    this.halfDurationSec = Math.max(30, Math.round(matchDurationSec / 2));
    this.careerContext = careerContext;

    if (careerContext?.kind === 'manager' && careerContext.tactic) {
      this.managerTactic = careerContext.tactic;
    }

    this.ball = this.createInitialBall();
    this.spawnTeams();
    this.resetForKickoff('home');
    this.bannerText = `${homeClub.shortName} vs ${awayClub.shortName}`;
    this.bannerSubtext =
      careerContext?.kind === 'player'
        ? 'CARREIRA DE JOGADOR'
        : careerContext?.kind === 'manager'
        ? 'CARREIRA DE TREINADOR'
        : mode === 'duel1v1'
        ? 'DUELO 1v1'
        : mode === 'knockout'
        ? 'MATA-MATA'
        : '5v5 ARCADE';
    sound.whistle('kickoff');
  }

  private createInitialBall(): Ball {
    return {
      x: PITCH.width / 2,
      y: PITCH.height / 2,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      ownerId: null,
      lastTouchTeam: null,
      lastTouchNumber: null,
      pickupCooldown: 0,
    };
  }

  private createAppearance(seed: number) {
    return {
      skinColor: SKIN_TONES[seed % SKIN_TONES.length],
      hairColor: HAIR_COLORS[(seed * 3) % HAIR_COLORS.length],
      hairStyle: HAIR_STYLES[(seed * 5) % HAIR_STYLES.length],
      hasBeard: seed % 4 === 0,
    };
  }

  private spawnTeams() {
    this.players = [];
    const diffMult = this.difficulty === 'facil' ? 0.88 : this.difficulty === 'dificil' ? 1.07 : 0.98;
    const homeBaseSpeed = 128 + (this.homeClub.rating - 80) * 0.4;
    const awayBaseSpeed = (122 + (this.awayClub.rating - 80) * 0.45) * diffMult;

    const roles5v5: Array<{ role: PlayerRole; num: number; hx: number; hy: number }> = [
      { role: 'GK', num: 1, hx: PITCH.width / 2, hy: PITCH.height - 20 },
      { role: 'DEF', num: 4, hx: PITCH.width / 2, hy: PITCH.height * 0.75 },
      { role: 'LM', num: 7, hx: PITCH.width * 0.25, hy: PITCH.height * 0.58 },
      { role: 'RM', num: 11, hx: PITCH.width * 0.75, hy: PITCH.height * 0.58 },
      { role: 'FWD', num: 9, hx: PITCH.width / 2, hy: PITCH.height * 0.52 },
    ];

    const roles1v1: Array<{ role: PlayerRole; num: number; hx: number; hy: number }> = [
      { role: 'GK', num: 1, hx: PITCH.width / 2, hy: PITCH.height - 20 },
      { role: 'FWD', num: 10, hx: PITCH.width / 2, hy: PITCH.height * 0.56 },
    ];

    const template = this.mode === 'duel1v1' ? roles1v1 : roles5v5;

    // Home team (attacks UP toward y = 0)
    template.forEach((slot, idx) => {
      const app = this.createAppearance(idx * 7 + this.homeClub.name.length);
      this.players.push({
        id: `home_${slot.role}_${slot.num}`,
        team: 'home',
        role: slot.role,
        number: slot.num,
        x: slot.hx,
        y: slot.hy,
        vx: 0,
        vy: 0,
        dirX: 0,
        dirY: -1,
        homeX: slot.hx,
        homeY: slot.hy,
        speed: slot.role === 'GK' ? 118 : homeBaseSpeed,
        stamina: 100,
        ...app,
        animFrame: idx * 3,
        kickTimer: 0,
        slideTimer: 0,
        slideCooldown: 0,
        slideDirX: 0,
        slideDirY: -1,
        stunTimer: 0,
        diveDir: 0,
        diveTimer: 0,
        aiThinkTimer: 0,
      });
    });

    // Away team (attacks DOWN toward y = PITCH.height)
    template.forEach((slot, idx) => {
      const app = this.createAppearance(idx * 11 + this.awayClub.name.length + 3);
      const ay = PITCH.height - slot.hy;
      const ax = PITCH.width - slot.hx;
      this.players.push({
        id: `away_${slot.role}_${slot.num}`,
        team: 'away',
        role: slot.role,
        number: slot.num,
        x: ax,
        y: ay,
        vx: 0,
        vy: 0,
        dirX: 0,
        dirY: 1,
        homeX: ax,
        homeY: ay,
        speed: slot.role === 'GK' ? 114 * diffMult : awayBaseSpeed,
        stamina: 100,
        ...app,
        animFrame: idx * 5,
        kickTimer: 0,
        slideTimer: 0,
        slideCooldown: 0,
        slideDirX: 0,
        slideDirY: 1,
        stunTimer: 0,
        diveDir: 0,
        diveTimer: 0,
        aiThinkTimer: 0,
      });
    });

    const fwd = this.players.find((p) => p.team === 'home' && p.role === 'FWD');
    this.controlledId = fwd ? fwd.id : this.players[1].id;

    // Apply Career customizations if active
    if (this.careerContext?.kind === 'player' && this.careerContext.customPlayer) {
      const cp = this.careerContext.customPlayer;
      const targetRole: PlayerRole =
        this.careerContext.lockedPosition === 'DEF'
          ? 'DEF'
          : this.careerContext.lockedPosition === 'MID'
          ? 'LM'
          : 'FWD';
      const myPlayer = this.players.find((p) => p.team === 'home' && p.role === targetRole) ?? fwd;
      if (myPlayer) {
        myPlayer.number = cp.number;
        myPlayer.skinColor = cp.appearance.skinColor;
        myPlayer.hairColor = cp.appearance.hairColor;
        myPlayer.hairStyle = cp.appearance.hairStyle;
        myPlayer.hasBeard = cp.appearance.hasBeard;
        myPlayer.speed = myPlayer.speed * clamp(0.92 + (cp.attributes.speed - 70) * 0.006, 0.88, 1.18);
        this.playerShotMult = clamp(0.92 + (cp.attributes.shooting - 70) * 0.005, 0.9, 1.15);
        this.playerPassMult = clamp(0.94 + (cp.attributes.passing - 70) * 0.004, 0.92, 1.12);
        this.playerDribbleMult = clamp(0.94 + (cp.attributes.dribbling - 70) * 0.004, 0.92, 1.06);
        this.playerStaminaDrainMult = clamp(1.1 - (cp.attributes.stamina - 70) * 0.012, 0.65, 1.15);
        this.lockedPlayerId = myPlayer.id;
        this.controlledId = myPlayer.id;
      }
    } else if (this.careerContext?.kind === 'manager') {
      const boost = this.careerContext.teamRatingBoost ?? 0;
      const staminaFactor = this.careerContext.teamStaminaFactor ?? 1;
      for (const p of this.players) {
        if (p.team !== 'home') continue;
        const customSlot = this.careerContext.customHomeSquad?.find((s) => s.role === p.role);
        if (customSlot) {
          p.number = customSlot.number;
          p.skinColor = customSlot.appearance.skinColor;
          p.hairColor = customSlot.appearance.hairColor;
          p.hairStyle = customSlot.appearance.hairStyle;
          p.hasBeard = customSlot.appearance.hasBeard;
          p.stamina = clamp(customSlot.energy, 55, 100);
        }
        p.speed = p.speed * clamp(1 + boost * 0.006, 0.92, 1.12) * clamp(0.9 + staminaFactor * 0.1, 0.9, 1.05);
      }
    }
  }

  private resetForKickoff(receivingTeam: 'home' | 'away') {
    this.kickoffTeam = receivingTeam;
    this.ball = this.createInitialBall();
    this.ballCurveX = 0;
    this.ballCurveY = 0;
    this.ownedBallOffX = 0;
    this.ownedBallOffY = receivingTeam === 'home' ? -9 : 9;
    this.isChargingShot = false;
    this.shotPower = 0;

    for (const p of this.players) {
      p.vx = 0;
      p.vy = 0;
      p.slideTimer = 0;
      p.stunTimer = 0;
      p.diveTimer = 0;
      p.kickTimer = 0;
      p.feintTimer = 0;
      p.stamina = 100;
      if (p.role === 'GK') {
        p.x = p.homeX;
        p.y = p.homeY;
      } else if (p.team === 'home') {
        p.x = p.homeX;
        p.y = Math.max(PITCH.height / 2 + 28, p.homeY);
        if (p.role === 'FWD' && receivingTeam === 'home') {
          p.x = PITCH.width / 2;
          p.y = PITCH.height / 2 + 12;
        }
        p.dirX = 0;
        p.dirY = -1;
      } else {
        p.x = p.homeX;
        p.y = Math.min(PITCH.height / 2 - 28, p.homeY);
        if (p.role === 'FWD' && receivingTeam === 'away') {
          p.x = PITCH.width / 2;
          p.y = PITCH.height / 2 - 12;
        }
        p.dirX = 0;
        p.dirY = 1;
      }
    }

    if (this.lockedPlayerId) {
      this.controlledId = this.lockedPlayerId;
    } else {
      const fwd = this.players.find((p) => p.team === 'home' && p.role === 'FWD');
      if (fwd) this.controlledId = fwd.id;
    }
  }

  public update(dt: number, input: InputState, viewW: number) {
    const safeDt = Math.min(0.05, dt);
    if (this.callForPassTimer > 0) {
      this.callForPassTimer = Math.max(0, this.callForPassTimer - safeDt);
    }
    if (this.feintCooldown > 0) {
      this.feintCooldown = Math.max(0, this.feintCooldown - safeDt);
    }
    if (this.styleDribbleTimer > 0) {
      this.styleDribbleTimer = Math.max(0, this.styleDribbleTimer - safeDt);
    }

    // Decay visual timers
    this.netRippleTop = Math.max(0, this.netRippleTop - safeDt);
    this.netRippleBottom = Math.max(0, this.netRippleBottom - safeDt);
    this.goalFlashTimer = Math.max(0, this.goalFlashTimer - safeDt);
    if (this.transientBannerTimer > 0) {
      this.transientBannerTimer -= safeDt;
      if (this.transientBannerTimer <= 0 && this.phase === 'PLAYING') {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }

    this.updateParticles(safeDt);

    if (this.phase === 'FULLTIME') {
      this.updateCamera(safeDt, viewW);
      return;
    }

    if (this.phase === 'PENALTY_SHOOTOUT') {
      this.updatePenaltyShootout(safeDt, input);
      this.updateBallPhysics(safeDt, false);
      this.updatePlayersTimers(safeDt);
      this.updateCamera(safeDt, viewW);
      return;
    }

    if (this.phase === 'KICKOFF') {
      this.phaseTimer -= safeDt;
      this.updateCamera(safeDt, viewW);
      if (this.phaseTimer <= 0) {
        this.phase = 'PLAYING';
        this.bannerText = null;
        this.bannerSubtext = null;
        if (this.kickoffTeam === 'away') {
          const awayFwd = this.players.find((p) => p.team === 'away' && p.role === 'FWD');
          if (awayFwd) {
            this.setBallOwner(awayFwd);
          }
        }
      }
      return;
    }

    if (this.phase === 'GOAL_CELEBRATION') {
      this.phaseTimer -= safeDt;
      this.updateBallPhysics(safeDt, false);
      for (const p of this.players) {
        if (p.team === this.ball.lastTouchTeam && p.role !== 'GK') {
          p.animFrame += safeDt * 18;
        }
      }
      this.updateCamera(safeDt, viewW);
      if (this.phaseTimer <= 0) {
        this.phase = 'KICKOFF';
        this.phaseTimer = 0.7;
        const conceding = this.ball.lastTouchTeam === 'home' ? 'away' : 'home';
        this.resetForKickoff(conceding);
        this.bannerText = 'REINÍCIO';
        this.bannerSubtext = null;
        sound.whistle('kickoff');
      }
      return;
    }

    if (this.phase === 'HALFTIME') {
      this.phaseTimer -= safeDt;
      this.updateCamera(safeDt, viewW);
      if (this.phaseTimer <= 0) {
        this.half = 2;
        this.phase = 'KICKOFF';
        this.phaseTimer = 0.85;
        this.resetForKickoff('away');
        this.bannerText = '2ª PARTE';
        this.bannerSubtext = 'BOLA AO CENTRO';
        sound.whistle('kickoff');
      }
      return;
    }

    // --- PLAYING PHASE ---
    this.clockSeconds += safeDt;
    if (this.half === 1 && this.clockSeconds >= this.halfDurationSec) {
      this.clockSeconds = this.halfDurationSec;
      this.phase = 'HALFTIME';
      this.phaseTimer = 1.6;
      this.bannerText = 'INTERVALO';
      this.bannerSubtext = `${this.homeClub.shortName} ${this.homeScore} - ${this.awayScore} ${this.awayClub.shortName}`;
      this.isChargingShot = false;
      this.shotPower = 0;
      sound.whistle('halftime');
      return;
    }

    if (this.half === 2 && this.clockSeconds >= this.halfDurationSec * 2) {
      this.clockSeconds = this.halfDurationSec * 2;
      this.isChargingShot = false;
      this.shotPower = 0;
      if (this.mode === 'knockout' && this.homeScore === this.awayScore) {
        this.startPenaltyShootout();
      } else {
        this.phase = 'FULLTIME';
        this.bannerText = 'FIM DE JOGO';
        this.bannerSubtext = `${this.homeClub.shortName} ${this.homeScore} - ${this.awayScore} ${this.awayClub.shortName}`;
        sound.whistle('fulltime');
      }
      return;
    }

    // Possession tracking
    const owner = this.getBallOwner();
    if (owner) {
      if (owner.team === 'home') this.stats.homePossessionTicks++;
      else this.stats.awayPossessionTicks++;
    }

    // Handle player switching (Q) or smart auto-assist switch on loose ball (unless locked in Player Career)
    if (this.lockedPlayerId) {
      this.controlledId = this.lockedPlayerId;
    } else if (input.switchPressed) {
      this.switchControlledPlayer();
    } else if (!owner || owner.team !== 'home') {
      this.autoSwitchToClosestIfNeeded();
    }

    this.updateHumanPlayer(safeDt, input);
    this.updateAIPlayers(safeDt);
    this.resolvePlayerCollisions();
    this.updateBallPhysics(safeDt, true);
    this.updateCamera(safeDt, viewW);
  }

  private getBallOwner(): Player | null {
    if (!this.ball.ownerId) return null;
    return this.players.find((p) => p.id === this.ball.ownerId) ?? null;
  }

  private autoSwitchToClosestIfNeeded() {
    if (this.mode === 'duel1v1') return;
    const current = this.players.find((p) => p.id === this.controlledId);
    if (!current || current.slideTimer > 0) return;

    const candidates = this.players.filter((p) => p.team === 'home' && p.role !== 'GK' && p.stunTimer <= 0);
    if (candidates.length <= 1) return;

    candidates.sort(
      (a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y)
    );
    const closest = candidates[0];
    const dClosest = dist(closest.x, closest.y, this.ball.x, this.ball.y);
    const dCurrent = dist(current.x, current.y, this.ball.x, this.ball.y);

    // Fluid auto-switch when another teammate is clearly closer to a loose/defended ball
    if (closest.id !== current.id && dClosest < 28 && dCurrent > 68) {
      this.controlledId = closest.id;
      this.isChargingShot = false;
      this.shotPower = 0;
    }
  }

  private switchControlledPlayer() {
    const candidates = this.players.filter((p) => p.team === 'home' && p.role !== 'GK');
    if (candidates.length <= 1) return;

    // Prioritize teammates near the ball or goal-side of the ball
    candidates.sort((a, b) => {
      const scoreA = dist(a.x, a.y, this.ball.x, this.ball.y) - (a.y > this.ball.y ? 14 : 0);
      const scoreB = dist(b.x, b.y, this.ball.x, this.ball.y) - (b.y > this.ball.y ? 14 : 0);
      return scoreA - scoreB;
    });
    const next = candidates[0].id === this.controlledId ? candidates[1] : candidates[0];
    this.controlledId = next.id;
    this.isChargingShot = false;
    this.shotPower = 0;
    sound.click();
  }

  private updatePlayersTimers(dt: number) {
    for (const p of this.players) {
      if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
      if (p.slideTimer > 0) p.slideTimer = Math.max(0, p.slideTimer - dt);
      if (p.slideCooldown > 0) p.slideCooldown = Math.max(0, p.slideCooldown - dt);
      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.diveTimer > 0) p.diveTimer = Math.max(0, p.diveTimer - dt);
      if (p.feintTimer && p.feintTimer > 0) p.feintTimer = Math.max(0, p.feintTimer - dt);
    }
  }

  private updateHumanPlayer(dt: number, input: InputState) {
    const player = this.players.find((p) => p.id === this.controlledId);
    if (!player) return;

    const hasBall = this.ball.ownerId === player.id;

    // Movement & Sprint with crisp acceleration
    if (player.stunTimer > 0) {
      player.vx *= Math.pow(0.84, dt * 60);
      player.vy *= Math.pow(0.84, dt * 60);
    } else if (player.slideTimer > 0) {
      const slideDecay = 0.72 + (player.slideTimer / 0.26) * 0.28;
      player.vx = player.slideDirX * 245 * slideDecay;
      player.vy = player.slideDirY * 245 * slideDecay;
      if (Math.random() < 0.45) {
        this.spawnDust(player.x, player.y, '#84cc16');
      }
      this.checkSlideTackleSteal(player);
    } else {
      const mag = Math.hypot(input.moveX, input.moveY);
      const nx = mag > 0.05 ? input.moveX / Math.max(1, mag) : 0;
      const ny = mag > 0.05 ? input.moveY / Math.max(1, mag) : 0;

      // Street Power style Finta / Corte Rápido (E or quick Sprint tap)
      if (input.feintPressed && this.feintCooldown <= 0 && player.stamina >= 12) {
        this.executeFeint(player, nx, ny, hasBall);
      }

      const sprinting = input.sprintDown && player.stamina > 3 && mag > 0.1;
      const drainMult = player.id === this.lockedPlayerId ? this.playerStaminaDrainMult : 1;
      if (sprinting) {
        player.stamina = Math.max(0, player.stamina - dt * 30 * drainMult);
      } else {
        player.stamina = Math.min(100, player.stamina + dt * 28);
      }

      if ((player.feintTimer ?? 0) > 0) {
        // Burst agility during active feint / elastic cut + sparkle trail at feet
        player.animFrame += dt * 34;
        if (Math.random() < 0.72) {
          this.particles.push({
            x: player.x + (Math.random() - 0.5) * 6,
            y: player.y + (Math.random() - 0.5) * 4,
            z: 2,
            vx: -player.vx * 0.18 + (Math.random() - 0.5) * 18,
            vy: -player.vy * 0.18 + (Math.random() - 0.5) * 18,
            vz: 10 + Math.random() * 14,
            life: 0.24,
            maxLife: 0.24,
            color: Math.random() < 0.5 ? '#38bdf8' : '#a3e635',
            size: 2,
          });
        }
      } else {
        const dribbleMult = player.id === this.lockedPlayerId ? this.playerDribbleMult : 1;
        const dribbleFactor = hasBall ? clamp(0.96 * dribbleMult, 0.92, 1.02) : 1.0;
        const sprintMult = sprinting ? 1.36 : 1.0;
        const targetSpeed = player.speed * dribbleFactor * sprintMult;
        const targetVx = nx * targetSpeed;
        const targetVy = ny * targetSpeed;

        // Responsive arcade acceleration (crisp direction changes without icy drift)
        const accel = mag > 0.05 ? 1 - Math.exp(-18 * dt) : 1 - Math.exp(-15 * dt);
        player.vx += (targetVx - player.vx) * accel;
        player.vy += (targetVy - player.vy) * accel;

        if (mag > 0.12) {
          player.dirX = nx;
          player.dirY = ny;
          player.animFrame += dt * (sprinting ? 27 : 20);
        }
      }
    }

    player.x += player.vx * dt;
    player.y += player.vy * dt;
    this.clampPlayerToBounds(player);

    // Immediately sync owned ball ahead of the player in the same physics step
    if (hasBall && player.stunTimer <= 0 && player.slideTimer <= 0) {
      this.syncOwnedBall(player, dt);
    }

    // Actions with ball
    if (hasBall && player.stunTimer <= 0 && player.slideTimer <= 0) {
      if (input.shootDown) {
        if (!this.isChargingShot) {
          this.shotPower = 0.22;
        }
        this.isChargingShot = true;
        this.shotPower = Math.min(1, this.shotPower + dt * 1.85);
      }
      if (input.shootReleased && this.isChargingShot) {
        this.executeShot(player, clamp(this.shotPower, 0.26, 1), input.moveX, input.moveY);
        this.isChargingShot = false;
        this.shotPower = 0;
      } else if (input.passPressed) {
        this.isChargingShot = false;
        this.shotPower = 0;
        this.executePass(player, false, input.moveX, input.moveY);
      } else if (input.throughPressed) {
        this.isChargingShot = false;
        this.shotPower = 0;
        this.executePass(player, true, input.moveX, input.moveY);
      }
    } else {
      if (this.isChargingShot) {
        this.isChargingShot = false;
        this.shotPower = 0;
      }
      // Defending / Off-ball actions
      const owner = this.getBallOwner();
      if (this.lockedPlayerId && owner && owner.team === 'home' && owner.id !== player.id) {
        // Call for pass from teammate in Player Career (K, Q or L)
        if (input.passPressed || input.switchPressed || input.throughPressed) {
          this.callForPassTimer = 0.7;
          this.callForPassThrough = input.throughPressed;
          sound.click();
        }
      } else if ((input.shootPressed || input.throughPressed) && player.slideCooldown <= 0 && player.stunTimer <= 0) {
        this.startSlideTackle(player);
      } else if (input.passPressed && !this.lockedPlayerId) {
        this.switchControlledPlayer();
      }
    }
  }

  private executeFeint(player: Player, nx: number, ny: number, hasBall: boolean) {
    const hasDir = Math.hypot(nx, ny) > 0.1;
    const baseDirX = hasDir ? nx : player.dirX;
    const baseDirY = hasDir ? ny : player.dirY;
    const mag = Math.hypot(baseDirX, baseDirY) || 1;
    const bx = baseDirX / mag;
    const by = baseDirY / mag;

    // If cutting into a new direction, snap sharply there; otherwise perform an agile diagonal elastic step
    const dot = bx * player.dirX + by * player.dirY;
    let cutX = bx;
    let cutY = by;
    if (dot > 0.88 || !hasDir) {
      const angle = 0.56 * this.feintSide;
      this.feintSide *= -1;
      cutX = bx * Math.cos(angle) - by * Math.sin(angle);
      cutY = bx * Math.sin(angle) + by * Math.cos(angle);
    }

    const drainMult = player.id === this.lockedPlayerId ? this.playerStaminaDrainMult : 1;
    player.stamina = Math.max(0, player.stamina - 11 * drainMult);
    player.feintTimer = 0.21;
    this.feintCooldown = clamp(0.78 - (this.playerDribbleMult - 1) * 1.8, 0.55, 0.85);

    const burstSpeed = player.speed * 1.66 * (player.id === this.lockedPlayerId ? this.playerDribbleMult : 1);
    player.dirX = cutX;
    player.dirY = cutY;
    player.vx = cutX * burstSpeed;
    player.vy = cutY * burstSpeed;

    sound.feint();
    this.spawnDust(player.x, player.y, '#38bdf8');

    // Ankle-breaker timing check: shake nearby marking defenders
    if (hasBall) {
      let beatCount = 0;
      for (const opp of this.players) {
        if (opp.team === player.team || opp.role === 'GK' || opp.stunTimer > 0) continue;
        const d = dist(player.x, player.y, opp.x, opp.y);
        if (d < 38) {
          opp.stunTimer = 0.45;
          beatCount++;
          this.spawnDust(opp.x, opp.y, '#a3e635');
        }
      }

      if (beatCount > 0) {
        this.stats.homeDribbles = (this.stats.homeDribbles ?? 0) + beatCount;
        if (player.id === this.lockedPlayerId) {
          this.playerDribbles += beatCount;
        }
        if (this.mode === 'duel1v1') {
          this.styleDribbleTimer = 4.8;
          sound.styleBonus();
          this.showTransientBanner('DRIBLE DE RUA!', 'BÔNUS DE ESTILO ATIVO!');
        }
      }
    }
  }

  private startSlideTackle(player: Player) {
    let dx = player.dirX;
    let dy = player.dirY;
    // Smart lunge assist toward ball/carrier when within tackle range
    const dBall = dist(player.x, player.y, this.ball.x, this.ball.y);
    if (dBall < 68) {
      const bx = this.ball.x + this.ball.vx * 0.08 - player.x;
      const by = this.ball.y + this.ball.vy * 0.08 - player.y;
      const bm = Math.hypot(bx, by) || 1;
      dx = bx / bm;
      dy = by / bm;
      player.dirX = dx;
      player.dirY = dy;
    }
    player.slideDirX = dx;
    player.slideDirY = dy;
    player.slideTimer = 0.26;
    player.slideCooldown = 0.62;
    if (player.team === 'home') this.stats.homeTackles++;
    else this.stats.awayTackles++;
    sound.tackle();
  }

  private checkSlideTackleSteal(tackler: Player) {
    const owner = this.getBallOwner();
    const d = dist(tackler.x, tackler.y, this.ball.x, this.ball.y);
    if (d < 18 && (!owner || owner.team !== tackler.team)) {
      if (owner) {
        owner.stunTimer = 0.48;
        this.spawnDust(owner.x, owner.y, '#fef08a');
      }
      // Clean tackle pushes ball slightly ahead in tackle direction so tackler can keep play flowing
      this.ball.ownerId = null;
      this.ball.pickupCooldown = 0.1;
      this.ball.vx = tackler.slideDirX * 115;
      this.ball.vy = tackler.slideDirY * 115;
      this.ball.vz = 0;
      this.ballCurveX = 0;
      this.ballCurveY = 0;
      this.ball.lastTouchTeam = tackler.team;
      this.ball.lastTouchNumber = tackler.number;
      if (tackler.id === this.lockedPlayerId) {
        this.playerTackles++;
      }
      if (tackler.team === 'home') {
        this.recordHomeTouch(tackler.id);
      }
      sound.kick(0.32);
    }
  }

  private executeShot(player: Player, power: number, moveX: number, moveY: number) {
    const targetGoalY = player.team === 'home' ? 0 : PITCH.height;
    const toGoalX = PITCH.width / 2 - player.x;
    const toGoalY = targetGoalY - player.y;
    const goalDist = Math.hypot(toGoalX, toGoalY) || 1;
    const gnx = toGoalX / goalDist;
    const gny = toGoalY / goalDist;

    let aimX = gnx;
    let aimY = gny;
    let curveInputX = 0;

    if (Math.hypot(moveX, moveY) > 0.15) {
      const mm = Math.hypot(moveX, moveY);
      const mx = moveX / mm;
      const my = moveY / mm;
      // Blend player directional aim with goal direction so lateral input targets far/near corners cleanly
      if ((player.team === 'home' && my <= 0.4) || (player.team === 'away' && my >= -0.4)) {
        aimX = gnx * 0.42 + mx * 0.78;
        aimY = gny * 0.76 + my * 0.34;
        // Finesse curl bends back slightly toward the corner on angled shots
        curveInputX = -mx * (32 + power * 58);
      } else {
        aimX = mx;
        aimY = my;
      }
    }

    const len = Math.hypot(aimX, aimY) || 1;
    aimX /= len;
    aimY /= len;

    const shotMult = player.id === this.lockedPlayerId ? this.playerShotMult : 1;
    const speed = (265 + power * 215) * shotMult;
    this.ball.ownerId = null;
    this.ball.pickupCooldown = 0.18;
    this.ball.vx = aimX * speed;
    this.ball.vy = aimY * speed;
    this.ball.vz = 22 + power * 76;
    this.ballCurveX = curveInputX;
    this.ballCurveY = 0;
    this.ball.lastTouchTeam = player.team;
    this.ball.lastTouchNumber = player.number;
    player.kickTimer = 0.22;

    if (player.id === this.lockedPlayerId) {
      this.playerShots++;
    }
    if (player.team === 'home') {
      this.recordHomeTouch(player.id);
      this.stats.homeShots++;
      if (Math.abs(aimX) < 0.65) this.stats.homeOnTarget++;
    } else {
      this.stats.awayShots++;
      if (Math.abs(aimX) < 0.65) this.stats.awayOnTarget++;
    }

    sound.kick(power);
    this.spawnDust(this.ball.x, this.ball.y, '#f8fafc');
  }

  private executePass(player: Player, isThrough: boolean, moveX: number, moveY: number) {
    const teammates = this.players.filter((p) => p.team === player.team && p.id !== player.id);
    if (teammates.length === 0) return;

    const aimMag = Math.hypot(moveX, moveY);
    const ax = aimMag > 0.1 ? moveX / aimMag : player.dirX;
    const ay = aimMag > 0.1 ? moveY / aimMag : player.dirY;

    let bestTarget: Player | null = null;
    let bestScore = -Infinity;

    for (const tm of teammates) {
      const dx = tm.x - player.x;
      const dy = tm.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 10) continue;
      const dot = (dx / d) * ax + (dy / d) * ay;
      const forwardBonus = isThrough ? (player.team === 'home' ? -dy * 0.0038 : dy * 0.0038) : 0;
      const rolePenalty = tm.role === 'GK' ? -0.55 : 0;

      // Prefer open teammates not tightly shadowed by an opponent
      const nearestOppDist = this.players
        .filter((o) => o.team !== player.team)
        .reduce((minD, o) => Math.min(minD, dist(o.x, o.y, tm.x, tm.y)), 999);
      const opennessBonus = clamp(nearestOppDist / 70, 0, 0.55);

      const score = dot * 2.25 - d * 0.0018 + forwardBonus + rolePenalty + opennessBonus;
      if (score > bestScore) {
        bestScore = score;
        bestTarget = tm;
      }
    }

    if (!bestTarget) return;

    const lead = isThrough ? 42 : 18;
    const attackDirY = player.team === 'home' ? -1 : 1;
    const targetX = clamp(bestTarget.x + bestTarget.vx * 0.18 + bestTarget.dirX * (lead * 0.45), 18, PITCH.width - 18);
    const targetY = clamp(
      bestTarget.y + bestTarget.vy * 0.18 + (isThrough ? attackDirY * lead : bestTarget.dirY * 8),
      18,
      PITCH.height - 18
    );

    const dx = targetX - player.x;
    const dy = targetY - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const passMult = player.id === this.lockedPlayerId ? this.playerPassMult : 1;
    const passSpeed = (isThrough
      ? clamp(235 + d * 0.68, 255, 375)
      : clamp(210 + d * 0.62, 225, 335)) * passMult;

    this.ball.ownerId = null;
    this.ball.pickupCooldown = 0.12;
    this.ball.vx = (dx / d) * passSpeed;
    this.ball.vy = (dy / d) * passSpeed;
    this.ball.vz = isThrough ? 24 : 4;
    this.ballCurveX = 0;
    this.ballCurveY = 0;
    this.ball.lastTouchTeam = player.team;
    this.ball.lastTouchNumber = player.number;
    player.kickTimer = 0.18;

    if (player.id === this.lockedPlayerId) {
      this.playerPasses++;
    }
    if (player.team === 'home') {
      this.recordHomeTouch(player.id);
    }

    if (player.team === 'home' && bestTarget.role !== 'GK' && !this.lockedPlayerId) {
      this.controlledId = bestTarget.id;
    }

    sound.pass();
  }

  private updateAIPlayers(dt: number) {
    this.updatePlayersTimers(dt);

    const owner = this.getBallOwner();

    // Determine if human player is already pressing the ball so teammates don't swarm
    const humanPlayer = this.players.find((p) => p.id === this.controlledId);
    const humanDistToBall = humanPlayer ? dist(humanPlayer.x, humanPlayer.y, this.ball.x, this.ball.y) : 999;

    const closestHomeAI = this.findClosestAI('home');
    const closestAwayAI = this.findClosestAI('away');
    const allowHomeAIPress =
      !humanPlayer ||
      (humanDistToBall > 58 &&
        closestHomeAI != null &&
        dist(closestHomeAI.x, closestHomeAI.y, this.ball.x, this.ball.y) < humanDistToBall - 18);

    for (const p of this.players) {
      if (p.id === this.controlledId) continue;

      if (p.stunTimer > 0) {
        p.vx *= Math.pow(0.84, dt * 60);
        p.vy *= Math.pow(0.84, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        continue;
      }

      if (p.slideTimer > 0) {
        const slideDecay = 0.72 + (p.slideTimer / 0.26) * 0.28;
        p.vx = p.slideDirX * 230 * slideDecay;
        p.vy = p.slideDirY * 230 * slideDecay;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        this.clampPlayerToBounds(p);
        this.checkSlideTackleSteal(p);
        continue;
      }

      if (p.role === 'GK') {
        this.updateGoalkeeperAI(p, dt);
        continue;
      }

      // If this AI owns the ball
      if (owner?.id === p.id) {
        this.updateBallCarrierAI(p, dt);
        continue;
      }

      const isHome = p.team === 'home';
      const teamHasBall = owner?.team === p.team;
      const isPresser = isHome
        ? allowHomeAIPress && closestHomeAI?.id === p.id
        : closestAwayAI?.id === p.id;

      let targetX = p.homeX;
      let targetY = p.homeY;

      if (isPresser && (!owner || owner.team !== p.team)) {
        // Only the single closest player presses the ball / intercepts pass path
        targetX = this.ball.x + this.ball.vx * 0.12;
        targetY = this.ball.y + this.ball.vy * 0.12;

        // Smart clean slide tackle only from good angle & distance
        if (
          owner &&
          owner.team !== p.team &&
          p.slideCooldown <= 0 &&
          dist(p.x, p.y, owner.x, owner.y) < 30 &&
          Math.random() < (this.difficulty === 'dificil' ? 0.045 : this.difficulty === 'facil' ? 0.012 : 0.025)
        ) {
          this.startSlideTackle(p);
        }
      } else {
        // Role-specific tactical 5v5 positioning (no clumping!)
        const attackDir = isHome ? -1 : 1;
        const ballOnLeft = this.ball.x < PITCH.width * 0.5;

        if (teamHasBall) {
          // Attacking phase: crisp passing triangles + overlapping wing runs
          if (p.role === 'DEF') {
            // Fixo stays as central safety outlet behind the ball
            targetX = clamp(PITCH.width / 2 + (this.ball.x - PITCH.width / 2) * 0.28, 120, PITCH.width - 120);
            targetY = clamp(this.ball.y - attackDir * 115, 130, PITCH.height - 130);
          } else if (p.role === 'LM') {
            // Left wing overlaps forward when ball is on right, or supports wide left
            targetX = PITCH.width * 0.17;
            targetY = clamp(this.ball.y + attackDir * (ballOnLeft ? 42 : 98), 64, PITCH.height - 64);
          } else if (p.role === 'RM') {
            // Right wing overlaps forward when ball is on left, or supports wide right
            targetX = PITCH.width * 0.83;
            targetY = clamp(this.ball.y + attackDir * (!ballOnLeft ? 42 : 98), 64, PITCH.height - 64);
          } else {
            // FWD (Pivô) pushes ahead into opposite channel from the ball carrier
            targetX = clamp(
              ballOnLeft ? PITCH.width * 0.64 : PITCH.width * 0.36,
              105,
              PITCH.width - 105
            );
            targetY = clamp(this.ball.y + attackDir * 125, 58, PITCH.height - 58);
          }
        } else {
          // Defending phase: close passing lanes & protect own penalty box
          const ownGoalY = isHome ? PITCH.height : 0;
          const midY = this.ball.y * 0.6 + ownGoalY * 0.4;
          if (p.role === 'DEF') {
            // Fixo shields central channel in front of penalty box
            targetX = clamp(PITCH.width / 2 + (this.ball.x - PITCH.width / 2) * 0.36, 135, PITCH.width - 135);
            targetY = clamp(
              isHome ? Math.max(PITCH.height - 185, midY + 48) : Math.min(185, midY - 48),
              72,
              PITCH.height - 72
            );
          } else if (p.role === 'LM') {
            // Left ala closes left half-space / passing lane
            targetX = clamp(PITCH.width * 0.24 + (this.ball.x - PITCH.width / 2) * 0.18, 56, PITCH.width * 0.48);
            targetY = clamp(midY - attackDir * 15, 76, PITCH.height - 76);
          } else if (p.role === 'RM') {
            // Right ala closes right half-space / passing lane
            targetX = clamp(PITCH.width * 0.76 + (this.ball.x - PITCH.width / 2) * 0.18, PITCH.width * 0.52, PITCH.width - 56);
            targetY = clamp(midY - attackDir * 15, 76, PITCH.height - 76);
          } else {
            // FWD stays ready for counter-attack while cutting central back-pass lane
            targetX = clamp(PITCH.width / 2 + (this.ball.x - PITCH.width / 2) * 0.3, 110, PITCH.width - 110);
            targetY = clamp(this.ball.y - attackDir * 72, 115, PITCH.height - 115);
          }
        }
      }

      // Anti-clumping separation force from all teammates
      let sepX = 0;
      let sepY = 0;
      for (const mate of this.players) {
        if (mate.id === p.id || mate.team !== p.team || mate.role === 'GK') continue;
        const dm = dist(p.x, p.y, mate.x, mate.y);
        if (dm > 0.1 && dm < 54) {
          const strength = (54 - dm) / 54;
          sepX += ((p.x - mate.x) / dm) * strength * 48;
          sepY += ((p.y - mate.y) / dm) * strength * 48;
        }
      }

      const tacticShift =
        isHome && this.careerContext?.kind === 'manager'
          ? this.managerTactic === 'attack'
            ? -26
            : this.managerTactic === 'counter'
            ? 24
            : this.managerTactic === 'press'
            ? -16
            : 0
          : 0;

      const finalX = clamp(targetX + sepX, 24, PITCH.width - 24);
      const finalY = clamp(targetY + sepY + tacticShift, 28, PITCH.height - 28);
      const pressBoost = isHome && this.managerTactic === 'press' ? 1.04 : 0.98;
      this.steerPlayerToward(p, finalX, finalY, dt, isPresser ? pressBoost : 0.88);
    }
  }

  private findClosestAI(team: 'home' | 'away'): Player | null {
    const pool = this.players.filter(
      (p) => p.team === team && p.role !== 'GK' && p.id !== this.controlledId && p.stunTimer <= 0
    );
    if (pool.length === 0) return null;
    let best = pool[0];
    let bestD = dist(best.x, best.y, this.ball.x, this.ball.y);
    for (let i = 1; i < pool.length; i++) {
      const d = dist(pool[i].x, pool[i].y, this.ball.x, this.ball.y);
      if (d < bestD) {
        bestD = d;
        best = pool[i];
      }
    }
    return best;
  }

  private updateBallCarrierAI(p: Player, dt: number) {
    const isHome = p.team === 'home';
    const goalY = isHome ? 0 : PITCH.height;
    const attackDir = isHome ? -1 : 1;
    const dToGoal = dist(p.x, p.y, PITCH.width / 2, goalY);

    // If user called for pass in Player Career, immediately pass to the user's player!
    if (isHome && this.lockedPlayerId && this.callForPassTimer > 0) {
      const me = this.players.find((pl) => pl.id === this.lockedPlayerId);
      if (me && me.id !== p.id) {
        this.callForPassTimer = 0;
        this.executePass(p, this.callForPassThrough, me.x - p.x, me.y - p.y);
        return;
      }
    }

    p.aiThinkTimer -= dt;
    if (p.aiThinkTimer <= 0) {
      p.aiThinkTimer = this.difficulty === 'dificil' ? 0.2 : this.difficulty === 'facil' ? 0.38 : 0.28;

      // 1. Shoot if in good scoring range with reasonable angle
      const angleX = Math.abs(p.x - PITCH.width / 2);
      if (dToGoal < 200 && angleX < 145 && (dToGoal < 130 || Math.random() < 0.56)) {
        const oppGK = this.players.find((o) => o.team !== p.team && o.role === 'GK');
        // Aim away from the opponent goalkeeper's current side!
        const targetCorner = oppGK && oppGK.x > PITCH.width / 2 ? -0.45 : 0.45;
        const cornerNoise = (Math.random() - 0.5) * 0.25;
        const power = clamp(0.6 + Math.random() * 0.35, 0.55, 0.95);
        this.executeShot(p, power, targetCorner + cornerNoise, attackDir);
        return;
      }

      // 2. Look for an open forward/wing teammate making a better run or if pressured
      const nearestOpp = this.players
        .filter((o) => o.team !== p.team && o.role !== 'GK')
        .sort((a, b) => dist(a.x, a.y, p.x, p.y) - dist(b.x, b.y, p.x, p.y))[0];
      const oppDist = nearestOpp ? dist(nearestOpp.x, nearestOpp.y, p.x, p.y) : 999;

      const openForwardMate = this.players
        .filter((m) => m.team === p.team && m.id !== p.id && m.role !== 'GK')
        .find((m) => {
          const ahead = isHome ? m.y < p.y - 35 : m.y > p.y + 35;
          const space = this.players
            .filter((o) => o.team !== p.team)
            .every((o) => dist(o.x, o.y, m.x, m.y) > 42);
          return ahead && space;
        });

      if (openForwardMate && (oppDist < 68 || Math.random() < 0.42)) {
        const dx = openForwardMate.x - p.x;
        const dy = openForwardMate.y - p.y;
        this.executePass(p, Math.random() < 0.55, dx, dy);
        return;
      }

      if (oppDist < 48 && Math.random() < 0.78) {
        this.executePass(p, Math.random() < 0.3, 0, attackDir);
        return;
      }
    }

    // 3. Evasive dribble around nearby blocking defender toward goal
    let dribbleX = PITCH.width / 2 + Math.sin(this.clockSeconds * 1.6 + p.number) * 32;
    const blocker = this.players.find(
      (o) =>
        o.team !== p.team &&
        o.role !== 'GK' &&
        dist(o.x, o.y, p.x, p.y) < 55 &&
        (isHome ? o.y < p.y : o.y > p.y)
    );
    if (blocker) {
      dribbleX = blocker.x > p.x ? clamp(p.x - 65, 40, PITCH.width - 40) : clamp(p.x + 65, 40, PITCH.width - 40);
    }

    this.steerPlayerToward(p, dribbleX, goalY, dt, 0.94);
    this.syncOwnedBall(p, dt);
  }

  private updateGoalkeeperAI(gk: Player, dt: number) {
    const isHome = gk.team === 'home';
    const baseGoalY = isHome ? PITCH.height - 14 : 14;
    const goalHalf = PITCH.goalWidth / 2 - 5;

    // Distribute quickly & smartly to the safest open teammate after a save
    if (this.ball.ownerId === gk.id) {
      this.syncOwnedBall(gk, dt);
      gk.aiThinkTimer -= dt;
      if (gk.aiThinkTimer <= 0) {
        const teammates = this.players.filter((m) => m.team === gk.team && m.id !== gk.id);
        let safest = teammates[0];
        let bestOpenness = -1;
        for (const m of teammates) {
          const minOpp = this.players
            .filter((o) => o.team !== gk.team)
            .reduce((md, o) => Math.min(md, dist(o.x, o.y, m.x, m.y)), 999);
          if (minOpp > bestOpenness) {
            bestOpenness = minOpp;
            safest = m;
          }
        }
        const ax = safest ? safest.x - gk.x : 0;
        const ay = safest ? safest.y - gk.y : isHome ? -1 : 1;
        this.executePass(gk, false, ax, ay);
      }
      return;
    }

    // Predictive dive for incoming shots
    const ballHeadingToGoal = isHome ? this.ball.vy > 85 : this.ball.vy < -85;
    const closeToGoal = isHome ? this.ball.y > PITCH.height - 220 : this.ball.y < 220;

    if (ballHeadingToGoal && closeToGoal && gk.diveTimer <= 0 && !this.ball.ownerId) {
      const timeToLine = Math.abs((baseGoalY - this.ball.y) / (this.ball.vy || 1));
      const predX = this.ball.x + this.ball.vx * timeToLine + 0.5 * this.ballCurveX * timeToLine * timeToLine;
      const clampedPredX = clamp(predX, PITCH.width / 2 - goalHalf - 10, PITCH.width / 2 + goalHalf + 10);
      const dx = clampedPredX - gk.x;
      const reactionWindow = this.difficulty === 'dificil' ? 0.68 : this.difficulty === 'facil' ? 0.45 : 0.58;

      if (Math.abs(dx) > 8 && timeToLine < reactionWindow) {
        gk.diveDir = dx > 0 ? 1 : -1;
        gk.diveTimer = 0.44;
        const diveSpeed = clamp(Math.abs(dx) / Math.max(0.18, timeToLine), 125, 195);
        gk.vx = gk.diveDir * diveSpeed;
      }
    }

    if (gk.diveTimer > 0) {
      gk.x += gk.vx * dt;
      gk.vx *= Math.pow(0.92, dt * 60);
      gk.x = clamp(gk.x, PITCH.width / 2 - goalHalf - 10, PITCH.width / 2 + goalHalf + 10);
      return;
    }

    // Angle-cutting positioning between ball and goal center
    const ballDistToGoal = Math.abs(baseGoalY - this.ball.y);
    const angleWeight = clamp(1 - ballDistToGoal / 380, 0.38, 0.72);
    const targetX = clamp(
      PITCH.width / 2 + (this.ball.x - PITCH.width / 2) * angleWeight,
      PITCH.width / 2 - goalHalf,
      PITCH.width / 2 + goalHalf
    );
    const stepOut = ballDistToGoal < 165 ? 14 : 5;
    const targetY = isHome ? PITCH.height - 14 - stepOut : 14 + stepOut;

    this.steerPlayerToward(gk, targetX, targetY, dt, 1.05);
    gk.dirX = 0;
    gk.dirY = isHome ? -1 : 1;
  }

  private steerPlayerToward(p: Player, tx: number, ty: number, dt: number, speedFactor: number) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 3.5) {
      p.vx *= Math.pow(0.7, dt * 60);
      p.vy *= Math.pow(0.7, dt * 60);
      return;
    }
    const nx = dx / d;
    const ny = dy / d;
    const spd = p.speed * speedFactor;
    const blend = 1 - Math.pow(0.001, dt);
    p.vx += (nx * spd - p.vx) * blend;
    p.vy += (ny * spd - p.vy) * blend;
    p.dirX = nx;
    p.dirY = ny;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.animFrame += dt * 18;
    this.clampPlayerToBounds(p);
  }

  private clampPlayerToBounds(p: Player) {
    p.x = clamp(p.x, -10, PITCH.width + 10);
    p.y = clamp(p.y, -8, PITCH.height + 8);
  }

  private resolvePlayerCollisions() {
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const minD = PLAYER_RADIUS * 1.5;
        if (d > 0.01 && d < minD) {
          const push = (minD - d) * 0.55;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;

          // Physical contest steal on solid collision
          if (this.ball.ownerId === a.id && b.team !== a.team && Math.random() < 0.08) {
            this.setBallOwner(b);
            if (b.team === 'home' && b.role !== 'GK' && !this.lockedPlayerId) this.controlledId = b.id;
          } else if (this.ball.ownerId === b.id && a.team !== b.team && Math.random() < 0.08) {
            this.setBallOwner(a);
            if (a.team === 'home' && a.role !== 'GK' && !this.lockedPlayerId) this.controlledId = a.id;
          }
        }
      }
    }
  }

  private recordHomeTouch(playerId: string) {
    if (this.lastHomeTouchId !== playerId) {
      this.prevHomeTouchId = this.lastHomeTouchId;
      this.lastHomeTouchId = playerId;
    }
  }

  private setBallOwner(player: Player) {
    this.ball.ownerId = player.id;
    this.ball.z = 0;
    this.ball.vz = 0;
    this.ballCurveX = 0;
    this.ballCurveY = 0;
    this.ball.lastTouchTeam = player.team;
    this.ball.lastTouchNumber = player.number;
    if (player.team === 'home') {
      this.recordHomeTouch(player.id);
    }

    const dirMag = Math.hypot(player.dirX, player.dirY) || 1;
    const fx = player.dirX / dirMag;
    const fy = player.dirY / dirMag;
    const relX = this.ball.x - player.x;
    const relY = this.ball.y - player.y;
    const forwardProj = relX * fx + relY * fy;

    if (forwardProj >= 4) {
      this.ownedBallOffX = clamp(relX, -12, 12);
      this.ownedBallOffY = clamp(relY, -12, 12);
    } else {
      this.ownedBallOffX = fx * 9.0;
      this.ownedBallOffY = fy * 9.0;
    }
    this.applyOwnedBallPosition(player);
  }

  private syncOwnedBall(owner: Player, dt: number) {
    const dirMag = Math.hypot(owner.dirX, owner.dirY) || 1;
    const fx = owner.dirX / dirMag;
    const fy = owner.dirY / dirMag;
    const spd = Math.hypot(owner.vx, owner.vy);

    // Subtle forward dribble tap cadence in sync with running stride (always ahead, never behind)
    const isSprinting = spd > owner.speed * 1.12;
    const tapOffset =
      spd > 14 ? Math.abs(Math.sin(owner.animFrame * 0.42)) * (isSprinting ? 3.2 : 1.7) : 0;
    const forwardDist = 9.0 + tapOffset;

    const targetOffX = fx * forwardDist;
    const targetOffY = fy * forwardDist;

    // Blend in player-local space so running & sprinting have zero world-space lag
    const blend = dt > 0 ? 1 - Math.exp(-42 * dt) : 1;
    this.ownedBallOffX += (targetOffX - this.ownedBallOffX) * blend;
    this.ownedBallOffY += (targetOffY - this.ownedBallOffY) * blend;

    // Keep ball strictly in front hemisphere on sharp turns or accelerations
    const forwardProj = this.ownedBallOffX * fx + this.ownedBallOffY * fy;
    if (forwardProj < forwardDist * 0.78) {
      const latX = this.ownedBallOffX - forwardProj * fx;
      const latY = this.ownedBallOffY - forwardProj * fy;
      this.ownedBallOffX = fx * (forwardDist * 0.88) + latX * 0.45;
      this.ownedBallOffY = fy * (forwardDist * 0.88) + latY * 0.45;
    }

    this.ball.spin += spd * dt * 0.14;
    this.applyOwnedBallPosition(owner);
  }

  private applyOwnedBallPosition(owner: Player) {
    this.ball.x = clamp(owner.x + this.ownedBallOffX, 2, PITCH.width - 2);
    this.ball.y = clamp(owner.y + this.ownedBallOffY, 2, PITCH.height - 2);
    this.ball.vx = owner.vx;
    this.ball.vy = owner.vy;
    this.ball.z = 0;
    this.ball.vz = 0;
    this.ballCurveX = 0;
    this.ballCurveY = 0;
  }

  private updateBallPhysics(dt: number, checkScoringAndBounds: boolean) {
    if (this.ball.pickupCooldown > 0) {
      this.ball.pickupCooldown = Math.max(0, this.ball.pickupCooldown - dt);
    }

    const owner = this.getBallOwner();
    if (owner) {
      this.applyOwnedBallPosition(owner);
      return;
    }

    // Apply subtle Magnus curve on shots
    if (this.ballCurveX !== 0 || this.ballCurveY !== 0) {
      this.ball.vx += this.ballCurveX * dt;
      this.ball.vy += this.ballCurveY * dt;
      this.ballCurveX *= Math.pow(0.97, dt * 60);
      this.ballCurveY *= Math.pow(0.97, dt * 60);
    }

    // Free ball motion
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;

    // Vertical gravity & clean turf bounce
    if (this.ball.z > 0 || this.ball.vz !== 0) {
      this.ball.z += this.ball.vz * dt;
      this.ball.vz -= 310 * dt;
      if (this.ball.z <= 0) {
        this.ball.z = 0;
        if (Math.abs(this.ball.vz) > 28) {
          this.ball.vz = -this.ball.vz * 0.42;
        } else {
          this.ball.vz = 0;
        }
      }
    }

    // Ground & air friction
    const friction = this.ball.z > 1 ? 0.992 : 0.976;
    this.ball.vx *= Math.pow(friction, dt * 60);
    this.ball.vy *= Math.pow(friction, dt * 60);
    this.ball.spin += Math.hypot(this.ball.vx, this.ball.vy) * dt * 0.16;

    if (!checkScoringAndBounds) {
      // Keep ball inside goal net during celebration
      const gx = (PITCH.width - PITCH.goalWidth) / 2;
      const gx2 = gx + PITCH.goalWidth;
      if (this.ball.y < 0) {
        this.ball.x = clamp(this.ball.x, gx + 4, gx2 - 4);
        this.ball.y = clamp(this.ball.y, -PITCH.goalDepth + 5, 0);
      } else if (this.ball.y > PITCH.height) {
        this.ball.x = clamp(this.ball.x, gx + 4, gx2 - 4);
        this.ball.y = clamp(this.ball.y, PITCH.height, PITCH.height + PITCH.goalDepth - 5);
      }
      return;
    }

    // Check Goalpost / Crossbar collisions
    const goalLeft = (PITCH.width - PITCH.goalWidth) / 2;
    const goalRight = goalLeft + PITCH.goalWidth;
    const posts = [
      { x: goalLeft, y: 0 },
      { x: goalRight, y: 0 },
      { x: goalLeft, y: PITCH.height },
      { x: goalRight, y: PITCH.height },
    ];
    for (const post of posts) {
      const d = dist(this.ball.x, this.ball.y, post.x, post.y);
      if (d < BALL_RADIUS + 3.5 && this.ball.z < PITCH.goalHeight + 2) {
        const nx = (this.ball.x - post.x) / (d || 1);
        const ny = (this.ball.y - post.y) / (d || 1);
        const dot = this.ball.vx * nx + this.ball.vy * ny;
        if (dot < 0) {
          this.ball.vx = (this.ball.vx - 2 * dot * nx) * 0.72;
          this.ball.vy = (this.ball.vy - 2 * dot * ny) * 0.72;
          this.ball.x = post.x + nx * (BALL_RADIUS + 4);
          this.ball.y = post.y + ny * (BALL_RADIUS + 4);
          this.ballCurveX = 0;
          sound.postHit();
          this.showTransientBanner('NA TRAVE!', 'POR POUCO!');
          this.spawnDust(post.x, post.y, '#ffffff');
        }
      }
    }

    // Check Goal Scoring
    const inGoalMouthX = this.ball.x > goalLeft + 2 && this.ball.x < goalRight - 2;
    if (inGoalMouthX && this.ball.z < PITCH.goalHeight) {
      if (this.ball.y < -2) {
        this.scoreGoal('home');
        return;
      }
      if (this.ball.y > PITCH.height + 2) {
        this.scoreGoal('away');
        return;
      }
    }

    // Crossbar bounce if too high
    if (inGoalMouthX && this.ball.z >= PITCH.goalHeight - 2 && this.ball.z <= PITCH.goalHeight + 5) {
      if (Math.abs(this.ball.y) < 4 || Math.abs(this.ball.y - PITCH.height) < 4) {
        this.ball.vy = -this.ball.vy * 0.68;
        this.ball.vz = Math.abs(this.ball.vz) * 0.5;
        sound.postHit();
        this.showTransientBanner('NO TRAVESSÃO!', null);
      }
    }

    // Check First-Touch Reception / Interception / GK Saves
    if (this.ball.pickupCooldown <= 0 && this.ball.z < 22) {
      const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
      for (const p of this.players) {
        if (p.stunTimer > 0) continue;
        const isFriendlyPass = this.ball.lastTouchTeam === p.team;
        const reach =
          p.role === 'GK'
            ? p.diveTimer > 0
              ? 20.5
              : 13.5
            : isFriendlyPass
            ? 14
            : 11.5;

        if (dist(p.x, p.y, this.ball.x, this.ball.y) < reach) {
          if (p.role === 'GK' && ballSpeed > 110 && !isFriendlyPass) {
            // Goalkeeper Save!
            sound.save();
            if (p.team === 'home') this.stats.homeSaves++;
            else this.stats.awaySaves++;
            this.showTransientBanner(
              'GRANDE DEFESA!',
              `${p.team === 'home' ? this.homeClub.shortName : this.awayClub.shortName} #1`
            );
            this.spawnDust(this.ball.x, this.ball.y, '#38bdf8');
            this.ballCurveX = 0;
            this.ballCurveY = 0;

            if (ballSpeed > 290 && Math.random() < 0.55) {
              // Realistic parry away from goal toward wings
              const sideDir = this.ball.x >= PITCH.width / 2 ? 1 : -1;
              this.ball.vx = sideDir * (95 + Math.random() * 65);
              this.ball.vy = (p.team === 'home' ? -1 : 1) * (115 + Math.random() * 45);
              this.ball.vz = 14;
              this.ball.pickupCooldown = 0.24;
            } else {
              // Clean catch + quick distribution
              this.setBallOwner(p);
              p.aiThinkTimer = 0.36;
            }
          } else {
            // Clean first-touch control (kills awkward bounce on trap)
            this.setBallOwner(p);
            if (p.team === 'home' && p.role !== 'GK' && !this.lockedPlayerId) {
              this.controlledId = p.id;
            } else if (p.role === 'GK') {
              p.aiThinkTimer = 0.36;
            }
          }
          return;
        }
      }
    }

    // Sidelines & Endlines (Crisp Arcade Boundary)
    if (this.ball.x < 0) {
      this.ball.x = 2;
      this.ball.vx = Math.abs(this.ball.vx) * 0.65;
      this.ballCurveX = 0;
    } else if (this.ball.x > PITCH.width) {
      this.ball.x = PITCH.width - 2;
      this.ball.vx = -Math.abs(this.ball.vx) * 0.65;
      this.ballCurveX = 0;
    }

    if (this.ball.y < 0 && !inGoalMouthX) {
      this.ball.y = 3;
      this.ball.vy = Math.abs(this.ball.vy) * 0.55;
      this.ballCurveX = 0;
    } else if (this.ball.y > PITCH.height && !inGoalMouthX) {
      this.ball.y = PITCH.height - 3;
      this.ball.vy = -Math.abs(this.ball.vy) * 0.55;
      this.ballCurveX = 0;
    }
  }

  private scoreGoal(scoringTeam: 'home' | 'away') {
    if (scoringTeam === 'home') {
      this.homeScore++;
      this.netRippleTop = 1.0;
      if (this.lockedPlayerId) {
        if (this.lastHomeTouchId === this.lockedPlayerId) {
          this.playerGoals++;
        } else if (this.prevHomeTouchId === this.lockedPlayerId) {
          this.playerAssists++;
        }
      }
    } else {
      this.awayScore++;
      this.netRippleBottom = 1.0;
    }
    this.lastHomeTouchId = null;
    this.prevHomeTouchId = null;

    this.ball.ownerId = null;
    this.ball.vx *= 0.25;
    this.ball.vy *= 0.25;
    this.phase = 'GOAL_CELEBRATION';
    this.phaseTimer = 2.1;
    this.goalFlashTimer = 0.45;
    this.isChargingShot = false;
    this.shotPower = 0;

    const club = scoringTeam === 'home' ? this.homeClub : this.awayClub;
    const isStyleGoal = scoringTeam === 'home' && this.mode === 'duel1v1' && this.styleDribbleTimer > 0;
    if (isStyleGoal) {
      this.stats.styleGoals = (this.stats.styleGoals ?? 0) + 1;
      this.styleDribbleTimer = 0;
      this.bannerText = 'GOLAÇO DE RUA!';
      this.bannerSubtext = `${this.homeClub.shortName} ${this.homeScore} - ${this.awayScore} ${this.awayClub.shortName} · +ESTILO!`;
      sound.styleBonus();
    } else {
      this.bannerText = `GOLO DO ${club.name.toUpperCase()}!`;
      this.bannerSubtext = `${this.homeClub.shortName} ${this.homeScore} - ${this.awayScore} ${this.awayClub.shortName}`;
    }

    sound.goal();

    // Confetti burst in scoring club colors (+ street neon sparks on style goal)
    const count = isStyleGoal ? 58 : 42;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: this.ball.x + (Math.random() - 0.5) * 30,
        y: this.ball.y + (Math.random() - 0.5) * 18,
        z: 6 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 140,
        vy: (Math.random() - 0.5) * 110,
        vz: 45 + Math.random() * 90,
        life: 1.5,
        maxLife: 1.5,
        color:
          isStyleGoal && i % 3 === 0
            ? '#38bdf8'
            : i % 2 === 0
            ? club.kit.primary
            : club.kit.secondary,
        size: 3,
      });
    }
  }

  private startPenaltyShootout() {
    this.phase = 'PENALTY_SHOOTOUT';
    this.penalty = {
      round: 1,
      turn: 'home',
      homeResults: [],
      awayResults: [],
      step: 'AIMING',
      stepTimer: 0,
      aimX: PITCH.width / 2,
      aimDir: 1,
      keeperDive: 0,
      shotTargetX: PITCH.width / 2,
      resultText: 'PENÁLTI: ESCOLHA O CANTO!',
    };
    this.bannerText = 'DESEMPATE POR PENÁLTIS';
    this.bannerSubtext = 'PRESSIONA REMATE (ESPAÇO/J) PARA BATER';
    this.setupPenaltyPositions('home');
    sound.whistle('kickoff');
  }

  private setupPenaltyPositions(turn: 'home' | 'away') {
    this.ball = this.createInitialBall();
    this.ball.x = PITCH.width / 2;
    this.ball.y = PITCH.penSpotDist;

    const kickerTeam = turn;
    const gkTeam = turn === 'home' ? 'away' : 'home';

    for (const p of this.players) {
      p.vx = 0;
      p.vy = 0;
      p.diveTimer = 0;
      p.diveDir = 0;
      if (p.team === gkTeam && p.role === 'GK') {
        p.x = PITCH.width / 2;
        p.y = 8;
        p.dirX = 0;
        p.dirY = 1;
      } else if (p.team === kickerTeam && p.role === 'FWD') {
        p.x = PITCH.width / 2;
        p.y = PITCH.penSpotDist + 22;
        p.dirX = 0;
        p.dirY = -1;
        this.controlledId = p.id;
      } else {
        // Spectators near halfway line
        p.x = 120 + (p.number * 24) % 260;
        p.y = PITCH.height * 0.42;
        p.dirX = 0;
        p.dirY = -1;
      }
    }
    this.cameraX = PITCH.width / 2;
    this.cameraY = PITCH.penSpotDist + 10;
  }

  private updatePenaltyShootout(dt: number, input: InputState) {
    const pen = this.penalty;
    if (!pen) return;

    const goalHalf = PITCH.goalWidth / 2 - 8;

    if (pen.step === 'AIMING') {
      if (pen.turn === 'home') {
        pen.aimX += pen.aimDir * 115 * dt;
        if (pen.aimX > PITCH.width / 2 + goalHalf) {
          pen.aimX = PITCH.width / 2 + goalHalf;
          pen.aimDir = -1;
        } else if (pen.aimX < PITCH.width / 2 - goalHalf) {
          pen.aimX = PITCH.width / 2 - goalHalf;
          pen.aimDir = 1;
        }
        if (input.shootPressed || input.passPressed) {
          pen.shotTargetX = pen.aimX;
          pen.keeperDive = Math.random() < 0.38 ? (pen.aimX > PITCH.width / 2 ? 1 : -1) : Math.random() < 0.5 ? -1 : 1;
          this.launchPenaltyKick(pen);
        }
      } else {
        // Away penalty: player chooses GK dive direction (Left / Center / Right)
        pen.stepTimer += dt;
        if (input.moveX < -0.25) pen.keeperDive = -1;
        else if (input.moveX > 0.25) pen.keeperDive = 1;
        else if (input.shootPressed) pen.keeperDive = 0;

        this.bannerText = 'DEFENDE O PENÁLTI!';
        this.bannerSubtext = 'ESCOLHE ESQUERDA / DIREITA (OU FICA NO CENTRO)';
        if (pen.stepTimer > 1.35 || input.shootPressed) {
          pen.shotTargetX = PITCH.width / 2 + (Math.random() * 2 - 1) * goalHalf;
          this.launchPenaltyKick(pen);
        }
      }
    } else if (pen.step === 'EXECUTING') {
      pen.stepTimer -= dt;
      const gk = this.players.find((p) => p.team !== pen.turn && p.role === 'GK');
      if (gk && gk.diveTimer > 0) {
        gk.x = clamp(gk.x + gk.vx * dt, PITCH.width / 2 - goalHalf, PITCH.width / 2 + goalHalf);
      }

      const dGK = gk ? dist(gk.x, gk.y, this.ball.x, this.ball.y) : 999;
      if (dGK < 16 && this.ball.y < 18) {
        // Saved!
        this.ball.vx = (Math.random() - 0.5) * 90;
        this.ball.vy = 110;
        sound.save();
        this.finishPenaltyAttempt('miss', 'DEFENDEU O GUARDA-REDES!');
      } else if (this.ball.y < -2) {
        this.netRippleTop = 1.0;
        sound.goal();
        this.finishPenaltyAttempt('goal', 'GOLO DE PENÁLTI!');
      } else if (pen.stepTimer <= 0) {
        this.finishPenaltyAttempt('miss', 'FALHOU!');
      }
    } else if (pen.step === 'RESULT') {
      pen.stepTimer -= dt;
      if (pen.stepTimer <= 0) {
        if (this.checkPenaltyWinner()) {
          this.phase = 'FULLTIME';
          sound.whistle('fulltime');
          return;
        }
        if (pen.turn === 'home') {
          pen.turn = 'away';
        } else {
          pen.turn = 'home';
          pen.round++;
        }
        pen.step = 'AIMING';
        pen.stepTimer = 0;
        pen.keeperDive = 0;
        pen.aimX = PITCH.width / 2;
        this.bannerText = pen.turn === 'home' ? 'PENÁLTI A FAVOR!' : 'DEFENDE O PENÁLTI!';
        this.bannerSubtext = pen.turn === 'home' ? 'PRESSIONA REMATE (ESPAÇO/J)' : 'ESQUERDA / DIREITA PARA MERGULHAR';
        this.setupPenaltyPositions(pen.turn);
      }
    }
  }

  private launchPenaltyKick(pen: PenaltyState) {
    const gk = this.players.find((p) => p.team !== pen.turn && p.role === 'GK');
    if (gk && pen.keeperDive !== 0) {
      gk.diveDir = pen.keeperDive;
      gk.diveTimer = 0.55;
      gk.vx = pen.keeperDive * 115;
    }

    const dx = pen.shotTargetX - this.ball.x;
    const dy = -12 - this.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    const spd = 310;
    this.ball.vx = (dx / d) * spd;
    this.ball.vy = (dy / d) * spd;
    this.ball.vz = 32;
    pen.step = 'EXECUTING';
    pen.stepTimer = 0.9;
    sound.kick(0.85);
  }

  private finishPenaltyAttempt(outcome: 'goal' | 'miss', label: string) {
    const pen = this.penalty;
    if (!pen || pen.step === 'RESULT') return;
    if (pen.turn === 'home') pen.homeResults.push(outcome);
    else pen.awayResults.push(outcome);
    pen.step = 'RESULT';
    pen.stepTimer = 1.25;
    this.bannerText = label;
    const hG = pen.homeResults.filter((r) => r === 'goal').length;
    const aG = pen.awayResults.filter((r) => r === 'goal').length;
    this.bannerSubtext = `PENÁLTIS: ${this.homeClub.shortName} ${hG} - ${aG} ${this.awayClub.shortName}`;
  }

  private checkPenaltyWinner(): boolean {
    const pen = this.penalty;
    if (!pen) return false;
    const hTaken = pen.homeResults.length;
    const aTaken = pen.awayResults.length;
    const hGoals = pen.homeResults.filter((r) => r === 'goal').length;
    const aGoals = pen.awayResults.filter((r) => r === 'goal').length;

    if (hTaken <= 5 && aTaken <= 5) {
      const hRem = 5 - hTaken;
      const aRem = 5 - aTaken;
      if (hGoals > aGoals + aRem || aGoals > hGoals + hRem) {
        this.bannerText = hGoals > aGoals ? `VITÓRIA DO ${this.homeClub.name.toUpperCase()}!` : `VITÓRIA DO ${this.awayClub.name.toUpperCase()}!`;
        this.bannerSubtext = `PENÁLTIS: ${hGoals} - ${aGoals}`;
        return true;
      }
      if (hTaken === 5 && aTaken === 5 && hGoals !== aGoals) {
        this.bannerText = hGoals > aGoals ? `VITÓRIA DO ${this.homeClub.name.toUpperCase()}!` : `VITÓRIA DO ${this.awayClub.name.toUpperCase()}!`;
        this.bannerSubtext = `PENÁLTIS: ${hGoals} - ${aGoals}`;
        return true;
      }
    } else if (hTaken === aTaken && hGoals !== aGoals) {
      this.bannerText = hGoals > aGoals ? `VITÓRIA DO ${this.homeClub.name.toUpperCase()}!` : `VITÓRIA DO ${this.awayClub.name.toUpperCase()}!`;
      this.bannerSubtext = `PENÁLTIS: ${hGoals} - ${aGoals}`;
      return true;
    }
    return false;
  }

  private showTransientBanner(title: string, sub: string | null) {
    this.bannerText = title;
    this.bannerSubtext = sub;
    this.transientBannerTimer = 1.1;
  }

  private spawnDust(x: number, y: number, color: string) {
    for (let i = 0; i < 6; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y: y + (Math.random() - 0.5) * 6,
        z: 1,
        vx: (Math.random() - 0.5) * 40,
        vy: (Math.random() - 0.5) * 35,
        vz: 14 + Math.random() * 24,
        life: 0.45,
        maxLife: 0.45,
        color,
        size: 2,
      });
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z = Math.max(0, pt.z + pt.vz * dt);
      pt.vz -= 120 * dt;
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private updateCamera(dt: number, viewW: number) {
    const controlled = this.players.find((p) => p.id === this.controlledId);
    const targetX = controlled ? this.ball.x * 0.68 + controlled.x * 0.32 : this.ball.x;
    const targetY = controlled ? this.ball.y * 0.72 + controlled.y * 0.28 : this.ball.y;

    const smooth = 1 - Math.pow(0.002, dt);
    this.cameraX += (targetX - this.cameraX) * smooth;
    this.cameraY += (targetY - this.cameraY) * smooth;

    // Clamp camera nicely within stadium perimeter
    const halfW = viewW / 2;
    const halfH = LOGICAL_VIEW_HEIGHT / 2;
    const minCamX = Math.min(PITCH.width / 2, halfW - 45);
    const maxCamX = Math.max(PITCH.width / 2, PITCH.width - halfW + 45);
    const minCamY = halfH - 58;
    const maxCamY = PITCH.height - halfH + 58;

    this.cameraX = clamp(this.cameraX, minCamX, maxCamX);
    this.cameraY = clamp(this.cameraY, minCamY, maxCamY);
  }

  public getRenderState(): RenderState {
    return {
      homeClub: this.homeClub,
      awayClub: this.awayClub,
      players: this.players,
      ball: this.ball,
      particles: this.particles,
      controlledId: this.controlledId,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
      netRippleTop: this.netRippleTop,
      netRippleBottom: this.netRippleBottom,
      shotPower: this.shotPower,
      isChargingShot: this.isChargingShot,
      penalty: this.penalty,
      goalFlashTimer: this.goalFlashTimer,
    };
  }

  public getPlayerMatchPerformance(): PlayerMatchPerformance {
    const winBonus =
      this.homeScore > this.awayScore ? 0.7 : this.homeScore === this.awayScore ? 0.2 : -0.2;
    const raw =
      6.2 +
      this.playerGoals * 1.15 +
      this.playerAssists * 0.8 +
      this.playerTackles * 0.45 +
      this.playerDribbles * 0.35 +
      Math.min(0.8, this.playerPasses * 0.08) +
      Math.min(0.4, this.playerShots * 0.1) +
      winBonus;
    return {
      goals: this.playerGoals,
      assists: this.playerAssists,
      tackles: this.playerTackles,
      dribbles: this.playerDribbles,
      passes: this.playerPasses,
      shots: this.playerShots,
      rating: Number(clamp(raw, 5.0, 10.0).toFixed(1)),
    };
  }

  public getHudSnapshot(): HudSnapshot {
    const controlled = this.players.find((p) => p.id === this.controlledId);
    return {
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      clockSeconds: this.clockSeconds,
      half: this.half,
      phase: this.phase,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      shotPower: this.shotPower,
      isChargingShot: this.isChargingShot,
      controlledNumber: controlled ? controlled.number : 9,
      controlledStamina: controlled ? controlled.stamina : 100,
      stats: { ...this.stats },
      penalty: this.penalty ? { ...this.penalty } : null,
    };
  }
}
