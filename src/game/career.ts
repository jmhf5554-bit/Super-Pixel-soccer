import { CLUBS, LEAGUES, getClubById } from './clubs';
import {
  BracketMatch,
  CareerFixture,
  CareerPosition,
  Club,
  HairStyle,
  LeagueId,
  LeagueStandingRow,
  ManagerCareerState,
  ManagerTactic,
  MarketPlayer,
  MatchChallenge,
  PlayerAppearance,
  PlayerAttributes,
  PlayerCareerProfile,
  PlayerCareerState,
  PlayerMatchPerformance,
  PlayerRole,
  SeasonNewsItem,
  SquadMember,
  TransferOffer,
} from './types';

const PLAYER_CAREER_KEY = 'super_pixel_career_player_v1';
const MANAGER_CAREER_KEY = 'super_pixel_career_manager_v1';

export const CAREER_SKIN_TONES = ['#f5cba7', '#e0ac69', '#c68642', '#8d5524', '#fbdcc4'];
export const CAREER_HAIR_COLORS = ['#18181b', '#3f2a1d', '#78350f', '#eab308', '#991b1b', '#e2e8f0'];
export const CAREER_HAIR_STYLES: Array<{ id: HairStyle; label: string }> = [
  { id: 'short', label: 'Curto' },
  { id: 'fade', label: 'Degradê' },
  { id: 'spiky', label: 'Espetado' },
  { id: 'afro', label: 'Black Power' },
  { id: 'buzz', label: 'Raspado' },
  { id: 'long', label: 'Longo' },
];

const FIRST_NAMES = [
  'Gabriel', 'Lucas', 'Matheus', 'Rafael', 'Bruno', 'Pedro', 'Thiago', 'Vinícius',
  'Enzo', 'Cauã', 'Rodrigo', 'Felipe', 'Diego', 'João', 'Daniel', 'Arthur',
];
const LAST_NAMES = [
  'Silva', 'Santos', 'Oliveira', 'Costa', 'Pereira', 'Almeida', 'Ferreira', 'Ribeiro',
  'Mendes', 'Rocha', 'Barbosa', 'Cardoso', 'Nunes', 'Gomes', 'Teixeira', 'Martins',
];

function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function randomAppearance(): PlayerAppearance {
  return {
    skinColor: randomChoice(CAREER_SKIN_TONES),
    hairColor: randomChoice(CAREER_HAIR_COLORS),
    hairStyle: randomChoice(CAREER_HAIR_STYLES).id,
    hasBeard: Math.random() < 0.3,
  };
}

function randomPlayerName(): string {
  return `${randomChoice(FIRST_NAMES)} ${randomChoice(LAST_NAMES)}`;
}

// --- Storage Helpers (Separate Independent Slots) ---

export function loadPlayerCareer(): PlayerCareerState | null {
  try {
    const raw = localStorage.getItem(PLAYER_CAREER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PlayerCareerState;
    if (!parsed || parsed.version !== 1 || !parsed.profile) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePlayerCareer(state: PlayerCareerState): void {
  try {
    localStorage.setItem(PLAYER_CAREER_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function clearPlayerCareer(): void {
  try {
    localStorage.removeItem(PLAYER_CAREER_KEY);
  } catch {
    // Ignore
  }
}

export function loadManagerCareer(): ManagerCareerState | null {
  try {
    const raw = localStorage.getItem(MANAGER_CAREER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ManagerCareerState;
    if (!parsed || parsed.version !== 1 || !parsed.squad) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveManagerCareer(state: ManagerCareerState): void {
  try {
    localStorage.setItem(MANAGER_CAREER_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function clearManagerCareer(): void {
  try {
    localStorage.removeItem(MANAGER_CAREER_KEY);
  } catch {
    // Ignore
  }
}

// --- Season Schedule & Standings Generators ---

export function createInitialStandings(leagueId: LeagueId): LeagueStandingRow[] {
  return CLUBS.filter((c) => c.league === leagueId).map((c) => ({
    clubId: c.id,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    points: 0,
  }));
}

export function sortStandings(rows: LeagueStandingRow[]): LeagueStandingRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    const gdA = a.gf - a.ga;
    const gdB = b.gf - b.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return getClubById(b.clubId).rating - getClubById(a.clubId).rating;
  });
}

function buildCupBracketForSeason(clubId: string, leagueId: LeagueId): BracketMatch[] {
  const club = getClubById(clubId);
  const sameLeague = shuffle(CLUBS.filter((c) => c.league === leagueId && c.id !== clubId));
  const others = shuffle(CLUBS.filter((c) => c.league !== leagueId));
  const opponents = [...sameLeague, ...others].slice(0, 7);
  const seeded = [club, ...opponents];
  return [
    { id: 'cup_qf1', round: 'QF', home: seeded[0], away: seeded[1] },
    { id: 'cup_qf2', round: 'QF', home: seeded[2], away: seeded[3] },
    { id: 'cup_qf3', round: 'QF', home: seeded[4], away: seeded[5] },
    { id: 'cup_qf4', round: 'QF', home: seeded[6], away: seeded[7] },
    { id: 'cup_sf1', round: 'SF', home: null, away: null },
    { id: 'cup_sf2', round: 'SF', home: null, away: null },
    { id: 'cup_f1', round: 'F', home: null, away: null },
  ];
}

function buildSeasonLeagueFixtures(clubId: string, leagueId: LeagueId): CareerFixture[] {
  const leagueClubs = CLUBS.filter((c) => c.league === leagueId);
  const others = shuffle(leagueClubs.filter((c) => c.id !== clubId));
  // Brasileirão (9 opponents -> 9 games), La Liga/Premier (5 opponents -> 10 games double round-robin)
  const opponentIds =
    leagueClubs.length <= 6
      ? [...others.map((c) => c.id), ...shuffle(others).map((c) => c.id)]
      : others.map((c) => c.id);

  return opponentIds.map((oppId, idx) => {
    const isHome = idx % 2 === 0;
    return {
      id: `lg_${idx + 1}`,
      round: idx + 1,
      competition: 'league' as const,
      homeClubId: isHome ? clubId : oppId,
      awayClubId: isHome ? oppId : clubId,
      played: false,
    };
  });
}

function buildFullSeasonSchedule(
  clubId: string,
  leagueId: LeagueId,
  cupMatches: BracketMatch[]
): CareerFixture[] {
  const leagueFixtures = buildSeasonLeagueFixtures(clubId, leagueId);
  const qf = cupMatches[0];
  const cupQF: CareerFixture = {
    id: 'cup_qf',
    round: 99,
    competition: 'cup',
    cupStage: 'QF',
    homeClubId: clubId,
    awayClubId: qf.away?.id ?? CLUBS.find((c) => c.id !== clubId)!.id,
    played: false,
  };

  // Interleave Cup QF after league round 3; SF & F are dynamically inserted when advanced
  const combined: CareerFixture[] = [];
  leagueFixtures.forEach((f, idx) => {
    combined.push(f);
    if (idx === 2) {
      combined.push(cupQF);
    }
  });
  return combined.map((f, i) => ({ ...f, round: i + 1 }));
}

export function simulateQuickMatchScore(home: Club, away: Club, knockout = false): {
  homeScore: number;
  awayScore: number;
  penHome?: number;
  penAway?: number;
} {
  const diff = (home.rating - away.rating) * 0.05;
  const homeScore = Math.max(0, Math.round(Math.random() * 2.9 + diff));
  const awayScore = Math.max(0, Math.round(Math.random() * 2.8 - diff));
  if (!knockout || homeScore !== awayScore) {
    return { homeScore, awayScore };
  }
  const homePenWin = Math.random() + diff * 0.4 >= 0.5;
  return {
    homeScore,
    awayScore,
    penHome: homePenWin ? 4 : 3,
    penAway: homePenWin ? 3 : 4,
  };
}

function applyStandingsResult(
  standings: LeagueStandingRow[],
  homeId: string,
  awayId: string,
  homeScore: number,
  awayScore: number
) {
  const h = standings.find((r) => r.clubId === homeId);
  const a = standings.find((r) => r.clubId === awayId);
  if (!h || !a) return;
  h.played++;
  a.played++;
  h.gf += homeScore;
  h.ga += awayScore;
  a.gf += awayScore;
  a.ga += homeScore;
  if (homeScore > awayScore) {
    h.won++;
    h.points += 3;
    a.lost++;
  } else if (awayScore > homeScore) {
    a.won++;
    a.points += 3;
    h.lost++;
  } else {
    h.drawn++;
    a.drawn++;
    h.points += 1;
    a.points += 1;
  }
}

function simulateBackgroundLeagueRound(
  standings: LeagueStandingRow[],
  leagueId: LeagueId,
  excludeClubIds: string[]
) {
  const pool = shuffle(
    CLUBS.filter((c) => c.league === leagueId && !excludeClubIds.includes(c.id))
  );
  for (let i = 0; i + 1 < pool.length; i += 2) {
    const h = pool[i];
    const a = pool[i + 1];
    const res = simulateQuickMatchScore(h, a, false);
    applyStandingsResult(standings, h.id, a.id, res.homeScore, res.awayScore);
  }
}

function advanceCupRound(
  cupMatches: BracketMatch[],
  stage: 'QF' | 'SF' | 'F',
  playerClubId: string,
  playerWon: boolean,
  homeScore: number,
  awayScore: number,
  penHome?: number,
  penAway?: number
): { nextOpponentId: string | null; cupWon: boolean } {
  const targetMatch = cupMatches.find((m) => m.round === stage && (m.home?.id === playerClubId || m.away?.id === playerClubId));
  if (targetMatch && targetMatch.home && targetMatch.away) {
    const pIsHome = targetMatch.home.id === playerClubId;
    targetMatch.homeScore = pIsHome ? homeScore : awayScore;
    targetMatch.awayScore = pIsHome ? awayScore : homeScore;
    targetMatch.penHome = pIsHome ? penHome : penAway;
    targetMatch.penAway = pIsHome ? penAway : penHome;
    targetMatch.winnerId = playerWon ? playerClubId : (pIsHome ? targetMatch.away.id : targetMatch.home.id);
  }

  for (const m of cupMatches) {
    if (m.round === stage && !m.winnerId && m.home && m.away) {
      const sim = simulateQuickMatchScore(m.home, m.away, true);
      m.homeScore = sim.homeScore;
      m.awayScore = sim.awayScore;
      m.penHome = sim.penHome;
      m.penAway = sim.penAway;
      const hw = sim.homeScore > sim.awayScore || (sim.penHome ?? 0) > (sim.penAway ?? 0);
      m.winnerId = hw ? m.home.id : m.away.id;
    }
  }

  const qf1 = cupMatches[0];
  const qf2 = cupMatches[1];
  const qf3 = cupMatches[2];
  const qf4 = cupMatches[3];
  const sf1 = cupMatches[4];
  const sf2 = cupMatches[5];
  const f1 = cupMatches[6];

  if (qf1.winnerId && qf2.winnerId && !sf1.home) {
    sf1.home = getClubById(qf1.winnerId);
    sf1.away = getClubById(qf2.winnerId);
  }
  if (qf3.winnerId && qf4.winnerId && !sf2.home) {
    sf2.home = getClubById(qf3.winnerId);
    sf2.away = getClubById(qf4.winnerId);
  }
  if (sf1.winnerId && sf2.winnerId && !f1.home) {
    f1.home = getClubById(sf1.winnerId);
    f1.away = getClubById(sf2.winnerId);
  }

  if (stage === 'QF' && playerWon && sf1.home && sf1.away) {
    const opp = sf1.home.id === playerClubId ? sf1.away.id : sf1.home.id;
    return { nextOpponentId: opp, cupWon: false };
  }
  if (stage === 'SF' && playerWon && f1.home && f1.away) {
    const opp = f1.home.id === playerClubId ? f1.away.id : f1.home.id;
    return { nextOpponentId: opp, cupWon: false };
  }
  return { nextOpponentId: null, cupWon: stage === 'F' && playerWon };
}

// ============================================================================
// 1. PLAYER CAREER (Rumo ao Estrelato)
// ============================================================================

export function computePlayerOverall(attrs: PlayerAttributes, pos: CareerPosition): number {
  if (pos === 'FWD') {
    return Math.round(attrs.shooting * 0.3 + attrs.speed * 0.25 + attrs.dribbling * 0.25 + attrs.passing * 0.1 + attrs.stamina * 0.1);
  }
  if (pos === 'MID') {
    return Math.round(attrs.passing * 0.3 + attrs.dribbling * 0.25 + attrs.stamina * 0.2 + attrs.speed * 0.15 + attrs.shooting * 0.1);
  }
  return Math.round(attrs.stamina * 0.28 + attrs.speed * 0.26 + attrs.passing * 0.24 + attrs.dribbling * 0.12 + attrs.shooting * 0.1);
}

export function getInitialAttributesForPosition(pos: CareerPosition): PlayerAttributes {
  if (pos === 'FWD') {
    return { speed: 74, shooting: 75, passing: 68, dribbling: 73, stamina: 70 };
  }
  if (pos === 'MID') {
    return { speed: 72, shooting: 69, passing: 76, dribbling: 74, stamina: 73 };
  }
  return { speed: 73, shooting: 64, passing: 73, dribbling: 69, stamina: 76 };
}

export function createNewPlayerCareer(params: {
  name: string;
  position: CareerPosition;
  number: number;
  appearance: PlayerAppearance;
  clubId: string;
}): PlayerCareerState {
  const club = getClubById(params.clubId);
  const attrs = getInitialAttributesForPosition(params.position);
  const overall = computePlayerOverall(attrs, params.position);

  const profile: PlayerCareerProfile = {
    name: params.name.trim() || 'Lucas Silva',
    position: params.position,
    number: clamp(params.number, 1, 99),
    appearance: params.appearance,
    attributes: attrs,
    overall,
    xp: 60,
    level: 1,
    starterStatus: 'Reserva',
    careerGoals: 0,
    careerAssists: 0,
    careerMatches: 0,
    avgRating: 6.5,
  };

  const cupMatches = buildCupBracketForSeason(club.id, club.league);
  const fixtures = buildFullSeasonSchedule(club.id, club.league, cupMatches);

  const state: PlayerCareerState = {
    version: 1,
    profile,
    clubId: club.id,
    leagueId: club.league,
    season: 1,
    currentFixtureIndex: 0,
    fixtures,
    standings: createInitialStandings(club.league),
    cupMatches,
    seasonGoals: 0,
    seasonAssists: 0,
    seasonTackles: 0,
    seasonDribbles: 0,
    seasonRatings: [],
    trophies: [],
    news: [
      {
        id: 'init_1',
        tag: 'CLUBE',
        title: `${profile.name} assina com o ${club.name} e inicia sua trajetória no ${LEAGUES[club.league].name}.`,
      },
      {
        id: 'init_2',
        tag: 'DESTAQUE',
        title: `Comissão técnica observa o jovem ${params.position === 'FWD' ? 'atacante' : params.position === 'MID' ? 'meia' : 'defensor'} para ganhar espaço como titular.`,
      },
    ],
    seasonComplete: false,
    transferOffers: [],
    currentChallenge: generateMatchChallenge(params.position, 0),
  };

  savePlayerCareer(state);
  return state;
}

export function generateMatchChallenge(pos: CareerPosition, seed: number): MatchChallenge {
  const pool: Record<CareerPosition, MatchChallenge[]> = {
    FWD: [
      { id: 'ch_f1', label: 'Marcar pelo menos 1 gol', type: 'goals', target: 1, rewardXp: 50 },
      { id: 'ch_f2', label: 'Aplicar 1 drible certo (Finta E)', type: 'dribbles', target: 1, rewardXp: 45 },
      { id: 'ch_f3', label: 'Terminar com nota 7.4+', type: 'rating', target: 7.4, rewardXp: 50 },
      { id: 'ch_f4', label: 'Participar de gol (Gol ou Assistência)', type: 'goal_or_assist', target: 1, rewardXp: 45 },
    ],
    MID: [
      { id: 'ch_m1', label: 'Dar 1 assistência para gol', type: 'assists', target: 1, rewardXp: 50 },
      { id: 'ch_m2', label: 'Aplicar 1 drible certo (Finta E)', type: 'dribbles', target: 1, rewardXp: 45 },
      { id: 'ch_m3', label: 'Participar de gol (Gol ou Assistência)', type: 'goal_or_assist', target: 1, rewardXp: 45 },
      { id: 'ch_m4', label: 'Terminar com nota 7.4+', type: 'rating', target: 7.4, rewardXp: 50 },
    ],
    DEF: [
      { id: 'ch_d1', label: 'Fazer 1 desarme limpo', type: 'tackles', target: 1, rewardXp: 50 },
      { id: 'ch_d2', label: 'Terminar com nota 7.2+', type: 'rating', target: 7.2, rewardXp: 50 },
      { id: 'ch_d3', label: 'Sair jogando com 1 drible certo', type: 'dribbles', target: 1, rewardXp: 45 },
      { id: 'ch_d4', label: 'Contribuir com 1 gol ou assistência', type: 'goal_or_assist', target: 1, rewardXp: 55 },
    ],
  };
  const list = pool[pos];
  return list[seed % list.length];
}

export function getUpgradeCost(currentVal: number): number {
  if (currentVal >= 95) return 999;
  if (currentVal >= 88) return 95;
  if (currentVal >= 80) return 70;
  return 45;
}

export function upgradePlayerAttribute(
  state: PlayerCareerState,
  attr: keyof PlayerAttributes
): PlayerCareerState {
  const current = state.profile.attributes[attr];
  const cost = getUpgradeCost(current);
  if (current >= 95 || state.profile.xp < cost) return state;

  const nextAttrs: PlayerAttributes = {
    ...state.profile.attributes,
    [attr]: current + 1,
  };
  const nextOverall = computePlayerOverall(nextAttrs, state.profile.position);
  const nextLevel = Math.max(1, 1 + Math.floor((nextOverall - 70) / 3));
  const starterStatus: PlayerCareerProfile['starterStatus'] =
    nextOverall >= 82 || state.profile.avgRating >= 7.6
      ? 'Craque'
      : nextOverall >= 75 || state.profile.careerMatches >= 4
      ? 'Titular'
      : 'Reserva';

  const next: PlayerCareerState = {
    ...state,
    profile: {
      ...state.profile,
      attributes: nextAttrs,
      overall: nextOverall,
      xp: state.profile.xp - cost,
      level: nextLevel,
      starterStatus,
    },
  };
  savePlayerCareer(next);
  return next;
}

function generateTransferOffers(state: PlayerCareerState): TransferOffer[] {
  const ovr = state.profile.overall;
  const candidates = shuffle(
    CLUBS.filter(
      (c) =>
        c.id !== state.clubId &&
        c.rating >= Math.max(75, ovr - 4) &&
        c.rating <= Math.min(92, ovr + 12)
    )
  );
  const fallback = shuffle(CLUBS.filter((c) => c.id !== state.clubId));
  const picked = (candidates.length >= 3 ? candidates : [...candidates, ...fallback]).slice(0, 3);

  return picked.map((club, i) => ({
    id: `offer_${state.season}_${club.id}_${i}`,
    clubId: club.id,
    roleLabel: club.rating <= ovr + 3 ? 'Titular Absoluto' : 'Promessa em Ascensão',
    salaryBonus: `+${15 + Math.round(Math.max(0, club.rating - 76) * 2)}% XP por jogo`,
    reason:
      state.seasonGoals >= 5
        ? `Interessado após temporada artilheira (${state.seasonGoals} gols).`
        : state.profile.avgRating >= 7.3
        ? `Destaque com nota média ${state.profile.avgRating.toFixed(1)}.`
        : `Busca reforço de ${state.profile.position === 'FWD' ? 'ataque' : state.profile.position === 'MID' ? 'meio-campo' : 'defesa'} para o elenco.`,
  }));
}

export function resolvePlayerCareerMatch(
  state: PlayerCareerState,
  result: {
    homeScore: number;
    awayScore: number;
    penHome?: number;
    penAway?: number;
    playerPerf?: PlayerMatchPerformance;
  }
): PlayerCareerState {
  const fixture = state.fixtures[state.currentFixtureIndex];
  if (!fixture || fixture.played) return state;

  const club = getClubById(state.clubId);
  const playerIsHome = fixture.homeClubId === state.clubId;
  const oppId = playerIsHome ? fixture.awayClubId : fixture.homeClubId;
  const oppClub = getClubById(oppId);

  const realHomeScore = playerIsHome ? result.homeScore : result.awayScore;
  const realAwayScore = playerIsHome ? result.awayScore : result.homeScore;
  const realPenHome = playerIsHome ? result.penHome : result.penAway;
  const realPenAway = playerIsHome ? result.penAway : result.penHome;

  const teamWon =
    result.homeScore > result.awayScore ||
    (result.homeScore === result.awayScore && (result.penHome ?? 0) > (result.penAway ?? 0));
  const teamDrew = result.homeScore === result.awayScore && fixture.competition === 'league';

  const perf: PlayerMatchPerformance = result.playerPerf ?? {
    goals: Math.min(result.homeScore, Math.random() < 0.65 ? 1 : 0),
    assists: Math.random() < 0.45 ? 1 : 0,
    tackles: 1 + Math.floor(Math.random() * 2),
    dribbles: Math.random() < 0.55 ? 1 : 0,
    passes: 5,
    shots: 2,
    rating: teamWon ? 7.4 : teamDrew ? 6.8 : 6.2,
  };

  const ch = state.currentChallenge ?? generateMatchChallenge(state.profile.position, state.currentFixtureIndex);
  const challengeCompleted =
    ch.type === 'goals'
      ? perf.goals >= ch.target
      : ch.type === 'assists'
      ? perf.assists >= ch.target
      : ch.type === 'dribbles'
      ? perf.dribbles >= ch.target
      : ch.type === 'tackles'
      ? perf.tackles >= ch.target
      : ch.type === 'rating'
      ? perf.rating >= ch.target
      : perf.goals + perf.assists >= ch.target;

  const xpEarned = Math.round(
    25 +
      perf.goals * 40 +
      perf.assists * 28 +
      perf.tackles * 14 +
      perf.dribbles * 22 +
      perf.rating * 6 +
      (teamWon ? 25 : teamDrew ? 10 : 0) +
      (challengeCompleted ? ch.rewardXp : 0)
  );

  const updatedFixtures = state.fixtures.map((f, i) =>
    i === state.currentFixtureIndex
      ? {
          ...f,
          played: true,
          homeScore: realHomeScore,
          awayScore: realAwayScore,
          penHome: realPenHome,
          penAway: realPenAway,
        }
      : { ...f }
  );

  const updatedStandings = state.standings.map((r) => ({ ...r }));
  const updatedCup = state.cupMatches.map((m) => ({ ...m }));
  const nextTrophies = [...state.trophies];
  const nextNews: SeasonNewsItem[] = [];

  if (fixture.competition === 'league') {
    applyStandingsResult(updatedStandings, fixture.homeClubId, fixture.awayClubId, realHomeScore, realAwayScore);
    simulateBackgroundLeagueRound(updatedStandings, state.leagueId, [fixture.homeClubId, fixture.awayClubId]);
  } else if (fixture.cupStage) {
    const cupRes = advanceCupRound(
      updatedCup,
      fixture.cupStage,
      state.clubId,
      teamWon,
      realHomeScore,
      realAwayScore,
      realPenHome,
      realPenAway
    );
    if (cupRes.nextOpponentId) {
      const nextStage: 'SF' | 'F' = fixture.cupStage === 'QF' ? 'SF' : 'F';
      const insertAt = Math.min(updatedFixtures.length, state.currentFixtureIndex + 3);
      updatedFixtures.splice(insertAt, 0, {
        id: `cup_${nextStage.toLowerCase()}`,
        round: 0,
        competition: 'cup',
        cupStage: nextStage,
        homeClubId: state.clubId,
        awayClubId: cupRes.nextOpponentId,
        played: false,
      });
      updatedFixtures.forEach((f, idx) => {
        f.round = idx + 1;
      });
      nextNews.push({
        id: `cup_adv_${Date.now()}`,
        tag: 'COPA',
        title: `${club.name} avança para a ${nextStage === 'SF' ? 'Semifinal' : 'Grande Final'} da Copa!`,
      });
    } else if (cupRes.cupWon) {
      nextTrophies.push({
        season: state.season,
        title: `Copa ${LEAGUES[state.leagueId].name}`,
        clubId: state.clubId,
        competition: 'cup',
      });
      nextNews.push({
        id: `cup_win_${Date.now()}`,
        tag: 'COPA',
        title: `CAMPEÃO! ${state.profile.name} levanta a taça da Copa pelo ${club.name}!`,
      });
    }
  }

  if (perf.goals >= 2) {
    nextNews.push({
      id: `perf_${Date.now()}`,
      tag: 'DESTAQUE',
      title: `Show de ${state.profile.name}! ${perf.goals} gols contra o ${oppClub.name} (Nota ${perf.rating.toFixed(1)}).`,
    });
  } else {
    nextNews.push({
      id: `res_${Date.now()}`,
      tag: fixture.competition === 'cup' ? 'COPA' : 'LIGA',
      title: `${club.shortName} ${result.homeScore} x ${result.awayScore} ${oppClub.shortName} — ${state.profile.name} teve nota ${perf.rating.toFixed(1)}.`,
    });
  }

  const nextIdx = state.currentFixtureIndex + 1;
  const seasonDone = nextIdx >= updatedFixtures.length;
  let offers: TransferOffer[] = state.transferOffers;

  const sorted = sortStandings(updatedStandings);
  if (seasonDone) {
    const champion = sorted[0];
    if (champion && champion.clubId === state.clubId) {
      nextTrophies.push({
        season: state.season,
        title: LEAGUES[state.leagueId].name,
        clubId: state.clubId,
        competition: 'league',
      });
      nextNews.unshift({
        id: `lg_win_${Date.now()}`,
        tag: 'LIGA',
        title: `${club.name} conquista o título do ${LEAGUES[state.leagueId].name} na Temporada ${state.season}!`,
      });
    }
    offers = generateTransferOffers(state);
    nextNews.unshift({
      id: `tr_open_${Date.now()}`,
      tag: 'TRANSFERÊNCIA',
      title: `Janela aberta! ${offers.length} clubes enviaram propostas por ${state.profile.name}.`,
    });
  }

  const nextSeasonRatings = [...state.seasonRatings, perf.rating];
  const totalMatches = state.profile.careerMatches + 1;
  const newAvgRating =
    (state.profile.avgRating * state.profile.careerMatches + perf.rating) / totalMatches;

  const starterStatus: PlayerCareerProfile['starterStatus'] =
    state.profile.overall >= 82 || newAvgRating >= 7.5
      ? 'Craque'
      : state.profile.overall >= 75 || totalMatches >= 4
      ? 'Titular'
      : 'Reserva';

  const nextState: PlayerCareerState = {
    ...state,
    profile: {
      ...state.profile,
      xp: state.profile.xp + xpEarned,
      starterStatus,
      careerGoals: state.profile.careerGoals + perf.goals,
      careerAssists: state.profile.careerAssists + perf.assists,
      careerMatches: totalMatches,
      avgRating: Number(newAvgRating.toFixed(2)),
    },
    currentFixtureIndex: nextIdx,
    fixtures: updatedFixtures,
    standings: sorted,
    cupMatches: updatedCup,
    seasonGoals: state.seasonGoals + perf.goals,
    seasonAssists: state.seasonAssists + perf.assists,
    seasonTackles: state.seasonTackles + perf.tackles,
    seasonDribbles: (state.seasonDribbles ?? 0) + perf.dribbles,
    seasonRatings: nextSeasonRatings,
    trophies: nextTrophies,
    news: [...nextNews, ...state.news].slice(0, 8),
    seasonComplete: seasonDone,
    transferOffers: offers,
    currentChallenge: seasonDone ? undefined : generateMatchChallenge(state.profile.position, nextIdx + state.season * 3),
    lastMatchSummary: {
      opponentId: oppId,
      homeScore: result.homeScore,
      awayScore: result.awayScore,
      goals: perf.goals,
      assists: perf.assists,
      tackles: perf.tackles,
      dribbles: perf.dribbles,
      rating: perf.rating,
      xpEarned,
      challengeLabel: ch.label,
      challengeCompleted,
    },
  };

  savePlayerCareer(nextState);
  return nextState;
}

export function startNextPlayerSeason(
  state: PlayerCareerState,
  targetClubId: string
): PlayerCareerState {
  const club = getClubById(targetClubId);
  const transferred = targetClubId !== state.clubId;
  const cupMatches = buildCupBracketForSeason(club.id, club.league);
  const fixtures = buildFullSeasonSchedule(club.id, club.league, cupMatches);

  const next: PlayerCareerState = {
    ...state,
    clubId: club.id,
    leagueId: club.league,
    season: state.season + 1,
    currentFixtureIndex: 0,
    fixtures,
    standings: createInitialStandings(club.league),
    cupMatches,
    seasonGoals: 0,
    seasonAssists: 0,
    seasonTackles: 0,
    seasonDribbles: 0,
    seasonRatings: [],
    seasonComplete: false,
    transferOffers: [],
    currentChallenge: generateMatchChallenge(state.profile.position, state.season + 1),
    lastMatchSummary: undefined,
    news: [
      {
        id: `s_start_${Date.now()}`,
        tag: (transferred ? 'TRANSFERÊNCIA' : 'CLUBE') as SeasonNewsItem['tag'],
        title: transferred
          ? `OFICIAL! ${state.profile.name} fecha com o ${club.name} para a Temporada ${state.season + 1}.`
          : `${state.profile.name} renova contrato com o ${club.name} para a Temporada ${state.season + 1}!`,
      },
      ...state.news,
    ].slice(0, 8),
  };

  savePlayerCareer(next);
  return next;
}

// ============================================================================
// 2. MANAGER CAREER (Treinador)
// ============================================================================

function generateInitialSquad(club: Club): SquadMember[] {
  const base = club.rating;
  const slots: Array<{ role: PlayerRole; num: number; bonus: number; starter: boolean }> = [
    { role: 'GK', num: 1, bonus: 0, starter: true },
    { role: 'DEF', num: 4, bonus: -1, starter: true },
    { role: 'LM', num: 7, bonus: 1, starter: true },
    { role: 'RM', num: 11, bonus: 0, starter: true },
    { role: 'FWD', num: 9, bonus: 2, starter: true },
    // 3 bench players for quick rotation / selling
    { role: 'DEF', num: 3, bonus: -4, starter: false },
    { role: 'LM', num: 8, bonus: -3, starter: false },
    { role: 'FWD', num: 19, bonus: -3, starter: false },
  ];

  return slots.map((s, idx) => {
    const ovr = clamp(base + s.bonus + (idx % 2 === 0 ? 1 : -1), 70, 93);
    const val = Math.round((ovr - 62) * 0.9 + (s.role === 'FWD' ? 3 : 0));
    return {
      id: `sq_${club.id}_${idx}_${s.num}`,
      name: randomPlayerName(),
      role: s.role,
      number: s.num,
      overall: ovr,
      energy: 96,
      morale: 82,
      valueM: Math.max(4, val),
      starter: s.starter,
      appearance: randomAppearance(),
    };
  });
}

function generateTransferMarket(clubRating: number): MarketPlayer[] {
  const roles: PlayerRole[] = ['FWD', 'LM', 'RM', 'DEF', 'GK'];
  return Array.from({ length: 6 }).map((_, i) => {
    const role = roles[i % roles.length];
    const ovr = clamp(clubRating - 4 + Math.floor(Math.random() * 11), 74, 92);
    const priceM = Math.max(5, Math.round((ovr - 65) * 1.15));
    return {
      id: `mkt_${Date.now()}_${i}`,
      name: randomPlayerName(),
      role,
      overall: ovr,
      priceM,
      age: 19 + Math.floor(Math.random() * 10),
      appearance: randomAppearance(),
    };
  });
}

function getSeasonObjective(club: Club): { text: string; targetPos: number } {
  const leagueClubs = CLUBS.filter((c) => c.league === club.league);
  const avg = leagueClubs.reduce((s, c) => s + c.rating, 0) / leagueClubs.length;
  if (club.rating >= avg + 2) {
    return { text: `Terminar no Top 2 do ${LEAGUES[club.league].name}`, targetPos: 2 };
  }
  if (club.rating >= avg - 1) {
    return { text: `Terminar no Top 4 do ${LEAGUES[club.league].name}`, targetPos: 4 };
  }
  return { text: `Ficar na metade superior da tabela`, targetPos: Math.ceil(leagueClubs.length / 2) };
}

export function createNewManagerCareer(params: {
  managerName: string;
  clubId: string;
}): ManagerCareerState {
  const club = getClubById(params.clubId);
  const cupMatches = buildCupBracketForSeason(club.id, club.league);
  const fixtures = buildFullSeasonSchedule(club.id, club.league, cupMatches);
  const obj = getSeasonObjective(club);
  const startBudget = Math.round(18 + (club.rating - 75) * 2.2);

  const state: ManagerCareerState = {
    version: 1,
    managerName: params.managerName.trim() || 'Carlos Alberto',
    clubId: club.id,
    leagueId: club.league,
    season: 1,
    budgetM: startBudget,
    tactic: 'balanced',
    squad: generateInitialSquad(club),
    market: generateTransferMarket(club.rating),
    currentFixtureIndex: 0,
    fixtures,
    standings: createInitialStandings(club.league),
    cupMatches,
    trophies: [],
    news: [
      {
        id: 'mgr_init_1',
        tag: 'CLUBE',
        title: `${params.managerName.trim() || 'Carlos Alberto'} assume o comando técnico do ${club.name}!`,
      },
      {
        id: 'mgr_init_2',
        tag: 'LIGA',
        title: `Meta da diretoria: ${obj.text}. Orçamento inicial: €${startBudget}M.`,
      },
    ],
    objectiveText: obj.text,
    objectiveTargetPos: obj.targetPos,
    objectiveCompleted: false,
    seasonComplete: false,
  };

  saveManagerCareer(state);
  return state;
}

export function setManagerTactic(
  state: ManagerCareerState,
  tactic: ManagerTactic
): ManagerCareerState {
  const next = { ...state, tactic };
  saveManagerCareer(next);
  return next;
}

export function swapManagerStarter(
  state: ManagerCareerState,
  memberId: string
): ManagerCareerState {
  const target = state.squad.find((s) => s.id === memberId);
  if (!target || target.starter) return state;

  // Replace the starter matching the same role, or any non-GK outfield starter if needed
  let outgoing = state.squad.find((s) => s.starter && s.role === target.role);
  if (!outgoing && target.role !== 'GK') {
    outgoing = state.squad.find((s) => s.starter && s.role !== 'GK');
  }
  if (!outgoing) return state;

  const nextSquad = state.squad.map((s) => {
    if (s.id === target.id) return { ...s, starter: true, role: outgoing!.role };
    if (s.id === outgoing!.id) return { ...s, starter: false };
    return s;
  });

  const next = { ...state, squad: nextSquad };
  saveManagerCareer(next);
  return next;
}

export function buyMarketPlayer(
  state: ManagerCareerState,
  marketPlayerId: string
): ManagerCareerState {
  const target = state.market.find((m) => m.id === marketPlayerId);
  if (!target || state.budgetM < target.priceM) return state;

  const usedNumbers = new Set(state.squad.map((s) => s.number));
  let num = target.role === 'GK' ? 12 : 10;
  while (usedNumbers.has(num)) num++;

  const newMember: SquadMember = {
    id: `sq_buy_${Date.now()}`,
    name: target.name,
    role: target.role,
    number: num,
    overall: target.overall,
    energy: 100,
    morale: 88,
    valueM: Math.max(4, Math.round(target.priceM * 0.85)),
    starter: false,
    appearance: target.appearance,
  };

  // Auto-promote into starting 5 if better than current starter in same role
  const currentRoleStarter = state.squad.find((s) => s.starter && s.role === target.role);
  let nextSquad = [...state.squad, newMember];
  if (currentRoleStarter && newMember.overall > currentRoleStarter.overall) {
    nextSquad = nextSquad.map((s) =>
      s.id === currentRoleStarter.id
        ? { ...s, starter: false }
        : s.id === newMember.id
        ? { ...s, starter: true }
        : s
    );
  }

  const next: ManagerCareerState = {
    ...state,
    budgetM: state.budgetM - target.priceM,
    squad: nextSquad,
    market: state.market.filter((m) => m.id !== marketPlayerId),
    news: [
      {
        id: `buy_${Date.now()}`,
        tag: 'TRANSFERÊNCIA' as const,
        title: `Reforço! ${target.name} (OVR ${target.overall}) chega por €${target.priceM}M.`,
      },
      ...state.news,
    ].slice(0, 8),
  };

  saveManagerCareer(next);
  return next;
}

export function sellSquadMember(
  state: ManagerCareerState,
  memberId: string
): ManagerCareerState {
  const member = state.squad.find((s) => s.id === memberId);
  if (!member || state.squad.length <= 5) return state; // Keep minimum 5 players

  let nextSquad = state.squad.filter((s) => s.id !== memberId);
  // If we sold a starter, promote the best remaining bench player into that slot
  if (member.starter) {
    const replacement =
      nextSquad.find((s) => !s.starter && s.role === member.role) ??
      nextSquad.find((s) => !s.starter);
    if (replacement) {
      nextSquad = nextSquad.map((s) =>
        s.id === replacement.id ? { ...s, starter: true, role: member.role } : s
      );
    }
  }

  const next: ManagerCareerState = {
    ...state,
    budgetM: state.budgetM + member.valueM,
    squad: nextSquad,
    news: [
      {
        id: `sell_${Date.now()}`,
        tag: 'TRANSFERÊNCIA' as const,
        title: `Venda fechada: ${member.name} deixa o elenco por €${member.valueM}M.`,
      },
      ...state.news,
    ].slice(0, 8),
  };

  saveManagerCareer(next);
  return next;
}

export function restSquadBetweenMatches(state: ManagerCareerState): ManagerCareerState {
  const cost = 2;
  if (state.budgetM < cost) return state;
  const next: ManagerCareerState = {
    ...state,
    budgetM: state.budgetM - cost,
    squad: state.squad.map((s) => ({
      ...s,
      energy: clamp(s.energy + 22, 40, 100),
      morale: clamp(s.morale + 6, 40, 100),
    })),
    news: [
      {
        id: `rest_${Date.now()}`,
        tag: 'CLUBE' as const,
        title: `Sessão de recuperação física elevou a energia e moral do elenco.`,
      },
      ...state.news,
    ].slice(0, 8),
  };
  saveManagerCareer(next);
  return next;
}

export function resolveManagerCareerMatch(
  state: ManagerCareerState,
  result: {
    homeScore: number;
    awayScore: number;
    penHome?: number;
    penAway?: number;
  }
): ManagerCareerState {
  const fixture = state.fixtures[state.currentFixtureIndex];
  if (!fixture || fixture.played) return state;

  const club = getClubById(state.clubId);
  const playerIsHome = fixture.homeClubId === state.clubId;
  const oppId = playerIsHome ? fixture.awayClubId : fixture.homeClubId;
  const oppClub = getClubById(oppId);

  const realHomeScore = playerIsHome ? result.homeScore : result.awayScore;
  const realAwayScore = playerIsHome ? result.awayScore : result.homeScore;
  const realPenHome = playerIsHome ? result.penHome : result.penAway;
  const realPenAway = playerIsHome ? result.penAway : result.penHome;

  const teamWon =
    result.homeScore > result.awayScore ||
    (result.homeScore === result.awayScore && (result.penHome ?? 0) > (result.penAway ?? 0));
  const teamDrew = result.homeScore === result.awayScore && fixture.competition === 'league';

  let budgetEarned = teamWon ? 5 : teamDrew ? 2 : 1;

  const updatedFixtures = state.fixtures.map((f, i) =>
    i === state.currentFixtureIndex
      ? {
          ...f,
          played: true,
          homeScore: realHomeScore,
          awayScore: realAwayScore,
          penHome: realPenHome,
          penAway: realPenAway,
        }
      : { ...f }
  );

  const updatedStandings = state.standings.map((r) => ({ ...r }));
  const updatedCup = state.cupMatches.map((m) => ({ ...m }));
  const nextTrophies = [...state.trophies];
  const nextNews: SeasonNewsItem[] = [];

  if (fixture.competition === 'league') {
    applyStandingsResult(updatedStandings, fixture.homeClubId, fixture.awayClubId, realHomeScore, realAwayScore);
    simulateBackgroundLeagueRound(updatedStandings, state.leagueId, [fixture.homeClubId, fixture.awayClubId]);
  } else if (fixture.cupStage) {
    const cupRes = advanceCupRound(
      updatedCup,
      fixture.cupStage,
      state.clubId,
      teamWon,
      realHomeScore,
      realAwayScore,
      realPenHome,
      realPenAway
    );
    if (cupRes.nextOpponentId) {
      const nextStage: 'SF' | 'F' = fixture.cupStage === 'QF' ? 'SF' : 'F';
      const insertAt = Math.min(updatedFixtures.length, state.currentFixtureIndex + 3);
      updatedFixtures.splice(insertAt, 0, {
        id: `cup_${nextStage.toLowerCase()}`,
        round: 0,
        competition: 'cup',
        cupStage: nextStage,
        homeClubId: state.clubId,
        awayClubId: cupRes.nextOpponentId,
        played: false,
      });
      updatedFixtures.forEach((f, idx) => {
        f.round = idx + 1;
      });
      budgetEarned += 4;
      nextNews.push({
        id: `m_cup_adv_${Date.now()}`,
        tag: 'COPA',
        title: `Classificado! ${club.name} chega à ${nextStage === 'SF' ? 'Semifinal' : 'Final'} (+€4M).`,
      });
    } else if (cupRes.cupWon) {
      budgetEarned += 14;
      nextTrophies.push({
        season: state.season,
        title: `Copa ${LEAGUES[state.leagueId].name}`,
        clubId: state.clubId,
        competition: 'cup',
      });
      nextNews.push({
        id: `m_cup_win_${Date.now()}`,
        tag: 'COPA',
        title: `CAMPEÃO DA COPA! ${club.name} fatura premiação de €14M!`,
      });
    }
  }

  nextNews.push({
    id: `m_res_${Date.now()}`,
    tag: fixture.competition === 'cup' ? 'COPA' : 'LIGA',
    title: `${club.shortName} ${result.homeScore} x ${result.awayScore} ${oppClub.shortName} (+€${budgetEarned}M de bilheteria).`,
  });

  // Update squad energy (starters tire, bench recovers) & morale
  const moraleDelta = teamWon ? 6 : teamDrew ? 1 : -5;
  const nextSquad = state.squad.map((s) => ({
    ...s,
    energy: s.starter ? clamp(s.energy - 14 + 6, 45, 100) : clamp(s.energy + 18, 55, 100),
    morale: clamp(s.morale + moraleDelta, 35, 100),
  }));

  const sorted = sortStandings(updatedStandings);
  const nextIdx = state.currentFixtureIndex + 1;
  const seasonDone = nextIdx >= updatedFixtures.length;
  let objCompleted = state.objectiveCompleted;

  if (seasonDone) {
    const pos = sorted.findIndex((r) => r.clubId === state.clubId) + 1;
    if (pos > 0 && pos <= state.objectiveTargetPos) {
      objCompleted = true;
      budgetEarned += 12;
      nextNews.unshift({
        id: `m_obj_${Date.now()}`,
        tag: 'CLUBE',
        title: `Meta cumprida (${pos}º lugar)! Diretoria libera bônus de €12M.`,
      });
    }
    if (pos === 1) {
      budgetEarned += 16;
      nextTrophies.push({
        season: state.season,
        title: LEAGUES[state.leagueId].name,
        clubId: state.clubId,
        competition: 'league',
      });
      nextNews.unshift({
        id: `m_lg_${Date.now()}`,
        tag: 'LIGA',
        title: `TÍTULO NACIONAL! ${club.name} vence o ${LEAGUES[state.leagueId].name}!`,
      });
    }
  }

  // Refresh 1-2 market options if market gets empty
  let nextMarket = state.market;
  if (nextMarket.length < 4) {
    nextMarket = generateTransferMarket(club.rating);
  }

  const nextState: ManagerCareerState = {
    ...state,
    budgetM: state.budgetM + budgetEarned,
    squad: nextSquad,
    market: nextMarket,
    currentFixtureIndex: nextIdx,
    fixtures: updatedFixtures,
    standings: sorted,
    cupMatches: updatedCup,
    trophies: nextTrophies,
    news: [...nextNews, ...state.news].slice(0, 8),
    objectiveCompleted: objCompleted,
    seasonComplete: seasonDone,
    lastMatchSummary: {
      opponentId: oppId,
      homeScore: result.homeScore,
      awayScore: result.awayScore,
      budgetEarnedM: budgetEarned,
      competition: fixture.competition,
    },
  };

  saveManagerCareer(nextState);
  return nextState;
}

export function startNextManagerSeason(state: ManagerCareerState): ManagerCareerState {
  const club = getClubById(state.clubId);
  const cupMatches = buildCupBracketForSeason(club.id, club.league);
  const fixtures = buildFullSeasonSchedule(club.id, club.league, cupMatches);
  const obj = getSeasonObjective(club);

  const next: ManagerCareerState = {
    ...state,
    season: state.season + 1,
    squad: state.squad.map((s) => ({ ...s, energy: 100, morale: clamp(s.morale + 10, 65, 100) })),
    market: generateTransferMarket(club.rating),
    currentFixtureIndex: 0,
    fixtures,
    standings: createInitialStandings(club.league),
    cupMatches,
    objectiveText: obj.text,
    objectiveTargetPos: obj.targetPos,
    objectiveCompleted: false,
    seasonComplete: false,
    lastMatchSummary: undefined,
    news: [
      {
        id: `mgr_s_${Date.now()}`,
        tag: 'CLUBE' as const,
        title: `Temporada ${state.season + 1} iniciada! Nova meta: ${obj.text}.`,
      },
      ...state.news,
    ].slice(0, 8),
  };

  saveManagerCareer(next);
  return next;
}
