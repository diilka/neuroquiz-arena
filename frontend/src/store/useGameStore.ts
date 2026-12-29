import { create } from "zustand";
import { toast } from "sonner";
import type {
  AssemblePackRequest,
  ClientWsAction,
  GamePack,
  HostMode,
  ModelInfo,
  PackGenerateRequest,
  PublicRoomSnapshot,
  SavedPackSummary,
  SavedThemeEntry,
  ServerWsMessage,
} from "../types/game";
import { soundEngine } from "../utils/soundEngine";

const STORAGE_KEY = "svoya_igra_session_v1";
const AUDIO_STORAGE_KEY = "svoya_igra_audio_v1";

interface SavedSession {
  roomCode: string;
  sessionToken: string;
  playerId: string | null;
}

interface SavedAudio {
  muted: boolean;
  volume: number;
}

function readSavedSession(): SavedSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedSession>;
    if (parsed.roomCode && parsed.sessionToken) {
      return {
        roomCode: parsed.roomCode,
        sessionToken: parsed.sessionToken,
        playerId: parsed.playerId ?? null,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveSession(session: SavedSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage errors
  }
}

function readSavedAudio(): SavedAudio {
  try {
    const raw = localStorage.getItem(AUDIO_STORAGE_KEY);
    if (!raw) return { muted: false, volume: 0.75 };
    const parsed = JSON.parse(raw) as Partial<SavedAudio>;
    return {
      muted: Boolean(parsed.muted),
      volume:
        typeof parsed.volume === "number"
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.75,
    };
  } catch {
    return { muted: false, volume: 0.75 };
  }
}

function saveAudio(audio: SavedAudio): void {
  try {
    localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify(audio));
  } catch {
    // Ignore
  }
}

function readUrlParams(): { room: string | null; inv: string | null } {
  if (typeof window === "undefined") return { room: null, inv: null };
  const params = new URLSearchParams(window.location.search);
  const room = params.get("room");
  const inv = params.get("inv");
  return {
    room: room ? room.trim().toUpperCase() : null,
    inv: inv ? inv.trim() : null,
  };
}

export interface CreateRoomParams {
  hostName: string;
  hostMode?: HostMode;
  password?: string;
}

export interface JoinRoomParams {
  roomCode: string;
  playerName: string;
  password?: string;
  inviteToken?: string;
  role?: "player" | "spectator";
}

interface GameStoreState {
  roomCode: string | null;
  sessionToken: string | null;
  playerId: string | null;
  inviteToken: string | null;
  snapshot: PublicRoomSnapshot | null;
  wsConnected: boolean;
  clockOffsetMs: number;
  muted: boolean;
  volume: number;
  draftAnswer: string;
  isLoading: boolean;
  error: string | null;
  models: ModelInfo[];
  modelsLoading: boolean;
  savedPacks: SavedPackSummary[];
  savedThemes: SavedThemeEntry[];
  historyLoading: boolean;

  setDraftAnswer: (text: string) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  clearError: () => void;
  initFromStorageAndUrl: () => void;

  createRoom: (params: CreateRoomParams) => Promise<void>;
  joinRoom: (params: JoinRoomParams) => Promise<void>;
  attachByokKey: (key: string) => Promise<void>;
  generatePack: (req: PackGenerateRequest, byokKey?: string) => Promise<void>;
  loadDemoPack: () => Promise<void>;
  importPack: (json: GamePack | string) => Promise<void>;
  exportPack: () => Promise<GamePack | null>;
  fetchModels: (query?: string) => Promise<ModelInfo[]>;
  fetchPackHistory: (query?: string) => Promise<void>;
  loadPackFromHistory: (packId: string) => Promise<void>;
  assemblePackFromThemes: (req: AssemblePackRequest) => Promise<void>;
  deleteSavedPack: (packId: string) => Promise<void>;
  leaveRoom: () => void;

  sendAction: (action: ClientWsAction) => void;
  getRemainingSeconds: () => number;
  getLiveServerNow: () => number;
}

let wsInstance: WebSocket | null = null;
let reconnectTimer: number | null = null;
let reconnectAttempt = 0;
let intentionalClose = false;
let pingInterval: number | null = null;

function clearTimers(): void {
  if (reconnectTimer !== null) {
    window.clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (pingInterval !== null) {
    window.clearInterval(pingInterval);
    pingInterval = null;
  }
}

function closeSocket(): void {
  intentionalClose = true;
  clearTimers();
  if (wsInstance) {
    try {
      wsInstance.onopen = null;
      wsInstance.onmessage = null;
      wsInstance.onerror = null;
      wsInstance.onclose = null;
      wsInstance.close();
    } catch {
      // Ignore
    }
    wsInstance = null;
  }
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as { detail?: string; message?: string };
    return data.detail || data.message || `Ошибка сервера (${res.status})`;
  } catch {
    return `Ошибка сервера (${res.status})`;
  }
}

const initialAudio = readSavedAudio();
soundEngine.setMuted(initialAudio.muted);
soundEngine.setVolume(initialAudio.volume);

const urlInit = readUrlParams();
const savedInit = readSavedSession();

export const useGameStore = create<GameStoreState>((set, get) => {
  const connectWebSocket = (roomCode: string, sessionToken: string) => {
    closeSocket();
    intentionalClose = false;

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${proto}//${window.location.host}/ws/${encodeURIComponent(
      roomCode,
    )}?token=${encodeURIComponent(sessionToken)}`;

    const ws = new WebSocket(wsUrl);
    wsInstance = ws;

    ws.onopen = () => {
      reconnectAttempt = 0;
      set({ wsConnected: true, error: null });

      if (pingInterval !== null) window.clearInterval(pingInterval);
      pingInterval = window.setInterval(() => {
        if (wsInstance?.readyState === WebSocket.OPEN) {
          wsInstance.send(JSON.stringify({ type: "ping" }));
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data as string) as ServerWsMessage;
        if (msg.type === "snapshot") {
          const offset = msg.data.server_now * 1000 - Date.now();
          const youId = msg.data.you_player_id ?? get().playerId;
          const prevCellId = get().snapshot?.active_question?.cell_id ?? null;
          const nextCellId = msg.data.active_question?.cell_id ?? null;
          set({
            ...(prevCellId !== nextCellId ? { draftAnswer: "" } : {}),
            snapshot: msg.data,
            clockOffsetMs: offset,
            playerId: youId,
            roomCode: msg.data.room_code,
          });
          const curToken = get().sessionToken;
          if (curToken) {
            saveSession({
              roomCode: msg.data.room_code,
              sessionToken: curToken,
              playerId: youId,
            });
          }
        } else if (msg.type === "toast") {
          const fn = toast[msg.level] ?? toast.info;
          fn(msg.message);
        } else if (msg.type === "sfx") {
          soundEngine.playSfx(msg.sound);
        } else if (msg.type === "pong") {
          set({ clockOffsetMs: msg.server_now * 1000 - Date.now() });
        }
      } catch {
        // Ignore malformed WS frames
      }
    };

    ws.onclose = (ev) => {
      set({ wsConnected: false });
      if (pingInterval !== null) {
        window.clearInterval(pingInterval);
        pingInterval = null;
      }

      if (intentionalClose) return;
      if (ev.code === 4001 || ev.code === 4003 || ev.code === 4004) {
        saveSession(null);
        set({
          roomCode: null,
          sessionToken: null,
          playerId: null,
          snapshot: null,
          error: "Сессия истекла или комната закрыта",
        });
        toast.error("Сессия истекла или комната закрыта");
        return;
      }

      const delay = Math.min(15000, 1000 * 2 ** reconnectAttempt);
      reconnectAttempt += 1;
      reconnectTimer = window.setTimeout(() => {
        const state = get();
        if (state.roomCode && state.sessionToken && !intentionalClose) {
          connectWebSocket(state.roomCode, state.sessionToken);
        }
      }, delay);
    };

    ws.onerror = () => {
      // onclose handles reconnect
    };
  };

  return {
    roomCode: urlInit.room ?? savedInit?.roomCode ?? null,
    sessionToken: savedInit?.sessionToken ?? null,
    playerId: savedInit?.playerId ?? null,
    inviteToken: urlInit.inv,
    snapshot: null,
    wsConnected: false,
    clockOffsetMs: 0,
    muted: initialAudio.muted,
    volume: initialAudio.volume,
    draftAnswer: "",
    isLoading: false,
    error: null,
    models: [],
    modelsLoading: false,
    savedPacks: [],
    savedThemes: [],
    historyLoading: false,

    setDraftAnswer: (text) => set({ draftAnswer: text }),

    setMuted: (muted) => {
      soundEngine.setMuted(muted);
      saveAudio({ muted, volume: get().volume });
      set({ muted });
    },

    setVolume: (volume) => {
      const clamped = Math.max(0, Math.min(1, volume));
      soundEngine.setVolume(clamped);
      saveAudio({ muted: get().muted, volume: clamped });
      set({ volume: clamped });
    },

    clearError: () => set({ error: null }),

    initFromStorageAndUrl: () => {
      const { room, inv } = readUrlParams();
      const saved = readSavedSession();

      if (room || inv) {
        set({
          roomCode: room ?? saved?.roomCode ?? null,
          inviteToken: inv,
        });
      }

      // Auto-reconnect if we have a saved session for the same room (or no room override in URL)
      if (
        saved?.roomCode &&
        saved.sessionToken &&
        (!room || room === saved.roomCode)
      ) {
        set({
          roomCode: saved.roomCode,
          sessionToken: saved.sessionToken,
          playerId: saved.playerId,
        });
        connectWebSocket(saved.roomCode, saved.sessionToken);
      }
    },

    createRoom: async ({ hostName, hostMode = "human", password }) => {
      set({ isLoading: true, error: null });
      try {
        const res = await fetch("/api/rooms", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            host_name: hostName.trim(),
            host_mode: hostMode,
            password: password?.trim() || undefined,
          }),
        });
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        const data = (await res.json()) as {
          room_code: string;
          session_token: string;
          player_id: string;
          snapshot?: PublicRoomSnapshot;
        };

        saveSession({
          roomCode: data.room_code,
          sessionToken: data.session_token,
          playerId: data.player_id,
        });

        set({
          roomCode: data.room_code,
          sessionToken: data.session_token,
          playerId: data.player_id,
          snapshot: data.snapshot ?? null,
          clockOffsetMs: data.snapshot
            ? data.snapshot.server_now * 1000 - Date.now()
            : 0,
          isLoading: false,
        });

        connectWebSocket(data.room_code, data.session_token);
        toast.success(`Комната ${data.room_code} создана!`);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Не удалось создать комнату";
        set({ isLoading: false, error: message });
        toast.error(message);
        throw err;
      }
    },

    joinRoom: async ({
      roomCode,
      playerName,
      password,
      inviteToken,
      role = "player",
    }) => {
      const code = roomCode.trim().toUpperCase();
      set({ isLoading: true, error: null });
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(code)}/join`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              player_name: playerName.trim(),
              password: password?.trim() || undefined,
              invite_token: inviteToken?.trim() || undefined,
              role,
            }),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        const data = (await res.json()) as {
          room_code: string;
          session_token: string;
          player_id: string;
          snapshot?: PublicRoomSnapshot;
        };

        saveSession({
          roomCode: data.room_code,
          sessionToken: data.session_token,
          playerId: data.player_id,
        });

        set({
          roomCode: data.room_code,
          sessionToken: data.session_token,
          playerId: data.player_id,
          snapshot: data.snapshot ?? null,
          clockOffsetMs: data.snapshot
            ? data.snapshot.server_now * 1000 - Date.now()
            : 0,
          isLoading: false,
        });

        connectWebSocket(data.room_code, data.session_token);
        toast.success(`Вы вошли в комнату ${data.room_code}`);
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Не удалось войти в комнату";
        set({ isLoading: false, error: message });
        toast.error(message);
        throw err;
      }
    },

    attachByokKey: async (key) => {
      const { roomCode, sessionToken } = get();
      if (!roomCode || !sessionToken) return;
      set({ isLoading: true, error: null });
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/byok`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${sessionToken}`,
            },
            body: JSON.stringify({ api_key: key.trim() }),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        set({ isLoading: false });
        toast.success("Ключ OpenRouter (BYOK) подключён к комнате");
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Ошибка привязки ключа";
        set({ isLoading: false, error: message });
        toast.error(message);
        throw err;
      }
    },

    generatePack: async (req, byokKey) => {
      const { roomCode, sessionToken } = get();
      if (!roomCode || !sessionToken) return;
      set({ isLoading: true, error: null });
      try {
        if (req.key_mode === "byok" && byokKey?.trim()) {
          await get().attachByokKey(byokKey.trim());
        }
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/pack/generate`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${sessionToken}`,
            },
            body: JSON.stringify(req),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        set({ isLoading: false });
        toast.info("Запущена генерация НейроПака!");
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Ошибка генерации пака";
        set({ isLoading: false, error: message });
        toast.error(message);
        throw err;
      }
    },

    loadDemoPack: async () => {
      const { roomCode, sessionToken } = get();
      if (!roomCode || !sessionToken) return;
      set({ isLoading: true, error: null });
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/pack/demo`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${sessionToken}`,
            },
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        set({ isLoading: false });
        toast.success("Демо-пак загружен!");
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Не удалось загрузить демо-пак";
        set({ isLoading: false, error: message });
        toast.error(message);
      }
    },

    importPack: async (json) => {
      const { roomCode, sessionToken } = get();
      if (!roomCode || !sessionToken) return;
      set({ isLoading: true, error: null });
      try {
        const payload =
          typeof json === "string" ? (JSON.parse(json) as GamePack) : json;
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/pack/import`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${sessionToken}`,
            },
            body: JSON.stringify(payload),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        set({ isLoading: false });
        toast.success("JSON-пак успешно импортирован!");
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Ошибка импорта JSON-пака";
        set({ isLoading: false, error: message });
        toast.error(message);
      }
    },

    exportPack: async () => {
      const { roomCode, sessionToken } = get();
      if (!roomCode || !sessionToken) return null;
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/pack/export`,
          {
            headers: {
              Authorization: `Bearer ${sessionToken}`,
            },
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        const pack = (await res.json()) as GamePack;
        const blob = new Blob([JSON.stringify(pack, null, 2)], {
          type: "application/json",
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${pack.title || "svoya-igra-pack"}-${roomCode}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast.success("Пак экспортирован в JSON");
        return pack;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Ошибка экспорта пака";
        toast.error(message);
        return null;
      }
    },

    fetchModels: async (query) => {
      set({ modelsLoading: true });
      try {
        const q = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
        const res = await fetch(`/api/models${q}`);
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        const data = (await res.json()) as { models?: ModelInfo[] } | ModelInfo[];
        const list = Array.isArray(data) ? data : data.models ?? [];
        set({ models: list, modelsLoading: false });
        return list;
      } catch {
        set({ modelsLoading: false });
        return get().models;
      }
    },

    fetchPackHistory: async (query) => {
      set({ historyLoading: true });
      try {
        const q = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : "";
        const res = await fetch(`/api/packs/history${q}`);
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        const data = (await res.json()) as {
          packs?: SavedPackSummary[];
          themes?: SavedThemeEntry[];
        };
        set({
          savedPacks: data.packs ?? [],
          savedThemes: data.themes ?? [],
          historyLoading: false,
        });
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Не удалось загрузить историю паков";
        set({ historyLoading: false, error: message });
        toast.error(message);
      }
    },

    loadPackFromHistory: async (packId) => {
      const { roomCode, sessionToken } = get();
      if (!roomCode || !sessionToken) return;
      set({ isLoading: true, error: null });
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/pack/from-history/${encodeURIComponent(packId)}`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${sessionToken}`,
            },
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        set({ isLoading: false });
        toast.success("Пак загружен из истории!");
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Не удалось загрузить пак из истории";
        set({ isLoading: false, error: message });
        toast.error(message);
        throw err;
      }
    },

    assemblePackFromThemes: async (req) => {
      const { roomCode, sessionToken } = get();
      if (!roomCode || !sessionToken) return;
      set({ isLoading: true, error: null });
      try {
        const res = await fetch(
          `/api/rooms/${encodeURIComponent(roomCode)}/pack/assemble`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${sessionToken}`,
            },
            body: JSON.stringify(req),
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        set({ isLoading: false });
        toast.success("Пак собран из выбранных тем!");
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : "Не удалось собрать пак из тем";
        set({ isLoading: false, error: message });
        toast.error(message);
        throw err;
      }
    },

    deleteSavedPack: async (packId) => {
      const { sessionToken } = get();
      try {
        const res = await fetch(
          `/api/packs/history/${encodeURIComponent(packId)}`,
          {
            method: "DELETE",
            headers: sessionToken
              ? { Authorization: `Bearer ${sessionToken}` }
              : undefined,
          },
        );
        if (!res.ok) {
          throw new Error(await parseError(res));
        }
        set((state) => ({
          savedPacks: state.savedPacks.filter((p) => p.pack_id !== packId),
          savedThemes: state.savedThemes.filter((t) => t.pack_id !== packId),
        }));
        toast.success("Пак удалён из истории");
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Не удалось удалить пак";
        toast.error(message);
      }
    },

    leaveRoom: () => {
      closeSocket();
      saveSession(null);
      set({
        roomCode: null,
        sessionToken: null,
        playerId: null,
        snapshot: null,
        wsConnected: false,
        draftAnswer: "",
        error: null,
      });
    },

    sendAction: (action) => {
      if (wsInstance?.readyState === WebSocket.OPEN) {
        wsInstance.send(JSON.stringify(action));
      } else {
        toast.warning("Соединение восстанавливается...");
      }
    },

    getRemainingSeconds: () => {
      const { snapshot, clockOffsetMs } = get();
      if (!snapshot?.phase_ends_at) return 0;
      const serverNowApprox = Date.now() + clockOffsetMs;
      return Math.max(0, (snapshot.phase_ends_at * 1000 - serverNowApprox) / 1000);
    },

    getLiveServerNow: () => (Date.now() + get().clockOffsetMs) / 1000,
  };
});
