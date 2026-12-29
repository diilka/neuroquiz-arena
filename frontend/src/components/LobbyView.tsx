import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  Bot,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  FileUp,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Plus,
  QrCode,
  Search,
  Sparkles,
  Tv,
  UserCheck,
  Users,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { useGameStore } from "../store/useGameStore";
import type {
  FalsestartMode,
  HostMode,
  KeyMode,
  ModelInfo,
} from "../types/game";

const TOPIC_PRESETS = [
  "Хиты музыки, кино и мемы",
  "Гик-культура, игры и аниме",
  "Классическая эрудиция ТВ",
  "Вечеринка друзей 18+ юмор",
];

const FEATURED_MODELS: ModelInfo[] = [
  {
    id: "deepseek/deepseek-chat",
    label: "DeepSeek V3",
    tier: "Хит цена/качество",
    supports_strict_json: true,
  },
  {
    id: "deepseek/deepseek-r1",
    label: "DeepSeek R1",
    tier: "Глубокое мышление",
    supports_strict_json: true,
  },
  {
    id: "google/gemini-2.5-flash",
    label: "Gemini 2.5 Flash",
    tier: "Молниеносный",
    supports_strict_json: true,
  },
  {
    id: "openai/gpt-4o-mini",
    label: "GPT-4o mini",
    tier: "Надёжный JSON",
    supports_strict_json: true,
  },
];

const TEAM_COLORS = [
  "#3b82f6",
  "#f59e0b",
  "#ec4899",
  "#10b981",
  "#8b5cf6",
  "#ef4444",
];

export function LobbyView() {
  const snapshot = useGameStore((s) => s.snapshot);
  const storeRoomCode = useGameStore((s) => s.roomCode);
  const storeInviteToken = useGameStore((s) => s.inviteToken);
  const playerId = useGameStore((s) => s.playerId);
  const isLoading = useGameStore((s) => s.isLoading);
  const models = useGameStore((s) => s.models);
  const modelsLoading = useGameStore((s) => s.modelsLoading);

  const createRoom = useGameStore((s) => s.createRoom);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const attachByokKey = useGameStore((s) => s.attachByokKey);
  const generatePack = useGameStore((s) => s.generatePack);
  const loadDemoPack = useGameStore((s) => s.loadDemoPack);
  const importPack = useGameStore((s) => s.importPack);
  const exportPack = useGameStore((s) => s.exportPack);
  const fetchModels = useGameStore((s) => s.fetchModels);
  const sendAction = useGameStore((s) => s.sendAction);
  const leaveRoom = useGameStore((s) => s.leaveRoom);

  // Entry screen state
  const [authTab, setAuthTab] = useState<"create" | "join">(
    storeRoomCode ? "join" : "create",
  );
  const [hostName, setHostName] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createHostMode, setCreateHostMode] = useState<HostMode>("ai");

  const [joinCode, setJoinCode] = useState(storeRoomCode ?? "");
  const [joinName, setJoinName] = useState("");
  const [joinPassword, setJoinPassword] = useState("");
  const [joinRole, setJoinRole] = useState<"player" | "spectator">("player");

  // Team creation state
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamColor, setNewTeamColor] = useState(TEAM_COLORS[0]);

  // Pack generator state
  const [topicPrompt, setTopicPrompt] = useState(TOPIC_PRESETS[0]);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    "medium",
  );
  const [roundsCount, setRoundsCount] = useState(2);
  const [themesPerRound, setThemesPerRound] = useState(5);
  const [selectedModelId, setSelectedModelId] = useState(
    "deepseek/deepseek-chat",
  );
  const [customModelId, setCustomModelId] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [keyMode, setKeyMode] = useState<KeyMode>("server");
  const [serverPin, setServerPin] = useState("");
  const [byokKey, setByokKey] = useState("");
  const [includeMultimedia, setIncludeMultimedia] = useState(true);
  const [sigameFunMode, setSigameFunMode] = useState(true);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const qrDialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (storeRoomCode && !snapshot) {
      setAuthTab("join");
      setJoinCode(storeRoomCode);
    }
  }, [storeRoomCode, snapshot]);

  // Live model search
  useEffect(() => {
    if (!snapshot) return;
    const t = window.setTimeout(() => {
      void fetchModels(modelSearch);
    }, 280);
    return () => window.clearTimeout(t);
  }, [modelSearch, snapshot, fetchModels]);

  // Default keyMode based on server availability
  useEffect(() => {
    if (snapshot && !snapshot.server_has_ai_key && keyMode === "server") {
      setKeyMode("byok");
    }
  }, [snapshot, keyMode]);

  const me = useMemo(
    () => snapshot?.players.find((p) => p.player_id === playerId) ?? null,
    [snapshot, playerId],
  );
  const isHost = Boolean(snapshot && playerId === snapshot.host_player_id);

  const effectiveModelId = customModelId.trim() || selectedModelId;

  const handleCopyCode = async () => {
    if (!snapshot) return;
    await navigator.clipboard.writeText(snapshot.room_code);
    setCopiedCode(true);
    toast.success("Код комнаты скопирован");
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleCopyInvite = async () => {
    if (!snapshot) return;
    const url =
      snapshot.qr_join_url ||
      `${window.location.origin}/?room=${snapshot.room_code}`;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    toast.success("Ссылка-приглашение скопирована");
    window.setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hostName.trim()) {
      toast.error("Введите ваше имя");
      return;
    }
    await createRoom({
      hostName: hostName.trim(),
      hostMode: createHostMode,
      password: createPassword.trim() || undefined,
    });
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim() || !joinName.trim()) {
      toast.error("Введите код комнаты и ваше имя");
      return;
    }
    await joinRoom({
      roomCode: joinCode.trim().toUpperCase(),
      playerName: joinName.trim(),
      password: joinPassword.trim() || undefined,
      inviteToken: storeInviteToken ?? undefined,
      role: joinRole,
    });
  };

  const handleCreateTeam = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newTeamName.trim();
    if (!name) return;
    sendAction({ type: "create_team", name, color: newTeamColor });
    setNewTeamName("");
    const nextIdx =
      (TEAM_COLORS.indexOf(newTeamColor) + 1) % TEAM_COLORS.length;
    setNewTeamColor(TEAM_COLORS[nextIdx]);
  };

  const handleGeneratePack = async () => {
    if (!topicPrompt.trim()) {
      toast.error("Опишите темы для генерации пака");
      return;
    }
    await generatePack(
      {
        topic_prompt: topicPrompt.trim(),
        difficulty,
        rounds_count: roundsCount,
        themes_per_round: themesPerRound,
        model_id: effectiveModelId,
        key_mode: keyMode,
        server_pin: serverPin.trim(),
        include_multimedia: includeMultimedia,
        sigame_fun_mode: sigameFunMode,
      },
      byokKey.trim() || undefined,
    );
  };

  const handleJsonUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importPack(text);
    } finally {
      e.target.value = "";
    }
  };

  // ---------------------------------------------------------------------------
  // 1. NOT IN ROOM: START SCREEN
  // ---------------------------------------------------------------------------
  if (!snapshot) {
    return (
      <div className="relative flex min-h-[calc(100dvh-2rem)] w-full items-center justify-center px-3 py-8 sm:px-6">
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="absolute -top-32 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-blue-600/20 blur-[120px]" />
          <div className="absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-amber-500/15 blur-[110px]" />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 240, damping: 24 }}
          className="relative z-10 w-full max-w-lg rounded-3xl border border-amber-400/25 bg-[#0c1e4f] p-5 shadow-2xl shadow-black/60 sm:p-8"
        >
          <div className="mb-6 text-center">
            <div className="mx-auto mb-3 inline-flex items-center gap-2 rounded-full border border-amber-400/35 bg-amber-400/10 px-3.5 py-1 text-xs font-bold tracking-widest text-amber-300 uppercase">
              <Tv className="h-3.5 w-3.5" />
              Студия ТВ-шоу
            </div>
            <h1 className="bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-200 bg-clip-text text-3xl font-black tracking-tight text-transparent sm:text-4xl">
              СВОЯ ИГРА · AI
            </h1>
            <p className="mt-1.5 text-sm text-slate-300">
              Командная викторина с ИИ-генератором паков, Апож и живым баззером
            </p>
          </div>

          <div className="mb-6 grid grid-cols-2 gap-2 rounded-2xl border border-blue-400/20 bg-[#06102b] p-1.5">
            <button
              type="button"
              onClick={() => setAuthTab("create")}
              className={`min-h-[44px] cursor-pointer rounded-xl px-3 py-2 text-sm font-bold transition ${
                authTab === "create"
                  ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Создать игру
            </button>
            <button
              type="button"
              onClick={() => setAuthTab("join")}
              className={`min-h-[44px] cursor-pointer rounded-xl px-3 py-2 text-sm font-bold transition ${
                authTab === "join"
                  ? "bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-lg shadow-amber-500/25"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Войти по коду
            </button>
          </div>

          <AnimatePresence mode="wait">
            {authTab === "create" ? (
              <motion.form
                key="create"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 10 }}
                transition={{ duration: 0.18 }}
                onSubmit={(e) => void handleCreateSubmit(e)}
                className="space-y-4"
              >
                <div>
                  <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                    Ваше имя
                  </label>
                  <input
                    type="text"
                    value={hostName}
                    onChange={(e) => setHostName(e.target.value)}
                    placeholder="Например, Александр"
                    maxLength={24}
                    className="min-h-[46px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                    Режим ведущего
                  </label>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setCreateHostMode("ai")}
                      className={`flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                        createHostMode === "ai"
                          ? "border-amber-400/70 bg-amber-400/15 text-amber-100"
                          : "border-white/10 bg-slate-950/50 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <Bot className="h-5 w-5 shrink-0 text-amber-400" />
                      <div>
                        <div className="text-xs font-bold">
                          Игрок + ИИ-ведущий
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Играете сами в команде
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setCreateHostMode("human")}
                      className={`flex min-h-[52px] cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-left transition ${
                        createHostMode === "human"
                          ? "border-blue-400/70 bg-blue-500/15 text-blue-100"
                          : "border-white/10 bg-slate-950/50 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <UserCheck className="h-5 w-5 shrink-0 text-blue-400" />
                      <div>
                        <div className="text-xs font-bold">Живой ведущий</div>
                        <div className="text-[11px] text-slate-400">
                          Вы судите и ведёте шоу
                        </div>
                      </div>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-300 uppercase">
                    <Lock className="h-3.5 w-3.5 text-slate-400" />
                    Пароль комнаты (опционально)
                  </label>
                  <input
                    type="password"
                    value={createPassword}
                    onChange={(e) => setCreatePassword(e.target.value)}
                    placeholder="Оставьте пустым для открытой комнаты"
                    className="min-h-[46px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" />
                  {isLoading ? "Создаём студию..." : "Создать комнату"}
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="join"
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -10 }}
                transition={{ duration: 0.18 }}
                onSubmit={(e) => void handleJoinSubmit(e)}
                className="space-y-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                      Код комнаты
                    </label>
                    <input
                      type="text"
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ABCD"
                      maxLength={8}
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-4 text-center text-base font-black tracking-[0.25em] text-amber-300 uppercase placeholder:tracking-normal placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                      Ваше имя
                    </label>
                    <input
                      type="text"
                      value={joinName}
                      onChange={(e) => setJoinName(e.target.value)}
                      placeholder="Игрок"
                      maxLength={24}
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                {!storeInviteToken && (
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-slate-300 uppercase">
                      <Lock className="h-3.5 w-3.5 text-slate-400" />
                      Пароль (если установлен)
                    </label>
                    <input
                      type="password"
                      value={joinPassword}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      placeholder="Пароль комнаты"
                      className="min-h-[46px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-4 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                )}

                {storeInviteToken && (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-medium text-emerald-200">
                    ✓ Обнаружен QR-инвайт — вход без пароля
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setJoinRole("player")}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                      joinRole === "player"
                        ? "border-blue-400 bg-blue-500/20 text-white"
                        : "border-white/10 bg-slate-950/50 text-slate-400"
                    }`}
                  >
                    Играть в команде
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinRole("spectator")}
                    className={`min-h-[44px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                      joinRole === "spectator"
                        ? "border-blue-400 bg-blue-500/20 text-white"
                        : "border-white/10 bg-slate-950/50 text-slate-400"
                    }`}
                  >
                    Зритель (ТВ-экран)
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                >
                  {isLoading ? "Подключение..." : "Войти в комнату"}
                </button>
              </motion.form>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. PACK GENERATION PROGRESS SCREEN
  // ---------------------------------------------------------------------------
  if (snapshot.phase === "PACK_GENERATION") {
    const gen = snapshot.generation;
    return (
      <div className="mx-auto flex min-h-[70dvh] w-full max-w-3xl items-center justify-center px-3 py-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full rounded-3xl border border-amber-400/35 bg-[#0c1e4f] p-6 shadow-2xl shadow-black/60 sm:p-8"
        >
          <div className="mb-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/30">
                <Wand2 className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <h2 className="text-lg font-black text-white sm:text-xl">
                  Генерация НейроПака
                </h2>
                <p className="text-sm text-amber-300">{gen.message}</p>
              </div>
            </div>
            <span className="text-2xl font-black text-amber-400 tabular-nums sm:text-3xl">
              {Math.round(gen.percent)}%
            </span>
          </div>

          <div className="mb-5 h-3.5 w-full overflow-hidden rounded-full bg-slate-950 p-0.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-blue-500 via-amber-400 to-emerald-400"
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, Math.max(4, gen.percent))}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </div>

          {gen.total_topics > 0 && (
            <p className="mb-4 text-xs font-semibold text-slate-400">
              Готово тем: {gen.completed_topics} из {gen.total_topics}
            </p>
          )}

          {gen.theme_titles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <AnimatePresence>
                {gen.theme_titles.map((title, idx) => (
                  <motion.span
                    key={`${title}-${idx}`}
                    initial={{ opacity: 0, scale: 0.85, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ type: "spring", stiffness: 300, damping: 22 }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-blue-500/15 px-3 py-1.5 text-xs font-semibold text-blue-100"
                  >
                    <Sparkles className="h-3 w-3 text-amber-400" />
                    {title}
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          )}

          {gen.error && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/15 p-3 text-xs text-rose-200">
              {gen.error}
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. INSIDE LOBBY
  // ---------------------------------------------------------------------------
  const qrUrl =
    snapshot.qr_join_url ||
    `${window.location.origin}/?room=${snapshot.room_code}`;
  const qrImageSrc = `/api/qr?url=${encodeURIComponent(qrUrl)}`;
  const unassignedPlayers = snapshot.players.filter((p) => !p.team_id);

  const displayModels =
    models.length > 0
      ? models
      : FEATURED_MODELS.filter((m) =>
          !modelSearch.trim()
            ? true
            : m.label.toLowerCase().includes(modelSearch.toLowerCase()) ||
              m.id.toLowerCase().includes(modelSearch.toLowerCase()),
        );

  const allTeamsReady =
    snapshot.teams.length > 0 && snapshot.teams.every((t) => t.ready);

  return (
    <div className="mx-auto w-full max-w-7xl space-y-5 px-3 py-4 sm:px-6 sm:py-6">
      {/* Top Room Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-amber-400/25 bg-[#0c1e4f] p-4 shadow-xl sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 rounded-2xl border border-amber-400/50 bg-[#06102b] px-4 py-2">
            <span className="text-xs font-bold text-amber-200 uppercase">
              Комната
            </span>
            <span className="text-xl font-black tracking-[0.2em] text-amber-300 sm:text-2xl">
              {snapshot.room_code}
            </span>
            {snapshot.has_password && (
              <span title="Защищена паролем">
                <Lock className="h-4 w-4 text-amber-300" />
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-blue-400/25 bg-[#06102b] px-3.5 text-xs font-bold text-slate-100 transition hover:border-amber-400/50 hover:bg-[#102866]"
          >
            {copiedCode ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            Код
          </button>

          <button
            type="button"
            onClick={() => qrDialogRef.current?.showModal()}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 text-xs font-bold text-amber-200 transition hover:bg-amber-400/25"
          >
            <QrCode className="h-4 w-4 text-amber-300" />
            QR-код для входа с телефона
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {snapshot.pack_title && (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200">
              <Sparkles className="h-3.5 w-3.5" />
              Пак: {snapshot.pack_title}
            </span>
          )}

          <button
            type="button"
            onClick={leaveRoom}
            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/15 px-3.5 text-xs font-bold text-rose-200 transition hover:bg-rose-500/25"
          >
            <LogOut className="h-4 w-4" />
            Выйти
          </button>
        </div>
      </div>

      {/* Main Grid: Teams + Host Generator */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Teams Section */}
        <section className="space-y-4 lg:col-span-6">
          <div className="rounded-3xl border border-blue-400/25 bg-[#0c1e4f] p-4 shadow-xl sm:p-5">
            <div className="mb-4 flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xl font-black tracking-tight text-white">
                <Users className="h-5 w-5 text-amber-400" />
                Команды ({snapshot.teams.length}/6)
              </h2>
              {me?.team_id && (
                <button
                  type="button"
                  onClick={() => sendAction({ type: "leave_team" })}
                  className="min-h-[44px] cursor-pointer rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-300 hover:bg-white/5"
                >
                  Покинуть команду
                </button>
              )}
            </div>

            {snapshot.teams.length < 6 && (
              <form
                onSubmit={handleCreateTeam}
                className="mb-4 flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="Название новой команды..."
                  maxLength={24}
                  className="min-h-[44px] min-w-[160px] flex-1 rounded-xl border border-white/15 bg-slate-950/75 px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <div className="flex items-center gap-1.5">
                  {TEAM_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewTeamColor(c)}
                      aria-label={`Цвет ${c}`}
                      className={`h-7 w-7 cursor-pointer rounded-full border-2 transition ${
                        newTeamColor === c
                          ? "scale-110 border-white"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 text-xs font-bold text-white transition hover:bg-blue-500"
                >
                  <Plus className="h-4 w-4" />
                  Создать команду
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {snapshot.teams.map((team) => {
                const members = snapshot.players.filter(
                  (p) => p.team_id === team.team_id,
                );
                const isMyTeam = me?.team_id === team.team_id;
                const amCaptain = Boolean(isMyTeam && me?.is_captain);

                return (
                  <motion.div
                    key={team.team_id}
                    layout
                    className="flex flex-col justify-between rounded-2xl border bg-slate-950/65 p-3.5 transition"
                    style={{
                      borderColor: isMyTeam
                        ? team.color
                        : "rgba(255,255,255,0.12)",
                      boxShadow: isMyTeam
                        ? `0 0 24px -8px ${team.color}`
                        : undefined,
                    }}
                  >
                    <div>
                      <div className="mb-2.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                          <h3 className="font-bold text-white">{team.name}</h3>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            team.ready
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {team.ready ? "Готовы" : "Не готовы"}
                        </span>
                      </div>

                      <ul className="mb-3 space-y-1.5">
                        {members.length === 0 ? (
                          <li className="text-xs text-slate-500">
                            Пока нет игроков
                          </li>
                        ) : (
                          members.map((m) => (
                            <li
                              key={m.player_id}
                              className="flex items-center justify-between gap-2 rounded-lg bg-white/5 px-2.5 py-1.5 text-xs"
                            >
                              <span className="flex items-center gap-1.5 truncate font-medium text-slate-100">
                                {m.is_captain && (
                                  <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                                )}
                                {m.name}
                                {m.player_id === playerId && (
                                  <span className="text-[10px] text-amber-300">
                                    (Вы)
                                  </span>
                                )}
                              </span>

                              {!m.is_captain && (amCaptain || isHost) && (
                                <button
                                  type="button"
                                  title="Передать корону капитана"
                                  onClick={() =>
                                    sendAction({
                                      type: "set_captain",
                                      player_id: m.player_id,
                                    })
                                  }
                                  className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-amber-300"
                                >
                                  <Crown className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </li>
                          ))
                        )}
                      </ul>
                    </div>

                    <div className="flex gap-2">
                      {!isMyTeam ? (
                        <button
                          type="button"
                          onClick={() =>
                            sendAction({
                              type: "join_team",
                              team_id: team.team_id,
                            })
                          }
                          className="min-h-[44px] w-full cursor-pointer rounded-xl border border-white/15 bg-white/5 text-xs font-bold text-white transition hover:bg-white/15"
                        >
                          Вступить
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            sendAction({
                              type: "set_ready",
                              ready: !team.ready,
                            })
                          }
                          className={`min-h-[44px] w-full cursor-pointer rounded-xl text-xs font-black transition ${
                            team.ready
                              ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                              : "bg-gradient-to-r from-amber-400 to-yellow-400 text-slate-950 hover:brightness-105"
                          }`}
                        >
                          {team.ready ? "✓ Команда готова" : "Готовы!"}
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {unassignedPlayers.length > 0 && (
              <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/50 p-3">
                <div className="mb-2 text-xs font-bold text-slate-400 uppercase">
                  Без команды / Ведущий / Зрители
                </div>
                <div className="flex flex-wrap gap-2">
                  {unassignedPlayers.map((p) => (
                    <span
                      key={p.player_id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-200"
                    >
                      {p.role === "host" && (
                        <Tv className="h-3 w-3 text-amber-400" />
                      )}
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Host AI Pack Generator & Room Settings */}
        <section className="space-y-4 lg:col-span-6">
          <div className="rounded-3xl border border-blue-400/25 bg-[#0c1e4f] p-4 shadow-xl sm:p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-xl font-black tracking-tight text-white">
                <Wand2 className="h-5 w-5 text-amber-400" />
                ИИ-Генератор пака (OpenRouter)
              </h2>
              {snapshot.pack_title && isHost && (
                <button
                  type="button"
                  onClick={() => void exportPack()}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-200 hover:bg-white/10"
                >
                  <Download className="h-3.5 w-3.5" />
                  Экспорт JSON
                </button>
              )}
            </div>

            {!isHost ? (
              <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 text-center text-sm text-slate-300">
                Хост комнаты настраивает пак вопросов и правила игры. Вступайте
                в команду и нажимайте «Готовы!»
              </div>
            ) : (
              <div className="space-y-4">
                {/* Topic Prompt + Presets */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold tracking-wide text-slate-300 uppercase">
                    Пожелания по темам
                  </label>
                  <textarea
                    rows={2}
                    value={topicPrompt}
                    onChange={(e) => setTopicPrompt(e.target.value)}
                    placeholder="Опишите темы, эпоху, стиль юмора..."
                    className="w-full rounded-xl border border-white/15 bg-slate-950/75 p-3 text-sm text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {TOPIC_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTopicPrompt(preset)}
                        className={`min-h-[36px] cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition ${
                          topicPrompt === preset
                            ? "border-amber-400 bg-amber-400/20 text-amber-200"
                            : "border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Difficulty & Size */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400 uppercase">
                      Сложность
                    </label>
                    <select
                      value={difficulty}
                      onChange={(e) =>
                        setDifficulty(
                          e.target.value as "easy" | "medium" | "hard",
                        )
                      }
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-3 text-xs font-semibold text-white"
                    >
                      <option value="easy">Лёгкая</option>
                      <option value="medium">Средняя</option>
                      <option value="hard">Хардкор</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400 uppercase">
                      Раундов
                    </label>
                    <select
                      value={roundsCount}
                      onChange={(e) => setRoundsCount(Number(e.target.value))}
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-3 text-xs font-semibold text-white"
                    >
                      <option value={1}>1 раунд</option>
                      <option value={2}>2 раунда</option>
                      <option value={3}>3 раунда</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-slate-400 uppercase">
                      Тем / раунд
                    </label>
                    <select
                      value={themesPerRound}
                      onChange={(e) =>
                        setThemesPerRound(Number(e.target.value))
                      }
                      className="min-h-[44px] w-full rounded-xl border border-white/15 bg-slate-950/75 px-3 text-xs font-semibold text-white"
                    >
                      <option value={4}>4 темы</option>
                      <option value={5}>5 тем</option>
                      <option value={6}>6 тем</option>
                    </select>
                  </div>
                </div>

                {/* OpenRouter Model Selector */}
                <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/55 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-200 uppercase">
                      Модель OpenRouter
                    </span>
                    <span className="text-[11px] font-mono text-amber-300">
                      {effectiveModelId}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {FEATURED_MODELS.map((m) => {
                      const active =
                        !customModelId.trim() && selectedModelId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setSelectedModelId(m.id);
                            setCustomModelId("");
                          }}
                          className={`min-h-[48px] cursor-pointer rounded-xl border p-2.5 text-left transition ${
                            active
                              ? "border-amber-400 bg-amber-400/15 text-amber-100"
                              : "border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25"
                          }`}
                        >
                          <div className="text-xs font-bold">{m.label}</div>
                          <div className="text-[10px] text-slate-400">
                            {m.tier}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={modelSearch}
                      onChange={(e) => setModelSearch(e.target.value)}
                      placeholder="Поиск среди всех моделей OpenRouter..."
                      className="min-h-[42px] w-full rounded-xl border border-white/10 bg-slate-900/80 pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
                    />
                  </div>

                  {modelSearch.trim() && (
                    <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-white/10 bg-slate-900/90 p-1.5">
                      {modelsLoading ? (
                        <div className="p-2 text-xs text-slate-400">
                          Загрузка моделей...
                        </div>
                      ) : displayModels.length === 0 ? (
                        <div className="p-2 text-xs text-slate-400">
                          Ничего не найдено
                        </div>
                      ) : (
                        displayModels.slice(0, 12).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSelectedModelId(m.id);
                              setCustomModelId("");
                              setModelSearch("");
                            }}
                            className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-white/10"
                          >
                            <span className="truncate font-medium">
                              {m.label}
                            </span>
                            <span className="ml-2 shrink-0 font-mono text-[10px] text-slate-400">
                              {m.id}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}

                  <input
                    type="text"
                    value={customModelId}
                    onChange={(e) => setCustomModelId(e.target.value)}
                    placeholder="Или впишите любой model_id вручную (напр. anthropic/claude-3.7-sonnet)"
                    className="min-h-[40px] w-full rounded-xl border border-white/10 bg-slate-900/70 px-3 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                </div>

                {/* Key Mode Switcher */}
                <div className="space-y-2 rounded-2xl border border-white/10 bg-slate-950/55 p-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setKeyMode("server")}
                      className={`min-h-[44px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                        keyMode === "server"
                          ? "border-blue-400 bg-blue-500/20 text-white"
                          : "border-white/10 bg-slate-900/60 text-slate-400"
                      }`}
                    >
                      Серверный ключ
                    </button>
                    <button
                      type="button"
                      onClick={() => setKeyMode("byok")}
                      className={`min-h-[44px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                        keyMode === "byok"
                          ? "border-amber-400 bg-amber-400/20 text-amber-100"
                          : "border-white/10 bg-slate-900/60 text-slate-400"
                      }`}
                    >
                      Свой ключ OpenRouter (BYOK)
                    </button>
                  </div>

                  {keyMode === "server" ? (
                    <input
                      type="password"
                      value={serverPin}
                      onChange={(e) => setServerPin(e.target.value)}
                      placeholder={
                        snapshot.server_has_ai_key
                          ? "Серверный PIN-код (если требуется)"
                          : "Серверный ключ не настроен — переключитесь на BYOK"
                      }
                      className="min-h-[42px] w-full rounded-xl border border-white/10 bg-slate-900/80 px-3 text-xs text-white placeholder:text-slate-500"
                    />
                  ) : (
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={byokKey}
                        onChange={(e) => setByokKey(e.target.value)}
                        placeholder={
                          snapshot.room_has_byok_key
                            ? "BYOK ключ подключён (введите новый для замены)"
                            : "sk-or-v1-..."
                        }
                        className="min-h-[42px] flex-1 rounded-xl border border-white/10 bg-slate-900/80 px-3 font-mono text-xs text-white placeholder:text-slate-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (byokKey.trim()) {
                            void attachByokKey(byokKey);
                          }
                        }}
                        className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3 text-xs font-bold text-amber-200 hover:bg-amber-400/25"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Сохранить
                      </button>
                    </div>
                  )}
                </div>

                {/* SIGame Feature Toggles & Room Settings */}
                <div className="space-y-2.5 rounded-2xl border border-blue-400/20 bg-[#06102b]/80 p-3">
                  <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-1 hover:bg-white/5">
                    <span className="text-xs font-medium text-slate-200">
                      Включить мультимедиа (Апож, первые ноты, клипы без звука,
                      размытые фото)
                    </span>
                    <input
                      type="checkbox"
                      checked={includeMultimedia}
                      onChange={(e) => setIncludeMultimedia(e.target.checked)}
                      className="h-5 w-5 accent-amber-400"
                    />
                  </label>

                  <label className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-1 hover:bg-white/5">
                    <span className="text-xs font-medium text-slate-200">
                      Спецвопросы SIGame (Кот в мешке, Аукцион, Без риска, Для
                      всех)
                    </span>
                    <input
                      type="checkbox"
                      checked={sigameFunMode}
                      onChange={(e) => setSigameFunMode(e.target.checked)}
                      className="h-5 w-5 accent-amber-400"
                    />
                  </label>

                  <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-300 uppercase">
                        Фальстарты
                      </label>
                      <select
                        value={snapshot.settings.falsestart_mode}
                        onChange={(e) =>
                          sendAction({
                            type: "update_settings",
                            settings: {
                              falsestart_mode: e.target.value as FalsestartMode,
                            },
                          })
                        }
                        className="min-h-[44px] w-full rounded-xl border border-blue-400/25 bg-[#0c1e4f] px-3 text-xs font-semibold text-white"
                      >
                        <option value="balanced">Баланс</option>
                        <option value="strict">Строгий</option>
                        <option value="off">Без фальстартов (как в SIGame)</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-slate-300 uppercase">
                        Ведущий
                      </label>
                      <select
                        value={snapshot.settings.host_mode}
                        onChange={(e) =>
                          sendAction({
                            type: "update_settings",
                            settings: {
                              host_mode: e.target.value as HostMode,
                            },
                          })
                        }
                        className="min-h-[44px] w-full rounded-xl border border-blue-400/25 bg-[#0c1e4f] px-3 text-xs font-semibold text-white"
                      >
                        <option value="ai">ИИ-ведущий</option>
                        <option value="human">Живой ведущий</option>
                      </select>
                    </div>
                  </div>

                  {/* Turn Mode Switcher */}
                  <div className="pt-1">
                    <label className="mb-1.5 block text-[11px] font-semibold text-slate-300 uppercase">
                      Очерёдность выбора вопросов
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {[
                        {
                          mode: "by_turns" as const,
                          label: "🔄 По очереди команд (честный круг)",
                        },
                        {
                          mode: "classic" as const,
                          label: "🏆 Классика ТВ (выбирает угадавший)",
                        },
                      ].map((opt) => {
                        const active =
                          (snapshot.settings.turn_mode ?? "by_turns") ===
                          opt.mode;
                        return (
                          <button
                            key={opt.mode}
                            type="button"
                            onClick={() =>
                              sendAction({
                                type: "update_settings",
                                settings: { turn_mode: opt.mode },
                              })
                            }
                            className={`min-h-[44px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                              active
                                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                                : "border-blue-400/25 bg-[#0c1e4f] text-slate-300 hover:border-blue-400/50 hover:text-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Timings & Reading Speed */}
                <div className="space-y-3 rounded-2xl border border-amber-400/30 bg-[#06102b]/90 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="flex items-center gap-2 text-sm font-black text-amber-300">
                      <Clock className="h-4 w-4" />
                      ⏱ Тайминги и скорость чтения
                    </h3>
                    <span className="text-[11px] font-semibold text-slate-400">
                      Меняется мгновенно
                    </span>
                  </div>

                  {/* Reading Speed */}
                  <div>
                    <div className="mb-1.5 text-[11px] font-bold tracking-wide text-slate-300 uppercase">
                      Скорость чтения вопроса
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {[
                        { wpm: 80, label: "🐢 Спокойно (80 сл/м)" },
                        { wpm: 105, label: "🎙 Комфортно (105 сл/м)" },
                        { wpm: 145, label: "⚡ Бодро (145 сл/м)" },
                        { wpm: 600, label: "📄 Сразу весь текст" },
                      ].map((opt) => {
                        const active = snapshot.settings.reading_wpm === opt.wpm;
                        return (
                          <button
                            key={opt.wpm}
                            type="button"
                            onClick={() =>
                              sendAction({
                                type: "update_settings",
                                settings: { reading_wpm: opt.wpm },
                              })
                            }
                            className={`min-h-[40px] cursor-pointer rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-bold transition ${
                              active
                                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                                : "border-blue-400/20 bg-[#0c1e4f]/70 text-slate-300 hover:border-blue-400/50 hover:text-white"
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Answer Time */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold tracking-wide text-slate-300 uppercase">
                        Время на ответ команды
                      </span>
                      <span className="font-mono text-lg font-black text-amber-300 tabular-nums">
                        {snapshot.settings.answer_time_sec} с
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={60}
                      step={5}
                      value={snapshot.settings.answer_time_sec}
                      onChange={(e) =>
                        sendAction({
                          type: "update_settings",
                          settings: {
                            answer_time_sec: Number(e.target.value),
                          },
                        })
                      }
                      aria-label="Время на ответ команды"
                      className="h-2 w-full cursor-pointer accent-amber-400"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {[15, 25, 35, 45, 60].map((sec) => {
                        const active =
                          snapshot.settings.answer_time_sec === sec;
                        return (
                          <button
                            key={sec}
                            type="button"
                            onClick={() =>
                              sendAction({
                                type: "update_settings",
                                settings: { answer_time_sec: sec },
                              })
                            }
                            className={`min-h-[32px] flex-1 cursor-pointer rounded-lg border px-2 text-xs font-black tabular-nums transition ${
                              active
                                ? "border-amber-400 bg-amber-400 text-slate-950"
                                : "border-blue-400/20 bg-[#0c1e4f]/70 text-slate-300 hover:text-white"
                            }`}
                          >
                            {sec}с
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Buzz Window & Reveal Time */}
                  <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300">
                        <span>Окно кнопки «Жмяк»</span>
                        <span className="font-mono text-sm font-black text-amber-300 tabular-nums">
                          {snapshot.settings.buzz_window_sec}с
                        </span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={20}
                        step={1}
                        value={snapshot.settings.buzz_window_sec}
                        onChange={(e) =>
                          sendAction({
                            type: "update_settings",
                            settings: {
                              buzz_window_sec: Number(e.target.value),
                            },
                          })
                        }
                        aria-label="Окно нажатия кнопки Жмяк"
                        className="h-2 w-full cursor-pointer accent-amber-400"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300">
                        <span>Показ ответа</span>
                        <span className="font-mono text-sm font-black text-amber-300 tabular-nums">
                          {snapshot.settings.reveal_time_sec}с
                        </span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={15}
                        step={1}
                        value={snapshot.settings.reveal_time_sec}
                        onChange={(e) =>
                          sendAction({
                            type: "update_settings",
                            settings: {
                              reveal_time_sec: Number(e.target.value),
                            },
                          })
                        }
                        aria-label="Время показа правильного ответа"
                        className="h-2 w-full cursor-pointer accent-amber-400"
                      />
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => void handleGeneratePack()}
                    className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-yellow-400 to-amber-500 px-4 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/20 transition hover:brightness-105 disabled:opacity-60 sm:col-span-3"
                  >
                    <Sparkles className="h-4 w-4" />
                    ✨ Сгенерировать НейроПак
                  </button>

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => void loadDemoPack()}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-blue-400/40 bg-blue-500/20 px-3 text-xs font-bold text-blue-100 transition hover:bg-blue-500/30"
                  >
                    <Zap className="h-4 w-4 text-amber-300" />
                    ⚡ Быстрый демо-пак
                  </button>

                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => fileInputRef.current?.click()}
                    className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-bold text-slate-200 transition hover:bg-white/10"
                  >
                    <FileUp className="h-4 w-4" />
                    📂 Загрузить JSON-пак
                  </button>

                  <button
                    type="button"
                    disabled={!snapshot.pack_title}
                    onClick={() => sendAction({ type: "start_game" })}
                    className={`flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 text-xs font-black transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      allTeamsReady && snapshot.pack_title
                        ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/30 hover:bg-emerald-400"
                        : "bg-emerald-600/80 text-white hover:bg-emerald-500"
                    }`}
                  >
                    <Play className="h-4 w-4" />
                    Начать игру!
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleJsonUpload(e)}
                  className="hidden"
                />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Native <dialog> for QR Code */}
      <dialog
        ref={qrDialogRef}
        className="m-auto w-full max-w-sm rounded-3xl border border-white/20 bg-slate-900 p-6 text-white shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-lg font-black">
            <QrCode className="h-5 w-5 text-amber-400" />
            Вход с телефона
          </h3>
          <button
            type="button"
            onClick={() => qrDialogRef.current?.close()}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl bg-white/10 text-slate-300 hover:bg-white/20"
            aria-label="Закрыть"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mb-4 flex justify-center rounded-2xl bg-white p-4">
          <img
            src={qrImageSrc}
            alt="QR-код для входа в комнату"
            className="h-52 w-52 object-contain"
          />
        </div>

        <p className="mb-4 text-center text-xs text-slate-300">
          Отсканируйте камерой телефона — код комнаты и инвайт подставятся
          автоматически.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20"
          >
            {copiedLink ? (
              <Check className="h-4 w-4 text-emerald-400" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            Ссылка
          </button>

          <a
            href={qrImageSrc}
            download={`svoya-igra-${snapshot.room_code}-qr.png`}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-amber-400 px-3 text-xs font-black text-slate-950 hover:bg-amber-300"
          >
            <Download className="h-4 w-4" />
            Скачать QR
          </a>
        </div>
      </dialog>
    </div>
  );
}
