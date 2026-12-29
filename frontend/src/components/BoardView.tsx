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
  // ROUND_INTRO: Cinematic Round Splash with Fanned-Out Themes
  // ---------------------------------------------------------------------------
  if (snapshot.phase === "ROUND_INTRO") {
    return (
      <div className="relative flex min-h-[70dvh] w-full flex-col items-center justify-center overflow-hidden px-4 py-8">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-1/2 left-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-600/20 blur-[130px]" />
          <div className="absolute top-1/3 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-amber-400/15 blur-[100px]" />
        </div>

        <motion.div
          initial={{ opacity: 0, scale: 0.85, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 200, damping: 20 }}
          className="relative z-10 mb-8 text-center"
        >
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/15 px-4 py-1.5 text-xs font-black tracking-[0.25em] text-amber-300 uppercase">
            <Tv className="h-4 w-4" />
            {snapshot.pack_title || "Своя Игра"}
          </div>
          <h1 className="bg-gradient-to-b from-amber-100 via-amber-400 to-yellow-600 bg-clip-text text-5xl font-black tracking-tight text-transparent drop-shadow-2xl sm:text-7xl">
            РАУНД {snapshot.round_number}
          </h1>
        </motion.div>

        <div className="relative z-10 grid w-full max-w-4xl grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {snapshot.board.map((theme, idx) => {
            const centerOffset = idx - (snapshot.board.length - 1) / 2;
            return (
              <motion.div
                key={theme.title}
                initial={{
                  opacity: 0,
                  y: 40,
                  rotate: centerOffset * 6,
                  scale: 0.88,
                }}
                animate={{
                  opacity: 1,
                  y: 0,
                  rotate: 0,
                  scale: 1,
                }}
                transition={{
                  type: "spring",
                  stiffness: 210,
                  damping: 20,
                  delay: 0.12 + idx * 0.09,
                }}
                className="flex min-h-[96px] flex-col items-center justify-center rounded-2xl border border-amber-400/35 bg-gradient-to-b from-blue-900/75 to-slate-950/90 p-4 text-center shadow-xl shadow-blue-950/70 backdrop-blur-xl"
              >
                <span className="mb-1 text-[10px] font-bold tracking-widest text-amber-400/80 uppercase">
                  Тема {idx + 1}
                </span>
                <span className="text-sm font-black text-white">
                  {theme.title}
                </span>
              </motion.div>
            );
          })}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // BOARD_SELECT: Adaptive Studio Board
  // ---------------------------------------------------------------------------
  const handleCellClick = (cellId: string, played: boolean) => {
    if (played) return;
    if (canOpenCell) {
      setOpeningCellId(cellId);
      sendAction({ type: "select_cell", cell_id: cellId });
      window.setTimeout(() => setOpeningCellId(null), 500);
    } else if (canSuggestCell) {
      sendAction({ type: "suggest_cell", cell_id: cellId });
    }
  };

  return (
    <div className="mx-auto w-full max-w-7xl space-y-4 px-2 py-3 sm:px-6 sm:py-5">
      {/* Selecting Team Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/15 bg-slate-900/75 px-4 py-3 shadow-lg backdrop-blur-xl">
        <div className="flex items-center gap-2.5">
          <span className="rounded-lg bg-blue-500/20 px-2.5 py-1 text-xs font-black tracking-wider text-blue-200 uppercase">
            Раунд {snapshot.round_number}
          </span>
          {selectingTeam ? (
            <div className="flex items-center gap-2 text-sm font-bold text-white">
              <span className="text-slate-400">Выбирает:</span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-black"
                style={{
                  borderColor: selectingTeam.color,
                  backgroundColor: `${selectingTeam.color}25`,
                  color: "#fff",
                }}
              >
                <Crown className="h-3.5 w-3.5 text-amber-400" />
                {selectingTeam.name}
              </span>
            </div>
          ) : (
            <span className="text-sm font-semibold text-slate-300">
              Выбор вопроса
            </span>
          )}
        </div>

        <div className="text-xs font-semibold">
          {canOpenCell ? (
            <span className="inline-flex items-center gap-1.5 text-amber-300">
              <Sparkles className="h-4 w-4" />
              Ваш ход — откройте ячейку!
            </span>
          ) : canSuggestCell ? (
            <span className="inline-flex items-center gap-1.5 text-cyan-300">
              <Hand className="h-4 w-4" />
              Нажмите на ячейку, чтобы посоветовать капитану
            </span>
          ) : (
            <span className="text-slate-400">
              Ожидаем выбора команды...
            </span>
          )}
        </div>
      </div>

      {/* Desktop Studio Grid (md+) */}
      <div className="hidden space-y-2.5 md:block">
        {snapshot.board.map((theme, themeIdx) => (
          <motion.div
            key={theme.title}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: themeIdx * 0.04 }}
            className="grid grid-cols-12 gap-2.5"
          >
            <div className="col-span-4 flex items-center rounded-2xl border border-blue-400/25 bg-gradient-to-r from-blue-950/90 to-slate-900/90 px-5 py-3 shadow-inner backdrop-blur-xl">
              <span className="text-base font-black tracking-tight text-blue-50 lg:text-lg">
                {theme.title}
              </span>
            </div>

            <div className="col-span-8 grid grid-cols-5 gap-2.5">
              {theme.cells.map((cell) => {
                const isSuggested = suggestedSet.has(cell.cell_id);
                const isOpening = openingCellId === cell.cell_id;
                const interactive = !cell.played && (canOpenCell || canSuggestCell);

                return (
                  <motion.button
                    key={cell.cell_id}
                    type="button"
                    disabled={cell.played || !interactive}
                    whileHover={interactive ? { scale: 1.04, y: -2 } : undefined}
                    whileTap={interactive ? { scale: 0.96 } : undefined}
                    animate={
                      isOpening
                        ? { scale: [1, 1.12, 0.95], opacity: [1, 1, 0.7] }
                        : undefined
                    }
                    onClick={() => handleCellClick(cell.cell_id, cell.played)}
                    className={`relative flex min-h-[68px] flex-col items-center justify-center rounded-2xl border transition ${
                      cell.played
                        ? "cursor-default border-white/5 bg-slate-950/35 text-slate-700"
                        : interactive
                          ? "cursor-pointer border-amber-400/45 bg-gradient-to-b from-blue-900/80 via-indigo-950/90 to-slate-950 text-amber-300 shadow-lg shadow-blue-950/60 hover:border-amber-300 hover:shadow-amber-500/20"
                          : "cursor-default border-blue-400/25 bg-gradient-to-b from-blue-950/70 to-slate-950/85 text-amber-300/90"
                    }`}
                  >
                    {!cell.played && (
                      <span className="text-xl font-black tracking-tight tabular-nums lg:text-2xl">
                        {cell.price}
                      </span>
                    )}

                    {!cell.played && isSuggested && (
                      <span className="mt-0.5 rounded-full border border-cyan-400/50 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-bold text-cyan-200">
                        Совет команды
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        ))}
      </div>

      {/* Mobile Compact Theme Cards (< md) */}
      <div className="space-y-3 md:hidden">
        {snapshot.board.map((theme) => (
          <div
            key={theme.title}
            className="rounded-2xl border border-blue-400/25 bg-slate-900/80 p-3 shadow-lg backdrop-blur-xl"
          >
            <h3 className="mb-2.5 text-sm font-black text-blue-50">
              {theme.title}
            </h3>
            <div className="grid grid-cols-5 gap-1.5">
              {theme.cells.map((cell) => {
                const isSuggested = suggestedSet.has(cell.cell_id);
                const interactive = !cell.played && (canOpenCell || canSuggestCell);

                return (
                  <motion.button
                    key={cell.cell_id}
                    type="button"
                    disabled={cell.played || !interactive}
                    whileTap={interactive ? { scale: 0.94 } : undefined}
                    onClick={() => handleCellClick(cell.cell_id, cell.played)}
                    className={`relative flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-1 text-center transition ${
                      cell.played
                        ? "border-white/5 bg-slate-950/40 text-slate-700"
                        : isSuggested
                          ? "border-cyan-400 bg-cyan-500/20 text-amber-200 shadow-md shadow-cyan-500/20"
                          : interactive
                            ? "cursor-pointer border-amber-400/50 bg-gradient-to-b from-blue-900/85 to-slate-950 text-amber-300"
                            : "border-blue-400/25 bg-slate-950/80 text-amber-300/85"
                    }`}
                  >
                    {!cell.played ? (
                      <>
                        <span className="text-xs font-black tabular-nums">
                          {cell.price}
                        </span>
                        {isSuggested && (
                          <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-cyan-400" />
                        )}
                      </>
                    ) : (
                      <span className="text-xs">—</span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
