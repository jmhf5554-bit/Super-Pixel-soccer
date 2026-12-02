import { useMemo, useState } from 'react';
import { Briefcase, Play, Shield, Swords, Trophy, Volume2, VolumeX } from 'lucide-react';
import { BracketView } from './components/BracketView';
import { CareerHubView } from './components/CareerHubView';
import { CareerSetupView } from './components/CareerSetupView';
import { ClubJerseyIcon } from './components/ClubJerseyIcon';
import { MatchCanvas } from './components/MatchCanvas';
import { sound } from './game/audio';
import {
  loadManagerCareer,
  loadPlayerCareer,
  resolveManagerCareerMatch,
  resolvePlayerCareerMatch,
  simulateQuickMatchScore,
} from './game/career';
import { CLUBS, LEAGUES, getClubById } from './game/clubs';
import {
  BracketMatch,
  CareerFixture,
  CareerMatchContext,
  Club,
  Difficulty,
  LeagueId,
  ManagerCareerState,
  MatchMode,
  PlayerCareerState,
  PlayerMatchPerformance,
  TournamentState,
} from './game/types';

type ScreenState = 'MENU' | 'BRACKET' | 'CAREER_SETUP' | 'CAREER_HUB' | 'PLAYING';

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function simulateAIMatch(home: Club, away: Club): {
  homeScore: number;
  awayScore: number;
  penHome?: number;
  penAway?: number;
  winnerId: string;
} {
  const diff = (home.rating - away.rating) * 0.045;
  const homeScore = Math.max(0, Math.round(Math.random() * 3.1 + diff));
  const awayScore = Math.max(0, Math.round(Math.random() * 3.1 - diff));
  if (homeScore !== awayScore) {
    return {
      homeScore,
      awayScore,
      winnerId: homeScore > awayScore ? home.id : away.id,
    };
  }
  const homeWinsPen = Math.random() + diff * 0.5 >= 0.5;
  return {
    homeScore,
    awayScore,
    penHome: homeWinsPen ? 4 : 3,
    penAway: homeWinsPen ? 3 : 4,
    winnerId: homeWinsPen ? home.id : away.id,
  };
}

function buildTournament(playerClub: Club, scope: LeagueId | 'all'): TournamentState {
  const leaguePool =
    scope === 'all'
      ? CLUBS.filter((c) => c.id !== playerClub.id)
      : CLUBS.filter((c) => c.league === scope && c.id !== playerClub.id);

  const extraPool = CLUBS.filter(
    (c) => c.id !== playerClub.id && !leaguePool.some((lp) => lp.id === c.id)
  );

  const selectedOpponents = [
    ...shuffleArray(leaguePool),
    ...shuffleArray(extraPool),
  ].slice(0, 7);

  const seeded = [playerClub, ...selectedOpponents];
  const matches: BracketMatch[] = [
    { id: 'qf1', round: 'QF', home: seeded[0], away: seeded[1] },
    { id: 'qf2', round: 'QF', home: seeded[2], away: seeded[3] },
    { id: 'qf3', round: 'QF', home: seeded[4], away: seeded[5] },
    { id: 'qf4', round: 'QF', home: seeded[6], away: seeded[7] },
    { id: 'sf1', round: 'SF', home: null, away: null },
    { id: 'sf2', round: 'SF', home: null, away: null },
    { id: 'f1', round: 'F', home: null, away: null },
  ];

  return {
    leagueScope: scope,
    playerClubId: playerClub.id,
    matches,
    currentMatchId: null,
    championId: null,
  };
}

export default function App() {
  const [screen, setScreen] = useState<ScreenState>('MENU');
  const [mode, setMode] = useState<MatchMode>('quick5v5');
  const [leagueFilter, setLeagueFilter] = useState<LeagueId | 'all'>('all');
  const [pickingSide, setPickingSide] = useState<'home' | 'away'>('home');
  const [homeClubId, setHomeClubId] = useState<string>('palmeiras');
  const [awayClubId, setAwayClubId] = useState<string>('realmadrid');
  const [difficulty, setDifficulty] = useState<Difficulty>('normal');
  const [durationSec, setDurationSec] = useState<number>(120);
  const [muted, setMuted] = useState<boolean>(sound.muted);

  const [tournament, setTournament] = useState<TournamentState | null>(null);

  // Career slots (independent localStorage slots)
  const [playerCareer, setPlayerCareer] = useState<PlayerCareerState | null>(() => loadPlayerCareer());
  const [managerCareer, setManagerCareer] = useState<ManagerCareerState | null>(() => loadManagerCareer());
  const [activeCareerKind, setActiveCareerKind] = useState<'player' | 'manager' | null>(null);
  const [activeCareerFixture, setActiveCareerFixture] = useState<CareerFixture | null>(null);

  const homeClub = useMemo(() => getClubById(homeClubId), [homeClubId]);
  const awayClub = useMemo(() => getClubById(awayClubId), [awayClubId]);

  const filteredClubs = useMemo(() => {
    if (leagueFilter === 'all') return CLUBS;
    return CLUBS.filter((c) => c.league === leagueFilter);
  }, [leagueFilter]);

  const handleSelectClub = (club: Club) => {
    sound.unlock();
    sound.click();
    if (mode === 'knockout' || pickingSide === 'home') {
      setHomeClubId(club.id);
      if (club.id === awayClubId && mode !== 'knockout') {
        const alt = CLUBS.find((c) => c.id !== club.id);
        if (alt) setAwayClubId(alt.id);
      }
    } else {
      setAwayClubId(club.id);
      if (club.id === homeClubId) {
        const alt = CLUBS.find((c) => c.id !== club.id);
        if (alt) setHomeClubId(alt.id);
      }
    }
  };

  const handleStart = () => {
    sound.unlock();
    sound.click();
    if (mode === 'knockout') {
      const t = buildTournament(homeClub, leagueFilter);
      setTournament(t);
      setScreen('BRACKET');
    } else {
      setScreen('PLAYING');
    }
  };

  const handlePlayBracketMatch = (match: BracketMatch) => {
    if (!tournament || !match.home || !match.away) return;
    sound.unlock();
    sound.click();
    setTournament({ ...tournament, currentMatchId: match.id });
    setScreen('PLAYING');
  };

  const handleBracketMatchFinish = (result: {
    homeScore: number;
    awayScore: number;
    penHome?: number;
    penAway?: number;
  }) => {
    if (!tournament || !tournament.currentMatchId) {
      setScreen('MENU');
      return;
    }

    const updatedMatches = tournament.matches.map((m) => ({ ...m }));
    const active = updatedMatches.find((m) => m.id === tournament.currentMatchId);
    if (!active || !active.home || !active.away) return;

    const playerIsHome = active.home.id === tournament.playerClubId;
    const realHomeScore = playerIsHome ? result.homeScore : result.awayScore;
    const realAwayScore = playerIsHome ? result.awayScore : result.homeScore;
    const realPenHome = playerIsHome ? result.penHome : result.penAway;
    const realPenAway = playerIsHome ? result.penAway : result.penHome;

    active.homeScore = realHomeScore;
    active.awayScore = realAwayScore;
    active.penHome = realPenHome;
    active.penAway = realPenAway;

    const homeWon =
      realHomeScore > realAwayScore ||
      (realHomeScore === realAwayScore && (realPenHome ?? 0) > (realPenAway ?? 0));
    active.winnerId = homeWon ? active.home.id : active.away.id;

    // Simulate any other unplayed matches in the same round
    for (const m of updatedMatches) {
      if (m.round === active.round && !m.winnerId && m.home && m.away) {
        const sim = simulateAIMatch(m.home, m.away);
        m.homeScore = sim.homeScore;
        m.awayScore = sim.awayScore;
        m.penHome = sim.penHome;
        m.penAway = sim.penAway;
        m.winnerId = sim.winnerId;
      }
    }

    // Advance winners to next round
    const qf1 = updatedMatches.find((m) => m.id === 'qf1')!;
    const qf2 = updatedMatches.find((m) => m.id === 'qf2')!;
    const qf3 = updatedMatches.find((m) => m.id === 'qf3')!;
    const qf4 = updatedMatches.find((m) => m.id === 'qf4')!;
    const sf1 = updatedMatches.find((m) => m.id === 'sf1')!;
    const sf2 = updatedMatches.find((m) => m.id === 'sf2')!;
    const f1 = updatedMatches.find((m) => m.id === 'f1')!;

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

    setTournament({
      ...tournament,
      matches: updatedMatches,
      currentMatchId: null,
      championId: f1.winnerId ?? null,
    });
    setScreen('BRACKET');
  };

  const handleCareerMatchFinish = (result: {
    homeScore: number;
    awayScore: number;
    penHome?: number;
    penAway?: number;
    playerPerf?: PlayerMatchPerformance;
  }) => {
    if (activeCareerKind === 'player' && playerCareer) {
      setPlayerCareer(resolvePlayerCareerMatch(playerCareer, result));
    } else if (activeCareerKind === 'manager' && managerCareer) {
      setManagerCareer(resolveManagerCareerMatch(managerCareer, result));
    }
    setActiveCareerFixture(null);
    setScreen('CAREER_HUB');
  };

  const handleSimulateCareerFixture = (fixture: CareerFixture) => {
    if (activeCareerKind === 'player' && playerCareer) {
      const playerIsHome = fixture.homeClubId === playerCareer.clubId;
      const myClub = getClubById(playerCareer.clubId);
      const oppClub = getClubById(playerIsHome ? fixture.awayClubId : fixture.homeClubId);
      const sim = simulateQuickMatchScore(myClub, oppClub, fixture.competition === 'cup');
      setPlayerCareer(resolvePlayerCareerMatch(playerCareer, sim));
    } else if (activeCareerKind === 'manager' && managerCareer) {
      const playerIsHome = fixture.homeClubId === managerCareer.clubId;
      const myClub = getClubById(managerCareer.clubId);
      const oppClub = getClubById(playerIsHome ? fixture.awayClubId : fixture.homeClubId);
      const sim = simulateQuickMatchScore(myClub, oppClub, fixture.competition === 'cup');
      setManagerCareer(resolveManagerCareerMatch(managerCareer, sim));
    }
  };

  const activeCareerContext: CareerMatchContext | undefined = useMemo(() => {
    if (!activeCareerFixture) return undefined;
    if (activeCareerKind === 'player' && playerCareer) {
      return {
        kind: 'player',
        lockedPosition: playerCareer.profile.position,
        customPlayer: {
          name: playerCareer.profile.name,
          number: playerCareer.profile.number,
          appearance: playerCareer.profile.appearance,
          attributes: playerCareer.profile.attributes,
        },
      };
    }
    if (activeCareerKind === 'manager' && managerCareer) {
      const starters = managerCareer.squad.filter((s) => s.starter);
      const avgOvr =
        starters.reduce((sum, s) => sum + s.overall, 0) / Math.max(1, starters.length);
      const avgEnergy =
        starters.reduce((sum, s) => sum + s.energy, 0) / Math.max(1, starters.length);
      const avgMorale =
        starters.reduce((sum, s) => sum + s.morale, 0) / Math.max(1, starters.length);
      const clubBase = getClubById(managerCareer.clubId).rating;
      return {
        kind: 'manager',
        tactic: managerCareer.tactic,
        teamRatingBoost: avgOvr - clubBase + (avgMorale - 75) * 0.1,
        teamStaminaFactor: avgEnergy / 100,
        customHomeSquad: starters.map((s) => ({
          role: s.role,
          number: s.number,
          overall: s.overall,
          energy: s.energy,
          appearance: s.appearance,
        })),
      };
    }
    return undefined;
  }, [activeCareerFixture, activeCareerKind, playerCareer, managerCareer]);

  if (screen === 'PLAYING') {
    let matchHome = homeClub;
    let matchAway = awayClub;
    let matchMode: MatchMode = mode;

    if (activeCareerFixture && activeCareerKind) {
      const myClubId =
        activeCareerKind === 'player' ? playerCareer?.clubId : managerCareer?.clubId;
      const myClub = getClubById(myClubId ?? homeClub.id);
      const oppId =
        activeCareerFixture.homeClubId === myClub.id
          ? activeCareerFixture.awayClubId
          : activeCareerFixture.homeClubId;
      matchHome = myClub;
      matchAway = getClubById(oppId);
      matchMode = activeCareerFixture.competition === 'cup' ? 'knockout' : 'quick5v5';
    } else if (mode === 'knockout' && tournament?.currentMatchId) {
      const m = tournament.matches.find((bm) => bm.id === tournament.currentMatchId);
      if (m?.home && m?.away) {
        const playerIsHome = m.home.id === tournament.playerClubId;
        matchHome = playerIsHome ? m.home : m.away;
        matchAway = playerIsHome ? m.away : m.home;
      }
    }

    return (
      <MatchCanvas
        homeClub={matchHome}
        awayClub={matchAway}
        mode={matchMode}
        difficulty={difficulty}
        durationSec={durationSec}
        careerContext={activeCareerContext}
        onExit={() => {
          if (activeCareerFixture) {
            setActiveCareerFixture(null);
            setScreen('CAREER_HUB');
          } else {
            setScreen(mode === 'knockout' && tournament ? 'BRACKET' : 'MENU');
          }
        }}
        onMatchFinish={
          activeCareerFixture
            ? handleCareerMatchFinish
            : mode === 'knockout'
            ? handleBracketMatchFinish
            : undefined
        }
      />
    );
  }

  if (screen === 'CAREER_SETUP') {
    return (
      <CareerSetupView
        existingPlayerCareer={playerCareer}
        existingManagerCareer={managerCareer}
        onContinuePlayer={(st) => {
          setPlayerCareer(st);
          setActiveCareerKind('player');
          setScreen('CAREER_HUB');
        }}
        onContinueManager={(st) => {
          setManagerCareer(st);
          setActiveCareerKind('manager');
          setScreen('CAREER_HUB');
        }}
        onBack={() => setScreen('MENU')}
      />
    );
  }

  if (screen === 'CAREER_HUB' && activeCareerKind === 'player' && playerCareer) {
    return (
      <CareerHubView
        kind="player"
        state={playerCareer}
        difficulty={difficulty}
        durationSec={durationSec}
        onUpdateState={(next) => setPlayerCareer(next)}
        onPlayMatch={(fix) => {
          setActiveCareerFixture(fix);
          setScreen('PLAYING');
        }}
        onSimulateMatch={handleSimulateCareerFixture}
        onChangeDifficulty={setDifficulty}
        onChangeDuration={setDurationSec}
        onBackToMenu={() => setScreen('MENU')}
        onSwitchCareer={() => setScreen('CAREER_SETUP')}
      />
    );
  }

  if (screen === 'CAREER_HUB' && activeCareerKind === 'manager' && managerCareer) {
    return (
      <CareerHubView
        kind="manager"
        state={managerCareer}
        difficulty={difficulty}
        durationSec={durationSec}
        onUpdateState={(next) => setManagerCareer(next)}
        onPlayMatch={(fix) => {
          setActiveCareerFixture(fix);
          setScreen('PLAYING');
        }}
        onSimulateMatch={handleSimulateCareerFixture}
        onChangeDifficulty={setDifficulty}
        onChangeDuration={setDurationSec}
        onBackToMenu={() => setScreen('MENU')}
        onSwitchCareer={() => setScreen('CAREER_SETUP')}
      />
    );
  }

  if (screen === 'BRACKET' && tournament) {
    return (
      <div className="min-h-screen bg-[#0b1117] text-slate-100">
        <BracketView
          tournament={tournament}
          onPlayMatch={handlePlayBracketMatch}
          onBackToMenu={() => setScreen('MENU')}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0b1117] text-slate-100">
      {/* Clean Top Bar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <div className="font-display text-2xl font-extrabold tracking-wide text-white whitespace-nowrap shrink-0">
            SUPER PIXEL FUTEBOL <span className="text-lime-400">5v5</span>
          </div>

          <div className="hidden md:flex items-center gap-6 text-sm text-slate-400">
            <span className="whitespace-nowrap shrink-0">Brasileirão · La Liga · Premier League</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                sound.muted = !sound.muted;
                setMuted(sound.muted);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              {muted ? 'Sem Som' : 'Som Ativo'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Game Mode Selector */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left Column: Match Setup & Controls */}
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <h1 className="font-display text-2xl font-extrabold tracking-wide text-white">
                MODO DE JOGO
              </h1>

              <div className="mt-3 grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    setMode('quick5v5');
                  }}
                  className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    mode === 'quick5v5'
                      ? 'border-lime-500 bg-lime-500/10 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Shield className="h-4 w-4 text-lime-400 shrink-0" />
                    <div>
                      <div className="text-sm font-bold">Partida Rápida 5v5</div>
                      <div className="text-xs text-slate-400">4 de linha + guarda-redes</div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    setMode('knockout');
                    setPickingSide('home');
                  }}
                  className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    mode === 'knockout'
                      ? 'border-lime-500 bg-lime-500/10 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Trophy className="h-4 w-4 text-amber-400 shrink-0" />
                    <div>
                      <div className="text-sm font-bold">Mata-Mata das Ligas</div>
                      <div className="text-xs text-slate-400">Torneio eliminatório 5v5</div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.click();
                    setMode('duel1v1');
                  }}
                  className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition-colors ${
                    mode === 'duel1v1'
                      ? 'border-lime-500 bg-lime-500/10 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Swords className="h-4 w-4 text-sky-400 shrink-0" />
                    <div>
                      <div className="text-sm font-bold">Duelo 1v1</div>
                      <div className="text-xs text-slate-400">1 avançado + guarda-redes</div>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    sound.unlock();
                    sound.click();
                    setScreen('CAREER_SETUP');
                  }}
                  className="flex items-center justify-between rounded-lg border border-lime-500/40 bg-gradient-to-r from-lime-500/15 to-amber-400/10 px-3.5 py-2.5 text-left transition-colors hover:border-lime-400"
                >
                  <div className="flex items-center gap-2.5">
                    <Briefcase className="h-4 w-4 text-lime-400 shrink-0" />
                    <div>
                      <div className="text-sm font-bold text-white">Modo Carreira</div>
                      <div className="text-xs text-slate-300">Jogador (Estrelato) ou Treinador</div>
                    </div>
                  </div>
                  {(playerCareer || managerCareer) && (
                    <span className="rounded bg-lime-500/20 px-2 py-0.5 text-[10px] font-extrabold text-lime-300">
                      SALVO
                    </span>
                  )}
                </button>
              </div>

              {/* Matchup Summary */}
              <div className="mt-5 rounded-lg border border-slate-800 bg-slate-950 p-4">
                {mode === 'knockout' ? (
                  <div className="flex items-center gap-3">
                    <ClubJerseyIcon club={homeClub} size={40} />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-lime-400">O TEU CLUBE</div>
                      <div className="truncate font-display text-xl font-extrabold text-white">
                        {homeClub.name}
                      </div>
                      <div className="text-xs text-slate-400">
                        {LEAGUES[homeClub.league].name} · OVR {homeClub.rating}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPickingSide('home')}
                      className={`flex flex-1 flex-col items-center gap-1 rounded-lg border p-2.5 transition-colors ${
                        pickingSide === 'home'
                          ? 'border-lime-500/80 bg-lime-500/10'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-[11px] font-bold text-lime-400">VOCÊ</span>
                      <ClubJerseyIcon club={homeClub} size={36} />
                      <span className="w-full truncate text-center text-xs font-bold text-white">
                        {homeClub.name}
                      </span>
                    </button>

                    <span className="font-display text-lg font-extrabold text-slate-500">VS</span>

                    <button
                      type="button"
                      onClick={() => setPickingSide('away')}
                      className={`flex flex-1 flex-col items-center gap-1 rounded-lg border p-2.5 transition-colors ${
                        pickingSide === 'away'
                          ? 'border-amber-400/80 bg-amber-400/10'
                          : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-[11px] font-bold text-amber-400">CPU</span>
                      <ClubJerseyIcon club={awayClub} size={36} />
                      <span className="w-full truncate text-center text-xs font-bold text-white">
                        {awayClub.name}
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {/* Match Options: Duration & Difficulty */}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Duração</label>
                  <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-1">
                    {[90, 120, 180].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setDurationSec(sec)}
                        className={`flex-1 rounded py-1 text-xs font-bold transition-colors ${
                          durationSec === sec
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {sec === 90 ? '90s' : `${sec / 60}m`}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Dificuldade</label>
                  <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-1">
                    {(['facil', 'normal', 'dificil'] as Difficulty[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDifficulty(d)}
                        className={`flex-1 rounded py-1 text-xs font-bold transition-colors ${
                          difficulty === d
                            ? 'bg-slate-800 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {d === 'facil' ? 'Fácil' : d === 'normal' ? 'Médio' : 'Pro'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleStart}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-lime-500 px-5 py-3 text-base font-extrabold text-slate-950 transition-colors hover:bg-lime-400"
              >
                <Play className="h-4 w-4 fill-current" />
                {mode === 'knockout' ? 'Iniciar Mata-Mata' : 'Entrar em Campo'}
              </button>
            </div>

            {/* Compact Controls Legend */}
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-300">
              <div className="font-bold text-white mb-2">Controlos (Teclado & Táctil)</div>
              <div className="grid grid-cols-2 gap-y-1.5 gap-x-3">
                <div className="flex justify-between"><span className="text-slate-400">Mover</span><span className="font-mono-num text-white">WASD / Setas</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Remate</span><span className="font-mono-num text-white">Espaço / J</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Passe</span><span className="font-mono-num text-white">K</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Enfiada / Carrinho</span><span className="font-mono-num text-white">L</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Sprint</span><span className="font-mono-num text-white">Shift</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Finta / Corte</span><span className="font-mono-num text-sky-300">E / Toque Shift</span></div>
                <div className="flex justify-between"><span className="text-slate-400">Trocar / Pausa</span><span className="font-mono-num text-white">Q / P</span></div>
              </div>
            </div>
          </div>

          {/* Right Column: Club Grid across Brasileirão, La Liga & Premier League */}
          <div className="lg:col-span-8 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold tracking-wide text-white">
                  {mode === 'knockout'
                    ? 'ESCOLHE O TEU CLUBE'
                    : pickingSide === 'home'
                    ? 'ESCOLHE O CLUBE DA CASA (VOCÊ)'
                    : 'ESCOLHE O ADVERSÁRIO (CPU)'}
                </h2>
                <p className="text-xs text-slate-400">
                  22 clubes licenciados · Equipamentos oficiais em pixel art
                </p>
              </div>

              {/* League Segmented Filter */}
              <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
                {[
                  { id: 'all', label: 'Todas (22)' },
                  { id: 'brasileirao', label: 'Brasileirão (10)' },
                  { id: 'laliga', label: 'La Liga (6)' },
                  { id: 'premier', label: 'Premier League (6)' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      sound.click();
                      setLeagueFilter(tab.id as LeagueId | 'all');
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      leagueFilter === tab.id
                        ? 'bg-lime-500 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredClubs.map((club) => {
                const isHome = club.id === homeClubId;
                const isAway = mode !== 'knockout' && club.id === awayClubId;

                return (
                  <button
                    key={club.id}
                    type="button"
                    onClick={() => handleSelectClub(club)}
                    className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                      isHome
                        ? 'border-lime-500 bg-lime-500/10'
                        : isAway
                        ? 'border-amber-400 bg-amber-400/10'
                        : 'border-slate-800 bg-slate-950/70 hover:border-slate-700 hover:bg-slate-950'
                    }`}
                  >
                    <ClubJerseyIcon club={club} size={34} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-white">{club.name}</span>
                        {(isHome || isAway) && (
                          <span
                            className={`text-[11px] font-extrabold shrink-0 ${
                              isHome ? 'text-lime-400' : 'text-amber-400'
                            }`}
                          >
                            {isHome ? 'VOCÊ' : 'CPU'}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-400">
                        {LEAGUES[club.league].name} · OVR{' '}
                        <span className="font-mono-num font-semibold text-slate-200">{club.rating}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
