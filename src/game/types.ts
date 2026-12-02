export type LeagueId = 'brasileirao' | 'laliga' | 'premier';

export type MatchMode = 'quick5v5' | 'knockout' | 'duel1v1';

export type Difficulty = 'facil' | 'normal' | 'dificil';

export type KitPattern = 'solid' | 'stripes' | 'hoops' | 'sash' | 'sleeves' | 'band' | 'half';

export type HairStyle = 'short' | 'afro' | 'spiky' | 'buzz' | 'long' | 'fade';

export interface ClubKit {
  primary: string;
  secondary: string;
  accent: string;
  shorts: string;
  socks: string;
  numberColor: string;
  pattern: KitPattern;
  gkPrimary: string;
  gkSecondary: string;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  league: LeagueId;
  rating: number;
  kit: ClubKit;
}

export type PlayerRole = 'GK' | 'DEF' | 'LM' | 'RM' | 'FWD';

export interface Player {
  id: string;
  team: 'home' | 'away';
  role: PlayerRole;
  number: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dirX: number;
  dirY: number;
  homeX: number;
  homeY: number;
  speed: number;
  stamina: number;
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  hasBeard: boolean;
  animFrame: number;
  kickTimer: number;
  slideTimer: number;
  slideCooldown: number;
  slideDirX: number;
  slideDirY: number;
  stunTimer: number;
  diveDir: number; // -1 left, 0 none, 1 right
  diveTimer: number;
  aiThinkTimer: number;
}

export interface Ball {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  ownerId: string | null;
  lastTouchTeam: 'home' | 'away' | null;
  lastTouchNumber: number | null;
  pickupCooldown: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export type MatchPhase =
  | 'KICKOFF'
  | 'PLAYING'
  | 'GOAL_CELEBRATION'
  | 'HALFTIME'
  | 'FULLTIME'
  | 'PENALTY_SHOOTOUT';

export interface MatchStats {
  homeShots: number;
  awayShots: number;
  homeOnTarget: number;
  awayOnTarget: number;
  homeSaves: number;
  awaySaves: number;
  homeTackles: number;
  awayTackles: number;
  homePossessionTicks: number;
  awayPossessionTicks: number;
}

export interface PenaltyState {
  round: number;
  turn: 'home' | 'away';
  homeResults: Array<'goal' | 'miss'>;
  awayResults: Array<'goal' | 'miss'>;
  step: 'AIMING' | 'EXECUTING' | 'RESULT';
  stepTimer: number;
  aimX: number;
  aimDir: number;
  keeperDive: number;
  shotTargetX: number;
  resultText: string;
}

export interface HudSnapshot {
  homeScore: number;
  awayScore: number;
  clockSeconds: number;
  half: 1 | 2;
  phase: MatchPhase;
  bannerText: string | null;
  bannerSubtext: string | null;
  shotPower: number;
  isChargingShot: boolean;
  controlledNumber: number;
  controlledStamina: number;
  stats: MatchStats;
  penalty: PenaltyState | null;
}

export interface InputState {
  moveX: number;
  moveY: number;
  shootDown: boolean;
  shootPressed: boolean;
  shootReleased: boolean;
  passPressed: boolean;
  throughPressed: boolean;
  sprintDown: boolean;
  switchPressed: boolean;
}

export interface BracketMatch {
  id: string;
  round: 'QF' | 'SF' | 'F';
  home: Club | null;
  away: Club | null;
  homeScore?: number;
  awayScore?: number;
  penHome?: number;
  penAway?: number;
  winnerId?: string;
}

export interface TournamentState {
  leagueScope: LeagueId | 'all';
  playerClubId: string;
  matches: BracketMatch[];
  currentMatchId: string | null;
  championId: string | null;
}
