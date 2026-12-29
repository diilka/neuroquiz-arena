import { useEffect, useMemo, useRef, useState } from "react";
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

export interface TeamSidebarAndChatProps {
  snapshot: PublicRoomSnapshot;
  draftAnswer: string;
  onPickSuggestion: (text: string) => void;
  onAction: (a: ClientWsAction) => void;
}

export function TeamSidebarAndChat({
  snapshot,
  draftAnswer,
  onPickSuggestion,
  onAction,
}: TeamSidebarAndChatProps) {
  const me = snapshot.players.find(
    (p) => p.player_id === snapshot.you_player_id,
  );
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;

  const [chatText, setChatText] = useState("");
  const [isSuggestion, setIsSuggestion] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [lastReadLen, setLastReadLen] = useState<number>(
    snapshot.your_team_chat.length,
  );
  const [dismissedSuggestionId, setDismissedSuggestionId] = useState<
    string | null
  >(null);

  const unreadCount = chatOpen
    ? 0
    : Math.max(0, snapshot.your_team_chat.length - lastReadLen);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (chatOpen) {
      setLastReadLen(snapshot.your_team_chat.length);
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [snapshot.your_team_chat.length, chatOpen]);

  const latestSuggestion = useMemo(() => {
    for (let i = snapshot.your_team_chat.length - 1; i >= 0; i -= 1) {
      const msg = snapshot.your_team_chat[i];
      if (msg.is_suggestion) {
        return msg;
      }
    }
    return null;
  }, [snapshot.your_team_chat]);

  const showFloatingSuggestion =
    Boolean(myTeam) &&
    !chatOpen &&
    Boolean(latestSuggestion) &&
    latestSuggestion?.id !== dismissedSuggestionId;

  const handleSendChat = (e: React.FormEvent, forceSuggestion?: boolean) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed || !myTeam) return;
    onAction({
      type: "team_chat",
      text: trimmed,
      is_suggestion: forceSuggestion ?? isSuggestion,
    });
    setChatText("");
    setIsSuggestion(false);
  };

  const podiumGridClass =
    snapshot.teams.length <= 2
      ? "grid-cols-2"
      : snapshot.teams.length === 3
        ? "grid-cols-2 sm:grid-cols-3"
        : "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4";

  return (
    <>
      {/* Compact Horizontal TV Podium (~56px row) */}
      {snapshot.teams.length > 0 && (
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

            return (
              <div
                key={team.team_id}
                className={`relative flex min-h-[54px] items-center justify-between gap-2 overflow-hidden rounded-xl border px-3 py-1.5 transition-colors duration-150 ${
                  isAnswering
                    ? "border-emerald-400 bg-[#0d2b2b] shadow-[0_0_20px_rgba(16,185,129,0.35)]"
                    : isSelecting
                      ? "border-amber-400/90 bg-[#18275c] shadow-[0_0_18px_rgba(251,191,36,0.25)]"
                      : isMine
                        ? "border-blue-400/60 bg-[#0f2259]"
                        : "border-blue-400/20 bg-[#0c1e4f]/90"
                }`}
              >
                {/* Neon Team Top Bar */}
                <div
                  className="absolute inset-x-0 top-0 h-1"
                  style={{
                    backgroundColor: team.color,
                    boxShadow: `0 0 10px ${team.color}`,
                  }}
                />

                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="flex items-center gap-1.5">
                    <h3 className="truncate text-sm font-black tracking-tight text-white">
                      {team.name}
                    </h3>
                    {isMine && (
                      <span className="shrink-0 rounded bg-blue-500/30 px-1 py-0.5 text-[10px] font-black leading-none text-blue-200">
                        ВЫ
                      </span>
                    )}
                    {isAnswering ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-emerald-500/25 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                        <Zap className="h-3 w-3" />
                        ОТВЕЧАЕТ
                      </span>
                    ) : isSelecting ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-400/50 bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-black text-amber-300">
                        <Sparkles className="h-2.5 w-2.5" />
                        ХОД: {team.name}
                      </span>
                    ) : isBlocked ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-bold text-rose-400">
                        <Lock className="h-3 w-3" />
                        Блок
                      </span>
                    ) : null}
                  </div>

                  {members.length > 0 && (
                    <div className="mt-0.5 flex items-center gap-1.5 overflow-hidden text-[11px] text-slate-300">
                      {members.slice(0, 4).map((m) => (
                        <span
                          key={m.player_id}
                          className={`inline-flex items-center gap-1 truncate ${
                            m.falsestart_locked ? "text-rose-300" : ""
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              m.connected ? "bg-emerald-400" : "bg-slate-500"
                            }`}
                          />
                          {m.is_captain && (
                            <Crown className="h-2.5 w-2.5 shrink-0 text-amber-400" />
                          )}
                          <span className="max-w-[72px] truncate">{m.name}</span>
                        </span>
                      ))}
                      {members.length > 4 && (
                        <span className="text-[10px] text-slate-400">
                          +{members.length - 4}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <motion.div
                  key={team.score}
                  initial={{ scale: 1.14 }}
                  animate={{ scale: 1 }}
                  transition={{ duration: 0.2 }}
                  className="shrink-0 font-mono text-2xl font-black tracking-tight text-amber-300 tabular-nums sm:text-3xl"
                >
                  {team.score}
                </motion.div>
              </div>
            );
          })}
        </section>
      )}

      {/* Floating Team Chat Button + Instant Teammate Version Pill */}
      {myTeam && (
        <div className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-2">
          <AnimatePresence>
            {showFloatingSuggestion && latestSuggestion && (
              <motion.div
                key={latestSuggestion.id}
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.12 }}
                className="flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl border border-amber-400/60 bg-[#0c1e4f]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur-md sm:max-w-sm"
              >
                <Lightbulb className="h-4 w-4 shrink-0 text-amber-300" />
                <div className="min-w-0 flex-1">
                  <span className="font-bold text-amber-300">
                    💡 Версии ({latestSuggestion.sender_name}):{" "}
                  </span>
                  <span className="break-words text-white">
                    «{latestSuggestion.text}»
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onPickSuggestion(latestSuggestion.text)}
                  className="shrink-0 rounded-xl bg-amber-400 px-2.5 py-1.5 text-[11px] font-black text-slate-950 transition hover:bg-amber-300"
                >
                  {draftAnswer.trim() === latestSuggestion.text.trim()
                    ? "Вставлено"
                    : "Вставить в ответ"}
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedSuggestionId(latestSuggestion.id)}
                  aria-label="Скрыть подсказку"
                  className="shrink-0 rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => {
              setLastReadLen(snapshot.your_team_chat.length);
              setChatOpen(true);
            }}
            className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-amber-400/50 bg-[#0c1e4f] px-4 py-2.5 text-sm font-black text-white shadow-[0_10px_30px_rgba(0,0,0,0.65)] transition hover:border-amber-300 hover:bg-[#142c6e]"
          >
            <MessageSquare className="h-4.5 w-4.5 text-amber-300" />
            <span>Чат команды</span>
            {unreadCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-black text-white">
                {unreadCount}
              </span>
            )}
          </button>
        </div>
      )}

      {/* Slide-over Right Team Chat Drawer (120ms) */}
      <AnimatePresence>
        {myTeam && chatOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            onClick={() => {
              setLastReadLen(snapshot.your_team_chat.length);
              setChatOpen(false);
            }}
            className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[2px]"
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ duration: 0.12, ease: "easeOut" }}
              onClick={(e) => e.stopPropagation()}
              className="flex h-full w-full max-w-[380px] flex-col border-l border-amber-400/30 bg-[#06102b] shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-blue-400/20 bg-[#0c1e4f] px-4 py-3">
                <div className="flex items-center gap-2">
                  <span
                    className="h-3 w-3 rounded-full"
                    style={{ backgroundColor: myTeam.color }}
                  />
                  <MessageSquare className="h-4 w-4 text-amber-300" />
                  <span className="text-sm font-black text-white">
                    Чат команды · {myTeam.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLastReadLen(snapshot.your_team_chat.length);
                    setChatOpen(false);
                  }}
                  aria-label="Закрыть чат"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-slate-200 transition hover:bg-white/20"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
                {snapshot.your_team_chat.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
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
                        className={`flex flex-col gap-1 rounded-2xl border p-2.5 text-sm ${
                          msg.is_suggestion
                            ? "border-amber-400/50 bg-amber-500/15"
                            : isMine
                              ? "border-blue-400/40 bg-blue-500/15"
                              : "border-blue-400/20 bg-[#0c1e4f]/80"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-300">
                          <span className="truncate">{msg.sender_name}</span>
                          {msg.is_suggestion && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300">
                              <Lightbulb className="h-3 w-3" /> Версия
                            </span>
                          )}
                        </div>
                        <p className="break-words text-slate-100">{msg.text}</p>
                        {msg.is_suggestion && (
                          <button
                            type="button"
                            onClick={() => onPickSuggestion(msg.text)}
                            className={`mt-1 inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl px-3 py-1 text-xs font-black transition ${
                              isPicked
                                ? "bg-emerald-500/25 text-emerald-300"
                                : "bg-amber-400 text-slate-950 hover:bg-amber-300"
                            }`}
                          >
                            {isPicked ? (
                              <>
                                <Check className="h-3.5 w-3.5" /> В поле ответа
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
                className="border-t border-blue-400/20 bg-[#0c1e4f] p-3"
              >
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsSuggestion((v) => !v)}
                    title="Отметить как версию ответа"
                    className={`inline-flex min-h-[42px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition ${
                      isSuggestion
                        ? "border-amber-400 bg-amber-400/20 text-amber-300"
                        : "border-blue-400/25 bg-[#06102b] text-slate-300 hover:text-white"
                    }`}
                  >
                    <Lightbulb className="h-4 w-4" />
                    <span>Версия</span>
                  </button>
                  <input
                    type="text"
                    value={chatText}
                    onChange={(e) => setChatText(e.target.value)}
                    placeholder={
                      isSuggestion
                        ? "Предложить версию..."
                        : "Сообщение команде..."
                    }
                    className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-blue-400/25 bg-[#06102b] px-3 py-2 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!chatText.trim()}
                    className="inline-flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl bg-amber-400 text-slate-950 transition hover:bg-amber-300 disabled:opacity-40"
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
