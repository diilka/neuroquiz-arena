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
      "bg-emerald-500/20 text-emerald-200 border-emerald-400/60 shadow-[0_0_16px_rgba(16,185,129,0.25)]",
  },
  for_all: {
    label: "🎯 ВОПРОС ДЛЯ ВСЕХ",
    className:
      "bg-sky-500/20 text-sky-200 border-sky-400/60 shadow-[0_0_16px_rgba(56,189,248,0.25)]",
  },
  cat_in_bag: {
    label: "🐱 КОТ В МЕШКЕ",
    className:
      "bg-amber-500/20 text-amber-200 border-amber-400/60 shadow-[0_0_16px_rgba(251,191,36,0.25)]",
  },
  auction: {
    label: "🔨 АУКЦИОН",
    className:
      "bg-rose-500/20 text-rose-200 border-rose-400/60 shadow-[0_0_16px_rgba(244,63,94,0.25)]",
  },
  stake_self: {
    label: "⚡ ДЛЯ СЕБЯ",
    className:
      "bg-violet-500/20 text-violet-200 border-violet-400/60 shadow-[0_0_16px_rgba(139,92,246,0.25)]",
  },
  secret_public: {
    label: "🎁 СЕКРЕТ-ПОДАРОК",
    className:
      "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/60 shadow-[0_0_16px_rgba(217,70,239,0.25)]",
  },
  secret_bonus: {
    label: "🎁 СЕКРЕТ-ПОДАРОК",
    className:
      "bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/60 shadow-[0_0_16px_rgba(217,70,239,0.25)]",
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
  const q = snapshot.active_question;
  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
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

  const maxDuration =
    phaseDur.key === phaseKey ? phaseDur.max : Math.max(remainingSec, 1);

  const progressPct =
    snapshot.phase_ends_at !== null
      ? Math.max(
          0,
          Math.min(100, (remainingSec / Math.max(maxDuration, 0.1)) * 100),
        )
      : 100;

  const isBuzzerPhase =
    snapshot.phase === "QUESTION_READING" || snapshot.phase === "BUZZ_WINDOW";

  const isTeamCooldown = Boolean(
    myTeam &&
      (myTeam.blocked_for_question ||
        myTeam.cooldown_until > snapshot.server_now),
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
      <div className="flex min-h-[340px] items-center justify-center rounded-3xl border-2 border-sky-400/35 bg-gradient-to-b from-[#0b1d4d] to-[#04091a] p-8 text-center">
        <div className="space-y-3">
          <Sparkles className="mx-auto h-10 w-10 animate-pulse text-amber-300" />
          <p className="text-xl font-bold text-blue-100">Загрузка вопроса...</p>
        </div>
      </div>
    );
  }

  const specialBadge = SPECIAL_BADGE_MAP[q.type];
  const emojiRebus = isEmojiHeavy(q.visible_text);
  const isLongQuestion = q.visible_text.length > 190;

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

  return (
    <motion.section
      key={q.cell_id}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.12, ease: "easeOut" }}
      className="tv-gpu relative flex flex-col gap-4 rounded-3xl border-2 border-sky-400/35 bg-gradient-to-b from-[#11296b] via-[#0b1d4d] to-[#04091a] p-4 shadow-[0_14px_48px_rgba(4,9,26,0.85)] sm:p-6"
    >
      {/* Top Broadcast Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-xl border border-sky-400/45 bg-[#14327d] px-4 py-1.5 text-sm font-extrabold tracking-wide text-white uppercase sm:text-base">
            {q.display_topic || q.theme_title}
          </span>
          <span className="inline-flex items-center rounded-xl border-2 border-amber-400/75 bg-gradient-to-r from-amber-500/25 to-yellow-400/20 px-4 py-1.5 text-base font-black tracking-wide text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.28)] sm:text-xl">
            {q.price}
          </span>
          {specialBadge && (
            <span
              className={`inline-flex items-center rounded-xl border px-3.5 py-1.5 text-xs font-black tracking-wide sm:text-sm ${specialBadge.className}`}
            >
              {specialBadge.label}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {snapshot.paused && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-500/20 px-3.5 py-1 text-xs font-black text-amber-300">
              <Pause className="h-3.5 w-3.5" /> ПАУЗА
            </span>
          )}
          {snapshot.phase_ends_at !== null && (
            <div
              className={`flex items-center gap-2 rounded-xl border-2 px-4 py-1.5 font-mono text-base font-black sm:text-lg ${
                remainingSec <= 5
                  ? "border-rose-400/80 bg-rose-950/70 text-rose-300 shadow-[0_0_16px_rgba(244,63,94,0.35)]"
                  : "border-sky-400/50 bg-[#061130] text-sky-300"
              }`}
            >
              <Clock
                className={`h-5 w-5 ${
                  remainingSec <= 5
                    ? "animate-pulse text-rose-400"
                    : "text-sky-400"
                }`}
              />
              <span>{ceilRemaining}с</span>
            </div>
          )}
        </div>
      </div>

      {/* Crisp Time Progress Bar */}
      {snapshot.phase_ends_at !== null && (
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#04091a] ring-1 ring-sky-400/25">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
              remainingSec <= 4
                ? "bg-gradient-to-r from-rose-500 to-amber-400"
                : isBuzzWindow
                  ? "bg-gradient-to-r from-emerald-400 to-sky-400"
                  : "bg-gradient-to-r from-sky-400 to-amber-300"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {/* Media Slot */}
      {mediaSlot && (
        <div className="overflow-hidden rounded-2xl border-2 border-sky-400/35 bg-[#04091a]">
          {mediaSlot}
        </div>
      )}

      {/* Central Royal Sapphire TV Screen */}
      <div className="flex min-h-[220px] items-center justify-center rounded-2xl border-2 border-amber-400/50 bg-gradient-to-b from-[#0e2561] via-[#091842] to-[#04091a] px-5 py-8 text-center shadow-[inset_0_0_40px_rgba(56,189,248,0.12),0_0_28px_rgba(251,191,36,0.12)] sm:min-h-[290px] sm:px-10 sm:py-10 lg:min-h-[340px]">
        <p
          className={
            emojiRebus
              ? "select-none text-5xl leading-snug tracking-widest drop-shadow-[0_4px_14px_rgba(0,0,0,0.7)] sm:text-7xl lg:text-8xl"
              : isLongQuestion
                ? "text-xl font-bold leading-[1.34] tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] sm:text-3xl lg:text-4xl"
                : "text-2xl font-bold leading-[1.34] tracking-tight text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)] sm:text-4xl lg:text-[2.6rem] xl:text-5xl"
          }
        >
          {q.visible_text || "…"}
        </p>
      </div>

      {/* Buzzer Phase */}
      {isBuzzerPhase && (
        <div className="pt-1">
          {isFalsestartLocked || isTeamCooldown ? (
            <div className="flex min-h-[92px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-rose-500/70 bg-rose-950/60 px-6 py-4 text-center shadow-[0_0_24px_rgba(244,63,94,0.25)]">
              <div className="flex items-center gap-2 text-lg font-black tracking-wide text-rose-200 sm:text-xl">
                <AlertTriangle className="h-6 w-6 text-rose-400" />
                {isFalsestartLocked
                  ? "ФАЛЬСТАРТ! ВЫ ЗАБЛОКИРОВАНЫ"
                  : "КОМАНДА ЗАБЛОКИРОВАНА"}
              </div>
              <p className="text-sm font-semibold text-rose-200/85">
                Дождитесь следующего вопроса или разблокировки
              </p>
            </div>
          ) : isSpectator || isHumanHostNoTeam ? (
            <div className="flex min-h-[76px] w-full items-center justify-center rounded-2xl border border-sky-400/30 bg-[#081538] px-6 py-4 text-base font-bold text-blue-200">
              {isHumanHostNoTeam
                ? "Режим живого ведущего: игроки готовятся жать кнопку"
                : "Вы наблюдаете за раундом"}
            </div>
          ) : isCaptainBlocked ? (
            <div className="flex min-h-[76px] w-full items-center justify-center rounded-2xl border border-sky-400/30 bg-[#081538] px-6 py-4 text-base font-bold text-blue-100">
              В этом режиме кнопку жмёт только капитан команды
            </div>
          ) : (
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
              className={`group relative flex min-h-[100px] w-full touch-manipulation select-none flex-col items-center justify-center gap-1.5 rounded-2xl border-2 px-6 py-5 text-center transition-transform duration-75 active:scale-[0.985] sm:min-h-[116px] ${
                isReadingFalsestartWait
                  ? "border-amber-400/80 bg-gradient-to-br from-[#14327d] via-[#0b1d4d] to-[#06102e] text-amber-200 shadow-[0_0_24px_rgba(251,191,36,0.25)] hover:border-yellow-300"
                  : "border-emerald-300 bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-600 text-white shadow-[0_0_36px_rgba(16,185,129,0.55)] hover:brightness-110"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              <div className="flex items-center gap-3 text-2xl font-black tracking-wider sm:text-4xl">
                <Zap className="h-8 w-8 fill-current" />
                {isReadingFalsestartWait
                  ? "ЖДИТЕ СИГНАЛА..."
                  : isBuzzWindow && snapshot.phase === "BUZZ_WINDOW"
                    ? "МОЖНО ЖАТЬ!"
                    : "ЖМЯК!"}
              </div>
              <span className="text-xs font-black uppercase tracking-widest opacity-95 sm:text-sm">
                {isReadingFalsestartWait
                  ? "(НЕ ФАЛЬСТАРТНИ!)"
                  : "(ПРОБЕЛ / ТАП)"}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Team / Solo Answer Input Phase */}
      {isAnswerInputPhase && (
        <div className="space-y-4 rounded-2xl border-2 border-amber-400/50 bg-[#081538] p-4 shadow-lg sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {answeringTeam && (
                <span
                  className="h-4 w-4 rounded-full ring-2 ring-white/40"
                  style={{ backgroundColor: answeringTeam.color }}
                />
              )}
              <span className="text-base font-extrabold text-white sm:text-xl">
                Отвечает:{" "}
                <span className="text-amber-300">
                  {answeringTeam?.name ?? "Команда"}
                </span>
                {answeringPlayer ? ` (${answeringPlayer.name})` : ""}
              </span>
              {snapshot.phase === "SOLO_ANSWER_INPUT" && (
                <span className="rounded-full border border-violet-400/50 bg-violet-500/20 px-3 py-0.5 text-xs font-black text-violet-200">
                  Личный ответ
                </span>
              )}
            </div>

            {snapshot.phase_ends_at !== null && (
              <div
                className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-1.5 font-mono text-lg font-black sm:text-2xl ${
                  remainingSec <= 5
                    ? "border-rose-400 bg-rose-950/80 text-rose-300 animate-pulse"
                    : "border-amber-400/60 bg-[#04091a] text-amber-300"
                }`}
              >
                <Clock className="h-5 w-5" />
                {ceilRemaining}с
              </div>
            )}
          </div>

          {canSubmitTeamAnswer ? (
            <form
              onSubmit={handleSubmitSingle}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <input
                type="text"
                autoFocus
                value={draftAnswer}
                onChange={(e) => setDraftAnswer(e.target.value)}
                placeholder="Введите ваш ответ..."
                className="min-h-[60px] flex-1 rounded-xl border-2 border-emerald-400/70 bg-[#04091a] px-5 py-3 text-xl font-bold text-white placeholder:text-blue-300/45 focus:border-emerald-300 focus:outline-none focus:ring-2 focus:ring-emerald-400/35 sm:text-2xl"
              />
              <button
                type="submit"
                disabled={!draftAnswer.trim()}
                className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-xl bg-emerald-500 px-7 py-3 text-lg font-black text-[#04091a] transition-transform duration-75 hover:bg-emerald-400 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40 sm:text-xl"
              >
                <Send className="h-5 w-5" />
                Ответить
              </button>
            </form>
          ) : isMyTeamAnswering ? (
            <div className="rounded-xl border border-amber-400/45 bg-amber-500/15 px-5 py-4 text-base font-bold text-amber-200">
              💡 Накидывайте версии в командный чат — капитан вставит их в 1
              клик!
            </div>
          ) : (
            <div className="rounded-xl border border-sky-400/30 bg-[#04091a]/80 px-5 py-4 text-base font-bold text-blue-200">
              Ожидаем ответ команды {answeringTeam?.name ?? ""}...
            </div>
          )}
        </div>
      )}

      {/* For All Input Phase */}
      {snapshot.phase === "FOR_ALL_INPUT" && (
        <div className="space-y-4 rounded-2xl border-2 border-sky-400/60 bg-[#081538] p-4 shadow-lg sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 text-base font-black text-sky-300 sm:text-xl">
                <Users className="h-5 w-5" />
                Вопрос для всех команд
              </span>
              <span className="rounded-full border border-sky-400/45 bg-[#14327d] px-3.5 py-1 text-xs font-black text-sky-200 sm:text-sm">
                Ответили: {submittedAllCount} / {activeTeamsCount}
              </span>
            </div>

            {snapshot.phase_ends_at !== null && (
              <div
                className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-1.5 font-mono text-lg font-black sm:text-2xl ${
                  remainingSec <= 5
                    ? "border-rose-400 bg-rose-950/80 text-rose-300 animate-pulse"
                    : "border-sky-400/60 bg-[#04091a] text-sky-300"
                }`}
              >
                <Clock className="h-5 w-5" />
                {ceilRemaining}с
              </div>
            )}
          </div>

          {myTeam && !isSpectator && !isHumanHostNoTeam ? (
            myTeam.has_submitted_all ? (
              <div className="flex items-center gap-2.5 rounded-xl border-2 border-emerald-400/60 bg-emerald-500/15 px-5 py-4 text-base font-black text-emerald-200 sm:text-lg">
                <CheckCircle2 className="h-6 w-6 shrink-0 text-emerald-300" />
                Ответ команды принят ✅
              </div>
            ) : (
              <form
                onSubmit={handleSubmitForAll}
                className="flex flex-col gap-3 sm:flex-row"
              >
                <input
                  type="text"
                  autoFocus
                  value={draftAnswer}
                  onChange={(e) => setDraftAnswer(e.target.value)}
                  placeholder="Ответ вашей команды..."
                  className="min-h-[60px] flex-1 rounded-xl border-2 border-sky-400/70 bg-[#04091a] px-5 py-3 text-xl font-bold text-white placeholder:text-blue-300/45 focus:border-sky-300 focus:outline-none focus:ring-2 focus:ring-sky-400/35 sm:text-2xl"
                />
                <button
                  type="submit"
                  disabled={!draftAnswer.trim()}
                  className="inline-flex min-h-[60px] items-center justify-center gap-2 rounded-xl bg-sky-400 px-7 py-3 text-lg font-black text-[#04091a] transition-transform duration-75 hover:bg-sky-300 active:scale-[0.985] disabled:cursor-not-allowed disabled:opacity-40 sm:text-xl"
                >
                  <Send className="h-5 w-5" />
                  Отправить
                </button>
              </form>
            )
          ) : (
            <div className="text-base font-bold text-blue-200">
              Команды вводят свои ответы...
            </div>
          )}
        </div>
      )}

      {/* Judgement Phase */}
      {snapshot.phase === "JUDGEMENT" && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-amber-400/50 bg-[#081538] p-6 text-center">
          <Gavel className="h-8 w-8 animate-bounce text-amber-300" />
          {q.submitted_answer && (
            <p className="text-xl font-black text-white sm:text-2xl">
              Ответ: «{q.submitted_answer}»
            </p>
          )}
          <p className="text-base font-semibold text-blue-200">
            {snapshot.settings.host_mode === "ai"
              ? "ИИ-судья оценивает ответ..."
              : "Ведущий проверяет ответ..."}
          </p>
        </div>
      )}

      {/* Question Reveal Phase — ALWAYS shows verdict banner & GIANT correct answer */}
      {snapshot.phase === "QUESTION_REVEAL" && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.12, ease: "easeOut" }}
          className="tv-gpu space-y-4 rounded-2xl border-2 border-sky-400/40 bg-[#071336] p-4 sm:p-6"
        >
          {/* Outcome Status Banner (ALWAYS rendered) */}
          {q.last_verdict === "correct" ? (
            <div className="flex flex-col gap-2 rounded-2xl border-2 border-emerald-400/70 bg-emerald-500/20 p-4 text-emerald-100 shadow-[0_0_24px_rgba(16,185,129,0.2)] sm:p-5">
              <div className="flex flex-wrap items-center gap-2.5 text-xl font-black sm:text-2xl">
                <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-300" />
                <span>✅ ВЕРНО! +{q.price}</span>
                {answeringTeam && (
                  <span className="rounded-full border border-emerald-300/40 bg-emerald-950/50 px-3 py-0.5 text-sm font-extrabold text-emerald-200">
                    {answeringTeam.name}
                    {answeringPlayer ? ` (${answeringPlayer.name})` : ""}
                  </span>
                )}
              </div>
              {q.verdict_reason && (
                <p className="text-base font-medium text-emerald-100/95 sm:text-lg">
                  {q.verdict_reason}
                </p>
              )}
            </div>
          ) : q.last_verdict === "incorrect" ? (
            <div className="flex flex-col gap-2 rounded-2xl border-2 border-rose-400/70 bg-rose-500/20 p-4 text-rose-100 shadow-[0_0_24px_rgba(244,63,94,0.2)] sm:p-5">
              <div className="flex flex-wrap items-center gap-2.5 text-xl font-black sm:text-2xl">
                <XCircle className="h-7 w-7 shrink-0 text-rose-300" />
                <span>
                  ❌ НЕВЕРНО ({q.type === "no_risk" ? "0" : `-${q.price}`})
                </span>
                {answeringTeam && (
                  <span className="rounded-full border border-rose-300/40 bg-rose-950/50 px-3 py-0.5 text-sm font-extrabold text-rose-200">
                    {answeringTeam.name}
                    {answeringPlayer ? ` (${answeringPlayer.name})` : ""}
                  </span>
                )}
              </div>
              {q.verdict_reason && (
                <p className="text-base font-medium text-rose-100/95 sm:text-lg">
                  {q.verdict_reason}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2 rounded-2xl border-2 border-amber-400/70 bg-gradient-to-r from-amber-500/20 via-[#14327d]/80 to-sky-500/20 p-4 text-amber-100 shadow-[0_0_24px_rgba(251,191,36,0.2)] sm:p-5">
              <div className="flex items-center gap-2.5 text-xl font-black text-amber-300 sm:text-2xl">
                <Clock className="h-7 w-7 shrink-0 text-amber-300" />
                <span>⏱ НИКТО НЕ УГАДАЛ</span>
              </div>
              <p className="text-base font-semibold text-blue-100 sm:text-lg">
                {q.verdict_reason || "Время на нажатие кнопки вышло"}
              </p>
            </div>
          )}

          {/* GIANT Gold Correct Answer Plaque */}
          <div className="w-full space-y-3 rounded-2xl border-2 border-amber-400/75 bg-gradient-to-b from-[#162d6e] via-[#0d1f52] to-[#06102e] p-5 shadow-[0_0_32px_rgba(251,191,36,0.22)] sm:p-7">
            <div className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.2em] text-amber-300 sm:text-base">
              <ShieldCheck className="h-5 w-5 text-amber-300" />
              ПРАВИЛЬНЫЙ ОТВЕТ
            </div>
            <p className="text-3xl font-black leading-tight tracking-tight text-amber-300 drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)] sm:text-5xl lg:text-6xl">
              {q.revealed_answer ?? "—"}
            </p>
            {q.revealed_comment && (
              <p className="pt-1 text-base leading-relaxed text-blue-100/95 sm:text-xl lg:text-2xl">
                {q.revealed_comment}
              </p>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            {q.can_appeal && (
              <button
                type="button"
                onClick={() => onAction({ type: "appeal_verdict" })}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl border-2 border-amber-400/65 bg-amber-500/20 px-5 py-2.5 text-base font-black text-amber-200 transition-transform duration-75 hover:bg-amber-500/30 active:scale-[0.985]"
              >
                <Scale className="h-5 w-5" />
                ⚖️ Оспорить (Апелляция ИИ-судье)
              </button>
            )}
            {isHost && (
              <button
                type="button"
                onClick={() => onAction({ type: "next_phase" })}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-6 py-2.5 text-base font-black text-[#04091a] shadow-[0_0_20px_rgba(251,191,36,0.35)] transition-transform duration-75 hover:brightness-105 active:scale-[0.985]"
              >
                Дальше →
              </button>
            )}
          </div>
        </motion.div>
      )}
    </motion.section>
  );
}
