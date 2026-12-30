import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Check,
  Crown,
  Lightbulb,
  Lock,
  MessageSquare,
  Send,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import type { ClientWsAction, PublicRoomSnapshot } from "../types/game";
import {
  GsapScoreCounter,
  SpotlightCard,
  StarBorder,
} from "./reactbits";

export interface TeamPodiumProps {
  snapshot: PublicRoomSnapshot;
}

export interface TeamSidebarAndChatProps {
  snapshot: PublicRoomSnapshot;
  draftAnswer: string;
  onPickSuggestion: (text: string) => void;
  onAction: (a: ClientWsAction) => void;
}

export function TeamSidebarAndChat({ snapshot }: TeamPodiumProps) {
  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;

  const podiumGridClass =
    snapshot.teams.length <= 1
      ? "grid-cols-1"
      : snapshot.teams.length === 2
        ? "grid-cols-2"
        : snapshot.teams.length === 3
          ? "grid-cols-2 sm:grid-cols-3"
          : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";

  if (snapshot.teams.length === 0) return null;

  return (
    <section
      aria-label="Трибуна команд"
      className={`grid shrink-0 gap-2 ${podiumGridClass}`}
    >
      {snapshot.teams.map((team) => {
        const members = snapshot.players.filter(
          (p) => p.team_id === team.team_id,
        );
        const isSelecting = snapshot.selecting_team_id === team.team_id;
        const isAnswering =
          snapshot.active_question?.answering_team_id === team.team_id;
        const isBlocked =
          team.blocked_for_question ||
          team.cooldown_until > snapshot.server_now;
        const isMine = myTeam?.team_id === team.team_id;
        const isHighlighted = isSelecting || isAnswering;

        const cardContent = (
          <SpotlightCard
            spotlightColor={`${team.color}22`}
            borderColor={team.color}
            className={`h-full w-full ${
              isHighlighted
                ? "border-transparent bg-[#10172A]/95"
                : isMine
                  ? "border-[#3B82F6]/40 bg-[#0B101E]/95"
                  : "bg-[#0B101E]/90"
            }`}
          >
            {/* Thin 2px Team Color Accent Bar */}
            <div
              className="absolute inset-x-0 top-0 h-[2px]"
              style={{
                backgroundColor: team.color,
                boxShadow: isHighlighted
                  ? `0 0 12px ${team.color}`
                  : undefined,
              }}
            />

            <div className="flex min-h-[50px] items-center justify-between gap-2 px-2.5 py-2 sm:min-h-[60px] sm:gap-3 sm:px-3.5">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 sm:gap-1.5">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: team.color }}
                  />
                  <h3 className="truncate text-xs font-bold tracking-tight text-white sm:text-sm">
                    {team.name}
                  </h3>
                  {isMine && (
                    <span className="shrink-0 rounded-md border border-[#3B82F6]/40 bg-[#3B82F6]/15 px-1 py-0.5 text-[9px] font-bold leading-none text-blue-200 sm:px-1.5 sm:text-[10px]">
                      ВЫ
                    </span>
                  )}
                  {isAnswering ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#10B981]/40 bg-[#10B981]/15 px-1 py-0.5 text-[9px] font-bold leading-none text-[#10B981] sm:px-1.5 sm:text-[10px]">
                      <Zap className="h-2.5 w-2.5" />
                      ЖМЯК!
                    </span>
                  ) : isSelecting ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md border border-[#F5B841]/40 bg-[#F5B841]/15 px-1 py-0.5 text-[9px] font-bold leading-none text-[#F5B841] sm:px-1.5 sm:text-[10px]">
                      <Sparkles className="h-2.5 w-2.5" />
                      ХОД
                    </span>
                  ) : isBlocked ? (
                    <span className="inline-flex shrink-0 items-center gap-0.5 text-[9px] font-semibold text-[#F43F5E] sm:text-[10px]">
                      <Lock className="h-2.5 w-2.5" />
                      Блок
                    </span>
                  ) : null}
                </div>

                {members.length > 0 && (
                  <div
                    className={`mt-1 items-center gap-2 overflow-hidden text-[11px] text-slate-400 ${
                      snapshot.teams.length >= 2 ? "hidden sm:flex" : "flex"
                    }`}
                  >
                    {members.slice(0, 4).map((m) => (
                      <span
                        key={m.player_id}
                        className={`inline-flex items-center gap-1 truncate ${
                          m.falsestart_locked ? "text-[#F43F5E]" : ""
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            m.connected ? "bg-[#10B981]" : "bg-slate-600"
                          }`}
                        />
                        {m.is_captain && (
                          <Crown className="h-2.5 w-2.5 shrink-0 text-[#F5B841]" />
                        )}
                        <span className="max-w-[72px] truncate">{m.name}</span>
                      </span>
                    ))}
                    {members.length > 4 && (
                      <span className="text-[10px] text-slate-500">
                        +{members.length - 4}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <GsapScoreCounter
                value={team.score}
                className={`shrink-0 font-mono text-lg font-extrabold tracking-tight tabular-nums sm:text-2xl ${
                  team.score < 0 ? "text-[#F43F5E]" : "text-[#F5B841]"
                }`}
              />
            </div>
          </SpotlightCard>
        );

        return isHighlighted ? (
          <StarBorder
            key={team.team_id}
            active
            color={team.color}
            className="w-full"
          >
            {cardContent}
          </StarBorder>
        ) : (
          <div key={team.team_id} className="w-full">
            {cardContent}
          </div>
        );
      })}
    </section>
  );
}

export function TeamChatDock({
  snapshot,
  draftAnswer,
  onPickSuggestion,
  onAction,
}: TeamSidebarAndChatProps) {
  const [chatText, setChatText] = useState("");
  const [isSuggestion, setIsSuggestion] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [lastReadLen, setLastReadLen] = useState<number>(
    snapshot.your_team_chat.length,
  );
  const [dismissedSuggestionId, setDismissedSuggestionId] = useState<
    string | null
  >(null);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const chatInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (chatOpen) {
      setLastReadLen(snapshot.your_team_chat.length);
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
      window.setTimeout(() => chatInputRef.current?.focus(), 60);
    }
  }, [snapshot.your_team_chat.length, chatOpen]);

  useEffect(() => {
    if (!chatOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLastReadLen(snapshot.your_team_chat.length);
        setChatOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chatOpen, snapshot.your_team_chat.length]);

  const latestSuggestion = useMemo(() => {
    for (let i = snapshot.your_team_chat.length - 1; i >= 0; i -= 1) {
      const msg = snapshot.your_team_chat[i];
      if (msg.is_suggestion) {
        return msg;
      }
    }
    return null;
  }, [snapshot.your_team_chat]);

  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;

  if (!myTeam) return null;

  const unreadCount = chatOpen
    ? 0
    : Math.max(0, snapshot.your_team_chat.length - lastReadLen);

  const showFloatingSuggestion =
    !chatOpen &&
    Boolean(latestSuggestion) &&
    latestSuggestion?.id !== dismissedSuggestionId;

  const handleSendChat = (e: React.FormEvent, forceSuggestion?: boolean) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    onAction({
      type: "team_chat",
      text: trimmed,
      is_suggestion: forceSuggestion ?? isSuggestion,
    });
    setChatText("");
    setIsSuggestion(false);
  };

  return (
    <>
      {/* Instant Teammate Version Pill above Bottom Dock */}
      <AnimatePresence>
        {showFloatingSuggestion && latestSuggestion && (
          <motion.div
            key={latestSuggestion.id}
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            className="fixed right-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom,0px))] z-40 flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-2xl border border-[#F5B841]/40 bg-[#0B101E]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur-md sm:right-6 sm:max-w-sm sm:gap-2.5 sm:px-3.5 sm:py-2.5"
          >
            <Lightbulb className="h-4 w-4 shrink-0 text-[#F5B841]" />
            <div className="min-w-0 flex-1">
              <span className="font-bold text-[#F5B841]">
                Версии ({latestSuggestion.sender_name}):{" "}
              </span>
              <span className="break-words text-slate-100">
                «{latestSuggestion.text}»
              </span>
            </div>
            <button
              type="button"
              onClick={() => onPickSuggestion(latestSuggestion.text)}
              className="shrink-0 cursor-pointer rounded-xl bg-[#F5B841] px-2.5 py-1.5 text-[11px] font-extrabold text-[#05070E] transition hover:brightness-105"
            >
              {draftAnswer.trim() === latestSuggestion.text.trim()
                ? "Вставлено"
                : "В ответ"}
            </button>
            <button
              type="button"
              onClick={() => setDismissedSuggestionId(latestSuggestion.id)}
              aria-label="Скрыть подсказку"
              className="shrink-0 cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/[0.08] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dock Trigger Button */}
      <button
        type="button"
        onClick={() => {
          setLastReadLen(snapshot.your_team_chat.length);
          setChatOpen(true);
        }}
        aria-label="Чат команды"
        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#10172A] px-3 py-1.5 text-xs font-bold text-slate-100 transition hover:border-[#F5B841]/45 hover:bg-[#162038] sm:px-3.5"
      >
        <MessageSquare className="h-4 w-4 text-[#F5B841]" />
        <span className="sm:hidden">Чат</span>
        <span className="hidden sm:inline">Чат команды</span>
        {unreadCount > 0 && (
          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#F43F5E] px-1.5 text-[11px] font-extrabold text-white tabular-nums">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Slide-over Right Team Chat Drawer (Portaled to body to escape backdrop-blur containing block) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {chatOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                onClick={() => {
                  setLastReadLen(snapshot.your_team_chat.length);
                  setChatOpen(false);
                }}
                className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
              >
                <motion.aside
                  initial={{ x: "100%" }}
                  animate={{ x: 0 }}
                  exit={{ x: "100%" }}
                  transition={{ duration: 0.16, ease: "easeOut" }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex h-[100dvh] w-full max-w-[400px] flex-col border-l border-white/[0.1] bg-[#060913] pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] shadow-2xl"
                >
                  <div className="flex items-center justify-between border-b border-white/[0.08] bg-[#0B101E] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: myTeam.color }}
                      />
                      <MessageSquare className="h-4 w-4 text-[#F5B841]" />
                      <span className="text-sm font-bold text-white">
                        Чат · {myTeam.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLastReadLen(snapshot.your_team_chat.length);
                        setChatOpen(false);
                      }}
                      aria-label="Закрыть чат"
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#10172A] text-slate-300 transition hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
                    {snapshot.your_team_chat.length === 0 ? (
                      <p className="py-10 text-center text-xs text-slate-400">
                        Здесь можно обсуждать версии с командой втайне от
                        соперников
                      </p>
                    ) : (
                      snapshot.your_team_chat.map((msg) => {
                        const isMine = msg.sender_id === snapshot.you_player_id;
                        const isPicked =
                          msg.is_suggestion &&
                          draftAnswer.trim().length > 0 &&
                          draftAnswer.trim() === msg.text.trim();

                        return (
                          <div
                            key={msg.id}
                            className={`flex flex-col gap-1.5 rounded-2xl border p-3 text-sm ${
                              msg.is_suggestion
                                ? "border-[#F5B841]/40 bg-[#F5B841]/10"
                                : isMine
                                  ? "border-[#3B82F6]/35 bg-[#3B82F6]/10"
                                  : "border-white/[0.08] bg-[#0B101E]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
                              <span className="truncate">
                                {msg.sender_name}
                              </span>
                              {msg.is_suggestion && (
                                <span className="inline-flex items-center gap-1 rounded-md bg-[#F5B841]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#F5B841]">
                                  <Lightbulb className="h-3 w-3" /> Версия
                                </span>
                              )}
                            </div>
                            <p className="break-words text-slate-100">
                              {msg.text}
                            </p>
                            {msg.is_suggestion && (
                              <button
                                type="button"
                                onClick={() => onPickSuggestion(msg.text)}
                                className={`mt-1 inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-1 text-xs font-extrabold transition ${
                                  isPicked
                                    ? "border border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981]"
                                    : "bg-[#F5B841] text-[#05070E] hover:brightness-105"
                                }`}
                              >
                                {isPicked ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" /> В поле
                                    ответа
                                  </>
                                ) : (
                                  <>Вставить в ответ</>
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  <form
                    onSubmit={(e) => handleSendChat(e)}
                    className="border-t border-white/[0.08] bg-[#0B101E] p-3"
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsSuggestion((v) => !v)}
                        title="Отметить как версию ответа"
                        className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition ${
                          isSuggestion
                            ? "border-[#F5B841]/60 bg-[#F5B841]/15 text-[#F5B841]"
                            : "border-white/[0.08] bg-[#10172A] text-slate-300 hover:text-white"
                        }`}
                      >
                        <Lightbulb className="h-4 w-4" />
                        <span>Версия</span>
                      </button>
                      <input
                        ref={chatInputRef}
                        type="text"
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        placeholder={
                          isSuggestion
                            ? "Предложить версию..."
                            : "Сообщение команде..."
                        }
                        className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/[0.08] bg-[#05070E] px-3 py-2 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-sm"
                      />
                      <button
                        type="submit"
                        disabled={!chatText.trim()}
                        className="inline-flex min-h-[42px] min-w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-[#F5B841] text-[#05070E] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                </motion.aside>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
