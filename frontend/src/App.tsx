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
import {
  AuroraBackground,
  ClickSpark,
  ShinyText,
  StudioErrorBoundary,
} from "./components/reactbits";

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
      className={`flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0B101E]/90 px-2.5 py-1.5 backdrop-blur-md ${
        compact ? "h-8" : "h-9"
      }`}
    >
      <button
        type="button"
        onClick={onToggleMute}
        title={muted ? "Включить звук" : "Выключить звук"}
        aria-label={muted ? "Включить звук" : "Выключить звук"}
        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
      >
        {muted || volume === 0 ? (
          <VolumeX className="h-4 w-4 text-[#F43F5E]" />
        ) : (
          <Volume2 className="h-4 w-4 text-[#F5B841]" />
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
        className="h-1.5 w-16 cursor-pointer accent-[#F5B841] sm:w-20"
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

  const me = useMemo(
    () =>
      snapshot?.players.find(
        (p) => p.player_id === (snapshot.you_player_id ?? playerId),
      ) ?? null,
    [snapshot, playerId],
  );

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

  const boundaryResetKey = `${snapshot?.room_code ?? "init"}:${snapshot?.phase ?? "none"}`;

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
    <ClickSpark
      sparkColor="#F5B841"
      className="relative min-h-[100dvh] bg-[#05070E] text-slate-100"
    >
      <AuroraBackground />
      <Toaster richColors position="top-center" theme="dark" />

      <div className="relative z-10 min-h-[100dvh]">
        {isLobbyPhase ? (
          <div className="relative min-h-[100dvh]">
            <div className="fixed top-3 right-4 z-40 pt-[env(safe-area-inset-top)]">
              <AudioControls
                compact
                muted={muted}
                volume={volume}
                onToggleMute={() => setMuted(!muted)}
                onVolumeChange={setVolume}
              />
            </div>
            <StudioErrorBoundary
              resetKey={boundaryResetKey}
              fallbackTitle="Ошибка отображения лобби"
            >
              <LobbyView />
            </StudioErrorBoundary>
          </div>
        ) : (
          <div className="flex min-h-[100dvh] flex-col lg:h-[100dvh] lg:overflow-hidden">
            {/* Monolithic Compact Studio Header */}
            <header className="sticky top-0 z-30 shrink-0 border-b border-white/[0.08] bg-[#080C17]/85 backdrop-blur-md pt-[env(safe-area-inset-top)]">
              <div className="mx-auto flex h-14 max-w-[1680px] items-center justify-between gap-2 px-3 sm:px-6">
                {/* Left: Studio Icon, Game Title & Phase Badge */}
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[#F5B841]/35 bg-[#F5B841]/10 text-[#F5B841]">
                    <Tv className="h-4 w-4" />
                  </div>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <h1 className="truncate text-sm font-extrabold tracking-tight sm:text-base">
                      <ShinyText
                        text={snapshot.pack_title || "Своя Игра: НейроПак"}
                        speed={5}
                      />
                    </h1>
                    <span className="typo-label shrink-0 rounded-xl border border-[#F5B841]/35 bg-[#F5B841]/10 px-2.5 py-1 text-[#F5B841]">
                      {getPhaseTitle(snapshot.phase, snapshot.round_number)}
                    </span>
                  </div>
                </div>

                {/* Right: Pause + Room Code + QR + Online + Audio + Leave */}
                <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                  {snapshot.paused && (
                    <span className="typo-label inline-flex animate-pulse items-center gap-1 rounded-xl border border-[#F5B841]/50 bg-[#F5B841]/15 px-2.5 py-1 text-[#F5B841]">
                      <Pause className="h-3.5 w-3.5" />
                      ПАУЗА
                    </span>
                  )}

                  {/* Room Code + QR */}
                  <div className="flex h-8 items-center overflow-hidden rounded-xl border border-white/[0.08] bg-[#0B101E]">
                    <button
                      type="button"
                      onClick={handleCopyInvite}
                      title="Скопировать инвайт-ссылку"
                      className="flex h-full cursor-pointer items-center gap-1.5 px-2.5 font-mono text-xs font-bold tracking-widest text-[#F5B841] tabular-nums transition hover:bg-white/[0.05]"
                    >
                      <span>{snapshot.room_code}</span>
                      {copiedInvite ? (
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5 text-slate-400" />
                      )}
                    </button>
                    <div className="h-4 w-px bg-white/[0.08]" />
                    <button
                      type="button"
                      onClick={() => qrDialogRef.current?.showModal()}
                      title="QR-код для входа в комнату"
                      aria-label="Открыть QR-код комнаты"
                      className="flex h-full cursor-pointer items-center justify-center px-2.5 text-slate-300 transition hover:bg-white/[0.05] hover:text-[#F5B841]"
                    >
                      <QrCode className="h-4 w-4" />
                    </button>
                  </div>

                  {/* WebSocket Status */}
                  <div
                    className={`flex h-8 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold ${
                      wsConnected
                        ? "border-[#10B981]/30 bg-[#10B981]/10 text-[#10B981]"
                        : "border-[#F43F5E]/40 bg-[#F43F5E]/15 text-[#F43F5E]"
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
                        <span className="hidden sm:inline">Связь...</span>
                      </>
                    )}
                  </div>

                  {/* Audio Controls */}
                  <div className="hidden sm:block">
                    <AudioControls
                      compact
                      muted={muted}
                      volume={volume}
                      onToggleMute={() => setMuted(!muted)}
                      onVolumeChange={setVolume}
                    />
                  </div>

                  {/* Leave Room */}
                  <button
                    type="button"
                    onClick={leaveRoom}
                    title="Выйти из комнаты"
                    aria-label="Выйти из комнаты"
                    className="flex h-8 cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#0B101E] px-2.5 text-xs font-semibold text-slate-300 transition hover:border-[#F43F5E]/45 hover:bg-[#F43F5E]/15 hover:text-rose-200"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">Выйти</span>
                  </button>
                </div>
              </div>
            </header>

            {/* Full-Width Widescreen TV Stage */}
            <main className="mx-auto flex min-h-0 w-full max-w-[1680px] flex-1 flex-col gap-3 px-3 py-3 sm:px-6 sm:py-3 lg:overflow-hidden">
              <StudioErrorBoundary
                resetKey={boundaryResetKey}
                fallbackTitle="Ошибка трибуны команд"
              >
                <TeamSidebarAndChat
                  snapshot={snapshot}
                  draftAnswer={draftAnswer}
                  onPickSuggestion={setDraftAnswer}
                  onAction={sendAction}
                />
              </StudioErrorBoundary>

              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <StudioErrorBoundary
                  resetKey={boundaryResetKey}
                  fallbackTitle="Ошибка игровой сцены"
                >
                  {renderMainStage()}
                </StudioErrorBoundary>
              </div>
            </main>

            {/* Floating Host Control Bar */}
            {isHost && (
              <StudioErrorBoundary
                resetKey={boundaryResetKey}
                fallbackTitle="Ошибка панели ведущего"
              >
                <HostControlBar snapshot={snapshot} onAction={sendAction} />
              </StudioErrorBoundary>
            )}

            {/* QR Invite Modal */}
            <dialog
              ref={qrDialogRef}
              onClick={(e) => {
                if (e.target === qrDialogRef.current) {
                  qrDialogRef.current.close();
                }
              }}
              className="m-auto w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#0B101E] p-6 text-slate-100 shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
            >
              <div className="mb-4 flex items-center justify-between">
                <h2 className="typo-title text-white">Пригласить в игру</h2>
                <button
                  type="button"
                  onClick={() => qrDialogRef.current?.close()}
                  aria-label="Закрыть"
                  className="cursor-pointer rounded-xl p-1.5 text-slate-400 transition hover:bg-white/[0.08] hover:text-white"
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
                  <p className="typo-label text-slate-400">Код комнаты</p>
                  <p className="mt-1 font-mono text-2xl font-extrabold tracking-[0.2em] text-[#F5B841] tabular-nums">
                    {snapshot.room_code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F5B841] px-4 py-3 text-sm font-extrabold text-[#05070E] transition hover:brightness-105"
                >
                  <Copy className="h-4 w-4" />
                  Скопировать ссылку
                </button>
              </div>
            </dialog>
          </div>
        )}
      </div>
    </ClickSpark>
  );
}

export default App;
