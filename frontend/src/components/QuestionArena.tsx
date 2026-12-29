import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Gavel,
  Pause,
  Scale,
  Send,
  ShieldCheck,
  Sparkles,
  Users,
  XCircle,
  Zap,
} from "lucide-react";
import type {
  ClientWsAction,
  PublicRoomSnapshot,
  QuestionType,
} from "../types/game";
import { useGameStore } from "../store/useGameStore";
import {
  GsapSplitReveal,
  ShinyText,
  SpotlightCard,
  StarBorder,
} from "./reactbits";

export interface QuestionArenaProps {
  snapshot: PublicRoomSnapshot;
  remainingSec: number;
  draftAnswer: string;
  setDraftAnswer: (v: string) => void;
  onAction: (a: ClientWsAction) => void;
  mediaSlot?: React.ReactNode;
}

const SPECIAL_BADGE_MAP: Record<
  QuestionType,
  { label: string; className: string } | null
> = {
  standard: null,
  no_risk: {
    label: "🛡️ БЕЗ РИСКА",
    className:
      "bg-[#10B981]/15 text-[#10B981] border-[#10B981]/45",
  },
  for_all: {
    label: "🎯 ВОПРОС ДЛЯ ВСЕХ",
    className:
      "bg-[#3B82F6]/15 text-[#3B82F6] border-[#3B82F6]/45",
  },
  cat_in_bag: {
    label: "🐱 КОТ В МЕШКЕ",
    className:
      "bg-[#F5B841]/15 text-[#F5B841] border-[#F5B841]/45",
  },
  auction: {
    label: "🔨 АУКЦИОН",
    className:
      "bg-[#F43F5E]/15 text-[#F43F5E] border-[#F43F5E]/45",
  },
  stake_self: {
    label: "⚡ ДЛЯ СЕБЯ",
    className:
      "bg-violet-500/15 text-violet-300 border-violet-400/45",
  },
  secret_public: {
    label: "🎁 СЕКРЕТ-ПОДАРОК",
    className:
      "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/45",
  },
  secret_bonus: {
    label: "🎁 СЕКРЕТ-ПОДАРОК",
    className:
      "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/45",
  },
};

function isEmojiHeavy(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const emojiMatches = trimmed.match(/\p{Extended_Pictographic}/gu) ?? [];
  if (emojiMatches.length === 0) return false;
  const nonEmoji = trimmed
    .replace(
      /[\p{Extended_Pictographic}\uFE0F\u200D\s+\-=→←↔❓❔❗.,:;!?/\\()[\]]/gu,
      "",
    )
    .trim();
  return emojiMatches.length >= 2 && nonEmoji.length <= 12;
}

export function QuestionArena({
  snapshot,
  remainingSec,
  draftAnswer,
  setDraftAnswer,
  onAction,
  mediaSlot,
}: QuestionArenaProps) {
  const getLiveServerNow = useGameStore((s) => s.getLiveServerNow);
  const liveNow = getLiveServerNow();

  const q = snapshot.active_question;
  const phaseKey = `${snapshot.phase}:${q?.cell_id ?? ""}`;
  const [phaseDur, setPhaseDur] = useState<{ key: string; max: number }>({
    key: phaseKey,
    max: Math.max(remainingSec, 1),
  });
  const lastBuzzTsRef = useRef<number>(0);

  useEffect(() => {
    setPhaseDur((prev) => {
      if (prev.key !== phaseKey) {
        return { key: phaseKey, max: Math.max(remainingSec, 1) };
      }
      if (remainingSec > prev.max) {
        return { key: phaseKey, max: remainingSec };
      }
      return prev;
    });
  }, [phaseKey, remainingSec]);

  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;
  const isHost =
    me?.player_id === snapshot.host_player_id || me?.role === "host";

  const isBuzzerPhase =
    snapshot.phase === "QUESTION_READING" || snapshot.phase === "BUZZ_WINDOW";

  const isTeamCooldown = Boolean(
    myTeam && (myTeam.blocked_for_question || myTeam.cooldown_until > liveNow),
  );
  const isFalsestartLocked = Boolean(me?.falsestart_locked);
  const isCaptainBlocked =
    snapshot.settings.buzzer_mode === "captain_only" && !me?.is_captain;
  const isHumanHostNoTeam =
    snapshot.settings.host_mode === "human" && isHost && !myTeam;
  const isSpectator = me?.role === "spectator" || !myTeam;

  const canPressBuzzer =
    Boolean(q) &&
    isBuzzerPhase &&
    !snapshot.paused &&
    !isSpectator &&
    !isHumanHostNoTeam &&
    !isFalsestartLocked &&
    !isTeamCooldown &&
    !isCaptainBlocked;

  const triggerBuzz = () => {
    if (!canPressBuzzer) return;
    const now = performance.now();
    if (now - lastBuzzTsRef.current < 120) return;
    lastBuzzTsRef.current = now;
    onAction({ type: "buzz" });
  };

  useEffect(() => {
    if (!canPressBuzzer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      triggerBuzz();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  if (!q) {
    return (
      <div className="flex min-h-[340px] items-center justify-center rounded-3xl border border-white/[0.08] bg-[#0B101E] p-8 text-center">
        <div className="space-y-3">
          <Sparkles className="mx-auto h-10 w-10 animate-pulse text-[#F5B841]" />
          <p className="typo-title text-slate-200">Загрузка вопроса...</p>
        </div>
      </div>
    );
  }

  const maxDuration =
    phaseDur.key === phaseKey ? phaseDur.max : Math.max(remainingSec, 1);

  const progressPct =
    snapshot.phase_ends_at !== null
      ? Math.max(
          0,
          Math.min(100, (remainingSec / Math.max(maxDuration, 0.1)) * 100),
        )
      : 100;

  const specialBadge = SPECIAL_BADGE_MAP[q.type];
  const emojiRebus = isEmojiHeavy(q.visible_text);

  const answeringTeam = q.answering_team_id
    ? snapshot.teams.find((t) => t.team_id === q.answering_team_id)
    : undefined;
  const answeringPlayer = q.answering_player_id
    ? snapshot.players.find((p) => p.player_id === q.answering_player_id)
    : undefined;

  const isAnswerInputPhase =
    snapshot.phase === "TEAM_ANSWER_INPUT" ||
    snapshot.phase === "SOLO_ANSWER_INPUT";
  const isMyTeamAnswering = Boolean(
    myTeam && q.answering_team_id === myTeam.team_id,
  );
  const canSubmitTeamAnswer = isAnswerInputPhase && isMyTeamAnswering;

  const activeTeamsCount = snapshot.teams.length;
  const submittedAllCount = snapshot.teams.filter(
    (t) => t.has_submitted_all,
  ).length;

  const handleSubmitSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftAnswer.trim();
    if (!trimmed || !canSubmitTeamAnswer) return;
    onAction({ type: "submit_answer", answer: trimmed });
  };

  const handleSubmitForAll = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftAnswer.trim();
    if (!trimmed || !myTeam || myTeam.has_submitted_all) return;
    onAction({ type: "submit_for_all", answer: trimmed });
  };

  const isReadingFalsestartWait =
    snapshot.phase === "QUESTION_READING" &&
    snapshot.settings.falsestart_mode !== "off";
  const isBuzzWindow =
    snapshot.phase === "BUZZ_WINDOW" ||
    (snapshot.phase === "QUESTION_READING" &&
      snapshot.settings.falsestart_mode === "off");

  const ceilRemaining = Math.max(0, Math.ceil(remainingSec));
  const isRevealPhase = snapshot.phase === "QUESTION_REVEAL";
  const isReadingPhase = snapshot.phase === "QUESTION_READING";

  return (
    <motion.section
      key={q.cell_id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.14, ease: "easeOut" }}
      className="tv-gpu relative flex min-h-0 flex-1 flex-col justify-between gap-3 rounded-3xl border border-white/[0.08] bg-[#0B101E]/95 p-3.5 shadow-2xl backdrop-blur-md sm:gap-4 sm:p-5"
    >
      {/* Top Broadcast Header: Topic + Gold Price + Special + Monospace Timer */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-white/[0.06] pb-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3.5 py-1.5">
            <span className="typo-label shrink-0 text-[#F5B841]">ТЕМА</span>
            <span className="typo-title truncate text-white">
              «{q.display_topic || q.theme_title}»
            </span>
          </div>
          <span className="inline-flex shrink-0 items-center rounded-xl border border-[#F5B841]/45 bg-[#F5B841]/10 px-3.5 py-1 font-mono text-lg font-extrabold tabular-nums text-[#F5B841] sm:text-xl">
            {q.price}
          </span>
          {specialBadge && (
            <span
              className={`typo-label inline-flex shrink-0 items-center rounded-xl border px-3 py-1.5 ${specialBadge.className}`}
            >
              {specialBadge.label}
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {snapshot.paused && (
            <span className="typo-label inline-flex items-center gap-1.5 rounded-full border border-[#F5B841]/45 bg-[#F5B841]/15 px-3 py-1.5 text-[#F5B841]">
              <Pause className="h-3.5 w-3.5" /> ПАУЗА
            </span>
          )}
          {snapshot.phase_ends_at !== null && (
            <div
              className={`flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
                remainingSec <= 5
                  ? "border-[#F43F5E]/70 bg-[#F43F5E]/15 text-[#F43F5E]"
                  : "border-white/[0.08] bg-[#10172A] text-slate-100"
              }`}
            >
              <Clock
                className={`h-4 w-4 sm:h-5 sm:w-5 ${
                  remainingSec <= 5
                    ? "animate-pulse text-[#F43F5E]"
                    : "text-[#3B82F6]"
                }`}
              />
              <span>{ceilRemaining}с</span>
            </div>
          )}
        </div>
      </div>

      {/* Crisp Time Progress Bar */}
      {snapshot.phase_ends_at !== null && (
        <div className="h-1.5 w-full shrink-0 overflow-hidden rounded-full bg-[#05070E] ring-1 ring-white/[0.06]">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
              remainingSec <= 4
                ? "bg-[#F43F5E]"
                : isBuzzWindow
                  ? "bg-gradient-to-r from-[#10B981] to-[#3B82F6]"
                  : "bg-gradient-to-r from-[#3B82F6] to-[#F5B841]"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* FULL-SCREEN ANSWER REVEAL PODIUM */}
      {isRevealPhase ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.99 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.14, ease: "easeOut" }}
          className="tv-gpu flex min-h-0 flex-1 flex-col justify-between gap-3"
        >
          {/* Outcome Verdict Banner */}
          {q.last_verdict === "correct" ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#10B981]/50 bg-[#10B981]/15 px-4 py-3 text-emerald-100">
              <div className="flex flex-wrap items-center gap-2.5 text-lg font-extrabold sm:text-xl">
                <CheckCircle2 className="h-6 w-6 shrink-0 text-[#10B981]" />
                <span>ВЕРНО +{q.price}</span>
                {answeringTeam && (
                  <span className="rounded-full border border-[#10B981]/40 bg-[#0B101E]/70 px-3 py-0.5 text-xs font-bold text-emerald-200 sm:text-sm">
                    {answeringTeam.name}
                    {answeringPlayer ? ` (${answeringPlayer.name})` : ""}
                  </span>
                )}
              </div>
              {q.verdict_reason && (
                <p className="text-sm font-medium text-emerald-100/90 sm:text-base">
                  {q.verdict_reason}
                </p>
              )}
            </div>
          ) : q.last_verdict === "incorrect" ? (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F43F5E]/50 bg-[#F43F5E]/15 px-4 py-3 text-rose-100">
              <div className="flex flex-wrap items-center gap-2.5 text-lg font-extrabold sm:text-xl">
                <XCircle className="h-6 w-6 shrink-0 text-[#F43F5E]" />
                <span>
                  НЕВЕРНО ({q.type === "no_risk" ? "0" : `-${q.price}`})
                </span>
                {answeringTeam && (
                  <span className="rounded-full border border-[#F43F5E]/40 bg-[#0B101E]/70 px-3 py-0.5 text-xs font-bold text-rose-200 sm:text-sm">
                    {answeringTeam.name}
                    {answeringPlayer ? ` (${answeringPlayer.name})` : ""}
                  </span>
                )}
              </div>
              {q.verdict_reason && (
                <p className="text-sm font-medium text-rose-100/90 sm:text-base">
                  {q.verdict_reason}
                </p>
              )}
            </div>
          ) : (
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#F5B841]/45 bg-[#F5B841]/10 px-4 py-3 text-amber-100">
              <div className="flex items-center gap-2.5 text-lg font-extrabold text-[#F5B841] sm:text-xl">
                <Clock className="h-6 w-6 shrink-0 text-[#F5B841]" />
                <span>НИКТО НЕ УГАДАЛ</span>
              </div>
              <p className="text-sm font-medium text-slate-300 sm:text-base">
                {q.verdict_reason || "Время на нажатие кнопки вышло"}
              </p>
            </div>
          )}

          {/* Full-Height Answer Spotlight Podium */}
          <div
            className={`grid min-h-0 flex-1 gap-3 ${
              mediaSlot ? "grid-cols-1 lg:grid-cols-12" : "grid-cols-1"
            }`}
          >
            <SpotlightCard
              spotlightColor="rgba(245, 184, 65, 0.16)"
              borderColor="rgba(245, 184, 65, 0.45)"
              className={`min-h-0 border-[#F5B841]/35 bg-[#10172A] p-6 sm:p-10 ${
                mediaSlot ? "lg:col-span-6" : ""
              }`}
            >
              <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
                <div className="inline-flex items-center gap-2 rounded-full border border-[#F5B841]/35 bg-[#F5B841]/10 px-4 py-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#F5B841]" />
                  <span className="typo-label text-[#F5B841]">
                    ПРАВИЛЬНЫЙ ОТВЕТ
                  </span>
                </div>
                <p className="typo-display text-[#F5B841]">
                  {q.revealed_answer ?? "—"}
                </p>
                {q.revealed_comment && (
                  <p className="max-w-[62ch] pt-1 text-base leading-relaxed text-slate-200/90 sm:text-xl">
                    {q.revealed_comment}
                  </p>
                )}
              </div>
            </SpotlightCard>

            {mediaSlot && (
              <div className="flex min-h-0 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-[#05070E] p-2 lg:col-span-6">
                {mediaSlot}
              </div>
            )}
          </div>

          {/* Reveal Action Buttons */}
          <div className="flex shrink-0 flex-wrap items-center justify-center gap-3">
            {q.can_appeal && (
              <button
                type="button"
                onClick={() => onAction({ type: "appeal_verdict" })}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#F5B841]/50 bg-[#F5B841]/15 px-5 py-2 text-sm font-bold text-[#F5B841] transition hover:bg-[#F5B841]/25 active:scale-[0.985] sm:text-base"
              >
                <Scale className="h-5 w-5" />
                Апелляция
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={() => onAction({ type: "next_phase" })}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#F5B841] px-6 py-2 text-sm font-extrabold text-[#05070E] shadow-[0_0_20px_rgba(245,184,65,0.3)] transition hover:brightness-105 active:scale-[0.985] sm:text-base"
              >
                Дальше →
              </button>
            )}
          </div>
        </motion.div>
      ) : (
        <>
          {/* Central Question Stage: Media + GSAP Split Reveal */}
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-3">
            {mediaSlot && (
              <div className="flex min-h-0 items-center justify-center overflow-hidden rounded-2xl border border-white/[0.08] bg-[#05070E]">
                {mediaSlot}
              </div>
            )}

            <div
              className={`flex items-center justify-center rounded-2xl border border-white/[0.08] bg-[#10172A]/85 text-center ${
                mediaSlot
                  ? "shrink-0 px-5 py-4 sm:px-8 sm:py-5"
                  : "min-h-[180px] flex-1 px-6 py-8 sm:px-12 sm:py-10"
              }`}
            >
              {emojiRebus ? (
                <p className="select-none text-4xl leading-snug tracking-widest sm:text-6xl lg:text-7xl">
                  {q.visible_text || "…"}
                </p>
              ) : (
                <GsapSplitReveal
                  text={q.visible_text || "…"}
                  isReading={isReadingPhase}
                  readingWpm={snapshot.settings.reading_wpm}
                  readingDurationSec={q.reading_duration_sec}
                  paused={snapshot.paused}
                  cellId={q.cell_id}
                  className={
                    mediaSlot
                      ? "typo-title mx-auto text-white sm:text-2xl lg:text-3xl"
                      : "typo-question mx-auto text-white"
                  }
                />
              )}
            </div>
          </div>

          {/* Buzzer Phase */}
          {isBuzzerPhase && (
            <div className="shrink-0">
              {isFalsestartLocked || isTeamCooldown ? (
                <div className="flex min-h-[76px] w-full flex-col items-center justify-center gap-1 rounded-2xl border border-[#F43F5E]/50 bg-[#F43F5E]/15 px-6 py-3 text-center">
                  <div className="flex items-center gap-2 text-base font-extrabold tracking-wide text-[#F43F5E] sm:text-xl">
                    <AlertTriangle className="h-5 w-5" />
                    {isFalsestartLocked
                      ? "ФАЛЬСТАРТ! ВЫ ЗАБЛОКИРОВАНЫ"
                      : "КОМАНДА ЗАБЛОКИРОВАНА"}
                  </div>
                  <p className="text-xs font-medium text-rose-200/80 sm:text-sm">
                    Дождитесь разблокировки или следующего вопроса
                  </p>
                </div>
              ) : isSpectator || isHumanHostNoTeam ? (
                <div className="flex min-h-[64px] w-full items-center justify-center rounded-2xl border border-white/[0.08] bg-[#10172A] px-6 py-3 text-sm font-semibold text-slate-300 sm:text-base">
                  {isHumanHostNoTeam
                    ? "Режим живого ведущего: игроки готовятся жать кнопку"
                    : "Вы наблюдаете за раундом"}
                </div>
              ) : isCaptainBlocked ? (
                <div className="flex min-h-[64px] w-full items-center justify-center rounded-2xl border border-white/[0.08] bg-[#10172A] px-6 py-3 text-sm font-semibold text-slate-300 sm:text-base">
                  В этом режиме кнопку жмёт только капитан команды
                </div>
              ) : (
                <StarBorder
                  active={isBuzzWindow && canPressBuzzer}
                  color="#10B981"
                  speed="3.5s"
                  className="w-full"
                >
                  <button
                    type="button"
                    disabled={!canPressBuzzer}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      triggerBuzz();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        triggerBuzz();
                      }
                    }}
                    className={`group relative flex min-h-[76px] w-full touch-manipulation select-none flex-col items-center justify-center gap-1 rounded-[calc(1rem-1px)] px-6 py-3 text-center transition-transform duration-75 active:scale-[0.985] sm:min-h-[86px] ${
                      isReadingFalsestartWait
                        ? "bg-[#10172A] text-[#F5B841] hover:bg-[#162038]"
                        : "bg-gradient-to-r from-[#10B981] via-emerald-500 to-teal-500 text-[#05070E] shadow-[0_0_28px_rgba(16,185,129,0.4)] hover:brightness-110"
                    } disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    <div className="flex items-center gap-2.5 text-2xl font-black tracking-wider sm:text-3xl">
                      <Zap className="h-7 w-7 fill-current" />
                      {isReadingFalsestartWait
                        ? "ЖДИТЕ СИГНАЛА..."
                        : isBuzzWindow && snapshot.phase === "BUZZ_WINDOW"
                          ? "МОЖНО ЖАТЬ!"
                          : "ЖМЯК!"}
                    </div>
                    <span className="typo-label opacity-90">
                      {isReadingFalsestartWait
                        ? "(НЕ ФАЛЬСТАРТНИ!)"
                        : "(ПРОБЕЛ / ТАП)"}
                    </span>
                  </button>
                </StarBorder>
              )}
            </div>
          )}

          {/* Team / Solo Answer Input Phase */}
          {isAnswerInputPhase && (
            <div className="shrink-0 space-y-3 rounded-2xl border border-white/[0.08] bg-[#10172A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  {answeringTeam && (
                    <span
                      className="h-3.5 w-3.5 rounded-full ring-2 ring-white/30"
                      style={{ backgroundColor: answeringTeam.color }}
                    />
                  )}
                  <span className="typo-title text-white">
                    Отвечает:{" "}
                    <span className="text-[#F5B841]">
                      {answeringTeam?.name ?? "Команда"}
                    </span>
                    {answeringPlayer ? ` (${answeringPlayer.name})` : ""}
                  </span>
                  {snapshot.phase === "SOLO_ANSWER_INPUT" && (
                    <span className="typo-label rounded-full border border-violet-400/45 bg-violet-500/15 px-2.5 py-0.5 text-violet-300">
                      Сольный ответ
                    </span>
                  )}
                </div>

                {snapshot.phase_ends_at !== null && (
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
                      remainingSec <= 5
                        ? "animate-pulse border-[#F43F5E]/70 bg-[#F43F5E]/15 text-[#F43F5E]"
                        : "border-white/[0.08] bg-[#0B101E] text-[#F5B841]"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {ceilRemaining}с
                  </div>
                )}
              </div>

              {canSubmitTeamAnswer ? (
                <form
                  onSubmit={handleSubmitSingle}
                  className="flex flex-col gap-2.5 sm:flex-row"
                >
                  <input
                    type="text"
                    autoFocus
                    value={draftAnswer}
                    onChange={(e) => setDraftAnswer(e.target.value)}
                    placeholder="Введите ваш ответ..."
                    className="min-h-[52px] flex-1 rounded-xl border border-[#10B981]/60 bg-[#05070E] px-4 py-2 text-lg font-bold text-white placeholder:text-slate-500 focus:border-[#10B981] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 sm:text-xl"
                  />
                  <button
                    type="submit"
                    disabled={!draftAnswer.trim()}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#10B981] px-6 py-2 text-base font-extrabold text-[#05070E] transition hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40 sm:text-lg"
                  >
                    <Send className="h-5 w-5" />
                    Ответить
                  </button>
                </form>
              ) : snapshot.phase === "SOLO_ANSWER_INPUT" ? (
                <div className="rounded-xl border border-violet-400/35 bg-violet-500/10 px-4 py-3 text-sm font-semibold text-violet-200 sm:text-base">
                  Сольный вопрос команды «{answeringTeam?.name ?? "Команда"}» — в
                  этом розыгрыше кнопка не используется, отвечают только они
                </div>
              ) : (
                <div className="rounded-xl border border-white/[0.08] bg-[#0B101E] px-4 py-3 text-sm font-semibold text-slate-300 sm:text-base">
                  Ожидаем ответ команды {answeringTeam?.name ?? ""}...
                </div>
              )}
            </div>
          )}

          {/* For All Input Phase */}
          {snapshot.phase === "FOR_ALL_INPUT" && (
            <div className="shrink-0 space-y-3 rounded-2xl border border-[#3B82F6]/40 bg-[#10172A] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="typo-title inline-flex items-center gap-2 text-[#3B82F6]">
                    <Users className="h-5 w-5" />
                    Вопрос для всех команд
                  </span>
                  <span className="typo-label rounded-full border border-[#3B82F6]/40 bg-[#0B101E] px-3 py-1 tabular-nums text-slate-200">
                    Ответили: {submittedAllCount} / {activeTeamsCount}
                  </span>
                </div>

                {snapshot.phase_ends_at !== null && (
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1 font-mono text-base font-extrabold tabular-nums sm:text-lg ${
                      remainingSec <= 5
                        ? "animate-pulse border-[#F43F5E]/70 bg-[#F43F5E]/15 text-[#F43F5E]"
                        : "border-white/[0.08] bg-[#0B101E] text-[#3B82F6]"
                    }`}
                  >
                    <Clock className="h-4 w-4" />
                    {ceilRemaining}с
                  </div>
                )}
              </div>

              {myTeam && !isSpectator && !isHumanHostNoTeam ? (
                myTeam.has_submitted_all ? (
                  <div className="flex items-center gap-2 rounded-xl border border-[#10B981]/50 bg-[#10B981]/15 px-4 py-3 text-sm font-bold text-emerald-200 sm:text-base">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-[#10B981]" />
                    Ответ команды принят
                  </div>
                ) : (
                  <form
                    onSubmit={handleSubmitForAll}
                    className="flex flex-col gap-2.5 sm:flex-row"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={draftAnswer}
                      onChange={(e) => setDraftAnswer(e.target.value)}
                      placeholder="Ответ вашей команды..."
                      className="min-h-[52px] flex-1 rounded-xl border border-[#3B82F6]/60 bg-[#05070E] px-4 py-2 text-lg font-bold text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 sm:text-xl"
                    />
                    <button
                      type="submit"
                      disabled={!draftAnswer.trim()}
                      className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-6 py-2 text-base font-extrabold text-white transition hover:brightness-110 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40 sm:text-lg"
                    >
                      <Send className="h-5 w-5" />
                      Отправить
                    </button>
                  </form>
                )
              ) : (
                <div className="text-sm font-semibold text-slate-300 sm:text-base">
                  Команды вводят свои ответы...
                </div>
              )}
            </div>
          )}

          {/* Judgement Phase */}
          {snapshot.phase === "JUDGEMENT" && (
            <div className="flex shrink-0 flex-col items-center justify-center gap-2 rounded-2xl border border-[#F5B841]/40 bg-[#10172A] p-4 text-center">
              <Gavel className="h-7 w-7 animate-bounce text-[#F5B841]" />
              {q.submitted_answer && (
                <p className="typo-title text-white sm:text-2xl">
                  Ответ: «
                  <ShinyText
                    text={q.submitted_answer}
                    speed={4}
                    className="font-extrabold"
                  />
                  »
                </p>
              )}
              <p className="text-sm font-medium text-slate-300 sm:text-base">
                {snapshot.settings.host_mode === "ai"
                  ? "ИИ-судья оценивает ответ..."
                  : "Ведущий проверяет ответ..."}
              </p>
            </div>
          )}
        </>
      )}
    </motion.section>
  );
}
