import { useEffect, useRef, useState } from "react";
import { LogIn, UserPlus, X } from "lucide-react";
import { useGameStore } from "../store/useGameStore";

export interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loginUser = useGameStore((s) => s.loginUser);
  const registerUser = useGameStore((s) => s.registerUser);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setError(null);
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError("Введите логин и пароль");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "login") {
        await loginUser(trimmedUser, password);
      } else {
        if (!promoCode.trim()) {
          setError("Введите промокод для регистрации");
          setSubmitting(false);
          return;
        }
        await registerUser(trimmedUser, password, promoCode.trim());
      }
      setPassword("");
      setPromoCode("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка авторизации");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) {
          handleClose();
        }
      }}
      className="m-auto w-full max-w-sm rounded-2xl border border-white/[0.12] bg-[#0B101E] p-6 text-white shadow-2xl backdrop:bg-black/75 backdrop:backdrop-blur-sm"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="typo-title flex items-center gap-2 text-white">
          {mode === "login" ? (
            <LogIn className="h-5 w-5 text-[#F5B841]" />
          ) : (
            <UserPlus className="h-5 w-5 text-[#3B82F6]" />
          )}
          {mode === "login" ? "Вход в аккаунт" : "Регистрация"}
        </h3>
        <button
          type="button"
          onClick={handleClose}
          className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-white/[0.08] bg-[#10172A] text-slate-300 hover:text-white"
          aria-label="Закрыть"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-xl border border-white/[0.08] bg-[#05070E] p-1">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`min-h-[38px] cursor-pointer rounded-xl text-xs font-bold transition ${
            mode === "login"
              ? "bg-[#F5B841] text-[#05070E] shadow-md"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Войти
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("register");
            setError(null);
          }}
          className={`min-h-[38px] cursor-pointer rounded-xl text-xs font-bold transition ${
            mode === "register"
              ? "bg-[#3B82F6] text-white shadow-md"
              : "text-slate-400 hover:text-white"
          }`}
        >
          Регистрация
        </button>
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
        <div>
          <label className="typo-label mb-1.5 block text-slate-400">
            Логин
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="username"
            autoComplete="username"
            maxLength={32}
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none"
            required
          />
        </div>

        <div>
          <label className="typo-label mb-1.5 block text-slate-400">
            Пароль
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3.5 text-base text-white placeholder:text-slate-500 focus:border-[#F5B841] focus:outline-none sm:text-sm"
            required
          />
        </div>

        {mode === "register" && (
          <div>
            <label className="typo-label mb-1.5 block text-slate-400">
              Промокод
            </label>
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="Введите промокод доступа"
              autoComplete="off"
              className="min-h-[44px] w-full rounded-xl border border-white/[0.08] bg-[#05070E] px-3.5 text-base text-white placeholder:text-slate-500 focus:border-[#3B82F6] focus:outline-none sm:text-sm"
              required
            />
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-[#F43F5E]/40 bg-[#F43F5E]/15 px-3 py-2 text-xs font-medium text-rose-200">
            {error}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className={`flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold transition disabled:opacity-60 ${
            mode === "login"
              ? "bg-[#F5B841] text-[#05070E] hover:brightness-105"
              : "bg-[#3B82F6] text-white hover:brightness-110"
          }`}
        >
          {submitting
            ? "Подождите..."
            : mode === "login"
              ? "Войти"
              : "Создать аккаунт"}
        </button>
      </form>
    </dialog>
  );
}
