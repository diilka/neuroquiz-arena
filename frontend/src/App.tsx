import { useEffect, useMemo, useRef, useState } from "react";
import { Toaster, toast } from "sonner";
import {
  Check,
  Copy,
  LogOut,
  Pause,
  QrCode,
  Tv,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { useGameStore } from "./store/useGameStore";
import { LobbyView } from "./components/LobbyView";
import { BoardView } from "./components/BoardView";
import { QuestionArena } from "./components/QuestionArena";
import { MediaStage } from "./components/MediaStage";
import { TeamSidebarAndChat } from "./components/TeamSidebarAndChat";
import { SpecialsOverlay } from "./components/SpecialsOverlay";
import { FinalAndSummaryView } from "./components/FinalAndSummaryView";
import { HostControlBar } from "./components/HostControlBar";

function getPhaseTitle(phase: string, roundNumber: number): string {
  if (phase.startsWith("FINAL_")) return "Финал";
  if (phase === "MATCH_SUMMARY") return "Итоги матча";
  return `Раунд ${roundNumber}`;
}

function AudioControls({
  muted,
  volume,
  onToggleMute,
  onVolumeChange,
  compact = false,
}: {
  muted: boolean;
  volume: number;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
  compact?: boolean;
}) {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border border-slate-700/70 bg-slate-900/80 px-2.5 py-1.5 backdrop-blur-md ${
        compact ? "" : "h-9"
      }`}
    >
      <button
        type="button"
        onClick={onToggleMute}
        title={muted ? "Включить звук" : "Выключить звук"}
        aria-label={muted ? "Включить звук" : "Выключить звук"}
        className="flex h-6 w-6 items-center justify-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white"
      >
        {muted || volume === 0 ? (
          <VolumeX className="h-4 w-4 text-rose-400" />
        ) : (
          <Volume2 className="h-4 w-4 text-amber-300" />
        )}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={muted ? 0 : volume}
        onChange={(e) => {
          const next = Number.parseFloat(e.target.value);
          if (muted && next > 0) {
            onToggleMute();
          }
          onVolumeChange(next);
        }}
        aria-label="Громкость"
        className="h-1.5 w-16 cursor-pointer accent-amber-400 sm:w-20"
      />
    </div>
  );
}

export function App() {
  const snapshot = useGameStore((s) => s.snapshot);
  const roomCode = useGameStore((s) => s.roomCode);
  const inviteToken = useGameStore((s) => s.inviteToken);
  const playerId = useGameStore((s) => s.playerId);
  const wsConnected = useGameStore((s) => s.wsConnected);
  const muted = useGameStore((s) => s.muted);
  const volume = useGameStore((s) => s.volume);
  const draftAnswer = useGameStore((s) => s.draftAnswer);

  const initFromStorageAndUrl = useGameStore((s) => s.initFromStorageAndUrl);
  const setMuted = useGameStore((s) => s.setMuted);
  const setVolume = useGameStore((s) => s.setVolume);
  const setDraftAnswer = useGameStore((s) => s.setDraftAnswer);
  const sendAction = useGameStore((s) => s.sendAction);
  const exportPack = useGameStore((s) => s.exportPack);
  const leaveRoom = useGameStore((s) => s.leaveRoom);
  const getRemainingSeconds = useGameStore((s) => s.getRemainingSeconds);

  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const qrDialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    initFromStorageAndUrl();
  }, [initFromStorageAndUrl]);

  useEffect(() => {
    const update = () => {
      setRemainingSec(getRemainingSeconds());
    };
    update();
    const timerId = window.setInterval(update, 150);
    return () => window.clearInterval(timerId);
  }, [getRemainingSeconds, snapshot?.phase_ends_at, snapshot?.paused]);

  const inviteUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    if (snapshot?.qr_join_url) {
      if (snapshot.qr_join_url.startsWith("http")) {
        return snapshot.qr_join_url;
      }
      return `${window.location.origin}${snapshot.qr_join_url}`;
    }
    const code = snapshot?.room_code || roomCode;
    if (!code) return window.location.origin;
    const params = new URLSearchParams({ room: code });
    if (inviteToken) params.set("inv", inviteToken);
    return `${window.location.origin}/?${params.toString()}`;
  }, [snapshot?.qr_join_url, snapshot?.room_code, roomCode, inviteToken]);

  const handleCopyInvite = async () => {
    if (!inviteUrl) return;
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopiedInvite(true);
      toast.success("Инвайт-ссылка скопирована!");
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      toast.error("Не удалось скопировать ссылку");
    }
  };

  const me = useMemo(
    () =>
      snapshot?.players.find(
        (p) => p.player_id === (snapshot.you_player_id ?? playerId),
      ) ?? null,
    [snapshot, playerId],
  );

  const isHost = Boolean(
    snapshot &&
      (me?.player_id === snapshot.host_player_id ||
        playerId === snapshot.host_player_id ||
        me?.role === "host"),
  );

  const isLobbyPhase =
    !snapshot ||
    snapshot.phase === "LOBBY" ||
    snapshot.phase === "PACK_GENERATION";

  const renderMainStage = () => {
    if (!snapshot) return null;

    switch (snapshot.phase) {
      case "ROUND_INTRO":
      case "BOARD_SELECT":
        return <BoardView />;

      case "SPECIAL_CAT_ASSIGN":
      case "SPECIAL_CAT_PRICE":
      case "SPECIAL_AUCTION_BID":
        return (
          <SpecialsOverlay
            snapshot={snapshot}
            remainingSec={remainingSec}
            onAction={sendAction}
          />
        );

      case "QUESTION_READING":
      case "BUZZ_WINDOW":
      case "TEAM_ANSWER_INPUT":
      case "SOLO_ANSWER_INPUT":
      case "FOR_ALL_INPUT":
      case "JUDGEMENT":
      case "QUESTION_REVEAL":
        return (
          <QuestionArena
            snapshot={snapshot}
            remainingSec={remainingSec}
            draftAnswer={draftAnswer}
            setDraftAnswer={setDraftAnswer}
            onAction={sendAction}
            mediaSlot={
              snapshot.active_question &&
              snapshot.active_question.media_kind !== "none" ? (
                <MediaStage question={snapshot.active_question} />
              ) : undefined
            }
          />
        );

      case "FINAL_ELIMINATION":
      case "FINAL_WAGER":
      case "FINAL_ANSWER":
      case "FINAL_REVEAL":
      case "MATCH_SUMMARY":
        return (
          <FinalAndSummaryView
            snapshot={snapshot}
            remainingSec={remainingSec}
            onAction={sendAction}
            onExportPack={() => {
              void exportPack();
            }}
          />
        );

      default:
        return <BoardView />;
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#070b19] text-slate-100">
      <Toaster richColors position="top-center" theme="dark" />

      {isLobbyPhase ? (
        <div className="relative min-h-[100dvh]">
          <div className="fixed top-3 right-3 z-40 pt-[env(safe-area-inset-top)]">
            <AudioControls
              compact
              muted={muted}
              volume={volume}
              onToggleMute={() => setMuted(!muted)}
              onVolumeChange={setVolume}
            />
          </div>
          <LobbyView />
        </div>
      ) : (
        <div className="flex min-h-[100dvh] flex-col">
          {/* Top Studio Header */}
          <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#090f22]/90 backdrop-blur-xl pt-[env(safe-area-inset-top)]">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-5">
              {/* Left: Title & Round */}
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300 shadow-inner">
                  <Tv className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h1 className="truncate text-sm font-black tracking-tight text-white sm:text-base">
                      {snapshot.pack_title || "Своя Игра: НейроПак"}
                    </h1>
                    <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-black tracking-wider text-amber-300 uppercase">
                      {getPhaseTitle(snapshot.phase, snapshot.round_number)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Right: Room Badge + QR + Status + Pause + Audio + Leave */}
              <div className="flex flex-wrap items-center gap-2">
                {snapshot.paused && (
                  <span className="inline-flex animate-pulse items-center gap-1 rounded-xl border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-xs font-black tracking-wider text-amber-200 uppercase">
                    <Pause className="h-3.5 w-3.5" />
                    ПАУЗА
                  </span>
                )}

                {/* Room Code Copy + QR Button */}
                <div className="flex items-center overflow-hidden rounded-xl border border-slate-700/80 bg-slate-900/90">
                  <button
                    type="button"
                    onClick={handleCopyInvite}
                    title="Скопировать инвайт-ссылку"
                    className="flex h-9 items-center gap-1.5 px-2.5 font-mono text-xs font-black tracking-widest text-amber-300 transition hover:bg-slate-800"
                  >
                    <span>{snapshot.room_code}</span>
                    {copiedInvite ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 text-slate-400" />
                    )}
                  </button>
                  <div className="h-5 w-px bg-slate-700/80" />
                  <button
                    type="button"
                    onClick={() => qrDialogRef.current?.showModal()}
                    title="QR-код для входа в комнату"
                    aria-label="Открыть QR-код комнаты"
                    className="flex h-9 items-center justify-center px-2.5 text-slate-300 transition hover:bg-slate-800 hover:text-amber-300"
                  >
                    <QrCode className="h-4 w-4" />
                  </button>
                </div>

                {/* WebSocket Status */}
                <div
                  className={`flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold ${
                    wsConnected
                      ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                      : "border-rose-500/40 bg-rose-500/15 text-rose-300"
                  }`}
                >
                  {wsConnected ? (
                    <>
                      <Wifi className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Онлайн</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3.5 w-3.5 animate-pulse" />
                      <span className="hidden sm:inline">
                        Переподключение...
                      </span>
                    </>
                  )}
                </div>

                {/* Audio Controls */}
                <AudioControls
                  muted={muted}
                  volume={volume}
                  onToggleMute={() => setMuted(!muted)}
                  onVolumeChange={setVolume}
                />

                {/* Leave Room */}
                <button
                  type="button"
                  onClick={leaveRoom}
                  title="Выйти из комнаты"
                  aria-label="Выйти из комнаты"
                  className="flex h-9 items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-900/90 px-2.5 text-xs font-bold text-slate-300 transition hover:border-rose-500/50 hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden md:inline">Выйти</span>
                </button>
              </div>
            </div>
          </header>

          {/* Main 2-column Studio Grid */}
          <main className="mx-auto grid w-full max-w-[1440px] flex-1 grid-cols-1 gap-4 px-3 py-4 sm:px-5 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_370px]">
            <div className="min-w-0">{renderMainStage()}</div>

            <aside className="min-w-0 lg:sticky lg:top-[72px] lg:h-[calc(100dvh-96px)]">
              <TeamSidebarAndChat
                snapshot={snapshot}
                draftAnswer={draftAnswer}
                onPickSuggestion={setDraftAnswer}
                onAction={sendAction}
              />
            </aside>
          </main>

          {/* Floating Host Control Bar */}
          {isHost && (
            <HostControlBar snapshot={snapshot} onAction={sendAction} />
          )}

          {/* QR Invite Modal */}
          <dialog
            ref={qrDialogRef}
            onClick={(e) => {
              if (e.target === qrDialogRef.current) {
                qrDialogRef.current.close();
              }
            }}
            className="m-auto w-full max-w-sm rounded-3xl border border-slate-700 bg-[#0f172a] p-6 text-slate-100 shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-black text-white">
                Пригласить в игру
              </h2>
              <button
                type="button"
                onClick={() => qrDialogRef.current?.close()}
                aria-label="Закрыть"
                className="rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex flex-col items-center gap-4">
              <div className="rounded-2xl bg-white p-3 shadow-lg">
                <img
                  src={`/api/qr?url=${encodeURIComponent(inviteUrl)}`}
                  alt={`QR-код комнаты ${snapshot.room_code}`}
                  className="h-52 w-52"
                />
              </div>
              <div className="text-center">
                <p className="text-xs font-semibold tracking-wider text-slate-400 uppercase">
                  Код комнаты
                </p>
                <p className="font-mono text-2xl font-black tracking-[0.2em] text-amber-300">
                  {snapshot.room_code}
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-4 py-3 text-sm font-black text-slate-950 transition hover:bg-amber-300"
              >
                <Copy className="h-4 w-4" />
                Скопировать ссылку
              </button>
            </div>
          </dialog>
        </div>
      )}
    </div>
  );
}

export default App;
