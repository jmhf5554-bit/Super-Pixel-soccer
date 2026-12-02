import React, { useMemo, useState } from 'react';
import { ArrowLeft, Briefcase, Play, RotateCcw, Sparkles, User } from 'lucide-react';
import { sound } from '../game/audio';
import {
  CAREER_HAIR_COLORS,
  CAREER_HAIR_STYLES,
  CAREER_SKIN_TONES,
  createNewManagerCareer,
  createNewPlayerCareer,
} from '../game/career';
import { CLUBS, LEAGUES, getClubById } from '../game/clubs';
import {
  CareerPosition,
  LeagueId,
  ManagerCareerState,
  PlayerAppearance,
  PlayerCareerState,
} from '../game/types';
import { ClubJerseyIcon } from './ClubJerseyIcon';

interface CareerSetupViewProps {
  existingPlayerCareer: PlayerCareerState | null;
  existingManagerCareer: ManagerCareerState | null;
  onContinuePlayer: (state: PlayerCareerState) => void;
  onContinueManager: (state: ManagerCareerState) => void;
  onBack: () => void;
}

export const CareerSetupView: React.FC<CareerSetupViewProps> = ({
  existingPlayerCareer,
  existingManagerCareer,
  onContinuePlayer,
  onContinueManager,
  onBack,
}) => {
  const [selectedType, setSelectedType] = useState<'choose' | 'new_player' | 'new_manager'>('choose');

  // Shared club picker state
  const [leagueFilter, setLeagueFilter] = useState<LeagueId | 'all'>('brasileirao');
  const [clubId, setClubId] = useState<string>('palmeiras');

  // Player Career Creation
  const [playerName, setPlayerName] = useState('Lucas Silva');
  const [position, setPosition] = useState<CareerPosition>('FWD');
  const [shirtNumber, setShirtNumber] = useState(9);
  const [appearance, setAppearance] = useState<PlayerAppearance>({
    skinColor: CAREER_SKIN_TONES[1],
    hairColor: CAREER_HAIR_COLORS[0],
    hairStyle: 'fade',
    hasBeard: false,
  });

  // Manager Career Creation
  const [managerName, setManagerName] = useState('Carlos Alberto');

  const filteredClubs = useMemo(() => {
    if (leagueFilter === 'all') return CLUBS;
    return CLUBS.filter((c) => c.league === leagueFilter);
  }, [leagueFilter]);

  const selectedClub = useMemo(() => getClubById(clubId), [clubId]);

  const handleStartPlayerCareer = () => {
    sound.unlock();
    sound.click();
    const created = createNewPlayerCareer({
      name: playerName,
      position,
      number: shirtNumber,
      appearance,
      clubId,
    });
    onContinuePlayer(created);
  };

  const handleStartManagerCareer = () => {
    sound.unlock();
    sound.click();
    const created = createNewManagerCareer({
      managerName,
      clubId,
    });
    onContinueManager(created);
  };

  return (
    <div className="min-h-screen bg-[#0b1117] text-slate-100">
      <header className="border-b border-slate-800/80 bg-slate-950/80">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                sound.click();
                if (selectedType === 'choose') onBack();
                else setSelectedType('choose');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              {selectedType === 'choose' ? 'Menu Principal' : 'Voltar'}
            </button>
            <div className="font-display text-xl sm:text-2xl font-extrabold tracking-wide text-white">
              MODO <span className="text-lime-400">CARREIRA</span>
            </div>
          </div>
          <div className="hidden sm:block text-xs text-slate-400">
            Slots independentes com salvamento automático
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {selectedType === 'choose' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white">
                ESCOLHE O TEU CAMINHO
              </h1>
              <p className="mt-1 text-sm text-slate-400">
                Joga como craque em campo ou assume o comando completo de um clube.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {/* Player Career Card */}
              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-lime-500/40 bg-lime-500/15 text-lime-400">
                      <User className="h-5 w-5" />
                    </div>
                    <span className="rounded-md border border-lime-500/30 bg-lime-500/10 px-2.5 py-1 text-[11px] font-bold text-lime-300">
                      RUMO AO ESTRELATO
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-2xl font-extrabold text-white">
                    CARREIRA DE JOGADOR
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-400">
                    Cria o teu atleta, controla apenas ele em campo, pede passes, ganha XP por desempenho e recebe propostas de transferência.
                  </p>

                  {existingPlayerCareer && (
                    <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3.5">
                      <ClubJerseyIcon club={getClubById(existingPlayerCareer.clubId)} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-white">
                          {existingPlayerCareer.profile.name} · #{existingPlayerCareer.profile.number}
                        </div>
                        <div className="text-xs text-slate-400">
                          {getClubById(existingPlayerCareer.clubId).name} · OVR{' '}
                          <span className="font-mono-num font-bold text-lime-400">
                            {existingPlayerCareer.profile.overall}
                          </span>{' '}
                          · Temp. {existingPlayerCareer.season}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  {existingPlayerCareer && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.click();
                        onContinuePlayer(existingPlayerCareer);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-lime-500 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-lime-400"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Continuar Carreira
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      sound.click();
                      setSelectedType('new_player');
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-extrabold transition-colors ${
                      existingPlayerCareer
                        ? 'border border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                        : 'bg-lime-500 text-slate-950 hover:bg-lime-400'
                    }`}
                  >
                    {existingPlayerCareer ? <RotateCcw className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
                    {existingPlayerCareer ? 'Nova Carreira' : 'Criar Jogador'}
                  </button>
                </div>
              </div>

              {/* Manager Career Card */}
              <div className="flex flex-col justify-between rounded-xl border border-slate-800 bg-slate-900/90 p-6">
                <div>
                  <div className="flex items-center justify-between">
                    <div className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-amber-400/40 bg-amber-400/15 text-amber-400">
                      <Briefcase className="h-5 w-5" />
                    </div>
                    <span className="rounded-md border border-amber-400/30 bg-amber-400/10 px-2.5 py-1 text-[11px] font-bold text-amber-300">
                      MANAGER
                    </span>
                  </div>

                  <h2 className="mt-4 font-display text-2xl font-extrabold text-white">
                    CARREIRA DE TREINADOR
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-400">
                    Comanda o time inteiro em campo, ajusta táticas, controla moral e energia, contrata reforços e busca o título da liga e da copa.
                  </p>

                  {existingManagerCareer && (
                    <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3.5">
                      <ClubJerseyIcon club={getClubById(existingManagerCareer.clubId)} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-white">
                          {existingManagerCareer.managerName} · {getClubById(existingManagerCareer.clubId).name}
                        </div>
                        <div className="text-xs text-slate-400">
                          Orçamento{' '}
                          <span className="font-mono-num font-bold text-amber-300">
                            €{existingManagerCareer.budgetM}M
                          </span>{' '}
                          · Temp. {existingManagerCareer.season}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                  {existingManagerCareer && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.click();
                        onContinueManager(existingManagerCareer);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      Continuar Carreira
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      sound.click();
                      setSelectedType('new_manager');
                    }}
                    className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-extrabold transition-colors ${
                      existingManagerCareer
                        ? 'border border-slate-700 bg-slate-800 text-white hover:bg-slate-700'
                        : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                    }`}
                  >
                    {existingManagerCareer ? <RotateCcw className="h-4 w-4" /> : <Briefcase className="h-4 w-4" />}
                    {existingManagerCareer ? 'Nova Carreira' : 'Iniciar Manager'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {(selectedType === 'new_player' || selectedType === 'new_manager') && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
            {/* Left Form */}
            <div className="lg:col-span-5 rounded-xl border border-slate-800 bg-slate-900/90 p-5 space-y-4">
              <h2 className="font-display text-2xl font-extrabold text-white">
                {selectedType === 'new_player' ? 'CRIAR ATLETA' : 'DADOS DO TREINADOR'}
              </h2>

              {selectedType === 'new_player' ? (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="col-span-2">
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Nome do Jogador</label>
                      <input
                        type="text"
                        maxLength={22}
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-semibold text-white outline-none focus:border-lime-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Camisa</label>
                      <input
                        type="number"
                        min={1}
                        max={99}
                        value={shirtNumber}
                        onChange={(e) => setShirtNumber(Math.max(1, Math.min(99, Number(e.target.value) || 9)))}
                        className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono-num text-sm font-bold text-white outline-none focus:border-lime-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">Posição</label>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { id: 'FWD', label: 'Atacante' },
                        { id: 'MID', label: 'Meio-campo' },
                        { id: 'DEF', label: 'Defensor' },
                      ].map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => {
                            sound.click();
                            setPosition(pos.id as CareerPosition);
                            setShirtNumber(pos.id === 'FWD' ? 9 : pos.id === 'MID' ? 10 : 4);
                          }}
                          className={`rounded-lg border py-2 text-xs font-bold transition-colors ${
                            position === pos.id
                              ? 'border-lime-500 bg-lime-500/15 text-lime-300'
                              : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Appearance */}
                  <div className="space-y-3 rounded-lg border border-slate-800 bg-slate-950 p-3.5">
                    <div className="text-xs font-bold text-white">Aparência Rápida</div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">Pele</span>
                      <div className="flex gap-1.5">
                        {CAREER_SKIN_TONES.map((tone) => (
                          <button
                            key={tone}
                            type="button"
                            onClick={() => setAppearance((a) => ({ ...a, skinColor: tone }))}
                            style={{ backgroundColor: tone }}
                            className={`h-6 w-6 rounded-md border-2 ${
                              appearance.skinColor === tone ? 'border-lime-400 scale-110' : 'border-slate-700'
                            }`}
                            aria-label="Selecionar tom de pele"
                          />
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs text-slate-400">Cor do Cabelo</span>
                      <div className="flex gap-1.5">
                        {CAREER_HAIR_COLORS.map((col) => (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setAppearance((a) => ({ ...a, hairColor: col }))}
                            style={{ backgroundColor: col }}
                            className={`h-6 w-6 rounded-md border-2 ${
                              appearance.hairColor === col ? 'border-lime-400 scale-110' : 'border-slate-700'
                            }`}
                            aria-label="Selecionar cor de cabelo"
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs text-slate-400 mb-1.5">Estilo de Cabelo</span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {CAREER_HAIR_STYLES.map((hs) => (
                          <button
                            key={hs.id}
                            type="button"
                            onClick={() => setAppearance((a) => ({ ...a, hairStyle: hs.id }))}
                            className={`rounded border py-1 text-[11px] font-semibold ${
                              appearance.hairStyle === hs.id
                                ? 'border-lime-500 bg-lime-500/15 text-white'
                                : 'border-slate-800 bg-slate-900 text-slate-400'
                            }`}
                          >
                            {hs.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="flex items-center justify-between text-xs text-slate-300 pt-1">
                      <span>Barba</span>
                      <input
                        type="checkbox"
                        checked={appearance.hasBeard}
                        onChange={(e) => setAppearance((a) => ({ ...a, hasBeard: e.target.checked }))}
                        className="h-4 w-4 accent-lime-500"
                      />
                    </label>
                  </div>
                </>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Nome do Técnico</label>
                  <input
                    type="text"
                    maxLength={24}
                    value={managerName}
                    onChange={(e) => setManagerName(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm font-semibold text-white outline-none focus:border-amber-400"
                  />
                </div>
              )}

              {/* Selected Club Summary */}
              <div className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950 p-3.5">
                <ClubJerseyIcon club={selectedClub} size={38} />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-bold text-lime-400">CLUBE INICIAL</div>
                  <div className="truncate font-display text-lg font-extrabold text-white">
                    {selectedClub.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {LEAGUES[selectedClub.league].name} · OVR {selectedClub.rating}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={selectedType === 'new_player' ? handleStartPlayerCareer : handleStartManagerCareer}
                className={`flex w-full items-center justify-center gap-2 rounded-lg px-5 py-3 text-sm font-extrabold text-slate-950 transition-colors ${
                  selectedType === 'new_player'
                    ? 'bg-lime-500 hover:bg-lime-400'
                    : 'bg-amber-400 hover:bg-amber-300'
                }`}
              >
                <Play className="h-4 w-4 fill-current" />
                {selectedType === 'new_player' ? 'Assinar Contrato' : 'Assumir Comando'}
              </button>
            </div>

            {/* Right Club Selector */}
            <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-slate-900/90 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
                <div>
                  <h3 className="font-display text-xl font-extrabold text-white">ESCOLHER CLUBE</h3>
                  <p className="text-xs text-slate-400">Brasileirão, La Liga ou Premier League</p>
                </div>

                <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1">
                  {[
                    { id: 'all', label: 'Todos' },
                    { id: 'brasileirao', label: 'Brasileirão' },
                    { id: 'laliga', label: 'La Liga' },
                    { id: 'premier', label: 'Premier League' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        sound.click();
                        setLeagueFilter(tab.id as LeagueId | 'all');
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                        leagueFilter === tab.id ? 'bg-lime-500 text-slate-950 font-bold' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {filteredClubs.map((club) => {
                  const active = club.id === clubId;
                  return (
                    <button
                      key={club.id}
                      type="button"
                      onClick={() => {
                        sound.click();
                        setClubId(club.id);
                      }}
                      className={`flex items-center gap-3 rounded-lg border p-2.5 text-left transition-colors ${
                        active
                          ? 'border-lime-500 bg-lime-500/10'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <ClubJerseyIcon club={club} size={30} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold text-white">{club.name}</div>
                        <div className="text-xs text-slate-400">
                          {LEAGUES[club.league].name} · OVR {club.rating}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
