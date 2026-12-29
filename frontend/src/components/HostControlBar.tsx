import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  const me = snapshot.players.find((p) => p.player_id === snapshot.you_player_id);
  const isHost =
    me?.player_id === snapshot.host_player_id || me?.role === "host";
  const spoiler = snapshot.host_spoiler;

  const [spoilerOpen, setSpoilerOpen] = useState(true);
  const [manageOpen, setManageOpen] = useState(false);

  const [scoreTeamId, setScoreTeamId] = useState<string>(
    snapshot.teams[0]?.team_id ?? ""
  );
  const [scoreValue, setScoreValue] = useState<string>("0");

  const [movePlayerId, setMovePlayerId] = useState<string>(
    snapshot.players[0]?.player_id ?? ""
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
    <div className="fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-6rem)] flex-col gap-2 sm:max-w-md">
      {/* Human Host Spoiler Card */}
      {spoiler && snapshot.settings.host_mode === "human" && (
        <div className="overflow-hidden rounded-2xl border border-amber-400/50 bg-[#111930]/95 shadow-2xl backdrop-blur-xl">
          <button
            type="button"
            onClick={() => setSpoilerOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 bg-amber-500/15 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-amber-300"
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
                className="space-y-2.5 overflow-hidden p-3.5 text-xs"
              >
                <div>
                  <span className="font-bold text-slate-400">Ответ: </span>
                  <span className="text-sm font-black text-emerald-300">
                    {spoiler.answer}
                  </span>
                </div>

                {spoiler.accepted_answers.length > 0 && (
                  <div className="text-slate-300">
                    <span className="font-bold text-slate-400">Синонимы: </span>
                    {spoiler.accepted_answers.join(", ")}
                  </div>
                )}

                {spoiler.comment && (
                  <p className="text-slate-300">{spoiler.comment}</p>
                )}

                {Object.keys(spoiler.for_all_submissions).length > 0 && (
                  <div className="space-y-1 rounded-xl border border-slate-700/60 bg-slate-900/80 p-2">
                    <div className="font-bold text-sky-300">
                      Ответы команд:
                    </div>
                    {Object.entries(spoiler.for_all_submissions).map(
                      ([tid, ans]) => {
                        const t = snapshot.teams.find((x) => x.team_id === tid);
                        return (
                          <div key={tid} className="text-slate-200">
                            <span className="font-bold">
                              {t?.name ?? tid}:
                            </span>{" "}
                            {ans}
                          </div>
                        );
                      }
                    )}
                  </div>
                )}

                {Object.keys(spoiler.final_answers).length > 0 && (
                  <div className="space-y-1 rounded-xl border border-slate-700/60 bg-slate-900/80 p-2">
                    <div className="font-bold text-amber-300">
                      Финал (ставка / ответ):
                    </div>
                    {Object.entries(spoiler.final_answers).map(([tid, ans]) => {
                      const t = snapshot.teams.find((x) => x.team_id === tid);
                      const w = spoiler.final_wagers[tid] ?? 0;
                      return (
                        <div key={tid} className="text-slate-200">
                          <span className="font-bold">{t?.name ?? tid}</span> (
                          {w}): {ans}
                        </div>
                      );
                    })}
                  </div>
                )}

                {canJudgeNow && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        onAction({ type: "judge_answer", is_correct: true })
                      }
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-black text-slate-950 hover:bg-emerald-400"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Засчитать (+)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onAction({ type: "judge_answer", is_correct: false })
                      }
                      className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-rose-500 px-3 py-2 text-xs font-black text-white hover:bg-rose-400"
                    >
                      <XCircle className="h-4 w-4" />
                      Неверно (-)
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => onAction({ type: "next_phase" })}
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-blue-400/40 bg-blue-500/20 px-3 py-1.5 text-xs font-bold text-blue-200 hover:bg-blue-500/30"
                >
                  <StepForward className="h-4 w-4" />
                  Вопрос дочитан / Дальше
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Manage Popover (Score & Move Player) */}
      <AnimatePresence>
        {isHost && manageOpen && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="space-y-3 rounded-2xl border border-slate-700 bg-[#0f172a]/95 p-3.5 text-xs shadow-2xl backdrop-blur-xl"
          >
            <form onSubmit={handleOverrideScore} className="space-y-1.5">
              <div className="font-bold text-slate-300">
                Изменить счёт команды
              </div>
              <div className="flex gap-1.5">
                <select
                  value={effectiveScoreTeamId}
                  onChange={(e) => setScoreTeamId(e.target.value)}
                  className="min-h-[36px] flex-1 rounded-lg border border-slate-700 bg-[#070b19] px-2 text-white"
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
                  className="min-h-[36px] w-20 rounded-lg border border-slate-700 bg-[#070b19] px-2 font-mono text-white"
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
                  className="min-h-[36px] flex-1 rounded-lg border border-slate-700 bg-[#070b19] px-2 text-white"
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
                  className="min-h-[36px] flex-1 rounded-lg border border-slate-700 bg-[#070b19] px-2 text-white"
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
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-700/80 bg-[#0f172a]/95 p-1.5 shadow-2xl backdrop-blur-xl">
          <button
            type="button"
            onClick={() => onAction({ type: "toggle_pause" })}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-slate-700"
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
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:bg-slate-700"
          >
            <SkipForward className="h-3.5 w-3.5 text-sky-400" />
            Пропустить
          </button>

          <button
            type="button"
            onClick={() => setManageOpen((v) => !v)}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
              manageOpen
                ? "bg-blue-500 text-white"
                : "bg-slate-800 text-slate-100 hover:bg-slate-700"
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
