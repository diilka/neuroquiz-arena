import { useEffect, useRef, useState } from "react";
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
  const me = snapshot.players.find((p) => p.player_id === snapshot.you_player_id);
  const myTeam = me?.team_id
    ? snapshot.teams.find((t) => t.team_id === me.team_id)
    : undefined;

  const [chatText, setChatText] = useState("");
  const [isSuggestion, setIsSuggestion] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [lastReadLen, setLastReadLen] = useState<number>(
    snapshot.your_team_chat.length
  );

  const unreadCount = mobileChatOpen
    ? 0
    : Math.max(0, snapshot.your_team_chat.length - lastReadLen);

  const desktopEndRef = useRef<HTMLDivElement | null>(null);
  const mobileEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    desktopEndRef.current?.scrollIntoView({ behavior: "smooth" });
    if (mobileChatOpen) {
      mobileEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [snapshot.your_team_chat.length, mobileChatOpen]);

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

  const renderChatContent = (endRef: React.RefObject<HTMLDivElement | null>) => {
    if (!myTeam) {
      return (
        <div className="flex flex-1 items-center justify-center p-4 text-center text-xs text-slate-400">
          Присоединитесь к команде, чтобы пользоваться командным чатом
        </div>
      );
    }

    return (
      <>
        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          {snapshot.your_team_chat.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Здесь можно обсуждать версии с командой втайне от соперников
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
                      ? "border-amber-400/40 bg-amber-500/10"
                      : isMine
                        ? "border-blue-500/30 bg-blue-500/10"
                        : "border-slate-700/60 bg-slate-800/60"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
                    <span className="truncate text-slate-300">
                      {msg.sender_name}
                    </span>
                    {msg.is_suggestion && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <Lightbulb className="h-3 w-3" /> Версия
                      </span>
                    )}
                  </div>
                  <p className="break-words text-slate-100">{msg.text}</p>
                  {msg.is_suggestion && (
                    <button
                      type="button"
                      onClick={() => onPickSuggestion(msg.text)}
                      className={`mt-1 inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold transition ${
                        isPicked
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-400/20 text-amber-200 hover:bg-amber-400/30"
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
          <div ref={endRef} />
        </div>

        <form
          onSubmit={(e) => handleSendChat(e)}
          className="border-t border-slate-700/60 bg-slate-900/90 p-2.5"
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsSuggestion((v) => !v)}
              title="Отметить как версию ответа"
              className={`inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border px-2.5 text-xs font-bold transition ${
                isSuggestion
                  ? "border-amber-400 bg-amber-500/20 text-amber-300"
                  : "border-slate-700 bg-slate-800 text-slate-400 hover:text-slate-200"
              }`}
            >
              <Lightbulb className="h-4 w-4" />
              <span className="hidden sm:inline">Версия</span>
            </button>
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                isSuggestion ? "Предложить версию..." : "Сообщение команде..."
              }
              className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-slate-700 bg-[#070b19] px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!chatText.trim()}
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl bg-blue-500 text-white transition hover:bg-blue-400 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </>
    );
  };

  return (
    <>
      {/* Mobile Compact Team Chips */}
      <div className="flex gap-2.5 overflow-x-auto pb-1 lg:hidden">
        {snapshot.teams.map((team) => {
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
              className={`relative flex min-w-[148px] shrink-0 flex-col gap-1 overflow-hidden rounded-2xl border px-3 py-2.5 ${
                isAnswering
                  ? "border-emerald-400 bg-emerald-950/30 shadow-[0_0_16px_rgba(16,185,129,0.25)]"
                  : isSelecting
                    ? "border-amber-400/70 bg-amber-950/20"
                    : isMine
                      ? "border-blue-400/50 bg-[#131c31]"
                      : "border-slate-700/60 bg-[#0f172a]"
              }`}
            >
              <div
                className="absolute inset-x-0 top-0 h-1"
                style={{ backgroundColor: team.color }}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="truncate text-xs font-bold text-slate-200">
                  {team.name}
                </span>
                {isAnswering && (
                  <Zap className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                )}
                {!isAnswering && isBlocked && (
                  <Lock className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                )}
                {!isAnswering && !isBlocked && isSelecting && (
                  <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
              </div>
              <motion.div
                key={team.score}
                initial={{ scale: 1.15 }}
                animate={{ scale: 1 }}
                className="font-mono text-lg font-black text-amber-300"
              >
                {team.score}
              </motion.div>
            </div>
          );
        })}
      </div>

      {/* Desktop Sidebar: Scoreboard + Pinned Team Chat */}
      <aside className="hidden lg:flex lg:flex-col lg:gap-4">
        <div className="space-y-2.5">
          {snapshot.teams.map((team) => {
            const members = snapshot.players.filter(
              (p) => p.team_id === team.team_id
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
                className={`relative overflow-hidden rounded-2xl border p-3.5 transition ${
                  isAnswering
                    ? "border-emerald-400 bg-emerald-950/25 shadow-[0_0_20px_rgba(16,185,129,0.2)]"
                    : isSelecting
                      ? "border-amber-400/60 bg-amber-950/15"
                      : isMine
                        ? "border-blue-400/50 bg-[#131c31]"
                        : "border-slate-700/60 bg-[#0f172a]/90"
                }`}
              >
                <div
                  className="absolute inset-y-0 left-0 w-1.5"
                  style={{ backgroundColor: team.color }}
                />

                <div className="flex items-start justify-between gap-2 pl-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="truncate text-sm font-bold text-white">
                        {team.name}
                      </h3>
                      {isMine && (
                        <span className="rounded bg-blue-500/20 px-1.5 py-0.5 text-[10px] font-bold text-blue-300">
                          ВЫ
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-1.5">
                      {isSelecting && (
                        <span className="text-[11px] font-semibold text-amber-300">
                          • Выбирает тему
                        </span>
                      )}
                      {isAnswering && (
                        <span className="text-[11px] font-semibold text-emerald-300">
                          • Отвечает!
                        </span>
                      )}
                      {isBlocked && (
                        <span className="text-[11px] font-semibold text-rose-400">
                          • Блок
                        </span>
                      )}
                    </div>
                  </div>

                  <motion.span
                    key={team.score}
                    initial={{ scale: 1.2, color: "#fde047" }}
                    animate={{ scale: 1, color: "#fcd34d" }}
                    transition={{ duration: 0.3 }}
                    className="font-mono text-xl font-black text-amber-300"
                  >
                    {team.score}
                  </motion.span>
                </div>

                {members.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5 pl-2">
                    {members.map((m) => (
                      <span
                        key={m.player_id}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs ${
                          m.falsestart_locked
                            ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                            : "border-slate-700/70 bg-slate-800/70 text-slate-300"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            m.connected ? "bg-emerald-400" : "bg-slate-500"
                          }`}
                        />
                        {m.is_captain && (
                          <Crown className="h-3 w-3 text-amber-400" />
                        )}
                        <span className="max-w-[110px] truncate">{m.name}</span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop Pinned Team Chat */}
        {myTeam && (
          <div className="flex h-[360px] flex-col overflow-hidden rounded-2xl border border-slate-700/60 bg-[#0f172a]/95 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-700/60 px-3.5 py-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                <MessageSquare className="h-4 w-4 text-blue-400" />
                Чат команды
              </div>
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: myTeam.color }}
              />
            </div>
            {renderChatContent(desktopEndRef)}
          </div>
        )}
      </aside>

      {/* Mobile Floating Chat Button + Bottom Sheet */}
      {myTeam && (
        <div className="lg:hidden">
          <button
            type="button"
            onClick={() => {
              setLastReadLen(snapshot.your_team_chat.length);
              setMobileChatOpen(true);
            }}
            className="fixed bottom-4 right-4 z-40 inline-flex min-h-[52px] items-center gap-2 rounded-full border border-blue-400/50 bg-[#131c31] px-4 py-3 text-sm font-bold text-white shadow-[0_8px_30px_rgba(0,0,0,0.6)]"
          >
            <MessageSquare className="h-5 w-5 text-blue-400" />
            <span>Чат</span>
            {unreadCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-xs font-black text-white">
                {unreadCount}
              </span>
            )}
          </button>

          <AnimatePresence>
            {mobileChatOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex flex-col justify-end bg-black/70 backdrop-blur-sm"
              >
                <motion.div
                  initial={{ y: "100%" }}
                  animate={{ y: 0 }}
                  exit={{ y: "100%" }}
                  transition={{ type: "spring", damping: 28, stiffness: 300 }}
                  className="flex h-[75dvh] flex-col overflow-hidden rounded-t-3xl border-t border-slate-700 bg-[#0f172a]"
                >
                  <div className="flex items-center justify-between border-b border-slate-700/70 px-4 py-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-white">
                      <MessageSquare className="h-4 w-4 text-blue-400" />
                      Командный чат ({myTeam.name})
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setLastReadLen(snapshot.your_team_chat.length);
                        setMobileChatOpen(false);
                      }}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-slate-300"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  {renderChatContent(mobileEndRef)}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </>
  );
}
