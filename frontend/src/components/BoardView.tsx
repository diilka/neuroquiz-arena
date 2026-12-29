import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Crown, Hand, Sparkles, Tv } from "lucide-react";
import { useGameStore } from "../store/useGameStore";

export function BoardView() {
  const snapshot = useGameStore((s) => s.snapshot);
  const playerId = useGameStore((s) => s.playerId);
  const sendAction = useGameStore((s) => s.sendAction);
  const [openingCellId, setOpeningCellId] = useState<string | null>(null);

  const me = useMemo(
    () => snapshot?.players.find((p) => p.player_id === playerId) ?? null,
    [snapshot, playerId],
  );

  const selectingTeam = useMemo(
    () =>
      snapshot?.teams.find((t) => t.team_id === snapshot.selecting_team_id) ??
      null,
    [snapshot],
  );

  if (!snapshot) return null;

  const isHost = playerId === snapshot.host_player_id;
  const isMySelectingTeam = Boolean(
    me?.team_id && me.team_id === snapshot.selecting_team_id,
  );
  const canOpenCell =
    (isMySelectingTeam && Boolean(me?.is_captain)) ||
    (isHost && snapshot.settings.host_mode === "human");
  const canSuggestCell = isMySelectingTeam && !me?.is_captain;

  const suggestedSet = new Set(selectingTeam?.suggested_cells ?? []);

  // ---------------------------------------------------------------------------
  // ROUND_INTRO: Fast, Energetic Royal Electric TV Studio Splash
  // ---------------------------------------------------------------------------
  if (snapshot.phase === "ROUND_INTRO") {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu relative flex min-h-[70dvh] w-full flex-col items-center justify-center overflow-hidden px-4 py-8"
      >
        <div className="relative z-10 mb-8 text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-[#0b1d4d] px-5 py-2 text-sm font-black tracking-[0.22em] text-amber-300 uppercase shadow-[0_0_24px_rgba(251,191,36,0.25)]">
            <Tv className="h-4 w-4 text-sky-400" />
            {snapshot.pack_title || "Своя Игра"}
          </div>
          <h1 className="bg-gradient-to-b from-yellow-200 via-amber-400 to-amber-500 bg-clip-text text-6xl font-black tracking-tight text-transparent drop-shadow-[0_4px_18px_rgba(251,191,36,0.35)] sm:text-8xl">
            РАУНД {snapshot.round_number}
          </h1>
        </div>

        <div className="relative z-10 grid w-full max-w-6xl grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {snapshot.board.map((theme, idx) => (
            <div
              key={theme.title}
              className="flex min-h-[116px] flex-col items-center justify-center rounded-2xl border-2 border-amber-400/50 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#06102e] p-5 text-center shadow-[0_8px_28px_rgba(4,9,26,0.85)]"
            >
              <span className="mb-1.5 text-xs font-black tracking-[0.2em] text-sky-400 uppercase">
                Тема {idx + 1}
              </span>
              <span className="text-lg font-black leading-snug text-white sm:text-xl">
                {theme.title}
              </span>
            </div>
          ))}
        </div>
      </motion.div>
    );
  }

  // ---------------------------------------------------------------------------
  // BOARD_SELECT: Widescreen Royal Electric Studio Board
  // ---------------------------------------------------------------------------
  const handleCellClick = (cellId: string, played: boolean) => {
    if (played) return;
    if (canOpenCell) {
      setOpeningCellId(cellId);
      sendAction({ type: "select_cell", cell_id: cellId });
      window.setTimeout(() => setOpeningCellId(null), 250);
    } else if (canSuggestCell) {
      sendAction({ type: "suggest_cell", cell_id: cellId });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.12, ease: "easeOut" }}
      className="tv-gpu mx-auto w-full max-w-7xl space-y-4 px-2 py-3 sm:px-6 sm:py-5"
    >
      {/* Selecting Team Studio Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sky-400/35 bg-gradient-to-r from-[#0b1d4d] via-[#0e2561] to-[#081538] px-5 py-3.5 shadow-[0_6px_24px_rgba(4,9,26,0.7)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="rounded-xl border border-sky-400/40 bg-[#14327d] px-3 py-1.5 text-xs font-black tracking-wider text-sky-300 uppercase sm:text-sm">
            Раунд {snapshot.round_number}
          </span>
          {selectingTeam ? (
            <div className="flex items-center gap-2.5 text-sm font-bold text-white sm:text-base">
              <span className="text-blue-200/80">Выбирает:</span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1 text-sm font-black shadow-sm"
                style={{
                  borderColor: selectingTeam.color,
                  backgroundColor: `${selectingTeam.color}30`,
                  color: "#fff",
                }}
              >
                <Crown className="h-4 w-4 text-amber-300" />
                {selectingTeam.name}
              </span>
            </div>
          ) : (
            <span className="text-sm font-bold text-blue-100 sm:text-base">
              Выбор вопроса
            </span>
          )}
        </div>

        <div className="text-sm font-bold">
          {canOpenCell ? (
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <Sparkles className="h-4 w-4" />
              Ваш ход — откройте ячейку!
            </span>
          ) : canSuggestCell ? (
            <span className="inline-flex items-center gap-1.5 text-sky-300">
              <Hand className="h-4 w-4" />
              Нажмите на ячейку, чтобы посоветовать капитану
            </span>
          ) : (
            <span className="text-blue-200/75">
              Ожидаем выбора команды...
            </span>
          )}
        </div>
      </div>

      {/* Desktop Widescreen Studio Grid (md+) */}
      <div className="hidden space-y-3 md:block">
        {snapshot.board.map((theme) => (
          <div
            key={theme.title}
            className="grid min-h-[84px] grid-cols-12 gap-3 lg:min-h-[98px]"
          >
            <div className="col-span-4 flex items-center rounded-2xl border-2 border-sky-400/35 bg-gradient-to-r from-[#14327d] via-[#0e2561] to-[#0b1d4d] px-6 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_6px_18px_rgba(4,9,26,0.65)]">
              <span className="text-lg font-extrabold leading-tight tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)] lg:text-2xl">
                {theme.title}
              </span>
            </div>

            <div className="col-span-8 grid grid-cols-5 gap-3">
              {theme.cells.map((cell) => {
                const isSuggested = suggestedSet.has(cell.cell_id);
                const isOpening = openingCellId === cell.cell_id;
                const interactive = !cell.played && (canOpenCell || canSuggestCell);

                return (
                  <button
                    key={cell.cell_id}
                    type="button"
                    disabled={cell.played || !interactive}
                    onClick={() => handleCellClick(cell.cell_id, cell.played)}
                    className={`relative flex min-h-[84px] flex-col items-center justify-center rounded-2xl border-2 transition-transform duration-75 lg:min-h-[98px] ${
                      cell.played
                        ? "cursor-default border-blue-950/50 bg-[#040a1c]/65 text-blue-950/30"
                        : isOpening
                          ? "scale-95 border-yellow-300 bg-gradient-to-b from-[#1a43a8] to-[#0d2259] text-yellow-200 shadow-[0_0_24px_rgba(253,224,71,0.45)]"
                          : interactive
                            ? "cursor-pointer border-amber-400/65 bg-gradient-to-b from-[#0f296b] to-[#081740] text-amber-300 shadow-[0_6px_20px_rgba(4,9,26,0.75)] hover:-translate-y-0.5 hover:border-yellow-300 hover:from-[#163994] hover:to-[#0c2059] hover:shadow-[0_0_22px_rgba(251,191,36,0.3)] active:scale-[0.98]"
                            : "cursor-default border-amber-400/35 bg-gradient-to-b from-[#0f296b] to-[#081740] text-amber-300/95 shadow-[0_4px_14px_rgba(4,9,26,0.65)]"
                    }`}
                  >
                    {!cell.played && (
                      <span className="text-2xl font-black tracking-tight tabular-nums text-amber-300 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)] sm:text-3xl lg:text-4xl">
                        {cell.price}
                      </span>
                    )}

                    {!cell.played && isSuggested && (
                      <span className="mt-1 rounded-full border border-sky-300/70 bg-sky-400/25 px-2.5 py-0.5 text-[11px] font-black text-sky-200">
                        Совет команды
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Mobile Compact Theme Cards (< md) */}
      <div className="space-y-3 md:hidden">
        {snapshot.board.map((theme) => (
          <div
            key={theme.title}
            className="rounded-2xl border border-sky-400/35 bg-gradient-to-b from-[#0e245c] to-[#061130] p-3.5 shadow-lg"
          >
            <h3 className="mb-3 text-base font-extrabold tracking-tight text-white">
              {theme.title}
            </h3>
            <div className="grid grid-cols-5 gap-2">
              {theme.cells.map((cell) => {
                const isSuggested = suggestedSet.has(cell.cell_id);
                const interactive = !cell.played && (canOpenCell || canSuggestCell);

                return (
                  <button
                    key={cell.cell_id}
                    type="button"
                    disabled={cell.played || !interactive}
                    onClick={() => handleCellClick(cell.cell_id, cell.played)}
                    className={`relative flex min-h-[54px] flex-col items-center justify-center rounded-xl border-2 px-1 text-center transition-transform duration-75 ${
                      cell.played
                        ? "border-blue-950/40 bg-[#040a1c]/60 text-blue-900/40"
                        : isSuggested
                          ? "border-sky-300 bg-sky-500/25 text-amber-300 shadow-[0_0_14px_rgba(56,189,248,0.3)] active:scale-[0.97]"
                          : interactive
                            ? "cursor-pointer border-amber-400/65 bg-gradient-to-b from-[#0f296b] to-[#081740] text-amber-300 active:scale-[0.97]"
                            : "border-amber-400/35 bg-gradient-to-b from-[#0f296b] to-[#081740] text-amber-300/90"
                    }`}
                  >
                    {!cell.played ? (
                      <>
                        <span className="text-base font-black tabular-nums text-amber-300">
                          {cell.price}
                        </span>
                        {isSuggested && (
                          <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-sky-300" />
                        )}
                      </>
                    ) : (
                      <span className="text-xs font-bold">—</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </motion.div>
  );
}
