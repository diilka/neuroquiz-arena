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
  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const isHost =
    me?.player_id === snapshot.host_player_id || me?.role === "host";
  const spoiler = snapshot.host_spoiler;

  const [spoilerOpen, setSpoilerOpen] = useState(true);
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
    <div className="fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-6rem)] flex-col gap-2 sm:max-w-lg">
      {/* Human Host Spoiler Card */}
      {spoiler && snapshot.settings.host_mode === "human" && (
        <div className="overflow-hidden rounded-2xl border border-amber-400/60 bg-[#06102b]/95 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => setSpoilerOpen((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 bg-[#0c1e4f] px-4 py-2.5 text-xs font-black tracking-wider text-amber-300 uppercase"
          >
            <span className="flex items-center gap-1.5">
              <Eye className="h-4 w-4" />
              Карточка ведущего
            </span>
            {spoilerOpen ? (
              <ChevronDown className="h-4 w-4" />
            ) : (
              <ChevronUp className="h-4 w-4" />
            )}
          </button>

          <AnimatePresence initial={false}>
            {spoilerOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="space-y-3 overflow-hidden p-4 text-sm"
              >
                {spoiler.full_question_text && (
                  <div className="rounded-xl border border-blue-400/25 bg-[#0c1e4f]/80 p-3">
                    <div className="mb-1 text-[11px] font-bold tracking-wider text-blue-300 uppercase">
                      Текст вопроса
                    </div>
                    <p className="text-sm leading-snug font-semibold text-white sm:text-base">
                      {spoiler.full_question_text}
                    </p>
                  </div>
                )}

                <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/40 p-3">
                  <div className="mb-0.5 text-[11px] font-bold tracking-wider text-emerald-300 uppercase">
                    Правильный ответ
                  </div>
                  <div className="text-lg font-black text-emerald-200 sm:text-xl">
                    {spoiler.answer}
                  </div>
                </div>

                {spoiler.accepted_answers.length > 0 && (
                  <div className="text-xs text-slate-200">
                    <span className="font-bold text-slate-400">Синонимы: </span>
                    {spoiler.accepted_answers.join(", ")}
                  </div>
                )}

                {spoiler.comment && (
                  <p className="text-xs text-slate-300">{spoiler.comment}</p>
                )}

                {Object.keys(spoiler.for_all_submissions).length > 0 && (
                  <div className="space-y-1 rounded-xl border border-blue-400/20 bg-[#0c1e4f]/70 p-2.5 text-xs">
                    <div className="font-bold text-sky-300">
                      Ответы команд:
                    </div>
                    {Object.entries(spoiler.for_all_submissions).map(
                      ([tid, ans]) => {
                        const t = snapshot.teams.find((x) => x.team_id === tid);
                        return (
                          <div key={tid} className="text-slate-100">
                            <span className="font-bold">
                              {t?.name ?? tid}:
                            </span>{" "}
                            {ans}
                          </div>
                        );
                      },
                    )}
                  </div>
                )}

                {Object.keys(spoiler.final_answers).length > 0 && (
                  <div className="space-y-1 rounded-xl border border-blue-400/20 bg-[#0c1e4f]/70 p-2.5 text-xs">
                    <div className="font-bold text-amber-300">
                      Финал (ставка / ответ):
                    </div>
                    {Object.entries(spoiler.final_answers).map(([tid, ans]) => {
                      const t = snapshot.teams.find((x) => x.team_id === tid);
                      const w = spoiler.final_wagers[tid] ?? 0;
                      return (
                        <div key={tid} className="text-slate-100">
                          <span className="font-bold">{t?.name ?? tid}</span> (
                          {w}): {ans}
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
                      className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-emerald-500 px-3 py-2 text-sm font-black text-slate-950 shadow-lg transition hover:bg-emerald-400 active:scale-[0.98]"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      ✅ ВЕРНО
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAction({ type: "judge_answer", is_correct: false })
                      }
                      className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-rose-500 px-3 py-2 text-sm font-black text-white shadow-lg transition hover:bg-rose-400 active:scale-[0.98]"
                    >
                      <XCircle className="h-5 w-5" />
                      ❌ НЕВЕРНО
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onAction({ type: "next_phase" })}
                  className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-blue-400/40 bg-blue-500/20 px-3 py-1.5 text-xs font-bold text-blue-100 transition hover:bg-blue-500/30"
                >
                  <StepForward className="h-4 w-4" />
                  Вопрос дочитан / Дальше
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Live Timings Popover */}
      <AnimatePresence>
        {isHost && timingsOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.12 }}
            className="space-y-3 rounded-2xl border border-amber-400/45 bg-[#06102b]/95 p-4 text-xs shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-sm font-black text-amber-300">
                <Clock className="h-4 w-4" />
                ⏱ Тайминги на лету
              </span>
              <span className="text-[11px] text-slate-400">
                Применяется сразу
              </span>
            </div>

            {/* Reading speed */}
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-300 uppercase">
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
                      className={`min-h-[34px] cursor-pointer rounded-xl border px-2 font-bold transition ${
                        active
                          ? "border-amber-400 bg-amber-400 text-slate-950"
                          : "border-blue-400/25 bg-[#0c1e4f] text-slate-200 hover:border-amber-400/50"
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
                <span className="font-mono text-sm font-black text-amber-300 tabular-nums">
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
                className="h-2 w-full cursor-pointer accent-amber-400"
              />
            </div>

            {/* Buzz window & Reveal time */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-bold text-slate-300">Окно кнопки</span>
                  <span className="font-mono font-black text-amber-300 tabular-nums">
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
                  className="h-2 w-full cursor-pointer accent-amber-400"
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-bold text-slate-300">Показ ответа</span>
                  <span className="font-mono font-black text-amber-300 tabular-nums">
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
                  className="h-2 w-full cursor-pointer accent-amber-400"
                />
              </div>
            </div>

            {/* Turn Mode Switcher */}
            <div>
              <div className="mb-1.5 text-[11px] font-bold text-slate-300 uppercase">
                Очерёдность выбора вопросов
              </div>
              <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                {[
                  {
                    mode: "by_turns" as const,
                    label: "🔄 По очереди команд (честный круг)",
                  },
                  {
                    mode: "classic" as const,
                    label: "🏆 Классика ТВ (выбирает угадавший)",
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
                          ? "border-amber-400 bg-amber-400 text-slate-950"
                          : "border-blue-400/25 bg-[#0c1e4f] text-slate-200 hover:border-amber-400/50"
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
            className="space-y-3 rounded-2xl border border-blue-400/30 bg-[#06102b]/95 p-3.5 text-xs shadow-2xl backdrop-blur-md"
          >
            <form onSubmit={handleOverrideScore} className="space-y-1.5">
              <div className="font-bold text-slate-300">
                Изменить счёт команды
              </div>
              <div className="flex gap-1.5">
                <select
                  value={effectiveScoreTeamId}
                  onChange={(e) => setScoreTeamId(e.target.value)}
                  className="min-h-[36px] flex-1 rounded-lg border border-blue-400/25 bg-[#0c1e4f] px-2 text-white"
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
                  className="min-h-[36px] w-20 rounded-lg border border-blue-400/25 bg-[#0c1e4f] px-2 font-mono text-white"
                />
                <button
                  type="submit"
                  className="min-h-[36px] rounded-lg bg-amber-400 px-3 font-bold text-slate-950"
                >
                  OK
                </button>
              </div>
            </form>

            <form onSubmit={handleMovePlayer} className="space-y-1.5">
              <div className="flex items-center gap-1 font-bold text-slate-300">
                <ArrowRightLeft className="h-3.5 w-3.5" />
                Перенести игрока
              </div>
              <div className="flex flex-wrap gap-1.5">
                <select
                  value={effectiveMovePlayerId}
                  onChange={(e) => setMovePlayerId(e.target.value)}
                  className="min-h-[36px] flex-1 rounded-lg border border-blue-400/25 bg-[#0c1e4f] px-2 text-white"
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
                  className="min-h-[36px] flex-1 rounded-lg border border-blue-400/25 bg-[#0c1e4f] px-2 text-white"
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
                  className="min-h-[36px] rounded-lg bg-blue-500 px-3 font-bold text-white"
                >
                  Перенести
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Compact Host Bar */}
      {isHost && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-amber-400/30 bg-[#06102b]/95 p-1.5 shadow-2xl backdrop-blur-md">
          <button
            type="button"
            onClick={() => onAction({ type: "toggle_pause" })}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0c1e4f] px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-[#132c6e]"
          >
            {snapshot.paused ? (
              <>
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                Продолжить
              </>
            ) : (
              <>
                <Pause className="h-3.5 w-3.5 text-amber-400" />
                Пауза
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onAction({ type: "host_skip_question" })}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#0c1e4f] px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-[#132c6e]"
          >
            <SkipForward className="h-3.5 w-3.5 text-sky-400" />
            Пропустить
          </button>

          <button
            type="button"
            onClick={() => {
              setTimingsOpen((v) => !v);
              setManageOpen(false);
            }}
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              timingsOpen
                ? "bg-amber-400 text-slate-950"
                : "bg-[#0c1e4f] text-amber-200 hover:bg-[#132c6e]"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            ⏱ Тайминги
          </button>

          <button
            type="button"
            onClick={() => {
              setManageOpen((v) => !v);
              setTimingsOpen(false);
            }}
            className={`inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              manageOpen
                ? "bg-blue-500 text-white"
                : "bg-[#0c1e4f] text-slate-100 hover:bg-[#132c6e]"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Управление
          </button>
        </div>
      )}
    </div>
  );
}
