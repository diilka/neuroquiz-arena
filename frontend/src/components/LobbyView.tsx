import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  BookOpen,
  Bot,
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  FileUp,
  Globe,
  KeyRound,
  Layers,
  Lock,
  LogIn,
  LogOut,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Rocket,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Tv,
  User,
  UserCheck,
  Users,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { useGameStore } from "../store/useGameStore";
import type {
  CustomThemeSpec,
  FalsestartMode,
  HostMode,
  KeyMode,
  ModelInfo,
} from "../types/game";
import { ShinyText, SpotlightCard } from "./reactbits";
import { AudioControls } from "./AudioControls";
import { AuthModal } from "./AuthModal";
import { StudioLogo } from "./StudioLogo";

const TOPIC_PRESETS = [
  "Хиты музыки, кино и мемы",
  "Гик-культура, игры и аниме",
  "Классическая эрудиция ТВ",
  "Чёрный юмор, прожарка и 18+",
];

const THEME_FORMAT_OPTIONS = [
  { value: "auto", label: "Авто" },
  { value: "audio_reversed", label: "🔄 Апож" },
  { value: "audio_clip", label: "🎵 Хиты" },
  { value: "muted_video", label: "🔇 Клипы" },
  { value: "image", label: "🖼️ Фото" },
  { value: "emoji", label: "😎 Эмодзи" },
  { value: "shlakoblokun", label: "🐟 Шлакоблокунь" },
  { value: "text", label: "📝 Текст" },
];

const QUICK_THEME_CHIPS: CustomThemeSpec[] = [
  { title: "Апож хитов", format: "audio_reversed" },
  { title: "Клипы без звука", format: "muted_video" },
  { title: "Шлакоблокунь: гибриды", format: "shlakoblokun" },
  { title: "Чёрный юмор", format: "text" },
  { title: "Эмодзи-ребусы", format: "emoji" },
  { title: "Кино", format: "auto" },
  { title: "Игры/Аниме", format: "auto" },
];

function formatThemeLabel(format: string): string {
  return (
    THEME_FORMAT_OPTIONS.find((opt) => opt.value === format)?.label ?? format
  );
}

const FEATURED_MODELS: ModelInfo[] = [
  {
    id: "deepseek/deepseek-v4.1-flash-1214",
    label: "DeepSeek V4.1 Flash (1214)",
    tier: "$0.015 / $0.06 • Ультра-эконом",
    supports_strict_json: false,
  },
  {
    id: "tencent/hy4.1-flash",
    label: "Tencent Hy4.1 Flash",
    tier: "$0.035 / $0.14 • Молния",
    supports_strict_json: true,
  },
  {
    id: "mistralai/mistral-5-flash",
    label: "Mistral 5 Flash",
    tier: "$0.08 / $0.24 • Быстрая",
    supports_strict_json: true,
  },
  {
    id: "qwen/qwen4-35b-a3b",
    label: "Qwen4 35B A3B",
    tier: "$0.06 / $0.36 • Культура RU",
    supports_strict_json: false,
  },
  {
    id: "openai/gpt-6-luna",
    label: "OpenAI GPT-6 Luna",
    tier: "$0.10 / $0.50 • Чёткий JSON",
    supports_strict_json: true,
  },
  {
    id: "anthropic/claude-haiku-5.5",
    label: "Claude Haiku 5.5",
    tier: "$0.10 / $0.50 • Юмор и слог",
    supports_strict_json: false,
  },
];

const TEAM_COLORS = [
  "#3B82F6",
  "#F5B841",
  "#EC4899",
  "#10B981",
  "#8B5CF6",
  "#F43F5E",
];

type PackStudioTab = "ai" | "history" | "themes" | "sibrowser";

function formatPackDate(ts: number): string {
  if (!ts) return "";
  const ms = ts > 1_000_000_000_000 ? ts : ts * 1000;
  try {
    return new Intl.DateTimeFormat("ru-RU", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ms));
  } catch {
    return "";
  }
}

export function LobbyView() {
  const snapshot = useGameStore((s) => s.snapshot);
  const storeRoomCode = useGameStore((s) => s.roomCode);
  const storeInviteToken = useGameStore((s) => s.inviteToken);
  const playerId = useGameStore((s) => s.playerId);
  const isLoading = useGameStore((s) => s.isLoading);
  const models = useGameStore((s) => s.models);
  const modelsLoading = useGameStore((s) => s.modelsLoading);
  const savedPacks = useGameStore((s) => s.savedPacks);
  const savedThemes = useGameStore((s) => s.savedThemes);
  const historyLoading = useGameStore((s) => s.historyLoading);
  const authUser = useGameStore((s) => s.authUser);
  const siPacks = useGameStore((s) => s.siPacks);
  const siLoading = useGameStore((s) => s.siLoading);
  const siPreview = useGameStore((s) => s.siPreview);
  const siPreviewLoading = useGameStore((s) => s.siPreviewLoading);
  const muted = useGameStore((s) => s.muted);
  const volume = useGameStore((s) => s.volume);

  const createRoom = useGameStore((s) => s.createRoom);
  const logoutUser = useGameStore((s) => s.logoutUser);
  const setMuted = useGameStore((s) => s.setMuted);
  const setVolume = useGameStore((s) => s.setVolume);
  const joinRoom = useGameStore((s) => s.joinRoom);
  const attachByokKey = useGameStore((s) => s.attachByokKey);
  const generatePack = useGameStore((s) => s.generatePack);
  const loadDemoPack = useGameStore((s) => s.loadDemoPack);
  const importPack = useGameStore((s) => s.importPack);
  const exportPack = useGameStore((s) => s.exportPack);
  const fetchModels = useGameStore((s) => s.fetchModels);
  const fetchPackHistory = useGameStore((s) => s.fetchPackHistory);
  const loadPackFromHistory = useGameStore((s) => s.loadPackFromHistory);
  const assemblePackFromThemes = useGameStore(
    (s) => s.assemblePackFromThemes,
  );
  const deleteSavedPack = useGameStore((s) => s.deleteSavedPack);
  const searchSiBrowser = useGameStore((s) => s.searchSiBrowser);
  const inspectSiBrowserPack = useGameStore((s) => s.inspectSiBrowserPack);
  const clearSiPreview = useGameStore((s) => s.clearSiPreview);
  const importFromSiBrowser = useGameStore((s) => s.importFromSiBrowser);
  const importSiqFile = useGameStore((s) => s.importSiqFile);
  const sendAction = useGameStore((s) => s.sendAction);
  const leaveRoom = useGameStore((s) => s.leaveRoom);

  const [authModalOpen, setAuthModalOpen] = useState(false);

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

  // Pack Studio tabs & AI generator state
  const [packTab, setPackTab] = useState<PackStudioTab>("ai");
  const [settingsTab, setSettingsTab] = useState<"rules" | "timings">("rules");
  const [topicPrompt, setTopicPrompt] = useState(TOPIC_PRESETS[0]);
  const [difficulty, setDifficulty] = useState<"easy" | "medium" | "hard">(
    "medium",
  );
  const [roundsCount, setRoundsCount] = useState(2);
  const [themesPerRound, setThemesPerRound] = useState(5);
  const [selectedModelId, setSelectedModelId] = useState(
    "deepseek/deepseek-v4.1-flash-1214",
  );
  const [customModelId, setCustomModelId] = useState("");
  const [modelSearch, setModelSearch] = useState("");
  const [keyMode, setKeyMode] = useState<KeyMode>("server");
  const [serverPin, setServerPin] = useState("");
  const [byokKey, setByokKey] = useState("");
  const [includeMultimedia, setIncludeMultimedia] = useState(true);
  const [mediaPerRound, setMediaPerRound] = useState(3);
  const [sigameFunMode, setSigameFunMode] = useState(true);
  const [customThemes, setCustomThemes] = useState<CustomThemeSpec[]>([]);
  const [newThemeTitle, setNewThemeTitle] = useState("");
  const [newThemeFormat, setNewThemeFormat] = useState("auto");

  // History & Theme Constructor state
  const [historyScope, setHistoryScope] = useState<"mine" | "all">("mine");
  const [themeSearch, setThemeSearch] = useState("");
  const [selectedThemeKeys, setSelectedThemeKeys] = useState<string[]>([]);
  const [assembleTitle, setAssembleTitle] = useState("Сборный НейроПак");
  const [assembleThemesPerRound, setAssembleThemesPerRound] = useState(5);

  // SIBrowser state
  const [siQuery, setSiQuery] = useState("");
  const [siSelectedThemeKeys, setSiSelectedThemeKeys] = useState<string[]>([]);
  const [siSplitSize, setSiSplitSize] = useState<number>(5);
  const [siCustomTitle, setSiCustomTitle] = useState("");

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const qrDialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const siqFileInputRef = useRef<HTMLInputElement | null>(null);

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

  // Fetch pack history when opening history or themes constructor tab
  useEffect(() => {
    if (
      snapshot &&
      snapshot.phase === "LOBBY" &&
      isHost &&
      (packTab === "history" || packTab === "themes")
    ) {
      const effectiveScope = authUser ? historyScope : "all";
      void fetchPackHistory("", effectiveScope);
    }
  }, [snapshot, isHost, packTab, authUser, historyScope, fetchPackHistory]);

  // Initial SIBrowser search when opening tab
  useEffect(() => {
    if (
      snapshot &&
      snapshot.phase === "LOBBY" &&
      isHost &&
      packTab === "sibrowser" &&
      siPacks.length === 0 &&
      !siLoading &&
      !siPreview
    ) {
      void searchSiBrowser("");
    }
  }, [
    snapshot,
    isHost,
    packTab,
    siPacks.length,
    siLoading,
    siPreview,
    searchSiBrowser,
  ]);

  // Sync selected themes when inspecting a SIBrowser pack
  useEffect(() => {
    if (siPreview) {
      setSiSelectedThemeKeys(
        siPreview.rounds.flatMap((r) => r.themes.map((t) => t.theme_key)),
      );
      setSiCustomTitle(siPreview.title);
    } else {
      setSiSelectedThemeKeys([]);
      setSiCustomTitle("");
    }
  }, [siPreview]);

  const filteredThemes = useMemo(() => {
    const q = themeSearch.trim().toLowerCase();
    if (!q) return savedThemes;
    return savedThemes.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.pack_title.toLowerCase().includes(q),
    );
  }, [savedThemes, themeSearch]);

  const effectiveModelId = customModelId.trim().includes("/")
    ? customModelId.trim()
    : selectedModelId;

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

  const handleAddCustomTheme = () => {
    const title = newThemeTitle.trim();
    if (!title) return;
    setCustomThemes((prev) => [...prev, { title, format: newThemeFormat }]);
    setNewThemeTitle("");
  };

  const handleAddQuickTheme = (chip: CustomThemeSpec) => {
    setCustomThemes((prev) => [...prev, chip]);
  };

  const handleRemoveCustomTheme = (idx: number) => {
    setCustomThemes((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleGeneratePack = async () => {
    if (!topicPrompt.trim() && customThemes.length === 0) {
      toast.error("Опишите темы или добавьте хотя бы одну тему в конструктор");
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
        media_per_round: includeMultimedia ? mediaPerRound : 0,
        custom_themes: customThemes,
      },
      byokKey.trim() || undefined,
    );
  };

  const handleSiqUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importSiqFile(file);
    } finally {
      e.target.value = "";
    }
  };

  const toggleSiThemeKey = (themeKey: string) => {
    setSiSelectedThemeKeys((prev) =>
      prev.includes(themeKey)
        ? prev.filter((k) => k !== themeKey)
        : [...prev, themeKey],
    );
  };

  const toggleSiRoundThemes = (roundThemeKeys: string[]) => {
    const allSelected = roundThemeKeys.every((k) =>
      siSelectedThemeKeys.includes(k),
    );
    if (allSelected) {
      setSiSelectedThemeKeys((prev) =>
        prev.filter((k) => !roundThemeKeys.includes(k)),
      );
    } else {
      setSiSelectedThemeKeys((prev) =>
        Array.from(new Set([...prev, ...roundThemeKeys])),
      );
    }
  };

  const handleAssembleThemes = async () => {
    if (selectedThemeKeys.length === 0) {
      toast.error("Выберите хотя бы одну тему");
      return;
    }
    await assemblePackFromThemes({
      title: assembleTitle.trim() || "Сборный НейроПак",
      theme_keys: selectedThemeKeys,
      themes_per_round: assembleThemesPerRound,
    });
  };

  const toggleThemeKey = (themeKey: string) => {
    setSelectedThemeKeys((prev) =>
      prev.includes(themeKey)
        ? prev.filter((k) => k !== themeKey)
        : [...prev, themeKey],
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
      <div className="relative flex min-h-[calc(100dvh-3.75rem)] w-full items-center justify-center px-4 py-6 sm:px-6 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          className="relative z-10 w-full max-w-lg"
        >
          <SpotlightCard className="p-6 shadow-2xl sm:p-8">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="typo-label inline-flex items-center gap-2 rounded-xl border border-[#F5B841]/30 bg-[#F5B841]/10 px-3 py-1.5 text-[#F5B841]">
                <Tv className="h-3.5 w-3.5" />
                Студия ТВ-шоу
              </div>

              {authUser ? (
                <div className="flex items-center gap-1.5">
                  <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-2.5 text-xs font-bold text-[#10B981]">
                    <User className="h-3.5 w-3.5 shrink-0" />
                    <span className="max-w-[110px] truncate">
                      @{authUser.username}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={logoutUser}
                    title="Выйти из аккаунта"
                    aria-label="Выйти из аккаунта"
                    className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#10172A] text-slate-300 transition hover:border-[#F43F5E]/40 hover:text-[#F43F5E]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#10172A] px-3 text-xs font-bold text-slate-200 transition hover:border-[#F5B841]/45 hover:text-[#F5B841]"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Войти / Профиль
                </button>
              )}
            </div>

            <div className="mb-6 text-center">
              <div className="mb-3 flex justify-center">
                <StudioLogo size={54} />
              </div>
              <h1 className="typo-display tracking-tight">
                <ShinyText text="NEUROQUIZ ARENA" speed={4.5} />
              </h1>
              <p className="mt-1.5 text-sm text-slate-400">
                Своя Игра нового поколения: ИИ-паки, SIBrowser.ru, Апож и живой
                баззер
              </p>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#05070E] p-1">
              <button
                type="button"
                onClick={() => setAuthTab("create")}
                className={`min-h-[42px] cursor-pointer rounded-xl px-3 py-2 text-xs font-bold tracking-wide uppercase transition ${
                  authTab === "create"
                    ? "bg-[#3B82F6] text-white shadow-lg shadow-[#3B82F6]/20"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Создать игру
              </button>
              <button
                type="button"
                onClick={() => setAuthTab("join")}
                className={`min-h-[42px] cursor-pointer rounded-xl px-3 py-2 text-xs font-bold tracking-wide uppercase transition ${
                  authTab === "join"
                    ? "bg-[#F5B841] text-[#05070E] shadow-lg shadow-[#F5B841]/20"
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
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 8 }}
                  transition={{ duration: 0.16 }}
                  onSubmit={(e) => void handleCreateSubmit(e)}
                  className="space-y-4"
                >
                  <div>
                    <label className="typo-label mb-1.5 block text-slate-400">
                      Ваше имя
                    </label>
                    <input
                      type="text"
                      value={hostName}
                      onChange={(e) => setHostName(e.target.value)}
                      placeholder="Например, Александр"
                      maxLength={24}
                      className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-4 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-sm"
                      required
                    />
                  </div>

                  <div>
                    <label className="typo-label mb-1.5 block text-slate-400">
                      Режим ведущего
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => setCreateHostMode("ai")}
                        className={`flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition ${
                          createHostMode === "ai"
                            ? "border-[#F5B841]/60 bg-[#F5B841]/10 text-amber-100"
                            : "border-white/[0.08] bg-[#10172A]/70 text-slate-300 hover:border-white/[0.16]"
                        }`}
                      >
                        <Bot className="h-5 w-5 shrink-0 text-[#F5B841]" />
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
                        className={`flex min-h-[54px] cursor-pointer items-center gap-3 rounded-xl border p-3 text-left transition ${
                          createHostMode === "human"
                            ? "border-[#3B82F6]/60 bg-[#3B82F6]/15 text-blue-100"
                            : "border-white/[0.08] bg-[#10172A]/70 text-slate-300 hover:border-white/[0.16]"
                        }`}
                      >
                        <UserCheck className="h-5 w-5 shrink-0 text-[#3B82F6]" />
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
                    <label className="typo-label mb-1.5 flex items-center gap-1.5 text-slate-400">
                      <Lock className="h-3.5 w-3.5 text-slate-500" />
                      Пароль комнаты (опционально)
                    </label>
                    <input
                      type="password"
                      value={createPassword}
                      onChange={(e) => setCreatePassword(e.target.value)}
                      placeholder="Оставьте пустым для открытой комнаты"
                      className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-4 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-sm"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F5B841] px-5 py-3 text-sm font-extrabold text-[#05070E] shadow-lg shadow-[#F5B841]/15 transition hover:brightness-105 active:scale-[0.99] disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4" />
                    {isLoading ? "Создаём студию..." : "Создать комнату"}
                  </button>
                </motion.form>
              ) : (
                <motion.form
                  key="join"
                  initial={{ opacity: 0, x: 8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.16 }}
                  onSubmit={(e) => void handleJoinSubmit(e)}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="typo-label mb-1.5 block text-slate-400">
                        Код комнаты
                      </label>
                      <input
                        type="text"
                        value={joinCode}
                        onChange={(e) =>
                          setJoinCode(e.target.value.toUpperCase())
                        }
                        placeholder="ABCD"
                        maxLength={8}
                        className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-4 text-center font-mono text-base font-extrabold tracking-[0.25em] text-[#F5B841] uppercase tabular-nums placeholder:tracking-normal placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
                        required
                      />
                    </div>
                    <div>
                      <label className="typo-label mb-1.5 block text-slate-400">
                        Ваше имя
                      </label>
                      <input
                        type="text"
                        value={joinName}
                        onChange={(e) => setJoinName(e.target.value)}
                        placeholder="Игрок"
                        maxLength={24}
                        className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-4 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-sm"
                        required
                      />
                    </div>
                  </div>

                  {!storeInviteToken && (
                    <div>
                      <label className="typo-label mb-1.5 flex items-center gap-1.5 text-slate-400">
                        <Lock className="h-3.5 w-3.5 text-slate-500" />
                        Пароль (если установлен)
                      </label>
                      <input
                        type="password"
                        value={joinPassword}
                        onChange={(e) => setJoinPassword(e.target.value)}
                        placeholder="Пароль комнаты"
                        className="min-h-[46px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-4 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-sm"
                      />
                    </div>
                  )}

                  {storeInviteToken && (
                    <div className="rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3.5 py-2.5 text-xs font-semibold text-[#10B981]">
                      Обнаружен QR-инвайт — вход без пароля
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setJoinRole("player")}
                      className={`min-h-[44px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                        joinRole === "player"
                          ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                          : "border-white/[0.08] bg-[#10172A]/60 text-slate-400 hover:text-white"
                      }`}
                    >
                      Играть в команде
                    </button>
                    <button
                      type="button"
                      onClick={() => setJoinRole("spectator")}
                      className={`min-h-[44px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                        joinRole === "spectator"
                          ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                          : "border-white/[0.08] bg-[#10172A]/60 text-slate-400 hover:text-white"
                      }`}
                    >
                      Зритель (ТВ-экран)
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-[#3B82F6]/20 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                  >
                    {isLoading ? "Подключение..." : "Войти в комнату"}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </SpotlightCard>
        </motion.div>
        <AuthModal
          open={authModalOpen}
          onClose={() => setAuthModalOpen(false)}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 2. PACK GENERATION PROGRESS SCREEN
  // ---------------------------------------------------------------------------
  if (snapshot.phase === "PACK_GENERATION") {
    const gen = snapshot.generation;
    return (
      <div className="mx-auto flex min-h-[80dvh] w-full max-w-3xl items-center justify-center px-4 py-8">
        <SpotlightCard className="w-full p-6 shadow-2xl sm:p-8">
          <div className="mb-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[#F5B841]/40 bg-[#F5B841]/15 text-[#F5B841]">
                <Wand2 className="h-6 w-6 animate-pulse" />
              </div>
              <div>
                <h2 className="typo-title text-white">Генерация НейроПака</h2>
                <p className="mt-0.5 text-sm text-[#F5B841]">{gen.message}</p>
              </div>
            </div>
            <span className="font-mono text-2xl font-extrabold text-[#F5B841] tabular-nums sm:text-3xl">
              {Math.round(gen.percent)}%
            </span>
          </div>

          <div className="mb-5 h-3 w-full overflow-hidden rounded-full border border-white/[0.08] bg-[#05070E] p-0.5">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-[#3B82F6] via-[#F5B841] to-[#10B981]"
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, Math.max(4, gen.percent))}%` }}
              transition={{ type: "spring", stiffness: 120, damping: 20 }}
            />
          </div>

          {gen.total_topics > 0 && (
            <p className="typo-label mb-4 text-slate-400">
              Готово тем: {gen.completed_topics} из {gen.total_topics}
            </p>
          )}

          {gen.theme_titles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <AnimatePresence>
                {gen.theme_titles.map((title, idx) => (
                  <motion.span
                    key={`${title}-${idx}`}
                    initial={{ opacity: 0, scale: 0.9, y: 4 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 py-1.5 text-xs font-semibold text-slate-100"
                  >
                    <Sparkles className="h-3 w-3 text-[#F5B841]" />
                    {title}
                  </motion.span>
                ))}
              </AnimatePresence>
            </div>
          )}

          {gen.error && (
            <div className="mt-4 rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/15 p-3 text-xs text-rose-200">
              {gen.error}
            </div>
          )}
        </SpotlightCard>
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
  const emptyTeams = snapshot.teams.filter(
    (t) => !snapshot.players.some((p) => p.team_id === t.team_id),
  );
  const populatedTeamsCount = snapshot.teams.length - emptyTeams.length;
  const canStartGame = Boolean(
    snapshot.pack_title && emptyTeams.length === 0 && populatedTeamsCount > 0,
  );

  const estimatedRounds =
    selectedThemeKeys.length > 0
      ? Math.ceil(selectedThemeKeys.length / assembleThemesPerRound)
      : 0;

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 px-3 py-4 sm:px-6 sm:py-6">
      {/* Top Studio Room Bar */}
      <SpotlightCard className="p-3.5 sm:px-6 sm:py-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-[#F5B841]/35 bg-[#05070E] px-3 py-1.5 sm:gap-2.5 sm:px-4 sm:py-2">
              <span className="typo-label text-slate-400">Комната</span>
              <span className="font-mono text-lg font-extrabold tracking-[0.18em] text-[#F5B841] tabular-nums sm:text-2xl sm:tracking-[0.2em]">
                {snapshot.room_code}
              </span>
              {snapshot.has_password && (
                <span title="Защищена паролем">
                  <Lock className="h-4 w-4 text-[#F5B841]" />
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-bold text-slate-200 transition hover:border-[#F5B841]/40 sm:min-h-[42px] sm:px-3.5"
            >
              {copiedCode ? (
                <Check className="h-4 w-4 text-[#10B981]" />
              ) : (
                <Copy className="h-4 w-4 text-slate-400" />
              )}
              Код
            </button>

            <button
              type="button"
              onClick={() => qrDialogRef.current?.showModal()}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#F5B841]/35 bg-[#F5B841]/10 px-3 text-xs font-bold text-[#F5B841] transition hover:bg-[#F5B841]/20 sm:min-h-[42px] sm:gap-2 sm:px-4"
            >
              <QrCode className="h-4 w-4" />
              <span className="sm:hidden">QR</span>
              <span className="hidden sm:inline">QR-код для телефона</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {snapshot.pack_title && (
              <span className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-1.5 text-xs font-bold text-[#10B981] sm:px-3.5 sm:py-2">
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Пак: {snapshot.pack_title}</span>
              </span>
            )}

            <AudioControls
              muted={muted}
              volume={volume}
              onToggleMute={() => setMuted(!muted)}
              onVolumeChange={setVolume}
            />

            {authUser ? (
              <div className="flex items-center gap-1.5">
                <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#10B981]/35 bg-[#10B981]/10 px-3 text-xs font-bold text-[#10B981] sm:min-h-[42px]">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span className="max-w-[100px] truncate">
                    @{authUser.username}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={logoutUser}
                  title="Выйти из аккаунта"
                  aria-label="Выйти из аккаунта"
                  className="flex min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#10172A] text-slate-300 transition hover:border-[#F43F5E]/40 hover:text-[#F43F5E] sm:min-h-[42px] sm:min-w-[42px]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#10172A] px-3 text-xs font-bold text-slate-200 transition hover:border-[#F5B841]/45 hover:text-[#F5B841] sm:min-h-[42px]"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Войти</span>
              </button>
            )}

            <button
              type="button"
              onClick={leaveRoom}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#F43F5E]/30 bg-[#F43F5E]/10 px-3 text-xs font-bold text-rose-200 transition hover:bg-[#F43F5E]/20 sm:min-h-[42px] sm:px-3.5"
            >
              <LogOut className="h-4 w-4" />
              Выйти
            </button>
          </div>
        </div>
      </SpotlightCard>

      {/* Symmetrical Studio Grid: Left = Teams, Right = Pack Studio + Settings */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN: TEAMS */}
        <section className="space-y-4 lg:col-span-6">
          <SpotlightCard className="p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5B841]/30 bg-[#F5B841]/10 text-[#F5B841]">
                  <Users className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="typo-title text-white">
                    Команды ({snapshot.teams.length}/6)
                  </h2>
                  <p className="text-xs text-slate-400">
                    Создайте команду или вступите в готовую
                  </p>
                </div>
              </div>
              {me?.team_id && (
                <button
                  type="button"
                  onClick={() => sendAction({ type: "leave_team" })}
                  className="min-h-[38px] cursor-pointer rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-semibold text-slate-300 transition hover:text-white"
                >
                  Покинуть
                </button>
              )}
            </div>

            {snapshot.teams.length < 6 && (
              <form
                onSubmit={handleCreateTeam}
                className="mb-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
              >
                <input
                  type="text"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                  placeholder="Название новой команды..."
                  maxLength={24}
                  className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3.5 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:min-w-[160px] sm:flex-1 sm:text-sm"
                />
                <div className="flex w-full items-center justify-between gap-2 sm:w-auto">
                  <div className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#05070E] px-2.5 py-2">
                    {TEAM_COLORS.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewTeamColor(c)}
                        aria-label={`Цвет ${c}`}
                        className={`h-5 w-5 cursor-pointer rounded-full transition ${
                          newTeamColor === c
                            ? "scale-125 ring-2 ring-white ring-offset-2 ring-offset-[#05070E]"
                            : "opacity-65 hover:opacity-100"
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-[#3B82F6] px-4 text-xs font-bold text-white transition hover:brightness-110"
                  >
                    <Plus className="h-4 w-4" />
                    Создать
                  </button>
                </div>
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
                    className="relative flex flex-col justify-between overflow-hidden rounded-2xl border bg-[#05070E]/80 p-4 transition"
                    style={{
                      borderColor: isMyTeam
                        ? team.color
                        : "rgba(255,255,255,0.08)",
                      boxShadow: isMyTeam
                        ? `0 0 24px -10px ${team.color}`
                        : undefined,
                    }}
                  >
                    <div
                      className="absolute inset-x-0 top-0 h-[2px]"
                      style={{ backgroundColor: team.color }}
                    />

                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                          <h3 className="truncate text-sm font-bold text-white">
                            {team.name}
                          </h3>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`shrink-0 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                              team.ready
                                ? "border border-[#10B981]/35 bg-[#10B981]/15 text-[#10B981]"
                                : "border border-white/[0.08] bg-[#10172A] text-slate-400"
                            }`}
                          >
                            {team.ready ? "Готовы" : "Ожидание"}
                          </span>
                          {isHost && snapshot.teams.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                sendAction({
                                  type: "delete_team",
                                  team_id: team.team_id,
                                })
                              }
                              title="Удалить команду"
                              aria-label="Удалить команду"
                              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#10172A] text-slate-400 transition hover:border-[#F43F5E]/40 hover:bg-[#F43F5E]/15 hover:text-[#F43F5E]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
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
                              className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.05] bg-[#10172A]/70 px-2.5 py-1.5 text-xs"
                            >
                              <span className="flex items-center gap-1.5 truncate font-medium text-slate-100">
                                {m.is_captain && (
                                  <Crown className="h-3.5 w-3.5 shrink-0 text-[#F5B841]" />
                                )}
                                {m.name}
                                {m.player_id === playerId && (
                                  <span className="text-[10px] font-bold text-[#F5B841]">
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
                                  className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/[0.08] hover:text-[#F5B841]"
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
                          className="min-h-[40px] w-full cursor-pointer rounded-xl border border-white/[0.08] bg-[#10172A] text-xs font-bold text-white transition hover:border-[#F5B841]/40"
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
                          className={`min-h-[40px] w-full cursor-pointer rounded-xl text-xs font-extrabold transition ${
                            team.ready
                              ? "border border-[#10B981]/40 bg-[#10B981]/15 text-[#10B981] hover:bg-[#10B981]/25"
                              : "bg-[#F5B841] text-[#05070E] hover:brightness-105"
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
              <div className="mt-4 rounded-xl border border-white/[0.08] bg-[#05070E]/60 p-3.5">
                <div className="typo-label mb-2 text-slate-400">
                  Без команды / Ведущий / Зрители
                </div>
                <div className="flex flex-wrap gap-2">
                  {unassignedPlayers.map((p) => (
                    <span
                      key={p.player_id}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 py-1 text-xs font-medium text-slate-200"
                    >
                      {p.role === "host" && (
                        <Tv className="h-3 w-3 text-[#F5B841]" />
                      )}
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </SpotlightCard>
        </section>

        {/* RIGHT COLUMN: PACK STUDIO (3 TABS) + RULES & START */}
        <section className="space-y-4 lg:col-span-6">
          <SpotlightCard className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#F5B841]/30 bg-[#F5B841]/10 text-[#F5B841]">
                  <Wand2 className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="typo-title text-white">Студия паков</h2>
                  <p className="text-xs text-slate-400">
                    Генерация ИИ, история игр или сборка из готовых тем
                  </p>
                </div>
              </div>

              {snapshot.pack_title && isHost && (
                <button
                  type="button"
                  onClick={() => void exportPack()}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-semibold text-slate-200 transition hover:border-[#F5B841]/40"
                >
                  <Download className="h-3.5 w-3.5" />
                  Экспорт JSON
                </button>
              )}
            </div>

            {!isHost ? (
              <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-6 text-center text-sm text-slate-300">
                Хост комнаты выбирает или генерирует пак вопросов и настраивает
                правила. Вступайте в команду и нажимайте «Готовы!»
              </div>
            ) : (
              <div className="space-y-4">
                {/* 4-Tab Segmented Control */}
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-white/[0.08] bg-[#05070E] p-1 sm:grid-cols-4 sm:gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPackTab("ai")}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold transition ${
                      packTab === "ai"
                        ? "bg-[#F5B841] text-[#05070E] shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">ИИ-пак</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackTab("history")}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold transition ${
                      packTab === "history"
                        ? "bg-[#F5B841] text-[#05070E] shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">История</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackTab("themes")}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold transition ${
                      packTab === "themes"
                        ? "bg-[#F5B841] text-[#05070E] shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Из тем</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPackTab("sibrowser")}
                    className={`flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-xs font-bold transition ${
                      packTab === "sibrowser"
                        ? "bg-[#F5B841] text-[#05070E] shadow-md"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <Globe className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">SIBrowser</span>
                  </button>
                </div>

                {/* TAB 1: AI GENERATOR */}
                {packTab === "ai" && (
                  <div className="space-y-4">
                    <div>
                      <label className="typo-label mb-1.5 block text-slate-400">
                        Пожелания по темам
                      </label>
                      <textarea
                        rows={2}
                        value={topicPrompt}
                        onChange={(e) => setTopicPrompt(e.target.value)}
                        placeholder="Опишите темы, эпоху, стиль юмора..."
                        className="w-full rounded-xl border border-white/[0.08] bg-[#05070E] p-3 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-sm"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {TOPIC_PRESETS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setTopicPrompt(preset)}
                            className={`min-h-[34px] cursor-pointer rounded-xl border px-3 py-1 text-xs font-semibold transition ${
                              topicPrompt === preset
                                ? "border-[#F5B841]/60 bg-[#F5B841]/15 text-[#F5B841]"
                                : "border-white/[0.08] bg-[#10172A] text-slate-300 hover:border-white/[0.2]"
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 1-by-1 Theme Builder */}
                    <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#05070E]/80 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="typo-label text-slate-300">
                          Темы по одной (конструктор)
                        </span>
                        <span className="text-[11px] font-medium text-slate-400">
                          Добавлено{" "}
                          <strong className="font-mono text-[#F5B841] tabular-nums">
                            {customThemes.length}
                          </strong>{" "}
                          из{" "}
                          <strong className="font-mono text-slate-200 tabular-nums">
                            {roundsCount * themesPerRound}
                          </strong>{" "}
                          тем (остальные ИИ придумает сам)
                        </span>
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={newThemeTitle}
                          onChange={(e) => setNewThemeTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddCustomTheme();
                            }
                          }}
                          placeholder="Добавить тему (напр. Премия Дарвина)..."
                          maxLength={60}
                          className="min-h-[40px] flex-1 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
                        />
                        <div className="flex gap-2">
                          <select
                            value={newThemeFormat}
                            onChange={(e) => setNewThemeFormat(e.target.value)}
                            aria-label="Формат темы"
                            className="min-h-[40px] flex-1 rounded-xl border border-white/[0.08] bg-[#10172A] px-2.5 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none sm:flex-none"
                          >
                            {THEME_FORMAT_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={handleAddCustomTheme}
                            disabled={!newThemeTitle.trim()}
                            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[#3B82F6] px-3 text-xs font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Добавить
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_THEME_CHIPS.map((chip) => (
                          <button
                            key={chip.title}
                            type="button"
                            onClick={() => handleAddQuickTheme(chip)}
                            className="min-h-[30px] cursor-pointer rounded-lg border border-white/[0.08] bg-[#10172A] px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-[#F5B841]/45 hover:text-[#F5B841]"
                          >
                            + {chip.title}
                          </button>
                        ))}
                      </div>

                      {customThemes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {customThemes.map((item, idx) => (
                            <span
                              key={`${item.title}-${idx}`}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#F5B841]/35 bg-[#F5B841]/10 px-2.5 py-1 text-xs font-semibold text-amber-100"
                            >
                              <span className="font-mono text-[11px] text-[#F5B841] tabular-nums">
                                {idx + 1}.
                              </span>
                              <span>{item.title}</span>
                              <span className="text-[11px] text-slate-300">
                                · {formatThemeLabel(item.format)}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomTheme(idx)}
                                aria-label={`Удалить тему ${item.title}`}
                                className="ml-0.5 cursor-pointer rounded-md p-0.5 text-slate-300 hover:bg-white/10 hover:text-[#F43F5E]"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Difficulty & Size */}
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                      <div>
                        <label className="typo-label mb-1 block truncate text-slate-400">
                          Сложность
                        </label>
                        <select
                          value={difficulty}
                          onChange={(e) =>
                            setDifficulty(
                              e.target.value as "easy" | "medium" | "hard",
                            )
                          }
                          className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-2 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none sm:px-3"
                        >
                          <option value="easy">Лёгкая</option>
                          <option value="medium">Средняя</option>
                          <option value="hard">Хардкор</option>
                        </select>
                      </div>
                      <div>
                        <label className="typo-label mb-1 block truncate text-slate-400">
                          Раундов
                        </label>
                        <select
                          value={roundsCount}
                          onChange={(e) =>
                            setRoundsCount(Number(e.target.value))
                          }
                          className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-2 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none sm:px-3"
                        >
                          <option value={1}>1 раунд</option>
                          <option value={2}>2 раунда</option>
                          <option value={3}>3 раунда</option>
                        </select>
                      </div>
                      <div>
                        <label className="typo-label mb-1 block truncate text-slate-400">
                          Тем / раунд
                        </label>
                        <select
                          value={themesPerRound}
                          onChange={(e) =>
                            setThemesPerRound(Number(e.target.value))
                          }
                          className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-2 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none sm:px-3"
                        >
                          <option value={4}>4 темы</option>
                          <option value={5}>5 тем</option>
                          <option value={6}>6 тем</option>
                        </select>
                      </div>
                    </div>

                    {/* OpenRouter Model Selector */}
                    <div className="space-y-2.5 rounded-xl border border-white/[0.08] bg-[#05070E]/80 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="typo-label text-slate-300">
                          Модель OpenRouter
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#F5B841]">
                          {effectiveModelId}
                        </span>
                      </div>

                      {/ч[её]рн|18\+|прожар|трэш/i.test(topicPrompt) &&
                        effectiveModelId.includes("deepseek") && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5B841]/30 bg-[#F5B841]/10 px-3 py-2 text-[11px] text-amber-100">
                            <span>
                              Для едкого чёрного юмора и 18+ лучше подходит{" "}
                              <strong>Claude Haiku 5.5</strong> (меньше
                              цензурит шутки)
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedModelId("anthropic/claude-haiku-5.5");
                                setCustomModelId("");
                              }}
                              className="cursor-pointer rounded-lg bg-[#F5B841] px-2.5 py-1 text-[11px] font-extrabold text-[#05070E] hover:brightness-105"
                            >
                              Выбрать Claude
                            </button>
                          </div>
                        )}

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                              className={`min-h-[46px] cursor-pointer rounded-xl border p-2.5 text-left transition ${
                                active
                                  ? "border-[#F5B841]/70 bg-[#F5B841]/15 text-amber-100"
                                  : "border-white/[0.08] bg-[#10172A]/80 text-slate-300 hover:border-white/[0.18]"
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
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                        <input
                          type="search"
                          name="openrouter_model_search"
                          autoComplete="off"
                          data-1p-ignore
                          data-lpignore="true"
                          value={modelSearch}
                          onChange={(e) => setModelSearch(e.target.value)}
                          placeholder="Поиск среди всех моделей OpenRouter..."
                          className="min-h-[40px] w-full rounded-xl border border-white/[0.08] bg-[#10172A] pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
                        />
                      </div>

                      {modelSearch.trim() && (
                        <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-white/[0.08] bg-[#10172A] p-1.5">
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
                                className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-slate-200 hover:bg-white/[0.06]"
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
                        name="openrouter_custom_model_id"
                        autoComplete="off"
                        data-1p-ignore
                        data-lpignore="true"
                        readOnly
                        onFocus={(e) => e.currentTarget.removeAttribute("readonly")}
                        value={customModelId}
                        onChange={(e) => setCustomModelId(e.target.value)}
                        placeholder="Или впишите model_id вручную (напр. anthropic/claude-haiku-5.5)"
                        className="min-h-[38px] w-full rounded-xl border border-white/[0.08] bg-[#10172A] px-3 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
                      />
                    </div>

                    {/* Key Mode Switcher */}
                    <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#05070E]/80 p-3.5">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setKeyMode("server")}
                          className={`min-h-[40px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                            keyMode === "server"
                              ? "border-[#3B82F6] bg-[#3B82F6]/15 text-white"
                              : "border-white/[0.08] bg-[#10172A] text-slate-400"
                          }`}
                        >
                          Серверный ключ
                        </button>
                        <button
                          type="button"
                          onClick={() => setKeyMode("byok")}
                          className={`min-h-[40px] cursor-pointer rounded-xl border px-3 text-xs font-bold transition ${
                            keyMode === "byok"
                              ? "border-[#F5B841]/70 bg-[#F5B841]/15 text-amber-100"
                              : "border-white/[0.08] bg-[#10172A] text-slate-400"
                          }`}
                        >
                          Свой ключ (BYOK)
                        </button>
                      </div>

                      {keyMode === "server" ? (
                        !authUser ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#F5B841]/30 bg-[#F5B841]/10 px-3 py-2.5 text-xs text-amber-100">
                            <span>
                              Серверный ключ доступен только по аккаунту (рега по
                              промокоду)
                            </span>
                            <button
                              type="button"
                              onClick={() => setAuthModalOpen(true)}
                              className="cursor-pointer rounded-lg bg-[#F5B841] px-2.5 py-1.5 text-[11px] font-extrabold text-[#05070E] hover:brightness-105"
                            >
                              Войти
                            </button>
                          </div>
                        ) : (
                          <input
                            type="password"
                            name="server_key_pin_code"
                            autoComplete="new-password"
                            data-1p-ignore
                            data-lpignore="true"
                            value={serverPin}
                            onChange={(e) => setServerPin(e.target.value)}
                            placeholder={
                              snapshot.server_has_ai_key
                                ? "Серверный PIN-код (если требуется)"
                                : "Серверный ключ не настроен — переключитесь на BYOK"
                            }
                            className="min-h-[40px] w-full rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none"
                          />
                        )
                      ) : (
                        <div className="flex gap-2">
                          <input
                            type="password"
                            name="openrouter_byok_token"
                            autoComplete="new-password"
                            data-1p-ignore
                            data-lpignore="true"
                            value={byokKey}
                            onChange={(e) => setByokKey(e.target.value)}
                            placeholder={
                              snapshot.room_has_byok_key
                                ? "BYOK ключ подключён (введите новый для замены)"
                                : "sk-or-v1-..."
                            }
                            className="min-h-[40px] flex-1 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 font-mono text-xs text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (byokKey.trim()) {
                                void attachByokKey(byokKey);
                              }
                            }}
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#F5B841]/40 bg-[#F5B841]/15 px-3 text-xs font-bold text-[#F5B841] hover:bg-[#F5B841]/25"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Сохранить
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Multimedia & SIGame Fun Mode */}
                    <div className="space-y-2 rounded-xl border border-white/[0.08] bg-[#05070E]/60 p-3">
                      <label className="flex min-h-[38px] cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-1 hover:bg-white/[0.03]">
                        <span className="text-xs font-medium text-slate-200">
                          Мультимедиа (Апож, первые ноты, клипы без звука,
                          размытые фото)
                        </span>
                        <input
                          type="checkbox"
                          checked={includeMultimedia}
                          onChange={(e) =>
                            setIncludeMultimedia(e.target.checked)
                          }
                          className="h-4 w-4 accent-[#F5B841]"
                        />
                      </label>

                      {includeMultimedia && (
                        <div className="space-y-2 rounded-xl border border-white/[0.06] bg-[#10172A]/60 px-3 py-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-300">
                              Медиа в каждом раунде (музыка, клипы, фото)
                            </span>
                            <span className="font-mono font-extrabold text-[#F5B841] tabular-nums">
                              {mediaPerRound}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {[0, 2, 4, 6, 8].map((count) => (
                              <button
                                key={count}
                                type="button"
                                onClick={() => setMediaPerRound(count)}
                                className={`min-h-[30px] min-w-[36px] cursor-pointer rounded-lg border px-2.5 text-xs font-bold tabular-nums transition ${
                                  mediaPerRound === count
                                    ? "border-[#F5B841] bg-[#F5B841] text-[#05070E]"
                                    : "border-white/[0.08] bg-[#05070E] text-slate-300 hover:text-white"
                                }`}
                              >
                                {count}
                              </button>
                            ))}
                            <input
                              type="range"
                              min={0}
                              max={15}
                              step={1}
                              value={mediaPerRound}
                              onChange={(e) =>
                                setMediaPerRound(Number(e.target.value))
                              }
                              aria-label="Количество медиа-вопросов в каждом раунде"
                              className="ml-1 h-2 min-w-[110px] flex-1 cursor-pointer accent-[#F5B841]"
                            />
                          </div>
                        </div>
                      )}

                      <label className="flex min-h-[38px] cursor-pointer items-center justify-between gap-3 rounded-xl px-2 py-1 hover:bg-white/[0.03]">
                        <span className="text-xs font-medium text-slate-200">
                          Спецвопросы SIGame (Кот в мешке, Аукцион, Без риска,
                          Для всех)
                        </span>
                        <input
                          type="checkbox"
                          checked={sigameFunMode}
                          onChange={(e) => setSigameFunMode(e.target.checked)}
                          className="h-4 w-4 accent-[#F5B841]"
                        />
                      </label>
                    </div>

                    {/* Generator Actions */}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => void handleGeneratePack()}
                        className="flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F5B841] px-4 text-xs font-extrabold text-[#05070E] shadow-lg shadow-[#F5B841]/15 transition hover:brightness-105 disabled:opacity-60 sm:col-span-2"
                      >
                        <Sparkles className="h-4 w-4" />
                        ✨ Сгенерировать НейроПак
                      </button>

                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => void loadDemoPack()}
                        className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-3 text-xs font-bold text-blue-100 transition hover:bg-[#3B82F6]/25"
                      >
                        <Zap className="h-4 w-4 text-[#F5B841]" />
                        Быстрый демо-пак
                      </button>

                      <button
                        type="button"
                        disabled={isLoading}
                        onClick={() => fileInputRef.current?.click()}
                        className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-bold text-slate-200 transition hover:border-white/[0.2]"
                      >
                        <FileUp className="h-4 w-4" />
                        Загрузить JSON-пак
                      </button>
                    </div>
                  </div>
                )}

                {/* TAB 2: PACK HISTORY */}
                {packTab === "history" && (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="typo-label text-slate-400">
                        Сохранённые паки ({savedPacks.length})
                      </span>

                      <div className="flex items-center gap-2">
                        {authUser && (
                          <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#05070E] p-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryScope("mine");
                                void fetchPackHistory("", "mine");
                              }}
                              className={`min-h-[30px] cursor-pointer rounded-lg px-2.5 text-[11px] font-bold transition ${
                                historyScope === "mine"
                                  ? "bg-[#F5B841] text-[#05070E]"
                                  : "text-slate-400 hover:text-white"
                              }`}
                            >
                              Мои паки
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setHistoryScope("all");
                                void fetchPackHistory("", "all");
                              }}
                              className={`min-h-[30px] cursor-pointer rounded-lg px-2.5 text-[11px] font-bold transition ${
                                historyScope === "all"
                                  ? "bg-[#F5B841] text-[#05070E]"
                                  : "text-slate-400 hover:text-white"
                              }`}
                            >
                              Все паки
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            void fetchPackHistory(
                              "",
                              authUser ? historyScope : "all",
                            )
                          }
                          disabled={historyLoading}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-semibold text-slate-300 transition hover:text-white disabled:opacity-50"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${historyLoading ? "animate-spin" : ""}`}
                          />
                          Обновить
                        </button>
                      </div>
                    </div>

                    {historyLoading && savedPacks.length === 0 ? (
                      <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-8 text-center text-xs text-slate-400">
                        Загрузка истории паков...
                      </div>
                    ) : savedPacks.length === 0 ? (
                      <div className="space-y-4 rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-6 text-center">
                        <p className="text-sm text-slate-300">
                          Сгенерированные ИИ-паки автоматически сохраняются
                          здесь
                        </p>
                        <div className="flex flex-wrap justify-center gap-2">
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => void loadDemoPack()}
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-4 text-xs font-bold text-blue-100 transition hover:bg-[#3B82F6]/25"
                          >
                            <Zap className="h-4 w-4 text-[#F5B841]" />
                            Быстрый демо-пак
                          </button>
                          <button
                            type="button"
                            disabled={isLoading}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-4 text-xs font-bold text-slate-200 transition hover:border-white/[0.2]"
                          >
                            <FileUp className="h-4 w-4" />
                            Загрузить JSON
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="max-h-[440px] space-y-2.5 overflow-y-auto pr-1">
                        {savedPacks.map((pack) => (
                          <div
                            key={pack.pack_id}
                            className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#05070E]/85 p-4 transition hover:border-white/[0.16]"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-bold text-white">
                                  {pack.title}
                                </h3>
                                <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
                                  <span>{formatPackDate(pack.created_at)}</span>
                                  <span>·</span>
                                  <span className="font-mono text-slate-300">
                                    {pack.model_id}
                                  </span>
                                  <span>·</span>
                                  <span className="tabular-nums">
                                    {pack.rounds_count} раунд. /{" "}
                                    {pack.questions_count} вопр.
                                  </span>
                                  {pack.owner_name && (
                                    <span className="rounded-md border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-200">
                                      Автор: {pack.owner_name}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  void deleteSavedPack(pack.pack_id)
                                }
                                title="Удалить пак из истории"
                                aria-label={`Удалить ${pack.title}`}
                                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#10172A] text-slate-400 transition hover:border-[#F43F5E]/40 hover:bg-[#F43F5E]/15 hover:text-[#F43F5E]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {pack.theme_titles.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {pack.theme_titles.map((t, idx) => (
                                  <span
                                    key={`${pack.pack_id}-${idx}`}
                                    className="rounded-lg border border-white/[0.08] bg-[#10172A] px-2 py-0.5 text-[11px] font-medium text-slate-300"
                                  >
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}

                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() =>
                                void loadPackFromHistory(pack.pack_id)
                              }
                              className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F5B841] px-4 text-xs font-extrabold text-[#05070E] transition hover:brightness-105 disabled:opacity-50"
                            >
                              <Play className="h-3.5 w-3.5" />▶ Играть этот пак
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: THEME CONSTRUCTOR */}
                {packTab === "themes" && (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                      <input
                        type="text"
                        value={themeSearch}
                        onChange={(e) => setThemeSearch(e.target.value)}
                        placeholder="Поиск готовых тем по названию или паку..."
                        className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
                      />
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">
                        Выбрано тем:{" "}
                        <strong className="font-mono text-[#F5B841] tabular-nums">
                          {selectedThemeKeys.length}
                        </strong>
                        {estimatedRounds > 0 && (
                          <span className="ml-1.5 text-slate-500">
                            (≈ {estimatedRounds} раунд.)
                          </span>
                        )}
                      </span>
                      {selectedThemeKeys.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedThemeKeys([])}
                          className="cursor-pointer text-xs font-semibold text-slate-400 hover:text-white"
                        >
                          Сбросить
                        </button>
                      )}
                    </div>

                    {historyLoading && savedThemes.length === 0 ? (
                      <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-8 text-center text-xs text-slate-400">
                        Загрузка каталога тем...
                      </div>
                    ) : filteredThemes.length === 0 ? (
                      <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-6 text-center text-xs text-slate-400">
                        {savedThemes.length === 0
                          ? "Пока нет сохранённых тем. Сгенерируйте хотя бы один ИИ-пак!"
                          : "По вашему запросу темы не найдены"}
                      </div>
                    ) : (
                      <div className="max-h-[260px] space-y-1.5 overflow-y-auto pr-1">
                        {filteredThemes.map((theme) => {
                          const checked = selectedThemeKeys.includes(
                            theme.theme_key,
                          );
                          return (
                            <label
                              key={theme.theme_key}
                              className={`flex min-h-[48px] cursor-pointer items-center justify-between gap-3 rounded-xl border px-3 py-2 transition ${
                                checked
                                  ? "border-[#F5B841]/60 bg-[#F5B841]/10"
                                  : "border-white/[0.08] bg-[#05070E]/80 hover:border-white/[0.16]"
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleThemeKey(theme.theme_key)
                                  }
                                  className="h-4 w-4 shrink-0 accent-[#F5B841]"
                                />
                                <div className="min-w-0">
                                  <div className="truncate text-xs font-bold text-white">
                                    {theme.title}
                                  </div>
                                  <div className="truncate text-[11px] text-slate-400">
                                    из пака «{theme.pack_title}»
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {theme.has_multimedia && (
                                  <span className="rounded-lg border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-200">
                                    Медиа
                                  </span>
                                )}
                                <span className="rounded-lg border border-white/[0.08] bg-[#10172A] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-300 tabular-nums">
                                  {theme.questions_count} вопр.
                                </span>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-3">
                      <input
                        type="text"
                        value={assembleTitle}
                        onChange={(e) => setAssembleTitle(e.target.value)}
                        placeholder="Название сборного пака..."
                        className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#05070E] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:col-span-2"
                      />
                      <select
                        value={assembleThemesPerRound}
                        onChange={(e) =>
                          setAssembleThemesPerRound(Number(e.target.value))
                        }
                        aria-label="Тем в раунде"
                        className="min-h-[42px] rounded-xl border border-white/[0.08] bg-[#05070E] px-3 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none"
                      >
                        <option value={4}>4 темы / раунд</option>
                        <option value={5}>5 тем / раунд</option>
                        <option value={6}>6 тем / раунд</option>
                      </select>
                    </div>

                    <button
                      type="button"
                      disabled={isLoading || selectedThemeKeys.length === 0}
                      onClick={() => void handleAssembleThemes()}
                      className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F5B841] px-4 text-xs font-extrabold text-[#05070E] shadow-lg shadow-[#F5B841]/15 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      <Rocket className="h-4 w-4" />
                      🚀 Собрать игру из выбранных тем
                    </button>
                  </div>
                )}

                {/* TAB 4: SIBROWSER & .SIQ */}
                {packTab === "sibrowser" && (
                  <div className="space-y-3">
                    {siPreview ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={clearSiPreview}
                            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-bold text-slate-200 transition hover:border-[#F5B841]/40"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Назад к поиску
                          </button>
                          <span className="text-xs font-semibold text-slate-400 tabular-nums">
                            Выбрано:{" "}
                            <strong className="font-mono text-[#F5B841]">
                              {siSelectedThemeKeys.length}
                            </strong>{" "}
                            /{" "}
                            {siPreview.total_themes ??
                              siPreview.rounds.reduce(
                                (sum, r) => sum + r.themes.length,
                                0,
                              )}{" "}
                            тем
                          </span>
                        </div>

                        <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/85 p-3.5">
                          <h3 className="text-sm font-bold text-white">
                            {siPreview.title}
                          </h3>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Раундов: {siPreview.rounds.length}
                            {typeof siPreview.final_count === "number" &&
                            siPreview.final_count > 0
                              ? ` · Финал: ${siPreview.final_count} тем`
                              : ""}
                          </p>
                        </div>

                        <div className="max-h-[320px] space-y-2.5 overflow-y-auto pr-1">
                          {siPreview.rounds.map((round) => {
                            const roundKeys = round.themes.map(
                              (t) => t.theme_key,
                            );
                            const allRoundSelected =
                              roundKeys.length > 0 &&
                              roundKeys.every((k) =>
                                siSelectedThemeKeys.includes(k),
                              );

                            return (
                              <div
                                key={round.round_number}
                                className="space-y-2 rounded-xl border border-white/[0.08] bg-[#05070E]/80 p-3"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-extrabold text-[#F5B841]">
                                    {round.name ||
                                      round.title ||
                                      `Раунд ${round.round_number}`}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleSiRoundThemes(roundKeys)
                                    }
                                    className={`min-h-[28px] cursor-pointer rounded-lg border px-2.5 text-[11px] font-bold transition ${
                                      allRoundSelected
                                        ? "border-[#10B981]/50 bg-[#10B981]/15 text-[#10B981]"
                                        : "border-white/[0.08] bg-[#10172A] text-slate-300 hover:text-white"
                                    }`}
                                  >
                                    {allRoundSelected
                                      ? "✓ Весь раунд"
                                      : "Весь раунд"}
                                  </button>
                                </div>

                                <div className="space-y-1.5">
                                  {round.themes.map((theme) => {
                                    const checked =
                                      siSelectedThemeKeys.includes(
                                        theme.theme_key,
                                      );
                                    return (
                                      <label
                                        key={theme.theme_key}
                                        className={`flex min-h-[40px] cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-1.5 transition ${
                                          checked
                                            ? "border-[#F5B841]/60 bg-[#F5B841]/10"
                                            : "border-white/[0.06] bg-[#10172A]/60 hover:border-white/[0.16]"
                                        }`}
                                      >
                                        <div className="flex min-w-0 items-center gap-2">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() =>
                                              toggleSiThemeKey(theme.theme_key)
                                            }
                                            className="h-4 w-4 shrink-0 accent-[#F5B841]"
                                          />
                                          <span className="truncate text-xs font-semibold text-white">
                                            {theme.title}
                                          </span>
                                        </div>
                                        <div className="flex shrink-0 items-center gap-1.5">
                                          {theme.has_multimedia && (
                                            <span className="rounded-md border border-[#3B82F6]/35 bg-[#3B82F6]/15 px-1.5 py-0.5 text-[10px] font-bold text-blue-200">
                                              Медиа
                                            </span>
                                          )}
                                          <span className="rounded-md border border-white/[0.08] bg-[#05070E] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300 tabular-nums">
                                            {theme.questions_count} вопр.
                                          </span>
                                        </div>
                                      </label>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <div>
                            <label className="typo-label mb-1 block text-slate-400">
                              Дробить длинные темы
                            </label>
                            <select
                              value={siSplitSize}
                              onChange={(e) =>
                                setSiSplitSize(Number(e.target.value))
                              }
                              className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none"
                            >
                              <option value={5}>По 5 вопросов (стандарт)</option>
                              <option value={4}>По 4 вопроса</option>
                              <option value={0}>
                                Не дробить (как в паке)
                              </option>
                            </select>
                          </div>

                          <div>
                            <label className="typo-label mb-1 block text-slate-400">
                              Название пака (опционально)
                            </label>
                            <input
                              type="text"
                              value={siCustomTitle}
                              onChange={(e) => setSiCustomTitle(e.target.value)}
                              placeholder={siPreview.title}
                              className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3 text-xs text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
                            />
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={
                            isLoading || siSelectedThemeKeys.length === 0
                          }
                          onClick={() =>
                            void importFromSiBrowser({
                              package_id: siPreview.package_id,
                              selected_theme_keys: siSelectedThemeKeys,
                              split_size: siSplitSize,
                              title: siCustomTitle.trim() || undefined,
                            })
                          }
                          className="flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F5B841] px-4 text-xs font-extrabold text-[#05070E] shadow-lg shadow-[#F5B841]/15 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Rocket className="h-4 w-4" />
                          🚀 Загрузить выбранное в игру
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <div className="relative flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
                            <input
                              type="text"
                              value={siQuery}
                              onChange={(e) => setSiQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  void searchSiBrowser(siQuery);
                                }
                              }}
                              placeholder="Поиск паков на sibrowser.ru..."
                              className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] pr-3 pl-9 text-xs text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={siLoading}
                              onClick={() => void searchSiBrowser(siQuery)}
                              className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#3B82F6] px-4 text-xs font-bold text-white transition hover:brightness-110 disabled:opacity-50 sm:flex-none"
                            >
                              <Search className="h-3.5 w-3.5" />
                              Найти
                            </button>
                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() => siqFileInputRef.current?.click()}
                              className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-bold text-slate-200 transition hover:border-[#F5B841]/40 sm:flex-none"
                            >
                              <FileUp className="h-3.5 w-3.5" />
                              Загрузить .siq файл
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { q: "шлакоблокунь", label: "🐟 Шлакоблокунь" },
                            { q: "кино", label: "🎬 Кино" },
                            { q: "музыка", label: "🎵 Музыка" },
                            { q: "игры", label: "🎮 Игры" },
                            { q: "аниме", label: "🌸 Аниме" },
                            { q: "мемы", label: "🔥 Мемы" },
                          ].map((chip) => (
                            <button
                              key={chip.q}
                              type="button"
                              onClick={() => {
                                setSiQuery(chip.q);
                                void searchSiBrowser(chip.q);
                              }}
                              className={`min-h-[30px] cursor-pointer rounded-xl border px-2.5 py-1 text-[11px] font-bold transition ${
                                siQuery.trim().toLowerCase() === chip.q
                                  ? "border-[#F5B841]/70 bg-[#F5B841]/15 text-[#F5B841]"
                                  : "border-white/[0.08] bg-[#10172A] text-slate-300 hover:border-white/[0.2] hover:text-white"
                              }`}
                            >
                              {chip.label}
                            </button>
                          ))}
                        </div>

                        {siLoading || siPreviewLoading || isLoading ? (
                          <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-8 text-center text-xs text-slate-400">
                            {siPreviewLoading
                              ? "Скачиваем и разбираем структуру .siq пака..."
                              : isLoading
                                ? "Загружаем пак и медиа в комнату..."
                                : "Поиск паков на sibrowser.ru..."}
                          </div>
                        ) : siPacks.length === 0 ? (
                          <div className="rounded-xl border border-white/[0.08] bg-[#05070E]/70 p-6 text-center text-xs text-slate-400">
                            Паки не найдены. Попробуйте другой запрос или
                            загрузите локальный .siq файл.
                          </div>
                        ) : (
                          <div className="max-h-[400px] space-y-2.5 overflow-y-auto pr-1">
                            {siPacks.map((pack) => {
                              const pkgId = pack.package_id ?? pack.id ?? 0;
                              const authorsStr = Array.isArray(pack.authors)
                                ? pack.authors.join(", ")
                                : pack.authors || "";
                              const tagList = Array.isArray(pack.tags)
                                ? pack.tags
                                : pack.tags
                                  ? [pack.tags]
                                  : [];

                              return (
                                <div
                                  key={pkgId}
                                  className="space-y-2.5 rounded-2xl border border-white/[0.08] bg-[#05070E]/85 p-3.5 transition hover:border-white/[0.16]"
                                >
                                  <div className="min-w-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void inspectSiBrowserPack(pkgId)
                                      }
                                      className="cursor-pointer text-left text-sm font-bold text-white hover:text-[#F5B841]"
                                    >
                                      {pack.title}
                                    </button>
                                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                                      {authorsStr && (
                                        <span className="font-medium text-slate-300">
                                          {authorsStr}
                                        </span>
                                      )}
                                      {pack.date && (
                                        <span className="text-slate-500">
                                          · {pack.date}
                                        </span>
                                      )}
                                    </div>
                                    {tagList.length > 0 && (
                                      <div className="mt-1.5 flex flex-wrap gap-1">
                                        {tagList.map((tag, tidx) => (
                                          <span
                                            key={`${pkgId}-tag-${tidx}`}
                                            className="rounded-md border border-white/[0.08] bg-[#10172A] px-2 py-0.5 text-[10px] font-medium text-slate-300"
                                          >
                                            {tag}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <button
                                      type="button"
                                      disabled={isLoading}
                                      onClick={() =>
                                        void importFromSiBrowser({
                                          package_id: pkgId,
                                          split_size: 5,
                                        })
                                      }
                                      className="flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#F5B841] px-3 text-xs font-extrabold text-[#05070E] transition hover:brightness-105 disabled:opacity-50"
                                    >
                                      <Play className="h-3.5 w-3.5" />
                                      Загрузить целиком
                                    </button>
                                    <button
                                      type="button"
                                      disabled={siPreviewLoading}
                                      onClick={() =>
                                        void inspectSiBrowserPack(pkgId)
                                      }
                                      className="flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#10172A] px-3 text-xs font-bold text-slate-200 transition hover:border-[#3B82F6]/50 hover:text-white"
                                    >
                                      <Layers className="h-3.5 w-3.5" />
                                      Выбрать темы и разбить
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => void handleJsonUpload(e)}
                  className="hidden"
                />
                <input
                  ref={siqFileInputRef}
                  type="file"
                  accept=".siq"
                  onChange={(e) => void handleSiqUpload(e)}
                  className="hidden"
                />
              </div>
            )}
          </SpotlightCard>

          {/* HOST ROOM SETTINGS, TIMINGS & START GAME (COMPACT TABBED) */}
          {isHost && (
            <SpotlightCard className="p-5 sm:p-6">
              <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/15 text-[#3B82F6]">
                    <SlidersHorizontal className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <h3 className="typo-title text-white">Настройки матча</h3>
                    <p className="text-xs text-slate-400">
                      Переключайтесь по пунктам — сохраняется сразу
                    </p>
                  </div>
                </div>
              </div>

              <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#05070E] p-1">
                <button
                  type="button"
                  onClick={() => setSettingsTab("rules")}
                  className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                    settingsTab === "rules"
                      ? "bg-[#3B82F6] text-white shadow-md"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  🎮 Правила и режим
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab("timings")}
                  className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition ${
                    settingsTab === "timings"
                      ? "bg-[#F5B841] text-[#05070E] shadow-md"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  ⏱️ Тайминги и темп
                </button>
              </div>

              <div className="space-y-4">
                {settingsTab === "rules" ? (
                  <>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <label className="typo-label mb-1 block text-slate-400">
                          Фальстарты
                        </label>
                        <select
                          value={snapshot.settings.falsestart_mode}
                          onChange={(e) =>
                            sendAction({
                              type: "update_settings",
                              settings: {
                                falsestart_mode: e.target
                                  .value as FalsestartMode,
                              },
                            })
                          }
                          className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none"
                        >
                          <option value="balanced">Баланс</option>
                          <option value="strict">Строгий</option>
                          <option value="off">
                            Без фальстартов (как в SIGame)
                          </option>
                        </select>
                      </div>

                      <div>
                        <label className="typo-label mb-1 block text-slate-400">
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
                          className="min-h-[42px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3 text-xs font-semibold text-white focus:border-[#F5B841] focus:outline-none"
                        >
                          <option value="ai">ИИ-ведущий</option>
                          <option value="human">Живой ведущий</option>
                        </select>
                      </div>
                    </div>

                    {/* Turn Mode Switcher */}
                    <div>
                      <label className="typo-label mb-1.5 block text-slate-400">
                        Очерёдность выбора вопросов
                      </label>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {[
                          {
                            mode: "by_turns" as const,
                            label: "🔄 По очереди команд",
                          },
                          {
                            mode: "classic" as const,
                            label: "🏆 Классика ТВ (угадавший)",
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
                              className={`min-h-[40px] cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-bold transition ${
                                active
                                  ? "border-[#F5B841]/70 bg-[#F5B841]/15 text-[#F5B841]"
                                  : "border-white/[0.08] bg-[#10172A] text-slate-300 hover:text-white"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Reading Speed */}
                    <div>
                      <div className="typo-label mb-1.5 flex items-center gap-1.5 text-slate-400">
                        <Clock className="h-3.5 w-3.5 text-[#F5B841]" />
                        Скорость чтения вопроса
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                        {[
                          { wpm: 80, label: "80 сл/м" },
                          { wpm: 105, label: "105 сл/м" },
                          { wpm: 145, label: "145 сл/м" },
                          { wpm: 600, label: "Сразу весь" },
                        ].map((opt) => {
                          const active =
                            snapshot.settings.reading_wpm === opt.wpm;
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
                              className={`min-h-[38px] cursor-pointer rounded-xl border px-2.5 text-xs font-bold transition ${
                                active
                                  ? "border-[#F5B841] bg-[#F5B841] text-[#05070E]"
                                  : "border-white/[0.08] bg-[#10172A] text-slate-300 hover:text-white"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sliders */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300">
                          <span>На ответ</span>
                          <span className="font-mono text-[#F5B841] tabular-nums">
                            {snapshot.settings.answer_time_sec}с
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
                          className="h-2 w-full cursor-pointer accent-[#F5B841]"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300">
                          <span>Окно Жмяк</span>
                          <span className="font-mono text-[#F5B841] tabular-nums">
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
                          className="h-2 w-full cursor-pointer accent-[#F5B841]"
                        />
                      </div>

                      <div>
                        <div className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-300">
                          <span>Показ ответа</span>
                          <span className="font-mono text-[#F5B841] tabular-nums">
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
                          className="h-2 w-full cursor-pointer accent-[#F5B841]"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* Empty Teams Warning */}
                {emptyTeams.length > 0 && (
                  <div className="rounded-xl border border-[#F5B841]/40 bg-[#F5B841]/10 px-3.5 py-2.5 text-xs font-semibold text-amber-200">
                    Есть пустые команды (
                    {emptyTeams.map((t) => t.name).join(", ")}) — удалите их
                    корзиной или дождитесь игроков
                  </div>
                )}

                {/* Start Game CTA */}
                <button
                  type="button"
                  disabled={!canStartGame}
                  onClick={() => sendAction({ type: "start_game" })}
                  className={`flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 text-sm font-extrabold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    allTeamsReady && canStartGame
                      ? "bg-[#10B981] text-[#05070E] shadow-lg shadow-[#10B981]/25 hover:brightness-105"
                      : "bg-[#10B981]/85 text-[#05070E] hover:bg-[#10B981]"
                  }`}
                >
                  <Play className="h-4 w-4" />
                  {!snapshot.pack_title
                    ? "Сначала выберите или сгенерируйте пак"
                    : emptyTeams.length > 0
                      ? "Удалите пустые команды для старта"
                      : "Начать игру!"}
                </button>
              </div>
            </SpotlightCard>
          )}
        </section>
      </div>

      {/* Native <dialog> for QR Code */}
      <dialog
        ref={qrDialogRef}
        onClick={(e) => {
          if (e.target === qrDialogRef.current) {
            qrDialogRef.current.close();
          }
        }}
        className="m-auto w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#0B101E] p-6 text-white shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="typo-title flex items-center gap-2 text-white">
            <QrCode className="h-5 w-5 text-[#F5B841]" />
            Вход с телефона
          </h3>
          <button
            type="button"
            onClick={() => qrDialogRef.current?.close()}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#10172A] text-slate-300 hover:text-white"
            aria-label="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 flex justify-center rounded-2xl bg-white p-4">
          <img
            src={qrImageSrc}
            alt="QR-код для входа в комнату"
            className="h-52 w-52 object-contain"
          />
        </div>

        <p className="mb-4 text-center text-xs text-slate-400">
          Отсканируйте камерой телефона — код комнаты и инвайт подставятся
          автоматически.
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-[#10172A] px-3 text-xs font-bold text-white hover:border-white/[0.2]"
          >
            {copiedLink ? (
              <Check className="h-4 w-4 text-[#10B981]" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
            Ссылка
          </button>

          <a
            href={qrImageSrc}
            download={`svoya-igra-${snapshot.room_code}-qr.png`}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#F5B841] px-3 text-xs font-extrabold text-[#05070E] hover:brightness-105"
          >
            <Download className="h-4 w-4" />
            Скачать QR
          </a>
        </div>
      </dialog>
      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
      />
    </div>
  );
}
