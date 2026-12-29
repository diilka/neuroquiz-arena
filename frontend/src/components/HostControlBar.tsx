import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Pause,
  Play,
  SlidersHorizontal,
  SkipForward,
  StepForward,
  XCircle,
} from "lucide-react";
import type { ClientWsAction, PublicRoomSnapshot } from "../types/game";

export interface HostControlBarProps {
  snapshot: PublicRoomSnapshot;
  onAction: (a: ClientWsAction) => void;
}

export function HostControlBar({ snapshot, onAction }: HostControlBarProps) {
  const [spoilerOpen, setSpoilerOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1024 : false,
  );
  const [manageOpen, setManageOpen] = useState(false);
  const [timingsOpen, setTimingsOpen] = useState(false);

  const [scoreTeamId, setScoreTeamId] = useState<string>(
    snapshot.teams[0]?.team_id ?? "",
  );
  const [scoreValue, setScoreValue] = useState<string>("0");

  const [movePlayerId, setMovePlayerId] = useState<string>(
    snapshot.players[0]?.player_id ?? "",
  );
  const [moveTeamId, setMoveTeamId] = useState<string>("");

  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const isHost =
    me?.player_id === snapshot.host_player_id || me?.role === "host";
  const spoiler = snapshot.host_spoiler;

  if (!isHost && !spoiler) {
    return null;
  }

  const effectiveScoreTeamId =
    snapshot.teams.find((t) => t.team_id === scoreTeamId)?.team_id ??
    snapshot.teams[0]?.team_id ??
    "";
  const effectiveMovePlayerId =
    snapshot.players.find((p) => p.player_id === movePlayerId)?.player_id ??
    snapshot.players[0]?.player_id ??
    "";

  const handleOverrideScore = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(scoreValue, 10);
    if (!effectiveScoreTeamId || Number.isNaN(parsed)) return;
    onAction({
      type: "host_override_score",
      team_id: effectiveScoreTeamId,
      score: parsed,
    });
  };

  const handleMovePlayer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveMovePlayerId) return;
    onAction({
      type: "host_move_player",
      player_id: effectiveMovePlayerId,
      team_id: moveTeamId ? moveTeamId : null,
    });
  };

  const canJudgeNow =
    Boolean(spoiler) &&
    (snapshot.phase === "JUDGEMENT" ||
      snapshot.phase === "TEAM_ANSWER_INPUT" ||
      snapshot.phase === "SOLO_ANSWER_INPUT");

  return (
    <div className="relative flex items-center gap-1.5">
      {/* Human Host Spoiler Card Popover */}
      <AnimatePresence>
        {spoiler && snapshot.settings.host_mode === "human" && spoilerOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.14 }}
            className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] z-40 max-h-[70dvh] overflow-y-auto rounded-2xl border border-[#F5B841]/35 bg-[#0B101E]/95 shadow-2xl backdrop-blur-md sm:absolute sm:inset-x-auto sm:bottom-full sm:left-0 sm:mb-3 sm:w-[min(92vw,28rem)]"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] bg-[#10172A] px-4 py-2.5 text-xs font-bold tracking-wider text-[#F5B841] uppercase">
              <span className="flex items-center gap-2">
                <Eye className="h-4 w-4" />
                Карточка ведущего
              </span>
              <button
                type="button"
                onClick={() => setSpoilerOpen(false)}
                aria-label="Свернуть карточку ведущего"
                className="cursor-pointer rounded-lg p-1 text-[#F5B841] hover:bg-white/[0.08]"
              >
                <ChevronDown className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 p-4 text-sm">
              {spoiler.full_question_text && (
                <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-3">
                  <div className="typo-label mb-1 text-slate-400">
                    Текст вопроса
                  </div>
                  <p className="text-sm leading-snug font-semibold text-white sm:text-base">
                    {spoiler.full_question_text}
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 p-3">
                <div className="typo-label mb-0.5 text-[#10B981]">
                  Правильный ответ
                </div>
                <div className="text-lg font-extrabold text-emerald-100 sm:text-xl">
                  {spoiler.answer}
                </div>
              </div>

              {spoiler.accepted_answers.length > 0 && (
                <div className="text-xs text-slate-300">
                  <span className="font-bold text-slate-400">Синонимы: </span>
                  {spoiler.accepted_answers.join(", ")}
                </div>
              )}

              {spoiler.comment && (
                <p className="text-xs text-slate-400">{spoiler.comment}</p>
              )}

              {Object.keys(spoiler.for_all_submissions).length > 0 && (
                <div className="space-y-1 rounded-xl border border-white/[0.08] bg-[#10172A]/80 p-3 text-xs">
                  <div className="typo-label text-[#3B82F6]">
                    Ответы команд
                  </div>
                  {Object.entries(spoiler.for_all_submissions).map(
                    ([tid, ans]) => {
                      const t = snapshot.teams.find((x) => x.team_id === tid);
                      return (
                        <div key={tid} className="text-slate-100">
                          <span className="font-bold">{t?.name ?? tid}:</span>{" "}
                          {ans}
                        </div>
                      );
                    },
                  )}
                </div>
              )}

              {Object.keys(spoiler.final_answers).length > 0 && (
                <div className="space-y-1 rounded-xl border border-white/[0.08] bg-[#10172A]/80 p-3 text-xs">
                  <div className="typo-label text-[#F5B841]">
                    Финал (ставка / ответ)
                  </div>
                  {Object.entries(spoiler.final_answers).map(([tid, ans]) => {
                    const t = snapshot.teams.find((x) => x.team_id === tid);
                    const w = spoiler.final_wagers[tid] ?? 0;
                    return (
                      <div key={tid} className="text-slate-100">
                        <span className="font-bold">{t?.name ?? tid}</span> (
                        <span className="font-mono tabular-nums">{w}</span>):{" "}
                        {ans}
                      </div>
                    );
                  })}
                </div>
              )}

              {canJudgeNow && (
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      onAction({ type: "judge_answer", is_correct: true })
                    }
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#10B981] px-3 py-2 text-xs font-extrabold text-[#05070E] shadow-lg transition hover:brightness-105 active:scale-[0.98]"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    ВЕРНО
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onAction({ type: "judge_answer", is_correct: false })
                    }
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F43F5E] px-3 py-2 text-xs font-extrabold text-white shadow-lg transition hover:brightness-105 active:scale-[0.98]"
                  >
                    <XCircle className="h-4 w-4" />
                    НЕВЕРНО
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => onAction({ type: "next_phase" })}
                className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-3 py-1.5 text-xs font-bold text-blue-100 transition hover:bg-[#3B82F6]/25"
              >
                <StepForward className="h-4 w-4" />
                Вопрос дочитан / Дальше
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Live Timings Popover */}
      <AnimatePresence>
        {isHost && timingsOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] z-40 max-h-[70dvh] space-y-3 overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0B101E]/95 p-4 text-xs shadow-2xl backdrop-blur-md sm:absolute sm:inset-x-auto sm:bottom-full sm:left-0 sm:mb-3 sm:w-[min(92vw,28rem)]"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-bold text-[#F5B841]">
                <Clock className="h-4 w-4" />
                Тайминги на лету
              </span>
              <span className="text-[11px] text-slate-400">
                Применяется сразу
              </span>
            </div>

            {/* Reading speed */}
            <div>
              <div className="typo-label mb-1.5 text-slate-400">
                Скорость чтения текста
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {[
                  { wpm: 80, label: "80 сл/м" },
                  { wpm: 105, label: "105 сл/м" },
                  { wpm: 145, label: "145 сл/м" },
                  { wpm: 600, label: "Весь сразу" },
                ].map((opt) => {
                  const active = snapshot.settings.reading_wpm === opt.wpm;
                  return (
                    <button
                      key={opt.wpm}
                      type="button"
                      onClick={() =>
                        onAction({
                          type: "update_settings",
                          settings: { reading_wpm: opt.wpm },
                        })
                      }
                      className={`min-h-[36px] cursor-pointer rounded-xl border px-2 font-bold transition ${
                        active
                          ? "border-[#F5B841] bg-[#F5B841] text-[#05070E]"
                          : "border-white/[0.08] bg-[#10172A] text-slate-200 hover:border-[#F5B841]/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Answer time */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-bold text-slate-300">Время на ответ</span>
                <span className="font-mono text-sm font-extrabold text-[#F5B841] tabular-nums">
                  {snapshot.settings.answer_time_sec} с
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={60}
                step={5}
                value={snapshot.settings.answer_time_sec}
                onChange={(e) =>
                  onAction({
                    type: "update_settings",
                    settings: { answer_time_sec: Number(e.target.value) },
                  })
                }
                aria-label="Время на ответ"
                className="h-2 w-full cursor-pointer accent-[#F5B841]"
              />
            </div>

            {/* Buzz window & Reveal time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-bold text-slate-300">Окно кнопки</span>
                  <span className="font-mono font-extrabold text-[#F5B841] tabular-nums">
                    {snapshot.settings.buzz_window_sec}с
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={20}
                  step={1}
                  value={snapshot.settings.buzz_window_sec}
                  onChange={(e) =>
                    onAction({
                      type: "update_settings",
                      settings: { buzz_window_sec: Number(e.target.value) },
                    })
                  }
                  aria-label="Окно кнопки Жмяк"
                  className="h-2 w-full cursor-pointer accent-[#F5B841]"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-bold text-slate-300">Показ ответа</span>
                  <span className="font-mono font-extrabold text-[#F5B841] tabular-nums">
                    {snapshot.settings.reveal_time_sec}с
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={15}
                  step={1}
                  value={snapshot.settings.reveal_time_sec}
                  onChange={(e) =>
                    onAction({
                      type: "update_settings",
                      settings: { reveal_time_sec: Number(e.target.value) },
                    })
                  }
                  aria-label="Время показа ответа"
                  className="h-2 w-full cursor-pointer accent-[#F5B841]"
                />
              </div>
            </div>

            {/* Turn Mode Switcher */}
            <div>
              <div className="typo-label mb-1.5 text-slate-400">
                Очерёдность выбора вопросов
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {[
                  {
                    mode: "by_turns" as const,
                    label: "По очереди команд (честный круг)",
                  },
                  {
                    mode: "classic" as const,
                    label: "Классика ТВ (выбирает угадавший)",
                  },
                ].map((opt) => {
                  const active =
                    (snapshot.settings.turn_mode ?? "by_turns") === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() =>
                        onAction({
                          type: "update_settings",
                          settings: { turn_mode: opt.mode },
                        })
                      }
                      className={`min-h-[36px] cursor-pointer rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                        active
                          ? "border-[#F5B841] bg-[#F5B841] text-[#05070E]"
                          : "border-white/[0.08] bg-[#10172A] text-slate-200 hover:border-[#F5B841]/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Manage Popover (Score & Move Player) */}
      <AnimatePresence>
        {isHost && manageOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.12 }}
            className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] z-40 max-h-[70dvh] space-y-3 overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#0B101E]/95 p-4 text-xs shadow-2xl backdrop-blur-md sm:absolute sm:inset-x-auto sm:bottom-full sm:left-0 sm:mb-3 sm:w-[min(92vw,28rem)]"
          >
            <form onSubmit={handleOverrideScore} className="space-y-1.5">
              <div className="typo-label text-slate-400">
                Изменить счёт команды
              </div>
              <div className="flex gap-2">
                <select
                  value={effectiveScoreTeamId}
                  onChange={(e) => setScoreTeamId(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-xl border border-white/[0.08] bg-[#10172A] px-2.5 text-white focus:border-[#F5B841] focus:outline-none"
                >
                  {snapshot.teams.map((t) => (
                    <option key={t.team_id} value={t.team_id}>
                      {t.name} ({t.score})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={scoreValue}
                  onChange={(e) => setScoreValue(e.target.value)}
                  className="min-h-[38px] w-20 rounded-xl border border-white/[0.08] bg-[#10172A] px-2.5 font-mono text-white tabular-nums focus:border-[#F5B841] focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[38px] cursor-pointer rounded-xl bg-[#F5B841] px-3.5 font-extrabold text-[#05070E] transition hover:brightness-105"
                >
                  OK
                </button>
              </div>
            </form>

            <form onSubmit={handleMovePlayer} className="space-y-1.5">
              <div className="typo-label flex items-center gap-1.5 text-slate-400">
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Перенести игрока
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={effectiveMovePlayerId}
                  onChange={(e) => setMovePlayerId(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-xl border border-white/[0.08] bg-[#10172A] px-2.5 text-white focus:border-[#F5B841] focus:outline-none"
                >
                  {snapshot.players.map((p) => (
                    <option key={p.player_id} value={p.player_id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <select
                  value={moveTeamId}
                  onChange={(e) => setMoveTeamId(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-xl border border-white/[0.08] bg-[#10172A] px-2.5 text-white focus:border-[#F5B841] focus:outline-none"
                >
                  <option value="">Наблюдатель</option>
                  {snapshot.teams.map((t) => (
                    <option key={t.team_id} value={t.team_id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="min-h-[38px] cursor-pointer rounded-xl bg-[#3B82F6] px-3.5 font-bold text-white transition hover:brightness-110"
                >
                  Перенести
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Monolithic Host Dock */}
      <div className="flex items-center gap-1.5">
        {spoiler && snapshot.settings.host_mode === "human" && (
          <button
            type="button"
            onClick={() => {
              setSpoilerOpen((v) => !v);
              setTimingsOpen(false);
              setManageOpen(false);
            }}
            title="Карточка ведущего"
            aria-label="Карточка ведущего"
            className={`relative inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition sm:px-3 ${
              spoilerOpen
                ? "border-[#F5B841] bg-[#F5B841] text-[#05070E]"
                : "border-[#F5B841]/40 bg-[#10172A] text-[#F5B841] hover:border-[#F5B841]"
            }`}
          >
            {spoilerOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
            <Eye className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Карточка</span>
            {canJudgeNow && !spoilerOpen && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 animate-ping rounded-full bg-[#10B981]" />
            )}
          </button>
        )}

        {isHost && (
          <>
            <button
              type="button"
              onClick={() => onAction({ type: "toggle_pause" })}
              title={snapshot.paused ? "Продолжить" : "Пауза"}
              aria-label={snapshot.paused ? "Продолжить" : "Пауза"}
              className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.06] bg-[#10172A] px-2.5 py-1.5 text-xs font-bold text-slate-100 transition hover:border-white/[0.14] hover:bg-[#162038] sm:px-3"
            >
              {snapshot.paused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-[#10B981]" />
                  <span className="hidden sm:inline">Продолжить</span>
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-[#F5B841]" />
                  <span className="hidden sm:inline">Пауза</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onAction({ type: "host_skip_question" })}
              title="Пропустить вопрос"
              aria-label="Пропустить вопрос"
              className="inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.06] bg-[#10172A] px-2.5 py-1.5 text-xs font-bold text-slate-100 transition hover:border-white/[0.14] hover:bg-[#162038] sm:px-3"
            >
              <SkipForward className="h-3.5 w-3.5 text-[#3B82F6]" />
              <span className="hidden sm:inline">Пропустить</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setTimingsOpen((v) => !v);
                setManageOpen(false);
              }}
              title="Тайминги на лету"
              aria-label="Тайминги на лету"
              className={`inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition sm:px-3 ${
                timingsOpen
                  ? "border-[#F5B841] bg-[#F5B841] text-[#05070E]"
                  : "border-white/[0.06] bg-[#10172A] text-slate-200 hover:border-[#F5B841]/40"
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Тайминги</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setManageOpen((v) => !v);
                setTimingsOpen(false);
              }}
              title="Управление счётом и игроками"
              aria-label="Управление счётом и игроками"
              className={`inline-flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition sm:px-3 ${
                manageOpen
                  ? "border-[#3B82F6] bg-[#3B82F6] text-white"
                  : "border-white/[0.06] bg-[#10172A] text-slate-200 hover:border-[#3B82F6]/40"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Управление</span>
            </button>
          </>
        )}
      </div>
    </div>
  );
}
