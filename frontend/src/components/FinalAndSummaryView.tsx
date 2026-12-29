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
      (t) => t.team_id === finalState.eliminating_team_id,
    );
    const isMyTurn = myTeam?.team_id === finalState.eliminating_team_id;

    return (
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/55 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-2xl sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-black text-amber-300 sm:text-3xl">
              ФИНАЛ: ВЫЧЁРКИВАНИЕ ТЕМ
            </h2>
            <p className="mt-1 text-base text-blue-100 sm:text-lg">
              {isMyTurn ? (
                <span className="font-black text-emerald-300">
                  Ваш ход — выберите нелюбимую тему, чтобы убрать её!
                </span>
              ) : (
                <>
                  Выбирает команда{" "}
                  <span className="font-black text-white">
                    {elimTeam?.name ?? "..."}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border-2 border-sky-400/50 bg-[#04091a] px-4 py-2 font-mono text-lg font-black text-sky-300">
            <Clock className="h-5 w-5 text-amber-300" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {finalState.themes.map((theme) => {
            const clickable = isMyTurn && !theme.eliminated;
            return (
              <button
                key={theme.id}
                type="button"
                disabled={!clickable}
                onClick={() =>
                  clickable &&
                  onAction({
                    type: "final_eliminate_theme",
                    theme_id: theme.id,
                  })
                }
                className={`relative flex min-h-[80px] items-center justify-between rounded-2xl border-2 px-5 py-4 text-left transition-transform duration-75 ${
                  theme.eliminated
                    ? "border-blue-950/50 bg-[#04091a]/60 text-blue-300/35 line-through"
                    : clickable
                      ? "border-amber-400/70 bg-gradient-to-r from-[#0f296b] to-[#081740] text-white hover:border-rose-400 hover:bg-rose-500/20 active:scale-[0.985]"
                      : "border-sky-400/35 bg-[#081538] text-blue-100"
                }`}
              >
                <span className="text-lg font-black sm:text-2xl">
                  {theme.title}
                </span>
                {theme.eliminated && (
                  <XCircle className="h-6 w-6 shrink-0 text-blue-400/40" />
                )}
              </button>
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
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/55 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-2xl sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs font-black uppercase tracking-[0.2em] text-sky-300 sm:text-sm">
              Финальная тема
            </span>
            <h2 className="mt-1 text-2xl font-black text-amber-300 sm:text-4xl">
              {finalState.active_theme_title ?? "Финал"}
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border-2 border-sky-400/50 bg-[#04091a] px-4 py-2 font-mono text-lg font-black text-sky-300">
            <Clock className="h-5 w-5 text-amber-300" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {snapshot.teams.map((t) => (
            <span
              key={t.team_id}
              className={`inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-sm font-black ${
                t.final_wager_submitted
                  ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                  : "border-sky-400/35 bg-[#081538] text-blue-100"
              }`}
            >
              {t.final_wager_submitted ? (
                <Lock className="h-4 w-4 text-emerald-300" />
              ) : (
                <Clock className="h-4 w-4 text-sky-300" />
              )}
              {t.name}
            </span>
          ))}
        </div>

        {canWager && myTeam ? (
          myTeam.final_wager_submitted ? (
            <div className="flex items-center justify-center gap-2.5 rounded-2xl border-2 border-emerald-400/50 bg-emerald-500/15 p-6 text-lg font-black text-emerald-200 sm:text-xl">
              <Lock className="h-6 w-6" />
              Ставка принята 🔒 Ожидаем остальные команды...
            </div>
          ) : (
            <div className="space-y-5 rounded-2xl border-2 border-sky-400/40 bg-[#081538] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <span className="text-base font-bold text-blue-100 sm:text-lg">
                  Ваша тайная ставка (1 .. {maxScore}):
                </span>
                <span className="font-mono text-3xl font-black text-amber-300 sm:text-4xl">
                  {clampedWager}
                </span>
              </div>

              <input
                type="range"
                min={1}
                max={maxScore}
                value={clampedWager}
                onChange={(e) => setWager(Number(e.target.value))}
                className="h-3 w-full cursor-pointer accent-amber-400"
              />

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => setWager(1)}
                  className="min-h-[44px] rounded-xl border border-sky-400/40 bg-[#14327d] px-4 py-2 text-sm font-black text-white transition-transform duration-75 hover:bg-[#1c44a6] active:scale-[0.985]"
                >
                  Минимум (1)
                </button>
                <button
                  type="button"
                  onClick={() => setWager(Math.max(1, Math.floor(maxScore / 2)))}
                  className="min-h-[44px] rounded-xl border border-sky-400/40 bg-[#14327d] px-4 py-2 text-sm font-black text-white transition-transform duration-75 hover:bg-[#1c44a6] active:scale-[0.985]"
                >
                  50% ({Math.max(1, Math.floor(maxScore / 2))})
                </button>
                <button
                  type="button"
                  onClick={() => setWager(maxScore)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-rose-400/60 bg-rose-500/25 px-4 py-2 text-sm font-black text-rose-200 transition-transform duration-75 hover:bg-rose-500/35 active:scale-[0.985]"
                >
                  <Flame className="h-4 w-4" />
                  🔥 Ва-банк ({maxScore})
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  onAction({ type: "final_submit_wager", wager: clampedWager })
                }
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-3 text-lg font-black text-[#04091a] shadow-[0_0_24px_rgba(251,191,36,0.35)] transition-transform duration-75 hover:brightness-105 active:scale-[0.985]"
              >
                Сделать ставку ({clampedWager})
              </button>
            </div>
          )
        ) : (
          <div className="rounded-2xl border border-sky-400/35 bg-[#061130] p-5 text-center text-base font-bold text-blue-200">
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
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/55 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-2xl sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-sm font-black uppercase tracking-[0.18em] text-amber-300 sm:text-base">
              Финальный вопрос • {finalState.active_theme_title}
            </span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border-2 border-sky-400/50 bg-[#04091a] px-4 py-2 font-mono text-lg font-black text-sky-300">
            <Clock className="h-5 w-5 text-amber-300" />
            {Math.max(0, Math.ceil(remainingSec))}с
          </div>
        </div>

        <div className="flex min-h-[200px] items-center justify-center rounded-2xl border-2 border-amber-400/50 bg-gradient-to-b from-[#0e2561] to-[#04091a] px-6 py-8 text-center shadow-[0_0_30px_rgba(251,191,36,0.15)] sm:min-h-[260px]">
          <p className="text-2xl font-bold leading-[1.34] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] sm:text-4xl">
            {finalState.question_text ?? "…"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {snapshot.teams
            .filter((t) => t.score > 0)
            .map((t) => (
              <span
                key={t.team_id}
                className={`inline-flex items-center gap-2 rounded-xl border-2 px-3.5 py-2 text-sm font-black ${
                  t.final_answer_submitted
                    ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                    : "border-sky-400/35 bg-[#081538] text-blue-100"
                }`}
              >
                {t.final_answer_submitted ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                ) : (
                  <Clock className="h-4 w-4 text-sky-300" />
                )}
                {t.name}
              </span>
            ))}
        </div>

        {canAnswer && myTeam ? (
          myTeam.final_answer_submitted ? (
            <div className="flex items-center justify-center gap-2.5 rounded-2xl border-2 border-emerald-400/50 bg-emerald-500/15 p-6 text-lg font-black text-emerald-200 sm:text-xl">
              <Lock className="h-6 w-6" />
              Финальный ответ принят 🔒
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="text"
                autoFocus
                value={finalAnswer}
                onChange={(e) => setFinalAnswer(e.target.value)}
                placeholder="Финальный ответ команды..."
                className="min-h-[60px] flex-1 rounded-xl border-2 border-amber-400/70 bg-[#04091a] px-5 py-3 text-xl font-bold text-white placeholder:text-blue-300/45 focus:border-amber-300 focus:outline-none sm:text-2xl"
              />
              <button
                type="submit"
                disabled={!finalAnswer.trim()}
                className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-7 py-3 text-lg font-black text-[#04091a] transition-transform duration-75 hover:brightness-105 active:scale-[0.985] disabled:opacity-40 sm:text-xl"
              >
                <Send className="h-5 w-5" />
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
      Math.max(1, finalState.revealed_count),
    );

    return (
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/55 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-2xl sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-black text-amber-300 sm:text-3xl">
            ВСКРЫТИЕ ФИНАЛА
          </h2>
          {isHost && (
            <button
              type="button"
              onClick={() => onAction({ type: "next_phase" })}
              className="min-h-[48px] rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-2.5 text-base font-black text-[#04091a] transition-transform duration-75 hover:brightness-105 active:scale-[0.985]"
            >
              Дальше →
            </button>
          )}
        </div>

        {finalState.correct_answer && (
          <div className="rounded-2xl border-2 border-amber-400/75 bg-gradient-to-b from-[#162d6e] to-[#06102e] p-5 sm:p-7">
            <div className="text-sm font-black uppercase tracking-[0.2em] text-amber-300">
              ПРАВИЛЬНЫЙ ОТВЕТ
            </div>
            <p className="mt-2 text-3xl font-black text-amber-300 sm:text-5xl">
              {finalState.correct_answer}
            </p>
            {finalState.comment && (
              <p className="mt-2 text-base leading-relaxed text-blue-100 sm:text-xl">
                {finalState.comment}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {visibleReveals.map((item) => (
            <div
              key={item.team_id}
              className={`space-y-3 rounded-2xl border-2 p-5 ${
                item.is_correct
                  ? "border-emerald-400/70 bg-emerald-500/20"
                  : "border-rose-400/70 bg-rose-500/20"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-lg font-black text-white sm:text-xl">
                  {item.team_name}
                </span>
                <span className="font-mono text-base font-black text-amber-300 sm:text-lg">
                  Ставка: {item.wager}
                </span>
              </div>
              <p className="text-2xl font-black text-white sm:text-4xl">
                «{item.answer || "—"}»
              </p>
              {item.reason && (
                <p className="text-sm font-medium text-blue-100 sm:text-base">
                  {item.reason}
                </p>
              )}
              <div className="flex items-center justify-between border-t border-white/15 pt-3 text-base font-black sm:text-lg">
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
            </div>
          ))}
        </div>
      </motion.section>
    );
  }

  if (snapshot.phase === "MATCH_SUMMARY") {
    const sortedTeams = [...snapshot.teams].sort((a, b) => b.score - a.score);
    const maxFast = Math.max(
      0,
      ...snapshot.players.map((p) => p.fast_buzzes),
    );
    const lightningPlayers =
      maxFast > 0
        ? snapshot.players.filter((p) => p.fast_buzzes === maxFast)
        : [];
    const maxCorrect = Math.max(
      0,
      ...snapshot.players.map((p) => p.correct_answers),
    );
    const masterPlayers =
      maxCorrect > 0
        ? snapshot.players.filter((p) => p.correct_answers === maxCorrect)
        : [];

    const medalStyles = [
      "border-amber-400 bg-gradient-to-b from-amber-500/30 to-[#081538] text-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.25)]",
      "border-sky-300/70 bg-gradient-to-b from-sky-400/20 to-[#081538] text-sky-200",
      "border-orange-400/60 bg-gradient-to-b from-orange-500/20 to-[#081538] text-orange-300",
    ];

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.12, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border-2 border-amber-400/65 bg-gradient-to-b from-[#14327d] via-[#0b1d4d] to-[#04091a] p-5 shadow-[0_0_50px_rgba(251,191,36,0.22)] sm:p-8"
      >
        <div className="text-center">
          <Trophy className="mx-auto h-14 w-14 text-amber-300" />
          <h2 className="mt-2 text-3xl font-black tracking-wide text-white sm:text-4xl">
            ИТОГИ ИГРЫ
          </h2>
          {snapshot.pack_title && (
            <p className="mt-1 text-base font-bold text-sky-300">
              {snapshot.pack_title}
            </p>
          )}
        </div>

        {/* Podium */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {sortedTeams.map((team, idx) => (
            <div
              key={team.team_id}
              className={`flex flex-col items-center justify-between gap-2.5 rounded-2xl border-2 p-5 text-center ${
                medalStyles[idx] ??
                "border-sky-400/35 bg-[#081538] text-blue-100"
              }`}
            >
              <span className="text-sm font-black uppercase tracking-widest">
                {idx === 0
                  ? "🥇 1 место"
                  : idx === 1
                    ? "🥈 2 место"
                    : idx === 2
                      ? "🥉 3 место"
                      : `${idx + 1} место`}
              </span>
              <span className="text-xl font-black text-white sm:text-2xl">
                {team.name}
              </span>
              <span className="font-mono text-3xl font-black sm:text-4xl">
                {team.score}
              </span>
            </div>
          ))}
        </div>

        {/* Player Awards */}
        {(lightningPlayers.length > 0 || masterPlayers.length > 0) && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {lightningPlayers.length > 0 && (
              <div className="flex items-center gap-3.5 rounded-2xl border-2 border-sky-400/50 bg-[#081538] p-5">
                <Zap className="h-9 w-9 shrink-0 text-sky-300" />
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-sky-300">
                    ⚡ Молния кнопки
                  </div>
                  <div className="text-lg font-black text-white">
                    {lightningPlayers.map((p) => p.name).join(", ")}
                  </div>
                  <div className="text-sm font-semibold text-blue-200">
                    Быстрых нажатий: {maxFast}
                  </div>
                </div>
              </div>
            )}

            {masterPlayers.length > 0 && (
              <div className="flex items-center gap-3.5 rounded-2xl border-2 border-emerald-400/50 bg-[#081538] p-5">
                <Brain className="h-9 w-9 shrink-0 text-emerald-300" />
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-emerald-300">
                    🧠 Магистр ответов
                  </div>
                  <div className="text-lg font-black text-white">
                    {masterPlayers.map((p) => p.name).join(", ")}
                  </div>
                  <div className="text-sm font-semibold text-blue-200">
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
              className="inline-flex min-h-[50px] items-center gap-2 rounded-xl border-2 border-sky-400/45 bg-[#081538] px-5 py-2.5 text-base font-black text-white transition-transform duration-75 hover:bg-[#14327d] active:scale-[0.985]"
            >
              <Download className="h-5 w-5" />
              Скачать сыгранный пак (JSON)
            </button>
          )}
          {isHost ? (
            <button
              type="button"
              onClick={() => onAction({ type: "next_phase" })}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-2.5 text-base font-black text-[#04091a] shadow-[0_0_24px_rgba(251,191,36,0.35)] transition-transform duration-75 hover:brightness-105 active:scale-[0.985]"
            >
              <RotateCcw className="h-5 w-5" />
              Реванш / В лобби
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm font-bold text-blue-200">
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
