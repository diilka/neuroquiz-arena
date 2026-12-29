import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
      "bg-emerald-500/15 text-emerald-300 border-emerald-400/40 shadow-[0_0_16px_rgba(16,185,129,0.2)]",
  },
  for_all: {
    label: "🎯 ВОПРОС ДЛЯ ВСЕХ",
    className:
      "bg-sky-500/15 text-sky-300 border-sky-400/40 shadow-[0_0_16px_rgba(56,189,248,0.2)]",
  },
  cat_in_bag: {
    label: "🐱 КОТ В МЕШКЕ",
    className:
      "bg-amber-500/15 text-amber-300 border-amber-400/40 shadow-[0_0_16px_rgba(245,158,11,0.2)]",
  },
  auction: {
    label: "🔨 АУКЦИОН",
    className:
      "bg-rose-500/15 text-rose-300 border-rose-400/40 shadow-[0_0_16px_rgba(244,63,94,0.2)]",
  },
  stake_self: {
    label: "⚡ ДЛЯ СЕБЯ",
    className:
      "bg-violet-500/15 text-violet-300 border-violet-400/40 shadow-[0_0_16px_rgba(139,92,246,0.2)]",
  },
  secret_public: {
    label: "🎁 СЕКРЕТ-ПОДАРОК",
    className:
      "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/40 shadow-[0_0_16px_rgba(217,70,239,0.2)]",
  },
  secret_bonus: {
    label: "🎁 СЕКРЕТ-ПОДАРОК",
    className:
      "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-400/40 shadow-[0_0_16px_rgba(217,70,239,0.2)]",
  },
};

function isEmojiHeavy(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const emojiMatches = trimmed.match(/\p{Extended_Pictographic}/gu) ?? [];
  if (emojiMatches.length === 0) return false;
  const nonEmoji = trimmed
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\s+\-=→←↔❓❔❗.,:;!?/\\()[\]]/gu, "")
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
  const q = snapshot.active_question;
  const me = snapshot.players.find((p) => p.player_id === snapshot.you_player_id);
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;
  const isHost =
    me?.player_id === snapshot.host_player_id || me?.role === "host";

  const phaseKey = `${snapshot.phase}:${q?.cell_id ?? ""}`;
  const [phaseDur, setPhaseDur] = useState<{ key: string; max: number }>({
    key: phaseKey,
    max: Math.max(remainingSec, 1),
  });

  if (phaseDur.key !== phaseKey) {
    setPhaseDur({ key: phaseKey, max: Math.max(remainingSec, 1) });
  } else if (remainingSec > phaseDur.max) {
    setPhaseDur({ key: phaseKey, max: remainingSec });
  }

  const maxDuration = phaseDur.key === phaseKey ? phaseDur.max : Math.max(remainingSec, 1);

  const progressPct =
    snapshot.phase_ends_at !== null
      ? Math.max(0, Math.min(100, (remainingSec / Math.max(maxDuration, 0.1)) * 100))
      : 100;

  const isBuzzerPhase =
    snapshot.phase === "QUESTION_READING" || snapshot.phase === "BUZZ_WINDOW";

  const isTeamCooldown = Boolean(
    myTeam &&
      (myTeam.blocked_for_question ||
        myTeam.cooldown_until > snapshot.server_now)
  );
  const isFalsestartLocked = Boolean(me?.falsestart_locked);
  const isCaptainBlocked =
    snapshot.settings.buzzer_mode === "captain_only" && !me?.is_captain;
  const isHumanHostNoTeam =
    snapshot.settings.host_mode === "human" && isHost && !myTeam;
  const isSpectator = me?.role === "spectator" || !myTeam;

  const canPressBuzzer =
    isBuzzerPhase &&
    !snapshot.paused &&
    !isSpectator &&
    !isHumanHostNoTeam &&
    !isFalsestartLocked &&
    !isTeamCooldown &&
    !isCaptainBlocked;

  const lastBuzzTsRef = useRef<number>(0);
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
      <div className="flex min-h-[320px] items-center justify-center rounded-3xl border border-slate-700/50 bg-[#0f172a]/90 p-8 text-center">
        <div className="space-y-2">
          <Sparkles className="mx-auto h-8 w-8 animate-pulse text-amber-400" />
          <p className="text-base font-medium text-slate-300">
            Загрузка вопроса...
          </p>
        </div>
      </div>
    );
  }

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
    myTeam && q.answering_team_id === myTeam.team_id
  );
  const canSubmitTeamAnswer =
    isAnswerInputPhase &&
    isMyTeamAnswering &&
    (snapshot.phase === "SOLO_ANSWER_INPUT"
      ? q.answering_player_id === me?.player_id ||
        (!q.answering_player_id && Boolean(me?.is_captain))
      : q.answering_player_id === me?.player_id ||
        Boolean(me?.is_captain) ||
        !q.answering_player_id);

  const activeTeamsCount = snapshot.teams.length;
  const submittedAllCount = snapshot.teams.filter(
    (t) => t.has_submitted_all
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

  return (
    <motion.section
      key={q.cell_id}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="relative flex flex-col gap-4 rounded-3xl border border-slate-700/60 bg-gradient-to-b from-[#131c31]/95 to-[#0b1224]/95 p-4 shadow-2xl backdrop-blur-xl sm:p-6"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-xl border border-slate-600/50 bg-slate-800/80 px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-200 sm:text-sm">
            {q.display_topic || q.theme_title}
          </span>
          <span className="inline-flex items-center rounded-xl border border-amber-400/50 bg-gradient-to-r from-amber-500/20 to-yellow-500/15 px-3.5 py-1.5 text-sm font-black tracking-wide text-amber-300 shadow-[0_0_20px_rgba(245,197,66,0.2)] sm:text-base">
            {q.price}
          </span>
          {specialBadge && (
            <span
              className={`inline-flex items-center rounded-xl border px-3 py-1.5 text-xs font-bold tracking-wide sm:text-sm ${specialBadge.className}`}
            >
              {specialBadge.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {snapshot.paused && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
              <Pause className="h-3.5 w-3.5" /> ПАУЗА
            </span>
          )}
          {snapshot.phase_ends_at !== null && (
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-700/70 bg-slate-900/80 px-3 py-1.5 font-mono text-sm font-bold text-slate-200">
              <Clock
                className={`h-4 w-4 ${
                  remainingSec <= 5
                    ? "animate-pulse text-rose-400"
                    : "text-sky-400"
                }`}
              />
              <span className={remainingSec <= 5 ? "text-rose-400" : ""}>
                {Math.max(0, Math.ceil(remainingSec))}с
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Smooth Time Progress Bar */}
      {snapshot.phase_ends_at !== null && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
          <motion.div
            className={`h-full rounded-full transition-colors duration-300 ${
              remainingSec <= 4
                ? "bg-gradient-to-r from-rose-500 to-orange-400"
                : isBuzzWindow
                  ? "bg-gradient-to-r from-emerald-400 to-teal-400"
                  : "bg-gradient-to-r from-blue-500 to-amber-400"
            }`}
            initial={false}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.2, ease: "linear" }}
          />
        </div>
      )}

      {/* Media Slot */}
      {mediaSlot && (
        <div className="overflow-hidden rounded-2xl border border-slate-700/60 bg-slate-950/70">
          {mediaSlot}
        </div>
      )}

      {/* Question Text */}
      <div className="flex min-h-[140px] items-center justify-center rounded-2xl border border-slate-700/40 bg-[#090f20]/80 px-4 py-6 text-center sm:min-h-[180px] sm:px-8 sm:py-8">
        <p
          className={
            emojiRebus
              ? "select-none text-4xl leading-snug tracking-widest sm:text-5xl md:text-6xl"
              : "text-xl font-semibold leading-relaxed text-slate-50 sm:text-2xl md:text-3xl"
          }
        >
          {q.visible_text || "…"}
        </p>
      </div>

      {/* Buzzer Phase */}
      {isBuzzerPhase && (
        <div className="pt-1">
          {isFalsestartLocked || isTeamCooldown ? (
            <div className="flex min-h-[84px] w-full flex-col items-center justify-center gap-1 rounded-2xl border-2 border-rose-500/60 bg-rose-950/50 px-6 py-4 text-center shadow-[0_0_25px_rgba(244,63,94,0.2)]">
              <div className="flex items-center gap-2 text-base font-black tracking-wide text-rose-300 sm:text-lg">
                <AlertTriangle className="h-5 w-5" />
                {isFalsestartLocked
                  ? "ФАЛЬСТАРТ! ВЫ ЗАБЛОКИРОВАНЫ"
                  : "КОМАНДА ЗАБЛОКИРОВАНА"}
              </div>
              <p className="text-xs text-rose-200/80 sm:text-sm">
                Дождитесь следующего вопроса или разблокировки
              </p>
            </div>
          ) : isSpectator || isHumanHostNoTeam ? (
            <div className="flex min-h-[72px] w-full items-center justify-center rounded-2xl border border-slate-700/60 bg-slate-900/60 px-6 py-4 text-sm font-semibold text-slate-400">
              {isHumanHostNoTeam
                ? "Режим живого ведущего: игроки готовятся жать кнопку"
                : "Вы наблюдаете за раундом"}
            </div>
          ) : isCaptainBlocked ? (
            <div className="flex min-h-[72px] w-full items-center justify-center rounded-2xl border border-slate-700/60 bg-slate-900/60 px-6 py-4 text-sm font-semibold text-slate-300">
              В этом режиме кнопку жмёт только капитан команды
            </div>
          ) : (
            <motion.button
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
              whileTap={canPressBuzzer ? { scale: 0.97 } : undefined}
              className={`group relative flex min-h-[96px] w-full touch-manipulation select-none flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-6 py-5 text-center transition-all sm:min-h-[112px] ${
                isReadingFalsestartWait
                  ? "border-amber-400/70 bg-gradient-to-br from-slate-900 via-blue-950/80 to-amber-950/50 text-amber-200 shadow-[0_0_24px_rgba(59,130,246,0.25)] hover:border-amber-300"
                  : "animate-pulse border-emerald-300 bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 text-white shadow-[0_0_40px_rgba(16,185,129,0.55)] hover:brightness-110"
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
              <span className="text-xs font-bold uppercase tracking-widest opacity-90 sm:text-sm">
                {isReadingFalsestartWait
                  ? "(НЕ ФАЛЬСТАРТНИ!)"
                  : "(ПРОБЕЛ / ТАП)"}
              </span>
            </motion.button>
          )}
        </div>
      )}

      {/* Team / Solo Answer Input Phase */}
      {isAnswerInputPhase && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-4 rounded-2xl border border-slate-700/60 bg-slate-900/75 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {answeringTeam && (
                <span
                  className="h-3.5 w-3.5 rounded-full"
                  style={{ backgroundColor: answeringTeam.color }}
                />
              )}
              <span className="text-sm font-bold text-slate-200 sm:text-base">
                Отвечает:{" "}
                <span className="text-amber-300">
                  {answeringTeam?.name ?? "Команда"}
                </span>
                {answeringPlayer ? ` (${answeringPlayer.name})` : ""}
              </span>
            </div>
            {snapshot.phase === "SOLO_ANSWER_INPUT" && (
              <span className="rounded-full bg-violet-500/20 px-2.5 py-0.5 text-xs font-bold text-violet-300">
                Личный ответ
              </span>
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
                className="min-h-[48px] flex-1 rounded-xl border border-emerald-400/50 bg-[#070b19] px-4 py-3 text-base font-medium text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/30"
              />
              <button
                type="submit"
                disabled={!draftAnswer.trim()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-base font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                Ответить
              </button>
            </form>
          ) : isMyTeamAnswering ? (
            <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 px-4 py-3 text-sm font-medium text-amber-200">
              💡 Накидывайте версии в командный чат — капитан вставит их в 1
              клик!
            </div>
          ) : (
            <div className="rounded-xl border border-slate-700/60 bg-slate-950/60 px-4 py-3 text-sm text-slate-400">
              Ожидаем ответ команды {answeringTeam?.name ?? ""}...
            </div>
          )}
        </motion.div>
      )}

      {/* For All Input Phase */}
      {snapshot.phase === "FOR_ALL_INPUT" && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="space-y-4 rounded-2xl border border-sky-500/40 bg-sky-950/20 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-bold text-sky-300 sm:text-base">
              <Users className="h-4 w-4" />
              Вопрос для всех команд
            </span>
            <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-xs font-bold text-sky-200">
              Ответили: {submittedAllCount} / {activeTeamsCount}
            </span>
          </div>

          {myTeam && !isSpectator && !isHumanHostNoTeam ? (
            myTeam.has_submitted_all ? (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3.5 text-sm font-bold text-emerald-300 sm:text-base">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                Ответ команды принят ✅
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
                  className="min-h-[48px] flex-1 rounded-xl border border-sky-400/50 bg-[#070b19] px-4 py-3 text-base font-medium text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-sky-400/30"
                />
                <button
                  type="submit"
                  disabled={!draftAnswer.trim()}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-sky-500 px-6 py-3 text-base font-bold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                  Отправить
                </button>
              </form>
            )
          ) : (
            <div className="text-sm text-slate-400">
              Команды вводят свои ответы...
            </div>
          )}
        </motion.div>
      )}

      {/* Judgement Phase */}
      {snapshot.phase === "JUDGEMENT" && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-amber-400/30 bg-slate-900/80 p-5 text-center">
          <Gavel className="h-7 w-7 animate-bounce text-amber-400" />
          {q.submitted_answer && (
            <p className="text-base font-semibold text-slate-100 sm:text-lg">
              Ответ: «{q.submitted_answer}»
            </p>
          )}
          <p className="text-sm text-slate-400">
            {snapshot.settings.host_mode === "ai"
              ? "ИИ-судья оценивает ответ..."
              : "Ведущий проверяет ответ..."}
          </p>
        </div>
      )}

      {/* Question Reveal Phase */}
      <AnimatePresence>
        {snapshot.phase === "QUESTION_REVEAL" && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-4 rounded-2xl border border-slate-700/70 bg-slate-900/90 p-4 sm:p-5"
          >
            {q.last_verdict && (
              <div
                className={`flex flex-col gap-1.5 rounded-2xl border p-4 ${
                  q.last_verdict === "correct"
                    ? "border-emerald-400/50 bg-emerald-500/15 text-emerald-200"
                    : "border-rose-400/50 bg-rose-500/15 text-rose-200"
                }`}
              >
                <div className="flex items-center gap-2 text-lg font-black sm:text-xl">
                  {q.last_verdict === "correct" ? (
                    <>
                      <CheckCircle2 className="h-6 w-6 text-emerald-400" />
                      <span>ВЕРНО +{q.price}</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-6 w-6 text-rose-400" />
                      <span>
                        НЕВЕРНО {q.type === "no_risk" ? "0" : `-${q.price}`}
                      </span>
                    </>
                  )}
                </div>
                {q.verdict_reason && (
                  <p className="text-sm opacity-90">{q.verdict_reason}</p>
                )}
              </div>
            )}

            <div className="space-y-2 rounded-2xl border border-slate-700/60 bg-[#070b19]/80 p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                <ShieldCheck className="h-4 w-4" />
                Правильный ответ
              </div>
              <p className="text-lg font-extrabold text-white sm:text-xl">
                {q.revealed_answer ?? "—"}
              </p>
              {q.revealed_comment && (
                <p className="pt-1 text-sm leading-relaxed text-slate-300">
                  {q.revealed_comment}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3">
              {q.can_appeal && (
                <button
                  type="button"
                  onClick={() => onAction({ type: "appeal_verdict" })}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-sm font-bold text-amber-200 transition hover:bg-amber-500/25"
                >
                  <Scale className="h-4 w-4" />
                  ⚖️ Оспорить (Апелляция ИИ-судье)
                </button>
              )}
              {isHost && (
                <button
                  type="button"
                  onClick={() => onAction({ type: "next_phase" })}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-500 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-blue-400"
                >
                  Дальше →
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
