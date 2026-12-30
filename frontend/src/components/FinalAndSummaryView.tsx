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
import {
  GsapScoreCounter,
  ShinyText,
  SpotlightCard,
  StarBorder,
} from "./reactbits";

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

  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;
  const isHost =
    me?.player_id === snapshot.host_player_id || me?.role === "host";

  const finalState = snapshot.final_state;
  const ceilRemaining = Math.max(0, Math.ceil(remainingSec));

  if (snapshot.phase === "FINAL_ELIMINATION" && finalState) {
    const elimTeam = snapshot.teams.find(
      (t) => t.team_id === finalState.eliminating_team_id,
    );
    const isMyTurn = myTeam?.team_id === finalState.eliminating_team_id;

    return (
      <motion.section
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/40 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="typo-title text-[#F5B841] sm:text-3xl">
              <ShinyText text="ФИНАЛ: ВЫЧЁРКИВАНИЕ ТЕМ" speed={4} />
            </h2>
            <p className="mt-1 text-base text-slate-300 sm:text-lg">
              {isMyTurn ? (
                <span className="font-extrabold text-[#10B981]">
                  Ваш ход — выберите нелюбимую тему, чтобы убрать её!
                </span>
              ) : (
                <>
                  Выбирает команда{" "}
                  <span className="font-extrabold text-white">
                    {elimTeam?.name ?? "..."}
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#10172A] px-4 py-2 font-mono text-lg font-extrabold tabular-nums text-slate-100">
            <Clock className="h-5 w-5 text-[#F5B841]" />
            {ceilRemaining}с
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {finalState.themes.map((theme) => {
            const clickable = isMyTurn && !theme.eliminated;
            if (theme.eliminated) {
              return (
                <div
                  key={theme.id}
                  className="flex min-h-[80px] items-center justify-between rounded-2xl border border-white/[0.04] bg-[#070A13]/60 px-5 py-4 text-slate-500 line-through"
                >
                  <span className="typo-title">{theme.title}</span>
                  <XCircle className="h-6 w-6 shrink-0 text-slate-600" />
                </div>
              );
            }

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
                className={`text-left transition-transform duration-100 ${
                  clickable
                    ? "cursor-pointer hover:-translate-y-0.5 active:scale-[0.985]"
                    : "cursor-default"
                }`}
              >
                <SpotlightCard
                  spotlightColor={
                    clickable
                      ? "rgba(244, 63, 94, 0.16)"
                      : "rgba(245, 184, 65, 0.1)"
                  }
                  borderColor={
                    clickable
                      ? "rgba(244, 63, 94, 0.5)"
                      : "rgba(255, 255, 255, 0.12)"
                  }
                  className="min-h-[80px] bg-[#10172A] px-5 py-4"
                >
                  <div className="flex h-full items-center justify-between">
                    <span className="typo-title text-white sm:text-xl">
                      {theme.title}
                    </span>
                  </div>
                </SpotlightCard>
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
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/40 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="typo-label text-[#3B82F6]">Финальная тема</span>
            <h2 className="typo-display mt-1 text-[#F5B841] sm:text-4xl">
              {finalState.active_theme_title ?? "Финал"}
            </h2>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#10172A] px-4 py-2 font-mono text-lg font-extrabold tabular-nums text-slate-100">
            <Clock className="h-5 w-5 text-[#F5B841]" />
            {ceilRemaining}с
          </div>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {snapshot.teams.map((t) => (
            <span
              key={t.team_id}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-bold ${
                t.final_wager_submitted
                  ? "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-200"
                  : "border-white/[0.08] bg-[#10172A] text-slate-300"
              }`}
            >
              {t.final_wager_submitted ? (
                <Lock className="h-4 w-4 text-[#10B981]" />
              ) : (
                <Clock className="h-4 w-4 text-[#3B82F6]" />
              )}
              {t.name}
            </span>
          ))}
        </div>

        {canWager && myTeam ? (
          myTeam.final_wager_submitted ? (
            <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#10B981]/50 bg-[#10B981]/15 p-6 text-lg font-bold text-emerald-200 sm:text-xl">
              <Lock className="h-6 w-6" />
              Ставка принята. Ожидаем остальные команды...
            </div>
          ) : (
            <SpotlightCard
              spotlightColor="rgba(245, 184, 65, 0.14)"
              borderColor="rgba(245, 184, 65, 0.4)"
              className="bg-[#10172A] p-5 sm:p-6"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-base font-semibold text-slate-200 sm:text-lg">
                    Ваша тайная ставка (1 .. {maxScore}):
                  </span>
                  <span className="typo-board-price text-[#F5B841] sm:text-4xl">
                    {clampedWager}
                  </span>
                </div>

                <input
                  type="range"
                  min={1}
                  max={maxScore}
                  value={clampedWager}
                  onChange={(e) => setWager(Number(e.target.value))}
                  className="h-2.5 w-full cursor-pointer accent-[#F5B841]"
                />

                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => setWager(1)}
                    className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#0B101E] px-4 py-2 text-sm font-bold text-slate-200 transition hover:bg-[#162038] active:scale-[0.985]"
                  >
                    Минимум (1)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setWager(Math.max(1, Math.floor(maxScore / 2)))
                    }
                    className="min-h-[44px] rounded-xl border border-white/[0.1] bg-[#0B101E] px-4 py-2 text-sm font-bold tabular-nums text-slate-200 transition hover:bg-[#162038] active:scale-[0.985]"
                  >
                    50% ({Math.max(1, Math.floor(maxScore / 2))})
                  </button>
                  <button
                    type="button"
                    onClick={() => setWager(maxScore)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#F43F5E]/50 bg-[#F43F5E]/15 px-4 py-2 text-sm font-extrabold tabular-nums text-[#F43F5E] transition hover:bg-[#F43F5E]/25 active:scale-[0.985]"
                  >
                    <Flame className="h-4 w-4" />
                    Ва-банк ({maxScore})
                  </button>
                </div>

                <StarBorder active color="#F5B841" className="w-full">
                  <button
                    type="button"
                    onClick={() =>
                      onAction({
                        type: "final_submit_wager",
                        wager: clampedWager,
                      })
                    }
                    className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[calc(1rem-1px)] bg-[#F5B841] px-6 py-3 text-lg font-extrabold tabular-nums text-[#05070E] transition hover:brightness-105 active:scale-[0.985]"
                  >
                    Сделать ставку ({clampedWager})
                  </button>
                </StarBorder>
              </div>
            </SpotlightCard>
          )
        ) : (
          <div className="rounded-2xl border border-white/[0.08] bg-[#10172A] p-5 text-center text-base font-semibold text-slate-300">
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
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/40 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="typo-label text-[#F5B841]">
            Финальный вопрос • {finalState.active_theme_title}
          </span>
          <div className="inline-flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#10172A] px-4 py-2 font-mono text-lg font-extrabold tabular-nums text-slate-100">
            <Clock className="h-5 w-5 text-[#F5B841]" />
            {ceilRemaining}с
          </div>
        </div>

        <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-white/[0.08] bg-[#10172A] px-6 py-8 text-center sm:min-h-[260px]">
          <p className="typo-question mx-auto text-white">
            {finalState.question_text ?? "…"}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {snapshot.teams
            .filter((t) => t.score > 0)
            .map((t) => (
              <span
                key={t.team_id}
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-bold ${
                  t.final_answer_submitted
                    ? "border-[#10B981]/50 bg-[#10B981]/15 text-emerald-200"
                    : "border-white/[0.08] bg-[#10172A] text-slate-300"
                }`}
              >
                {t.final_answer_submitted ? (
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                ) : (
                  <Clock className="h-4 w-4 text-[#3B82F6]" />
                )}
                {t.name}
              </span>
            ))}
        </div>

        {canAnswer && myTeam ? (
          myTeam.final_answer_submitted ? (
            <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#10B981]/50 bg-[#10B981]/15 p-6 text-lg font-bold text-emerald-200 sm:text-xl">
              <Lock className="h-6 w-6" />
              Финальный ответ принят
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
                className="min-h-[58px] flex-1 rounded-xl border border-[#F5B841]/55 bg-[#05070E] px-5 py-3 text-xl font-bold text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-2xl"
              />
              <button
                type="submit"
                disabled={!finalAnswer.trim()}
                className="inline-flex min-h-[58px] items-center justify-center gap-2 rounded-xl bg-[#F5B841] px-7 py-3 text-lg font-extrabold text-[#05070E] transition hover:brightness-105 active:scale-[0.985] disabled:opacity-40 sm:text-xl"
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
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/40 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="typo-title text-[#F5B841] sm:text-3xl">
            <ShinyText text="ВСКРЫТИЕ ФИНАЛА" speed={4} />
          </h2>
          {isHost && (
            <button
              type="button"
              onClick={() => onAction({ type: "next_phase" })}
              className="min-h-[48px] rounded-xl bg-[#F5B841] px-6 py-2.5 text-base font-extrabold text-[#05070E] transition hover:brightness-105 active:scale-[0.985]"
            >
              Дальше →
            </button>
          )}
        </div>

        {finalState.correct_answer && (
          <SpotlightCard
            spotlightColor="rgba(245, 184, 65, 0.16)"
            borderColor="rgba(245, 184, 65, 0.45)"
            className="bg-[#10172A] p-5 sm:p-7"
          >
            <div className="typo-label text-[#F5B841]">ПРАВИЛЬНЫЙ ОТВЕТ</div>
            <p className="typo-display mt-2 text-[#F5B841]">
              {finalState.correct_answer}
            </p>
            {finalState.comment && (
              <p className="mt-2 max-w-[62ch] text-base leading-relaxed text-slate-200 sm:text-xl">
                {finalState.comment}
              </p>
            )}
          </SpotlightCard>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {visibleReveals.map((item) => (
            <SpotlightCard
              key={item.team_id}
              spotlightColor={
                item.is_correct
                  ? "rgba(16, 185, 129, 0.16)"
                  : "rgba(244, 63, 94, 0.16)"
              }
              borderColor={
                item.is_correct
                  ? "rgba(16, 185, 129, 0.5)"
                  : "rgba(244, 63, 94, 0.5)"
              }
              className={`p-5 ${
                item.is_correct
                  ? "border-[#10B981]/45 bg-[#10B981]/10"
                  : "border-[#F43F5E]/45 bg-[#F43F5E]/10"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="typo-title text-white">
                    {item.team_name}
                  </span>
                  <span className="font-mono text-base font-extrabold tabular-nums text-[#F5B841] sm:text-lg">
                    Ставка: {item.wager}
                  </span>
                </div>
                <p className="text-2xl font-extrabold text-white sm:text-3xl">
                  «{item.answer || "—"}»
                </p>
                {item.reason && (
                  <p className="text-sm font-medium text-slate-200 sm:text-base">
                    {item.reason}
                  </p>
                )}
                <div className="flex items-center justify-between border-t border-white/10 pt-3 text-base font-extrabold sm:text-lg">
                  <span
                    className={`font-mono tabular-nums ${
                      item.is_correct ? "text-[#10B981]" : "text-[#F43F5E]"
                    }`}
                  >
                    {item.is_correct ? `+${item.wager}` : `-${item.wager}`}
                  </span>
                  <span className="font-mono tabular-nums text-white">
                    Итог: <GsapScoreCounter value={item.new_score} />
                  </span>
                </div>
              </div>
            </SpotlightCard>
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

    return (
      <motion.section
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.14, ease: "easeOut" }}
        className="tv-gpu space-y-6 rounded-3xl border border-[#F5B841]/45 bg-[#0B101E]/95 p-5 shadow-2xl backdrop-blur-md sm:p-8"
      >
        <div className="text-center">
          <Trophy className="mx-auto h-14 w-14 text-[#F5B841]" />
          <h2 className="typo-display mt-2 text-white">
            <ShinyText text="ИТОГИ ИГРЫ" speed={3.5} />
          </h2>
          {snapshot.pack_title && (
            <p className="mt-1 text-base font-semibold text-[#3B82F6]">
              {snapshot.pack_title}
            </p>
          )}
        </div>

        {/* Podium */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {sortedTeams.map((team, idx) => {
            const placeLabel =
              idx === 0
                ? "🥇 1 место"
                : idx === 1
                  ? "🥈 2 место"
                  : idx === 2
                    ? "🥉 3 место"
                    : `${idx + 1} место`;

            const card = (
              <SpotlightCard
                spotlightColor={
                  idx === 0
                    ? "rgba(245, 184, 65, 0.22)"
                    : "rgba(59, 130, 246, 0.14)"
                }
                borderColor={
                  idx === 0
                    ? "rgba(245, 184, 65, 0.65)"
                    : "rgba(255, 255, 255, 0.15)"
                }
                className={`h-full p-5 text-center ${
                  idx === 0 ? "bg-[#10172A]" : "bg-[#0B101E]"
                }`}
              >
                <div className="flex h-full flex-col items-center justify-between gap-2.5">
                  <span
                    className={`typo-label ${
                      idx === 0 ? "text-[#F5B841]" : "text-slate-300"
                    }`}
                  >
                    {placeLabel}
                  </span>
                  <span className="typo-title text-white sm:text-2xl">
                    {team.name}
                  </span>
                  <GsapScoreCounter
                    value={team.score}
                    className={`typo-board-price sm:text-4xl ${
                      idx === 0 ? "text-[#F5B841]" : "text-slate-100"
                    }`}
                  />
                </div>
              </SpotlightCard>
            );

            if (idx === 0) {
              return (
                <StarBorder
                  key={team.team_id}
                  active
                  color="#F5B841"
                  className="w-full"
                >
                  {card}
                </StarBorder>
              );
            }

            return <div key={team.team_id}>{card}</div>;
          })}
        </div>

        {/* Player Awards */}
        {(lightningPlayers.length > 0 || masterPlayers.length > 0) && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {lightningPlayers.length > 0 && (
              <SpotlightCard
                spotlightColor="rgba(59, 130, 246, 0.15)"
                borderColor="rgba(59, 130, 246, 0.4)"
                className="bg-[#10172A] p-5"
              >
                <div className="flex items-center gap-3.5">
                  <Zap className="h-9 w-9 shrink-0 text-[#3B82F6]" />
                  <div>
                    <div className="typo-label text-[#3B82F6]">
                      ⚡ Молния кнопки
                    </div>
                    <div className="typo-title text-white">
                      {lightningPlayers.map((p) => p.name).join(", ")}
                    </div>
                    <div className="text-sm font-medium tabular-nums text-slate-300">
                      Быстрых нажатий: {maxFast}
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            )}

            {masterPlayers.length > 0 && (
              <SpotlightCard
                spotlightColor="rgba(16, 185, 129, 0.15)"
                borderColor="rgba(16, 185, 129, 0.4)"
                className="bg-[#10172A] p-5"
              >
                <div className="flex items-center gap-3.5">
                  <Brain className="h-9 w-9 shrink-0 text-[#10B981]" />
                  <div>
                    <div className="typo-label text-[#10B981]">
                      🧠 Магистр ответов
                    </div>
                    <div className="typo-title text-white">
                      {masterPlayers.map((p) => p.name).join(", ")}
                    </div>
                    <div className="text-sm font-medium tabular-nums text-slate-300">
                      Верных ответов: {maxCorrect}
                    </div>
                  </div>
                </div>
              </SpotlightCard>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {onExportPack && (
            <button
              type="button"
              onClick={onExportPack}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-xl border border-white/[0.12] bg-[#10172A] px-5 py-2.5 text-base font-bold text-white transition hover:bg-[#162038] active:scale-[0.985]"
            >
              <Download className="h-5 w-5" />
              Скачать сыгранный пак (JSON)
            </button>
          )}
          {isHost ? (
            <button
              type="button"
              onClick={() => onAction({ type: "return_to_lobby" })}
              className="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-[#F5B841] px-6 py-2.5 text-base font-extrabold text-[#05070E] shadow-[0_0_24px_rgba(245,184,65,0.3)] transition hover:brightness-105 active:scale-[0.985]"
            >
              <RotateCcw className="h-5 w-5" />
              Реванш / В лобби
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-300">
              <Award className="h-4 w-4 text-[#F5B841]" />
              Хост может начать новую игру
            </span>
          )}
        </div>
      </motion.section>
    );
  }

  return null;
}
