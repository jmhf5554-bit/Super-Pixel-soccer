import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Award,
  CheckCircle2,
  FastForward,
  Flame,
  Newspaper,
  Play,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import { sound } from '../game/audio';
import {
  buyMarketPlayer,
  generateMatchChallenge,
  getUpgradeCost,
  restSquadBetweenMatches,
  sellSquadMember,
  setManagerTactic,
  sortStandings,
  startNextManagerSeason,
  startNextPlayerSeason,
  swapManagerStarter,
  upgradePlayerAttribute,
} from '../game/career';
import { CLUBS, LEAGUES, getClubById } from '../game/clubs';
import {
  CareerFixture,
  Difficulty,
  ManagerCareerState,
  ManagerTactic,
  PlayerAttributes,
  PlayerCareerState,
} from '../game/types';
import { ClubJerseyIcon } from './ClubJerseyIcon';

type HubProps =
  | {
      kind: 'player';
      state: PlayerCareerState;
      difficulty: Difficulty;
      durationSec: number;
      onUpdateState: (next: PlayerCareerState) => void;
      onPlayMatch: (fixture: CareerFixture) => void;
      onSimulateMatch: (fixture: CareerFixture) => void;
      onChangeDifficulty: (d: Difficulty) => void;
      onChangeDuration: (sec: number) => void;
      onBackToMenu: () => void;
      onSwitchCareer: () => void;
    }
  | {
      kind: 'manager';
      state: ManagerCareerState;
      difficulty: Difficulty;
      durationSec: number;
      onUpdateState: (next: ManagerCareerState) => void;
      onPlayMatch: (fixture: CareerFixture) => void;
      onSimulateMatch: (fixture: CareerFixture) => void;
      onChangeDifficulty: (d: Difficulty) => void;
      onChangeDuration: (sec: number) => void;
      onBackToMenu: () => void;
      onSwitchCareer: () => void;
    };

const ATTR_LABELS: Array<{ key: keyof PlayerAttributes; label: string }> = [
  { key: 'speed', label: 'Velocidade' },
  { key: 'shooting', label: 'Chute' },
  { key: 'passing', label: 'Passe' },
  { key: 'dribbling', label: 'Drible' },
  { key: 'stamina', label: 'Fôlego' },
];

const TACTICS: Array<{ id: ManagerTactic; label: string; desc: string }> = [
  { id: 'attack', label: 'Ofensivo', desc: 'Linhas adiantadas e busca constante pelo gol' },
  { id: 'balanced', label: 'Equilibrado', desc: 'Marcação compacta e apoio organizado' },
  { id: 'counter', label: 'Contra-Ataque', desc: 'Defesa fechada e saída rápida pelas alas' },
  { id: 'press', label: 'Pressão Alta', desc: 'Caça intensa no campo de ataque' },
];

export const CareerHubView: React.FC<HubProps> = (props) => {
  const [tab, setTab] = useState<'next' | 'squad' | 'standings' | 'market'>('next');

  const isPlayer = props.kind === 'player';
  const club = getClubById(props.state.clubId);
  const league = LEAGUES[props.state.leagueId];
  const nextFixture = !props.state.seasonComplete
    ? props.state.fixtures[props.state.currentFixtureIndex] ?? null
    : null;
  const sortedTable = sortStandings(props.state.standings);
  const clubPosition = sortedTable.findIndex((r) => r.clubId === club.id) + 1;

  const activeChallenge =
    isPlayer && props.kind === 'player' && nextFixture
      ? props.state.currentChallenge ??
        generateMatchChallenge(props.state.profile.position, props.state.currentFixtureIndex)
      : null;

  return (
    <div className="min-h-screen bg-[#080d14] text-slate-100">
      {/* Broadcast Top Strip */}
      <div
        className="h-1 w-full"
        style={{
          background: `linear-gradient(90deg, ${club.kit.primary}, ${club.kit.secondary}, #84cc16)`,
        }}
      />

      <header className="border-b border-slate-800/90 bg-slate-950/95">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                sound.click();
                props.onBackToMenu();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Menu
            </button>

            <div className="flex items-center gap-3 rounded-xl border border-slate-800/80 bg-slate-900/70 px-3 py-1.5">
              <ClubJerseyIcon club={club} size={32} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-lg sm:text-xl font-extrabold tracking-wide text-white">
                    {club.name}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider ${
                      isPlayer ? 'bg-lime-500/20 text-lime-300' : 'bg-amber-400/20 text-amber-300'
                    }`}
                  >
                    {isPlayer ? 'ATLETA' : 'MANAGER'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  Temporada {props.state.season} · {league.name} ·{' '}
                  {isPlayer
                    ? `${props.state.profile.name} (#${props.state.profile.number})`
                    : `Téc. ${props.state.managerName}`}
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPlayer ? (
              <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
                <span className="text-slate-400">OVR</span>
                <span className="font-mono-num font-extrabold text-lime-400">
                  {props.state.profile.overall}
                </span>
                <span className="text-slate-700">|</span>
                <span className="text-slate-400">XP</span>
                <span className="font-mono-num font-extrabold text-amber-300">
                  {props.state.profile.xp}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
                <span className="text-slate-400">Orçamento</span>
                <span className="font-mono-num font-extrabold text-amber-300">
                  €{props.state.budgetM}M
                </span>
              </div>
            )}

            <div className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs">
              <Trophy className="h-3.5 w-3.5 text-amber-400" />
              <span className="font-mono-num font-bold text-white">{props.state.trophies.length}</span>
            </div>

            <button
              type="button"
              onClick={() => {
                sound.click();
                props.onSwitchCareer();
              }}
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              Trocar Slot
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-6 space-y-5">
        {/* Broadcast Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-xl border border-slate-800 bg-slate-900/90 p-1">
            {[
              { id: 'next', label: 'Próximo Jogo' },
              { id: 'squad', label: isPlayer ? 'Evolução' : 'Elenco' },
              { id: 'standings', label: 'Tabela & Copas' },
              { id: 'market', label: 'Mercado' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  sound.click();
                  setTab(t.id as typeof tab);
                }}
                className={`rounded-lg px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold transition-colors ${
                  tab === t.id
                    ? isPlayer
                      ? 'bg-lime-500 text-slate-950'
                      : 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-slate-800/80 bg-slate-900/50 px-3 py-1.5 text-[11px] text-slate-400">
            <span className="inline-block h-2 w-2 rounded-full bg-lime-400" />
            Salvo automaticamente
          </div>
        </div>

        {/* TAB 1: PRÓXIMO JOGO */}
        {tab === 'next' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 space-y-5">
              {nextFixture ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 shadow-xl">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-2.5 py-0.5 text-[11px] font-extrabold tracking-wide ${
                          nextFixture.competition === 'cup'
                            ? 'bg-amber-400/20 text-amber-300'
                            : 'bg-lime-500/20 text-lime-300'
                        }`}
                      >
                        {nextFixture.competition === 'cup'
                          ? `COPA · ${nextFixture.cupStage === 'QF' ? 'QUARTAS' : nextFixture.cupStage === 'SF' ? 'SEMIFINAL' : 'FINAL'}`
                          : `${league.name.toUpperCase()} · RODADA ${nextFixture.round}`}
                      </span>
                      <span className="text-xs text-slate-400">
                        Jogo {props.state.currentFixtureIndex + 1}/{props.state.fixtures.length}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-slate-300">
                      Tabela: <strong className="text-white">{clubPosition}º</strong>
                    </span>
                  </div>

                  {(() => {
                    const home = getClubById(nextFixture.homeClubId);
                    const away = getClubById(nextFixture.awayClubId);
                    return (
                      <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-gradient-to-b from-slate-950 to-slate-900/90 p-5">
                        <div className="flex flex-1 flex-col items-center gap-1.5 text-center">
                          <ClubJerseyIcon club={home} size={48} />
                          <div className="text-sm font-extrabold text-white">{home.name}</div>
                          <div className="text-[11px] text-slate-400">CASA · OVR {home.rating}</div>
                        </div>

                        <div className="flex flex-col items-center">
                          <span className="font-display text-2xl font-extrabold text-slate-500">VS</span>
                          <span className="mt-1 rounded bg-slate-800 px-2 py-0.5 text-[10px] font-bold text-slate-300">
                            {nextFixture.competition === 'cup' ? 'MATA-MATA' : 'PONTOS'}
                          </span>
                        </div>

                        <div className="flex flex-1 flex-col items-center gap-1.5 text-center">
                          <ClubJerseyIcon club={away} size={48} />
                          <div className="text-sm font-extrabold text-white">{away.name}</div>
                          <div className="text-[11px] text-slate-400">FORA · OVR {away.rating}</div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Player Match Challenge Card */}
                  {activeChallenge && (
                    <div className="mt-3.5 flex items-center justify-between gap-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs">
                      <div className="flex items-center gap-2">
                        <Target className="h-4 w-4 text-cyan-400 shrink-0" />
                        <div>
                          <span className="font-bold text-cyan-300">Desafio da Partida: </span>
                          <span className="text-white font-semibold">{activeChallenge.label}</span>
                        </div>
                      </div>
                      <span className="rounded bg-cyan-500/20 px-2 py-0.5 font-mono-num font-extrabold text-cyan-200 shrink-0">
                        +{activeChallenge.rewardXp} XP
                      </span>
                    </div>
                  )}

                  {/* Quick Match Options */}
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Duração</label>
                      <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-1">
                        {[90, 120, 180].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => props.onChangeDuration(sec)}
                            className={`flex-1 rounded py-1 text-xs font-bold ${
                              props.durationSec === sec ? 'bg-slate-800 text-white' : 'text-slate-400'
                            }`}
                          >
                            {sec === 90 ? '90s' : `${sec / 60}m`}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Dificuldade</label>
                      <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-1">
                        {(['facil', 'normal', 'dificil'] as Difficulty[]).map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => props.onChangeDifficulty(d)}
                            className={`flex-1 rounded py-1 text-xs font-bold ${
                              props.difficulty === d ? 'bg-slate-800 text-white' : 'text-slate-400'
                            }`}
                          >
                            {d === 'facil' ? 'Fácil' : d === 'normal' ? 'Médio' : 'Pro'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => {
                        sound.unlock();
                        sound.click();
                        props.onPlayMatch(nextFixture);
                      }}
                      className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-extrabold text-slate-950 ${
                        isPlayer ? 'bg-lime-500 hover:bg-lime-400' : 'bg-amber-400 hover:bg-amber-300'
                      }`}
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Entrar em Campo
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        sound.click();
                        props.onSimulateMatch(nextFixture);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-3 text-xs font-bold text-slate-200 hover:bg-slate-700"
                    >
                      <FastForward className="h-4 w-4" />
                      Simular
                    </button>
                  </div>
                </div>
              ) : (
                /* END OF SEASON CARD */
                <div className="rounded-xl border border-lime-500/40 bg-slate-900/95 p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-extrabold text-lime-400">
                        FIM DA TEMPORADA {props.state.season}
                      </div>
                      <h2 className="font-display text-2xl font-extrabold text-white">
                        {club.name} terminou em {clubPosition}º lugar!
                      </h2>
                    </div>
                    <Trophy className="h-8 w-8 text-amber-400" />
                  </div>

                  {isPlayer ? (
                    <div className="space-y-3">
                      <p className="text-xs text-slate-300">
                        Tens <strong className="text-lime-400">{props.state.transferOffers.length} propostas</strong> na janela de transferências (podes aceitar abaixo ou na aba Mercado).
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('market')}
                        className="w-full rounded-lg bg-lime-500 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-lime-400"
                      >
                        Ver Propostas de Transferência
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          sound.click();
                          props.onUpdateState(startNextPlayerSeason(props.state, props.state.clubId));
                        }}
                        className="w-full rounded-lg border border-slate-700 bg-slate-800 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
                      >
                        Renovar com o {club.name} (Temporada {props.state.season + 1})
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs text-slate-300">
                        Meta da Diretoria ({props.state.objectiveText}):{' '}
                        <strong className={props.state.objectiveCompleted ? 'text-lime-400' : 'text-rose-400'}>
                          {props.state.objectiveCompleted ? 'CUMPRIDA (+€12M)!' : 'Não atingida'}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          sound.click();
                          props.onUpdateState(startNextManagerSeason(props.state));
                        }}
                        className="flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
                      >
                        <RefreshCw className="h-4 w-4" />
                        Iniciar Temporada {props.state.season + 1}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Last Match Report */}
              {props.state.lastMatchSummary && (
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-2">
                  <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    Resumo da Última Partida
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="text-sm font-bold text-white">
                      {club.shortName} {props.state.lastMatchSummary.homeScore} x{' '}
                      {props.state.lastMatchSummary.awayScore}{' '}
                      {getClubById(props.state.lastMatchSummary.opponentId).shortName}
                    </div>
                    {isPlayer && props.kind === 'player' && props.state.lastMatchSummary ? (
                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <span className="text-slate-300">
                          G: <strong className="text-white">{props.state.lastMatchSummary.goals}</strong>
                        </span>
                        <span className="text-slate-300">
                          A: <strong className="text-white">{props.state.lastMatchSummary.assists}</strong>
                        </span>
                        <span className="text-slate-300">
                          Dribles: <strong className="text-cyan-300">{props.state.lastMatchSummary.dribbles ?? 0}</strong>
                        </span>
                        <span className="text-lime-400 font-bold">
                          Nota {props.state.lastMatchSummary.rating.toFixed(1)}
                        </span>
                        <span className="rounded bg-amber-400/15 px-2 py-0.5 font-bold text-amber-300">
                          +{props.state.lastMatchSummary.xpEarned} XP
                        </span>
                      </div>
                    ) : !isPlayer && props.kind === 'manager' && props.state.lastMatchSummary ? (
                      <div className="rounded bg-amber-400/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                        +€{props.state.lastMatchSummary.budgetEarnedM}M de receita
                      </div>
                    ) : null}
                  </div>
                  {isPlayer && props.kind === 'player' && props.state.lastMatchSummary.challengeLabel && (
                    <div className="flex items-center gap-1.5 text-[11px]">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 ${
                          props.state.lastMatchSummary.challengeCompleted ? 'text-lime-400' : 'text-slate-500'
                        }`}
                      />
                      <span
                        className={
                          props.state.lastMatchSummary.challengeCompleted
                            ? 'font-bold text-lime-300'
                            : 'text-slate-400'
                        }
                      >
                        Desafio ({props.state.lastMatchSummary.challengeLabel}):{' '}
                        {props.state.lastMatchSummary.challengeCompleted ? 'Cumprido!' : 'Não cumprido'}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right: Locker Room Summary, News & Trophies */}
            <div className="lg:col-span-5 space-y-5">
              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4 space-y-2.5">
                {isPlayer ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-400">VESTIÁRIO · STATUS</span>
                      <span className="rounded bg-lime-500/20 px-2 py-0.5 text-xs font-extrabold text-lime-300">
                        {props.state.profile.starterStatus}
                      </span>
                    </div>
                    <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                      <div className="rounded-lg bg-slate-950 p-2">
                        <div className="font-mono-num text-base font-extrabold text-white">
                          {props.state.profile.careerMatches}
                        </div>
                        <div className="text-[10px] text-slate-400">Jogos</div>
                      </div>
                      <div className="rounded-lg bg-slate-950 p-2">
                        <div className="font-mono-num text-base font-extrabold text-lime-400">
                          {props.state.profile.careerGoals}
                        </div>
                        <div className="text-[10px] text-slate-400">Gols</div>
                      </div>
                      <div className="rounded-lg bg-slate-950 p-2">
                        <div className="font-mono-num text-base font-extrabold text-sky-400">
                          {props.state.profile.careerAssists}
                        </div>
                        <div className="text-[10px] text-slate-400">Assis.</div>
                      </div>
                      <div className="rounded-lg bg-slate-950 p-2">
                        <div className="font-mono-num text-base font-extrabold text-amber-300">
                          {props.state.profile.avgRating.toFixed(1)}
                        </div>
                        <div className="text-[10px] text-slate-400">Nota</div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-400">META DA DIRETORIA</span>
                      <span className="text-xs font-bold text-amber-300">{clubPosition}º lugar</span>
                    </div>
                    <div className="text-sm font-bold text-white">{props.state.objectiveText}</div>
                    <div className="text-xs text-slate-400">
                      Tática ativa:{' '}
                      <strong className="text-slate-200">
                        {TACTICS.find((t) => t.id === props.state.tactic)?.label}
                      </strong>
                    </div>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
                <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-3">
                  <Newspaper className="h-4 w-4 text-lime-400" />
                  BOLETIM DE TRANSMISSÃO
                </div>
                <div className="space-y-2">
                  {props.state.news.slice(0, 5).map((item) => (
                    <div key={item.id} className="rounded-lg border border-slate-800/80 bg-slate-950/80 p-2.5 text-xs">
                      <span className="mr-2 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-lime-300">
                        {item.tag}
                      </span>
                      <span className="text-slate-200">{item.title}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-4">
                <div className="flex items-center gap-2 text-xs font-extrabold text-white mb-2.5">
                  <Award className="h-4 w-4 text-amber-400" />
                  TROFÉUS ({props.state.trophies.length})
                </div>
                {props.state.trophies.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhum título ainda. Conquista a Liga ou a Copa!</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {props.state.trophies.map((tr, i) => (
                      <div
                        key={i}
                        className="flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 py-1.5 text-xs"
                      >
                        <Trophy className="h-3.5 w-3.5 text-amber-400" />
                        <span className="font-bold text-white">{tr.title}</span>
                        <span className="text-amber-300">T{tr.season}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: EVOLUÇÃO (PLAYER) OU ELENCO & TÁTICA (MANAGER) */}
        {tab === 'squad' && isPlayer && props.kind === 'player' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-white">EVOLUÇÃO DO ATLETA</h2>
                  <p className="text-xs text-slate-400">Gasta XP ganho em gols, dribles e notas</p>
                </div>
                <div className="rounded-lg border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs font-extrabold text-amber-300">
                  {props.state.profile.xp} XP
                </div>
              </div>

              <div className="mt-4 space-y-3">
                {ATTR_LABELS.map((item) => {
                  const val = props.state.profile.attributes[item.key];
                  const cost = getUpgradeCost(val);
                  const canBuy = val < 95 && props.state.profile.xp >= cost;
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3"
                    >
                      <div className="flex-1">
                        <div className="flex items-center justify-between text-xs font-bold mb-1.5">
                          <span className="text-white">{item.label}</span>
                          <span className="font-mono-num text-lime-400">{val} / 95</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-slate-800">
                          <div className="h-full bg-lime-500 transition-all" style={{ width: `${val}%` }} />
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={() => {
                          sound.click();
                          props.onUpdateState(upgradePlayerAttribute(props.state, item.key));
                        }}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-extrabold transition-colors ${
                          canBuy
                            ? 'bg-lime-500 text-slate-950 hover:bg-lime-400'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <ArrowUpCircle className="h-3.5 w-3.5" />
                        {val >= 95 ? 'MAX' : `+1 (${cost} XP)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-3">
              <div className="flex items-center gap-2 font-display text-xl font-extrabold text-white">
                <Sparkles className="h-5 w-5 text-lime-400" />
                NÚMEROS NA TEMPORADA
              </div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Overall</div>
                  <div className="font-mono-num text-2xl font-extrabold text-lime-400">
                    {props.state.profile.overall}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Titularidade</div>
                  <div className="text-lg font-extrabold text-white">
                    {props.state.profile.starterStatus}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Gols / Assistências</div>
                  <div className="font-mono-num text-xl font-extrabold text-white">
                    {props.state.seasonGoals} / {props.state.seasonAssists}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3">
                  <div className="text-slate-400">Dribles / Desarmes</div>
                  <div className="font-mono-num text-xl font-extrabold text-cyan-300">
                    {props.state.seasonDribbles ?? 0} / {props.state.seasonTackles}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'squad' && !isPlayer && props.kind === 'manager' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display text-xl font-extrabold text-white">
                  <TrendingUp className="h-5 w-5 text-amber-400" />
                  TÁTICA RÁPIDA
                </div>
                <button
                  type="button"
                  disabled={props.state.budgetM < 2}
                  onClick={() => {
                    sound.click();
                    props.onUpdateState(restSquadBetweenMatches(props.state));
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                    props.state.budgetM >= 2
                      ? 'border border-lime-500/40 bg-lime-500/15 text-lime-300 hover:bg-lime-500/25'
                      : 'border border-slate-800 bg-slate-950 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5" />
                  Recuperar Fôlego (-€2M)
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {TACTICS.map((tc) => (
                  <button
                    key={tc.id}
                    type="button"
                    onClick={() => {
                      sound.click();
                      props.onUpdateState(setManagerTactic(props.state, tc.id));
                    }}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      props.state.tactic === tc.id
                        ? 'border-amber-400 bg-amber-400/10 text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-extrabold">{tc.label}</div>
                    <div className="text-[11px] text-slate-400">{tc.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <div className="flex items-center gap-2 font-display text-xl font-extrabold text-white mb-3">
                <Users className="h-5 w-5 text-lime-400" />
                ELENCO & ENERGIA ({props.state.squad.length} atletas)
              </div>

              <div className="space-y-2">
                {props.state.squad.map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                          m.starter ? 'bg-lime-500/20 text-lime-300' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {m.role}
                      </span>
                      <span className="font-mono-num font-bold text-slate-400">#{m.number}</span>
                      <span className="truncate font-bold text-white">{m.name}</span>
                      {m.starter && (
                        <span className="text-[10px] font-bold text-lime-400">TITULAR</span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono-num font-bold text-lime-400">OVR {m.overall}</span>
                      <span className="text-slate-400">
                        Fôlego <strong className="text-white">{m.energy}%</strong>
                      </span>
                      <span className="text-slate-400">
                        Moral <strong className="text-white">{m.morale}%</strong>
                      </span>
                      {!m.starter && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.click();
                            props.onUpdateState(swapManagerStarter(props.state, m.id));
                          }}
                          className="rounded bg-lime-500/20 px-2 py-1 text-[11px] font-bold text-lime-300 hover:bg-lime-500/30"
                        >
                          Escalar
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: TABELA & COPAS */}
        {tab === 'standings' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <h2 className="font-display text-xl font-extrabold text-white mb-3">
                CLASSIFICAÇÃO · {league.name.toUpperCase()}
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-2">#</th>
                      <th className="py-2">Clube</th>
                      <th className="py-2 text-center">J</th>
                      <th className="py-2 text-center">V</th>
                      <th className="py-2 text-center">E</th>
                      <th className="py-2 text-center">D</th>
                      <th className="py-2 text-center">SG</th>
                      <th className="py-2 text-right">PTS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sortedTable.map((row, idx) => {
                      const rowClub = getClubById(row.clubId);
                      const isMine = row.clubId === club.id;
                      return (
                        <tr
                          key={row.clubId}
                          className={`border-b border-slate-800/60 ${
                            isMine ? 'bg-lime-500/15 font-bold text-white' : 'text-slate-300'
                          }`}
                        >
                          <td className="py-2 pr-2 font-mono-num">{idx + 1}</td>
                          <td className="py-2">
                            <div className="flex items-center gap-2">
                              <ClubJerseyIcon club={rowClub} size={20} />
                              <span className="truncate">{rowClub.name}</span>
                            </div>
                          </td>
                          <td className="py-2 text-center font-mono-num">{row.played}</td>
                          <td className="py-2 text-center font-mono-num">{row.won}</td>
                          <td className="py-2 text-center font-mono-num">{row.drawn}</td>
                          <td className="py-2 text-center font-mono-num">{row.lost}</td>
                          <td className="py-2 text-center font-mono-num">{row.gf - row.ga}</td>
                          <td className="py-2 text-right font-mono-num font-extrabold text-lime-400">
                            {row.points}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <h2 className="font-display text-xl font-extrabold text-white mb-3">COPA MATA-MATA</h2>
              <div className="space-y-2.5">
                {props.state.cupMatches.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                  >
                    <span className="w-8 font-bold text-amber-400">{m.round}</span>
                    <div className="flex-1 truncate text-right font-semibold text-white">
                      {m.home ? m.home.shortName : 'A definir'}
                    </div>
                    <div className="mx-3 rounded bg-slate-900 px-2 py-0.5 font-mono-num font-bold text-slate-200">
                      {m.winnerId ? `${m.homeScore} - ${m.awayScore}` : 'vs'}
                    </div>
                    <div className="flex-1 truncate font-semibold text-white">
                      {m.away ? m.away.shortName : 'A definir'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: MERCADO */}
        {tab === 'market' && isPlayer && props.kind === 'player' && (
          <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h2 className="font-display text-xl font-extrabold text-white">
                  MERCADO & TRANSFERÊNCIAS
                </h2>
                <p className="text-xs text-slate-400">
                  Propostas oficiais abrem ao término da temporada conforme a tua nota e gols
                </p>
              </div>
              <span className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs font-bold text-lime-400">
                Clube atual: {club.name}
              </span>
            </div>

            {props.state.seasonComplete ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {props.state.transferOffers.map((offer) => {
                  const targetClub = getClubById(offer.clubId);
                  return (
                    <div
                      key={offer.id}
                      className="flex flex-col justify-between rounded-xl border border-lime-500/30 bg-slate-950 p-4"
                    >
                      <div>
                        <div className="flex items-center gap-2.5">
                          <ClubJerseyIcon club={targetClub} size={34} />
                          <div>
                            <div className="text-sm font-extrabold text-white">{targetClub.name}</div>
                            <div className="text-xs text-slate-400">
                              {LEAGUES[targetClub.league].name} · OVR {targetClub.rating}
                            </div>
                          </div>
                        </div>
                        <div className="mt-3 text-xs font-bold text-lime-400">{offer.roleLabel}</div>
                        <div className="text-xs text-slate-400 mt-1">{offer.reason}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          sound.click();
                          props.onUpdateState(startNextPlayerSeason(props.state, offer.clubId));
                        }}
                        className="mt-4 w-full rounded-lg bg-lime-500 py-2 text-xs font-extrabold text-slate-950 hover:bg-lime-400"
                      >
                        Assinar com {targetClub.shortName}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg border border-slate-800 bg-slate-950 p-3.5 text-xs text-slate-300">
                  Janela de transferências abre ao final da temporada (faltam{' '}
                  <strong className="text-white">
                    {props.state.fixtures.length - props.state.currentFixtureIndex}
                  </strong>{' '}
                  jogos). Clubes observando o teu desempenho:
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {CLUBS.filter(
                    (c) => c.id !== props.state.clubId && Math.abs(c.rating - props.state.profile.overall) <= 8
                  )
                    .slice(0, 3)
                    .map((scout) => (
                      <div
                        key={scout.id}
                        className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3"
                      >
                        <ClubJerseyIcon club={scout} size={30} />
                        <div>
                          <div className="text-xs font-bold text-white">{scout.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {LEAGUES[scout.league].name} · Interesse em observação
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'market' && !isPlayer && props.kind === 'manager' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
            {/* Market Buy */}
            <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2 font-display text-xl font-extrabold text-white">
                  <ShoppingBag className="h-5 w-5 text-amber-400" />
                  CONTRATAÇÕES DISPONÍVEIS
                </div>
                <span className="font-mono-num text-xs font-extrabold text-amber-300">
                  Caixa: €{props.state.budgetM}M
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {props.state.market.map((mp) => {
                  const canAfford = props.state.budgetM >= mp.priceM;
                  return (
                    <div
                      key={mp.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                            {mp.role}
                          </span>
                          <span className="truncate font-bold text-white">{mp.name}</span>
                        </div>
                        <div className="mt-1 text-slate-400">
                          OVR <strong className="text-lime-400">{mp.overall}</strong> · {mp.age} anos
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => {
                          sound.click();
                          props.onUpdateState(buyMarketPlayer(props.state, mp.id));
                        }}
                        className={`rounded-lg px-3 py-1.5 text-xs font-extrabold whitespace-nowrap ${
                          canAfford
                            ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        €{mp.priceM}M
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Sell Players */}
            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <h3 className="font-display text-xl font-extrabold text-white mb-3">
                VENDER ATLETAS DO ELENCO
              </h3>
              <div className="space-y-2">
                {props.state.squad.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold text-white">
                        #{m.number} {m.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {m.role} · OVR {m.overall}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={props.state.squad.length <= 5}
                      onClick={() => {
                        sound.click();
                        props.onUpdateState(sellSquadMember(props.state, m.id));
                      }}
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                        props.state.squad.length > 5
                          ? 'border border-slate-700 bg-slate-800 text-amber-300 hover:bg-slate-700'
                          : 'bg-slate-900 text-slate-600 cursor-not-allowed'
                      }`}
                    >
                      Vender €{m.valueM}M
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
