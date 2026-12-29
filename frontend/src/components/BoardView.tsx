import { useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Crown, Hand, Sparkles, Tv } from "lucide-react";
import { useGameStore } from "../store/useGameStore";
import { ShinyText, SpotlightCard } from "./reactbits";

gsap.registerPlugin(useGSAP);

export function BoardView() {
  const snapshot = useGameStore((s) => s.snapshot);
  const playerId = useGameStore((s) => s.playerId);
  const sendAction = useGameStore((s) => s.sendAction);
  const [openingCellId, setOpeningCellId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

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

  const nextTeam = useMemo(() => {
    if (!snapshot || snapshot.teams.length < 2 || !selectingTeam) return null;
    const idx = snapshot.teams.findIndex(
      (t) => t.team_id === selectingTeam.team_id,
    );
    if (idx === -1) return null;
    return snapshot.teams[(idx + 1) % snapshot.teams.length] ?? null;
  }, [snapshot, selectingTeam]);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root) return;
      const cells = root.querySelectorAll(".board-cell");
      if (cells.length === 0) return;

      gsap.fromTo(
        cells,
        { autoAlpha: 0, y: 10, scale: 0.97 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.32,
          stagger: { amount: 0.22, grid: "auto", from: "start" },
          ease: "power3.out",
          clearProps: "transform",
        },
      );
    },
    {
      scope: containerRef,
      dependencies: [snapshot?.phase, snapshot?.round_number],
    },
  );

  if (!snapshot) return null;

  const isHost = playerId === snapshot.host_player_id;
  const isMySelectingTeam = Boolean(
    me?.team_id && me.team_id === snapshot.selecting_team_id,
  );
  const canOpenCell =
    snapshot.can_select_cell ??
    (isMySelectingTeam || (isHost && snapshot.settings.host_mode === "human"));
  const canSuggestCell = isMySelectingTeam && !canOpenCell;

  const suggestedSet = new Set(selectingTeam?.suggested_cells ?? []);

  const handleCellClick = (cellId: string, played: boolean) => {
    if (played) return;
    if (canOpenCell) {
      setOpeningCellId(cellId);
      sendAction({ type: "select_cell", cell_id: cellId });
      window.setTimeout(() => setOpeningCellId(null), 260);
    } else if (canSuggestCell) {
      sendAction({ type: "suggest_cell", cell_id: cellId });
    }
  };

  // ---------------------------------------------------------------------------
  // ROUND_INTRO: Obsidian Studio Round Splash
  // ---------------------------------------------------------------------------
  if (snapshot.phase === "ROUND_INTRO") {
    return (
      <div
        ref={containerRef}
        className="tv-gpu relative flex min-h-[70dvh] w-full flex-col items-center justify-center overflow-hidden px-4 py-8"
      >
        <div className="relative z-10 mb-10 text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#F5B841]/35 bg-[#0B101E]/90 px-5 py-2 backdrop-blur-md">
            <Tv className="h-4 w-4 text-[#F5B841]" />
            <span className="typo-label text-[#F5B841]">
              {snapshot.pack_title || "Своя Игра"}
            </span>
          </div>
          <h1 className="typo-display text-white">
            <ShinyText
              text={`РАУНД ${snapshot.round_number}`}
              speed={3.5}
              className="typo-display"
            />
          </h1>
        </div>

        <div className="relative z-10 grid w-full max-w-6xl grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {snapshot.board.map((theme, idx) => (
            <SpotlightCard
              key={theme.title}
              spotlightColor="rgba(245, 184, 65, 0.18)"
              borderColor="rgba(245, 184, 65, 0.45)"
              className="board-cell min-h-[124px] p-5"
            >
              <div className="flex h-full flex-col items-center justify-center text-center">
                <span className="typo-label mb-2 text-[#3B82F6]">
                  Тема {idx + 1}
                </span>
                <span className="typo-title text-white">{theme.title}</span>
              </div>
            </SpotlightCard>
          ))}
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // BOARD_SELECT: Monolithic 5x5 Obsidian Studio Board
  // ---------------------------------------------------------------------------
  return (
    <div
      ref={containerRef}
      className="tv-gpu mx-auto flex h-full min-h-0 w-full max-w-7xl flex-col gap-2.5 px-1 py-1 sm:px-3 sm:py-1.5"
    >
      {/* Selecting Team Studio Banner */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-[#0B101E]/95 px-4 py-2.5 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="typo-label rounded-lg border border-white/[0.08] bg-[#10172A] px-3 py-1.5 text-slate-300">
            Раунд {snapshot.round_number}
          </span>
          {selectingTeam ? (
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
              <span className="typo-label text-[#F5B841]">ХОД:</span>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-sm font-extrabold"
                style={{
                  borderColor: selectingTeam.color,
                  backgroundColor: `${selectingTeam.color}24`,
                  color: "#f8fafc",
                }}
              >
                <Crown className="h-3.5 w-3.5 text-[#F5B841]" />
                {selectingTeam.name}
              </span>
              {snapshot.settings.turn_mode === "by_turns" && nextTeam && (
                <span className="hidden items-center gap-1 text-xs font-medium text-slate-400 sm:inline-flex">
                  → Далее:{" "}
                  <strong className="text-slate-200">{nextTeam.name}</strong>
                </span>
              )}
            </div>
          ) : (
            <span className="text-sm font-bold text-slate-200">
              Выбор вопроса
            </span>
          )}
        </div>

        <div className="text-xs font-semibold sm:text-sm">
          {canOpenCell ? (
            <span className="inline-flex items-center gap-1.5 text-[#F5B841]">
              <Sparkles className="h-4 w-4" />
              <ShinyText
                text="Ваш ход — откройте ячейку!"
                speed={4}
                className="font-bold"
              />
            </span>
          ) : canSuggestCell ? (
            <span className="inline-flex items-center gap-1.5 text-[#3B82F6]">
              <Hand className="h-4 w-4" />
              Нажмите на ячейку, чтобы посоветовать команде
            </span>
          ) : (
            <span className="text-slate-400">Ожидаем выбора команды...</span>
          )}
        </div>
      </div>

      {/* Desktop Widescreen Studio Grid (md+) — 100dvh Zero-Scroll */}
      <div
        className="hidden min-h-0 flex-1 grid-rows-5 gap-2 md:grid"
        style={{
          gridTemplateRows: `repeat(${Math.max(1, snapshot.board.length)}, minmax(0, 1fr))`,
        }}
      >
        {snapshot.board.map((theme) => (
          <div key={theme.title} className="grid min-h-0 grid-cols-12 gap-2">
            <div className="col-span-4 flex min-h-0 items-center rounded-2xl border border-white/[0.08] bg-[#0B101E] px-5 py-2 shadow-sm">
              <span className="typo-title line-clamp-2 text-white">
                {theme.title}
              </span>
            </div>

            <div className="col-span-8 grid min-h-0 grid-cols-5 gap-2">
              {theme.cells.map((cell) => {
                const isSuggested = suggestedSet.has(cell.cell_id);
                const isOpening = openingCellId === cell.cell_id;
                const interactive =
                  !cell.played && (canOpenCell || canSuggestCell);

                if (cell.played) {
                  return (
                    <div
                      key={cell.cell_id}
                      aria-hidden="true"
                      className="board-cell h-full min-h-0 rounded-2xl border border-white/[0.03] bg-[#070A13]/60"
                    />
                  );
                }

                return (
                  <button
                    key={cell.cell_id}
                    type="button"
                    disabled={!interactive}
                    onClick={() => handleCellClick(cell.cell_id, cell.played)}
                    className={`board-cell group relative h-full min-h-0 w-full rounded-2xl text-center transition-transform duration-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F5B841]/70 ${
                      interactive
                        ? "cursor-pointer hover:-translate-y-0.5 active:scale-[0.97]"
                        : "cursor-default"
                    } ${isOpening ? "scale-[0.96]" : ""}`}
                  >
                    <SpotlightCard
                      spotlightColor="rgba(245, 184, 65, 0.18)"
                      borderColor={
                        isOpening
                          ? "rgba(245, 184, 65, 0.9)"
                          : "rgba(245, 184, 65, 0.45)"
                      }
                      className={`h-full w-full ${
                        isOpening
                          ? "border-[#F5B841]/80 bg-[#10172A] shadow-[0_0_24px_rgba(245,184,65,0.28)]"
                          : isSuggested
                            ? "border-[#3B82F6]/60 bg-[#0B101E]"
                            : "bg-[#0B101E]"
                      }`}
                    >
                      <div className="flex h-full w-full flex-col items-center justify-center px-2">
                        <span className="typo-board-price text-[#F5B841] transition-transform duration-150 group-hover:scale-105">
                          {cell.price}
                        </span>
                        {isSuggested && (
                          <span className="typo-label mt-1 rounded-full border border-[#3B82F6]/50 bg-[#3B82F6]/15 px-2 py-0.5 text-[10px] text-[#3B82F6]">
                            Совет
                          </span>
                        )}
                      </div>
                    </SpotlightCard>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Mobile Compact Theme Cards (< md) */}
      <div className="space-y-2.5 md:hidden">
        {snapshot.board.map((theme) => (
          <div
            key={theme.title}
            className="rounded-2xl border border-white/[0.08] bg-[#0B101E] p-3 sm:p-3.5"
          >
            <h3 className="typo-title mb-2.5 text-white">{theme.title}</h3>
            <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
              {theme.cells.map((cell) => {
                const isSuggested = suggestedSet.has(cell.cell_id);
                const interactive =
                  !cell.played && (canOpenCell || canSuggestCell);

                if (cell.played) {
                  return (
                    <div
                      key={cell.cell_id}
                      className="board-cell flex min-h-[48px] items-center justify-center rounded-xl border border-white/[0.03] bg-[#070A13]/60 text-xs font-bold text-slate-700"
                    >
                      —
                    </div>
                  );
                }

                return (
                  <button
                    key={cell.cell_id}
                    type="button"
                    disabled={!interactive}
                    onClick={() => handleCellClick(cell.cell_id, cell.played)}
                    className={`board-cell flex min-h-[48px] flex-col items-center justify-center rounded-xl border px-1 text-center transition-transform duration-75 ${
                      isSuggested
                        ? "border-[#3B82F6]/70 bg-[#10172A] text-[#F5B841] active:scale-[0.97]"
                        : interactive
                          ? "cursor-pointer border-white/[0.08] bg-[#10172A] text-[#F5B841] hover:border-[#F5B841]/50 active:scale-[0.97]"
                          : "border-white/[0.06] bg-[#0B101E] text-[#F5B841]/80"
                    }`}
                  >
                    <span className="font-mono text-sm font-extrabold tabular-nums text-[#F5B841] sm:text-base">
                      {cell.price}
                    </span>
                    {isSuggested && (
                      <span className="mt-0.5 h-1.5 w-1.5 rounded-full bg-[#3B82F6]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
