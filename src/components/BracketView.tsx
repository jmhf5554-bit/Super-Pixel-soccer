import React from 'react';
import { Play, Trophy } from 'lucide-react';
import { getClubById } from '../game/clubs';
import { BracketMatch, TournamentState } from '../game/types';
import { ClubJerseyIcon } from './ClubJerseyIcon';

interface BracketViewProps {
  tournament: TournamentState;
  onPlayMatch: (match: BracketMatch) => void;
  onBackToMenu: () => void;
}

export const BracketView: React.FC<BracketViewProps> = ({
  tournament,
  onPlayMatch,
  onBackToMenu,
}) => {
  const qf = tournament.matches.filter((m) => m.round === 'QF');
  const sf = tournament.matches.filter((m) => m.round === 'SF');
  const final = tournament.matches.filter((m) => m.round === 'F');

  const champion = tournament.championId ? getClubById(tournament.championId) : null;

  const nextPlayerMatch = tournament.matches.find(
    (m) =>
      !m.winnerId &&
      m.home &&
      m.away &&
      (m.home.id === tournament.playerClubId || m.away.id === tournament.playerClubId)
  );

  const playerEliminated =
    !champion &&
    !nextPlayerMatch &&
    tournament.matches.some(
      (m) =>
        m.winnerId &&
        (m.home?.id === tournament.playerClubId || m.away?.id === tournament.playerClubId) &&
        m.winnerId !== tournament.playerClubId
    );

  const renderMatchCard = (m: BracketMatch) => {
    const isPlayerMatch =
      m.home?.id === tournament.playerClubId || m.away?.id === tournament.playerClubId;

    return (
      <div
        key={m.id}
        className={`rounded-lg border p-3 transition-colors ${
          isPlayerMatch && !m.winnerId
            ? 'border-lime-500/70 bg-slate-900'
            : 'border-slate-800 bg-slate-900/70'
        }`}
      >
        <div className="space-y-2">
          {[
            { club: m.home, score: m.homeScore, pen: m.penHome },
            { club: m.away, score: m.awayScore, pen: m.penAway },
          ].map((side, idx) => {
            const isWinner = m.winnerId && side.club?.id === m.winnerId;
            const isMe = side.club?.id === tournament.playerClubId;
            return (
              <div key={idx} className="flex items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  {side.club ? (
                    <ClubJerseyIcon club={side.club} size={22} />
                  ) : (
                    <div className="h-5 w-5 rounded bg-slate-800" />
                  )}
                  <span
                    className={`truncate ${
                      isWinner
                        ? 'font-bold text-lime-400'
                        : isMe
                        ? 'font-semibold text-white'
                        : 'text-slate-300'
                    }`}
                  >
                    {side.club ? side.club.name : 'A definir'}
                  </span>
                </div>
                <span className="font-mono-num text-xs font-bold text-slate-200 shrink-0">
                  {typeof side.score === 'number' ? side.score : '-'}
                  {typeof side.pen === 'number' ? ` (${side.pen})` : ''}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="font-display text-3xl font-extrabold tracking-wide text-white">
            MATA-MATA DAS LIGAS
          </h2>
          <p className="text-sm text-slate-400">
            Vence três eliminatórias seguidas para erguer a taça · Empates decididos nos penáltis
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToMenu}
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          Voltar ao Menu
        </button>
      </div>

      {champion && (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-amber-500/40 bg-slate-900 p-6 text-center">
          <Trophy className="h-10 w-10 text-amber-400" />
          <div className="flex items-center gap-3">
            <ClubJerseyIcon club={champion} size={44} />
            <div className="text-left">
              <div className="text-xs font-semibold text-amber-400">CAMPEÃO DO TORNEIO</div>
              <div className="font-display text-3xl font-extrabold text-white">{champion.name}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="mt-2 rounded-lg bg-lime-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-lime-400"
          >
            Novo Torneio
          </button>
        </div>
      )}

      {playerEliminated && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-500/40 bg-slate-900 p-5">
          <div>
            <div className="font-display text-2xl font-bold text-rose-400">ELIMINADO DO MATA-MATA</div>
            <p className="text-sm text-slate-300">
              A tua equipa caiu na eliminatória. Podes iniciar um novo torneio quando quiseres.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToMenu}
            className="rounded-lg bg-lime-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-lime-400"
          >
            Tentar Novamente
          </button>
        </div>
      )}

      {nextPlayerMatch && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-lime-500/40 bg-slate-900 p-5">
          <div className="flex items-center gap-4">
            <ClubJerseyIcon club={nextPlayerMatch.home!} size={38} />
            <span className="font-display text-2xl font-bold text-white">
              {nextPlayerMatch.home!.name} vs {nextPlayerMatch.away!.name}
            </span>
            <ClubJerseyIcon club={nextPlayerMatch.away!} size={38} />
          </div>
          <button
            type="button"
            onClick={() => onPlayMatch(nextPlayerMatch)}
            className="inline-flex items-center gap-2 rounded-lg bg-lime-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-lime-400 whitespace-nowrap shrink-0"
          >
            <Play className="h-4 w-4 fill-current" />
            Jogar Eliminatória
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="space-y-3">
          <h3 className="text-xs font-bold tracking-wider text-slate-400">QUARTAS DE FINAL</h3>
          <div className="space-y-3">{qf.map(renderMatchCard)}</div>
        </div>
        <div className="space-y-3">
          <h3 className="text-xs font-bold tracking-wider text-slate-400">MEIAS-FINAIS</h3>
          <div className="space-y-3 md:mt-14">{sf.map(renderMatchCard)}</div>
        </div>
        <div className="space-y-3">
          <h3 className="text-xs font-bold tracking-wider text-slate-400">GRANDE FINAL</h3>
          <div className="space-y-3 md:mt-32">{final.map(renderMatchCard)}</div>
        </div>
      </div>
    </div>
  );
};
