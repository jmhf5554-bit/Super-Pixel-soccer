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
  feintTimer?: number;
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
  homeDribbles?: number;
  styleGoals?: number;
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
  feintPressed: boolean;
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

export type CareerPosition = 'FWD' | 'MID' | 'DEF';

export type ManagerTactic = 'balanced' | 'attack' | 'counter' | 'press';

export interface PlayerAttributes {
  speed: number;      // 50 - 99
  shooting: number;   // 50 - 99
  passing: number;    // 50 - 99
  dribbling: number;  // 50 - 99
  stamina: number;    // 50 - 99
}

export interface PlayerAppearance {
  skinColor: string;
  hairColor: string;
  hairStyle: HairStyle;
  hasBeard: boolean;
}

export interface PlayerCareerProfile {
  name: string;
  position: CareerPosition;
  number: number;
  appearance: PlayerAppearance;
  attributes: PlayerAttributes;
  overall: number;
  xp: number;
  level: number;
  starterStatus: 'Reserva' | 'Titular' | 'Craque';
  careerGoals: number;
  careerAssists: number;
  careerMatches: number;
  avgRating: number;
}

export interface LeagueStandingRow {
  clubId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}

export interface CareerFixture {
  id: string;
  round: number;
  competition: 'league' | 'cup';
  cupStage?: 'QF' | 'SF' | 'F';
  homeClubId: string;
  awayClubId: string;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
  penHome?: number;
  penAway?: number;
}

export interface TransferOffer {
  id: string;
  clubId: string;
  roleLabel: string;
  salaryBonus: string;
  reason: string;
}

export interface SeasonNewsItem {
  id: string;
  title: string;
  tag: 'TRANSFERÊNCIA' | 'DESTAQUE' | 'LIGA' | 'COPA' | 'CLUBE';
}

export interface TrophyRecord {
  season: number;
  title: string;
  clubId: string;
  competition: 'league' | 'cup';
}

export interface MatchChallenge {
  id: string;
  label: string;
  type: 'goals' | 'assists' | 'dribbles' | 'tackles' | 'rating' | 'goal_or_assist';
  target: number;
  rewardXp: number;
}

export interface PlayerCareerState {
  version: 1;
  profile: PlayerCareerProfile;
  clubId: string;
  leagueId: LeagueId;
  season: number;
  currentFixtureIndex: number;
  fixtures: CareerFixture[];
  standings: LeagueStandingRow[];
  cupMatches: BracketMatch[];
  seasonGoals: number;
  seasonAssists: number;
  seasonTackles: number;
  seasonDribbles?: number;
  seasonRatings: number[];
  trophies: TrophyRecord[];
  news: SeasonNewsItem[];
  seasonComplete: boolean;
  transferOffers: TransferOffer[];
  currentChallenge?: MatchChallenge;
  lastMatchSummary?: {
    opponentId: string;
    homeScore: number;
    awayScore: number;
    goals: number;
    assists: number;
    tackles: number;
    dribbles?: number;
    rating: number;
    xpEarned: number;
    challengeLabel?: string;
    challengeCompleted?: boolean;
  };
}

export interface SquadMember {
  id: string;
  name: string;
  role: PlayerRole;
  number: number;
  overall: number;
  energy: number; // 0 - 100
  morale: number; // 0 - 100
  valueM: number; // Transfer value in M
  starter: boolean;
  appearance: PlayerAppearance;
}

export interface MarketPlayer {
  id: string;
  name: string;
  role: PlayerRole;
  overall: number;
  priceM: number;
  age: number;
  appearance: PlayerAppearance;
}

export interface ManagerCareerState {
  version: 1;
  managerName: string;
  clubId: string;
  leagueId: LeagueId;
  season: number;
  budgetM: number;
  tactic: ManagerTactic;
  squad: SquadMember[];
  market: MarketPlayer[];
  currentFixtureIndex: number;
  fixtures: CareerFixture[];
  standings: LeagueStandingRow[];
  cupMatches: BracketMatch[];
  trophies: TrophyRecord[];
  news: SeasonNewsItem[];
  objectiveText: string;
  objectiveTargetPos: number;
  objectiveCompleted: boolean;
  seasonComplete: boolean;
  lastMatchSummary?: {
    opponentId: string;
    homeScore: number;
    awayScore: number;
    budgetEarnedM: number;
    competition: 'league' | 'cup';
  };
}

export interface PlayerMatchPerformance {
  goals: number;
  assists: number;
  tackles: number;
  dribbles: number;
  passes: number;
  shots: number;
  rating: number;
}

export interface CareerMatchContext {
  kind: 'player' | 'manager';
  // Player Career fields
  lockedPosition?: CareerPosition;
  customPlayer?: {
    name: string;
    number: number;
    appearance: PlayerAppearance;
    attributes: PlayerAttributes;
  };
  // Manager Career fields
  tactic?: ManagerTactic;
  teamRatingBoost?: number; // Derived from squad overall/morale/energy
  teamStaminaFactor?: number;
  customHomeSquad?: Array<{
    role: PlayerRole;
    number: number;
    overall: number;
    energy: number;
    appearance: PlayerAppearance;
  }>;
}

