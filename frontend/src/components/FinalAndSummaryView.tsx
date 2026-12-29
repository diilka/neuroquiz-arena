import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import confetti from "canvas-confetti";
import {
  Award,
  Brain,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  Lock,
  RotateCcw,
  Send,
  Trophy,
  XCircle,
  Zap,
} from "lucide-react";
import type { ClientWsAction, PublicRoomSnapshot } from "../types/game";

export interface FinalAndSummaryViewProps {
  snapshot: PublicRoomSnapshot;
  remainingSec: number;
  onAction: (a: ClientWsAction) => void;
  onExportPack?: () => void;
}

export function FinalAndSummaryView({
  snapshot,
  remainingSec,
  onAction,
  onExportPack,
}: FinalAndSummaryViewProps) {
  const me = snapshot.players.find((p) => p.player_id === snapshot.you_player_id);
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;
  const isHost =
    me?.player_id === snapshot.host_player_id || me?.role === "host";

  const finalState = snapshot.final_state;

  const [wager, setWager] = useState<number>(1);
  const [finalAnswer, setFinalAnswer] = useState<string>("");

  useEffect(() => {
    if (snapshot.phase !== "MATCH_SUMMARY") return;
    try {
      confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.6 },
      });
    } catch {
      // Ignore confetti failures in non-browser/headless environments
    }
  }, [snapshot.phase]);

  if (snapshot.phase === "FINAL_ELIMINATION" && finalState) {
    const elimTeam = snapshot.teams.find(
      (t) => t.team_id === finalState.eliminating_team_id
    );
    const isMyTurn = myTeam?.team_id === finalState.eliminating_team_id;

    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-5 rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#131c31] to-[#0a1020] p-5 shadow-2xl sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-amber-300 sm:text-2xl">
              ФИНАЛ: ВЫЧЁРКИВАНИЕ ТЕМ
            </h2>
            <p className="text-sm text-slate-300">
              {isMyTurn ? (
                <span className="font-bold text-emerald-300">
                  Ваш ход — выберите нелюбимую тему, чтобы убрать её!
                </span>
              ) : (
                <>
                  Выбирает команда{" "}
                  <span className="font-bold text-white">
                    {elimTeam?.name ?? "..."}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 font-mono text-sm font-bold text-slate-200">
            <Clock className="h-4 w-4 text-amber-400" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {finalState.themes.map((theme) => {
            const clickable = isMyTurn && !theme.eliminated;
            return (
              <motion.button
                key={theme.id}
                type="button"
                disabled={!clickable}
                whileTap={clickable ? { scale: 0.98 } : undefined}
                onClick={() =>
                  clickable &&
                  onAction({
                    type: "final_eliminate_theme",
                    theme_id: theme.id,
                  })
                }
                className={`relative flex min-h-[68px] items-center justify-between rounded-2xl border px-4 py-3.5 text-left transition ${
                  theme.eliminated
                    ? "border-slate-800 bg-slate-900/40 text-slate-500 line-through opacity-50"
                    : clickable
                      ? "border-amber-400/50 bg-slate-900/85 text-white hover:border-rose-400 hover:bg-rose-500/15"
                      : "border-slate-700/70 bg-slate-900/80 text-slate-200"
                }`}
              >
                <span className="text-base font-bold">{theme.title}</span>
                {theme.eliminated && (
                  <XCircle className="h-5 w-5 shrink-0 text-slate-600" />
                )}
              </motion.button>
            );
          })}
        </div>
      </motion.section>
    );
  }

  if (snapshot.phase === "FINAL_WAGER" && finalState) {
    const canWager = Boolean(myTeam && myTeam.score > 0);
    const maxScore = myTeam?.score ?? 1;
    const clampedWager = Math.max(1, Math.min(maxScore, wager));

    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-5 rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#131c31] to-[#0a1020] p-5 shadow-2xl sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Финальная тема
            </span>
            <h2 className="text-xl font-black text-white sm:text-2xl">
              {finalState.active_theme_title ?? "Финал"}
            </h2>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 font-mono text-sm font-bold text-slate-200">
            <Clock className="h-4 w-4 text-amber-400" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {snapshot.teams.map((t) => (
            <span
              key={t.team_id}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                t.final_wager_submitted
                  ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                  : "border-slate-700 bg-slate-900/70 text-slate-300"
              }`}
            >
              {t.final_wager_submitted ? (
                <Lock className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-slate-400" />
              )}
              {t.name}
            </span>
          ))}
        </div>

        {canWager && myTeam ? (
          myTeam.final_wager_submitted ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-5 text-base font-bold text-emerald-200">
              <Lock className="h-5 w-5" />
              Ставка принята 🔒 Ожидаем остальные команды...
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-slate-700/70 bg-slate-900/80 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-300">
                  Ваша тайная ставка (1 .. {maxScore}):
                </span>
                <span className="font-mono text-2xl font-black text-amber-300">
                  {clampedWager}
                </span>
              </div>

              <input
                type="range"
                min={1}
                max={maxScore}
                value={clampedWager}
                onChange={(e) => setWager(Number(e.target.value))}
                className="h-2.5 w-full cursor-pointer accent-amber-400"
              />

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setWager(1)}
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  Минимум (1)
                </button>
                <button
                  type="button"
                  onClick={() => setWager(Math.max(1, Math.floor(maxScore / 2)))}
                  className="min-h-[40px] rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
                >
                  50% ({Math.max(1, Math.floor(maxScore / 2))})
                </button>
                <button
                  type="button"
                  onClick={() => setWager(maxScore)}
                  className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-rose-500/20 px-3.5 py-2 text-xs font-black text-rose-300 hover:bg-rose-500/30"
                >
                  <Flame className="h-3.5 w-3.5" />
                  🔥 Ва-банк ({maxScore})
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  onAction({ type: "final_submit_wager", wager: clampedWager })
                }
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3 text-base font-black text-slate-950 transition hover:bg-amber-300"
              >
                Сделать ставку ({clampedWager})
              </button>
            </div>
          )
        ) : (
          <div className="rounded-2xl border border-slate-700/60 bg-slate-900/70 p-4 text-center text-sm text-slate-400">
            {myTeam
              ? "У вашей команды ≤ 0 очков — вы наблюдаете за финалом"
              : "Команды делают тайные ставки..."}
          </div>
        )}
      </motion.section>
    );
  }

  if (snapshot.phase === "FINAL_ANSWER" && finalState) {
    const canAnswer = Boolean(myTeam && myTeam.score > 0);
    const handleSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      const trimmed = finalAnswer.trim();
      if (!trimmed || !canAnswer || myTeam?.final_answer_submitted) return;
      onAction({ type: "final_submit_answer", answer: trimmed });
    };

    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-5 rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#131c31] to-[#0a1020] p-5 shadow-2xl sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
              Финальный вопрос • {finalState.active_theme_title}
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/80 px-3 py-1.5 font-mono text-sm font-bold text-slate-200">
            <Clock className="h-4 w-4 text-amber-400" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        <div className="rounded-2xl border border-slate-700/50 bg-[#080d1c] p-6 text-center">
          <p className="text-xl font-semibold leading-relaxed text-white sm:text-2xl">
            {finalState.question_text ?? "…"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {snapshot.teams
            .filter((t) => t.score > 0)
            .map((t) => (
              <span
                key={t.team_id}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                  t.final_answer_submitted
                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                    : "border-slate-700 bg-slate-900/70 text-slate-300"
                }`}
              >
                {t.final_answer_submitted ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                )}
                {t.name}
              </span>
            ))}
        </div>

        {canAnswer && myTeam ? (
          myTeam.final_answer_submitted ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 p-5 text-base font-bold text-emerald-200">
              <Lock className="h-5 w-5" />
              Финальный ответ принят 🔒
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="text"
                autoFocus
                value={finalAnswer}
                onChange={(e) => setFinalAnswer(e.target.value)}
                placeholder="Финальный ответ команды..."
                className="min-h-[48px] flex-1 rounded-xl border border-amber-400/50 bg-[#070b19] px-4 py-3 text-base text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!finalAnswer.trim()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-base font-black text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                Ответить
              </button>
            </form>
          )
        ) : null}
      </motion.section>
    );
  }

  if (snapshot.phase === "FINAL_REVEAL" && finalState) {
    const visibleReveals = finalState.reveals.slice(
      0,
      Math.max(1, finalState.revealed_count)
    );

    return (
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="space-y-5 rounded-3xl border border-amber-400/40 bg-gradient-to-b from-[#131c31] to-[#0a1020] p-5 shadow-2xl sm:p-7"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-black text-amber-300 sm:text-2xl">
            ВСКРЫТИЕ ФИНАЛА
          </h2>
          {isHost && (
            <button
              type="button"
              onClick={() => onAction({ type: "next_phase" })}
              className="min-h-[44px] rounded-xl bg-blue-500 px-5 py-2 text-sm font-bold text-white hover:bg-blue-400"
            >
              Дальше →
            </button>
          )}
        </div>

        {finalState.correct_answer && (
          <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4">
            <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Правильный ответ
            </div>
            <p className="mt-1 text-lg font-black text-white">
              {finalState.correct_answer}
            </p>
            {finalState.comment && (
              <p className="mt-1 text-sm text-slate-300">{finalState.comment}</p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {visibleReveals.map((item) => (
            <motion.div
              key={item.team_id}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`space-y-2 rounded-2xl border p-4 ${
                item.is_correct
                  ? "border-emerald-400/50 bg-emerald-500/15"
                  : "border-rose-400/50 bg-rose-500/15"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-base font-black text-white">
                  {item.team_name}
                </span>
                <span className="font-mono text-sm font-bold text-amber-300">
                  Ставка: {item.wager}
                </span>
              </div>
              <p className="text-sm font-semibold text-slate-100">
                Ответ: «{item.answer || "—"}»
              </p>
              {item.reason && (
                <p className="text-xs text-slate-300">{item.reason}</p>
              )}
              <div className="flex items-center justify-between border-t border-white/10 pt-2 text-sm font-black">
                <span
                  className={
                    item.is_correct ? "text-emerald-300" : "text-rose-300"
                  }
                >
                  {item.is_correct ? `+${item.wager}` : `-${item.wager}`}
                </span>
                <span className="font-mono text-white">
                  Итог: {item.new_score}
                </span>
              </div>
            </motion.div>
          ))}
        </div>
      </motion.section>
    );
  }

  if (snapshot.phase === "MATCH_SUMMARY") {
    const sortedTeams = [...snapshot.teams].sort((a, b) => b.score - a.score);
    const maxFast = Math.max(
      0,
      ...snapshot.players.map((p) => p.fast_buzzes)
    );
    const lightningPlayers =
      maxFast > 0
        ? snapshot.players.filter((p) => p.fast_buzzes === maxFast)
        : [];
    const maxCorrect = Math.max(
      0,
      ...snapshot.players.map((p) => p.correct_answers)
    );
    const masterPlayers =
      maxCorrect > 0
        ? snapshot.players.filter((p) => p.correct_answers === maxCorrect)
        : [];

    const medalStyles = [
      "border-amber-400 bg-gradient-to-b from-amber-500/25 to-amber-900/15 text-amber-300",
      "border-slate-300/60 bg-gradient-to-b from-slate-400/20 to-slate-800/30 text-slate-200",
      "border-orange-500/50 bg-gradient-to-b from-orange-500/20 to-orange-950/20 text-orange-300",
    ];

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="space-y-6 rounded-3xl border border-amber-400/50 bg-gradient-to-b from-[#151e38] to-[#0a1020] p-5 shadow-[0_0_60px_rgba(245,197,66,0.18)] sm:p-8"
      >
        <div className="text-center">
          <Trophy className="mx-auto h-12 w-12 text-amber-400" />
          <h2 className="mt-2 text-2xl font-black tracking-wide text-white sm:text-3xl">
            ИТОГИ ИГРЫ
          </h2>
          {snapshot.pack_title && (
            <p className="mt-1 text-sm text-slate-400">{snapshot.pack_title}</p>
          )}
        </div>

        {/* Podium */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {sortedTeams.map((team, idx) => (
            <div
              key={team.team_id}
              className={`flex flex-col items-center justify-between gap-2 rounded-2xl border p-4 text-center ${
                medalStyles[idx] ??
                "border-slate-700 bg-slate-900/70 text-slate-300"
              }`}
            >
              <span className="text-xs font-black uppercase tracking-widest">
                {idx === 0
                  ? "🥇 1 место"
                  : idx === 1
                    ? "🥈 2 место"
                    : idx === 2
                      ? "🥉 3 место"
                      : `${idx + 1} место`}
              </span>
              <span className="text-lg font-black text-white">{team.name}</span>
              <span className="font-mono text-3xl font-black">{team.score}</span>
            </div>
          ))}
        </div>

        {/* Player Awards */}
        {(lightningPlayers.length > 0 || masterPlayers.length > 0) && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {lightningPlayers.length > 0 && (
              <div className="flex items-center gap-3 rounded-2xl border border-sky-400/40 bg-sky-500/10 p-4">
                <Zap className="h-8 w-8 shrink-0 text-sky-300" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-sky-300">
                    ⚡ Молния кнопки
                  </div>
                  <div className="text-base font-bold text-white">
                    {lightningPlayers.map((p) => p.name).join(", ")}
                  </div>
                  <div className="text-xs text-slate-300">
                    Быстрых нажатий: {maxFast}
                  </div>
                </div>
              </div>
            )}

            {masterPlayers.length > 0 && (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-4">
                <Brain className="h-8 w-8 shrink-0 text-emerald-300" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                    🧠 Магистр ответов
                  </div>
                  <div className="text-base font-bold text-white">
                    {masterPlayers.map((p) => p.name).join(", ")}
                  </div>
                  <div className="text-xs text-slate-300">
                    Верных ответов: {maxCorrect}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onExportPack && (
            <button
              type="button"
              onClick={onExportPack}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700"
            >
              <Download className="h-4 w-4" />
              Скачать сыгранный пак (JSON)
            </button>
          )}
          {isHost ? (
            <button
              type="button"
              onClick={() => onAction({ type: "next_phase" })}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-black text-slate-950 transition hover:bg-amber-300"
            >
              <RotateCcw className="h-4 w-4" />
              Реванш / В лобби
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
              <Award className="h-4 w-4" />
              Хост может начать новую игру
            </span>
          )}
        </div>
      </motion.section>
    );
  }

  return null;
}
