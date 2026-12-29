import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Eye,
  Film,
  Music,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { ActiveQuestionPublic } from "../types/game";
import { SigameTrackProcessor } from "../utils/soundEngine";
import { useGameStore } from "../store/useGameStore";

interface MediaStageProps {
  question: ActiveQuestionPublic;
}

function getAudioBadge(question: ActiveQuestionPublic): {
  label: string;
  toneClass: string;
} {
  if (question.unmute_media) {
    return {
      label: "🎶 ОРИГИНАЛ ТРЕКА",
      toneClass:
        "border-emerald-400/50 bg-emerald-500/20 text-emerald-200 shadow-emerald-500/20",
    };
  }
  switch (question.media_effect) {
    case "audio_reversed":
      return {
        label: "🔄 АПОЖ: ПЕСНЯ ЗАДОМ НАПЕРЁД",
        toneClass:
          "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200 shadow-fuchsia-500/20",
      };
    case "audio_fast":
      return {
        label: "🐿️ УСКОРЕННЫЙ ТРЕК",
        toneClass:
          "border-amber-400/50 bg-amber-500/20 text-amber-200 shadow-amber-500/20",
      };
    case "audio_slow":
      return {
        label: "🐢 ЗАМЕДЛЕННЫЙ БАС",
        toneClass:
          "border-cyan-400/50 bg-cyan-500/20 text-cyan-200 shadow-cyan-500/20",
      };
    default:
      return {
        label: "🎵 УГАДАЙ ПЕСНЮ С ПЕРВЫХ НОТ",
        toneClass:
          "border-blue-400/50 bg-blue-500/20 text-blue-200 shadow-blue-500/20",
      };
  }
}

export function MediaStage({ question }: MediaStageProps) {
  const muted = useGameStore((s) => s.muted);
  const volume = useGameStore((s) => s.volume);

  if (question.media_kind === "none" || !question.media_url) {
    return null;
  }

  if (question.media_kind === "image") {
    return <ImageMediaStage question={question} />;
  }

  if (question.media_kind === "audio_clip") {
    return (
      <AudioMediaStage question={question} muted={muted} volume={volume} />
    );
  }

  if (question.media_kind === "muted_video") {
    return (
      <VideoMediaStage question={question} muted={muted} volume={volume} />
    );
  }

  return null;
}

function ImageMediaStage({ question }: { question: ActiveQuestionPublic }) {
  const isBlurReveal = question.media_effect === "image_blur_reveal";
  const progress = Math.min(
    1,
    question.revealed_words / Math.max(1, question.total_words),
  );
  const blurPx = question.unmute_media
    ? 0
    : isBlurReveal
      ? Math.max(4, Math.round((26 - 22 * progress) * 10) / 10)
      : 0;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="relative mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-amber-400/30 bg-slate-950/70 p-2 shadow-2xl shadow-blue-950/60 backdrop-blur-xl"
    >
      {isBlurReveal && (
        <div className="mb-1.5 flex items-center justify-between gap-2 px-1">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide ${
              question.unmute_media
                ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                : "border-amber-400/50 bg-amber-500/20 text-amber-200"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            {question.unmute_media
              ? "🖼️ ПОЛНЫЙ КАДР"
              : "🔍 ПРОЯВЛЯЮЩИЙСЯ КАДР"}
          </span>
          {!question.unmute_media && (
            <span className="text-xs font-medium text-slate-300 tabular-nums">
              Чёткость: {Math.round(progress * 100)}%
            </span>
          )}
        </div>
      )}

      <div className="relative mx-auto flex aspect-video max-h-[46dvh] w-full items-center justify-center overflow-hidden rounded-xl bg-slate-900/90">
        <img
          src={question.media_url ?? ""}
          alt="Изображение к вопросу"
          className="h-full w-full rounded-lg object-contain transition-[filter] duration-300 ease-out select-none"
          style={{ filter: `blur(${blurPx}px)` }}
          draggable={false}
        />
      </div>
    </motion.div>
  );
}

function AudioMediaStage({
  question,
  muted,
  volume,
}: {
  question: ActiveQuestionPublic;
  muted: boolean;
  volume: number;
}) {
  const processorRef = useRef<SigameTrackProcessor | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState({ current: 0, duration: 10 });

  if (!processorRef.current) {
    processorRef.current = new SigameTrackProcessor();
  }

  useEffect(() => {
    processorRef.current?.setMuted(muted);
    processorRef.current?.setVolume(volume);
  }, [muted, volume]);

  const playClip = useCallback(async () => {
    const proc = processorRef.current;
    if (!proc || !question.media_url) return;
    setIsLoading(true);
    setError(null);
    try {
      await proc.loadAndPlay({
        mediaUrl: question.media_url,
        effect: question.media_effect,
        clipDurationSec: question.clip_duration_sec,
        unmuteOriginal: question.unmute_media,
        onEnded: () => {
          setIsPlaying(false);
        },
      });
      setIsPlaying(true);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Нажмите для воспроизведения";
      setError(msg);
      setIsPlaying(false);
    } finally {
      setIsLoading(false);
    }
  }, [
    question.media_url,
    question.media_effect,
    question.clip_duration_sec,
    question.unmute_media,
  ]);

  // Auto-play on question change or when unmute_media flips to true
  useEffect(() => {
    void playClip();
    return () => {
      processorRef.current?.stop();
    };
  }, [playClip]);

  // Equalizer + progress animation loop
  useEffect(() => {
    const draw = () => {
      const proc = processorRef.current;
      const canvas = canvasRef.current;

      if (proc) {
        const prog = proc.getProgress();
        setProgress({
          current: prog.current,
          duration: Math.max(0.1, prog.duration),
        });
        if (prog.isPlaying !== isPlaying) {
          setIsPlaying(prog.isPlaying);
        }

        if (canvas) {
          const ctx = canvas.getContext("2d");
          if (ctx) {
            const width = canvas.width;
            const height = canvas.height;
            ctx.clearRect(0, 0, width, height);

            const data = proc.getFrequencyData();
            const bars = 28;
            const gap = 4;
            const barWidth = Math.max(
              3,
              (width - gap * (bars - 1)) / bars,
            );

            for (let i = 0; i < bars; i += 1) {
              const val = data[i % data.length] ?? 0;
              const normalized = Math.max(0.08, val / 255);
              const barH = normalized * (height - 6);
              const x = i * (barWidth + gap);
              const y = height - barH;

              const grad = ctx.createLinearGradient(0, y, 0, height);
              if (question.unmute_media) {
                grad.addColorStop(0, "#34d399");
                grad.addColorStop(1, "#059669");
              } else if (question.media_effect === "audio_reversed") {
                grad.addColorStop(0, "#f472b6");
                grad.addColorStop(1, "#7c3aed");
              } else {
                grad.addColorStop(0, "#fbbf24");
                grad.addColorStop(1, "#2563eb");
              }

              ctx.fillStyle = grad;
              ctx.beginPath();
              ctx.roundRect(x, y, barWidth, barH, 3);
              ctx.fill();
            }
          }
        }
      }

      rafRef.current = window.requestAnimationFrame(draw);
    };

    rafRef.current = window.requestAnimationFrame(draw);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, [isPlaying, question.media_effect, question.unmute_media]);

  const badge = useMemo(() => getAudioBadge(question), [question]);
  const pct = Math.min(
    100,
    Math.round((progress.current / Math.max(0.1, progress.duration)) * 100),
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="mx-auto w-full max-w-2xl rounded-2xl border border-blue-400/30 bg-slate-900/75 p-4 shadow-2xl shadow-blue-950/70 backdrop-blur-xl sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wide shadow-sm ${badge.toneClass}`}
        >
          <Music className="h-3.5 w-3.5" />
          {badge.label}
        </span>

        <span className="text-xs font-semibold text-slate-300 tabular-nums">
          {progress.current.toFixed(1)}с / {progress.duration.toFixed(1)}с
        </span>
      </div>

      <div className="relative mb-3 overflow-hidden rounded-xl border border-white/10 bg-slate-950/80 p-3">
        <canvas
          ref={canvasRef}
          width={520}
          height={84}
          className="h-20 w-full"
        />
        {isLoading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/70 text-xs font-medium text-amber-300">
            Загрузка и обработка аудио...
          </div>
        )}
      </div>

      <div className="mb-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-150 ${
            question.unmute_media
              ? "bg-gradient-to-r from-emerald-400 to-teal-300"
              : "bg-gradient-to-r from-blue-500 via-fuchsia-500 to-amber-400"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => void playClip()}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 py-2 text-sm font-semibold text-amber-200 transition hover:bg-amber-400/25 active:scale-[0.98]"
        >
          {isPlaying ? (
            <RotateCcw className="h-4 w-4" />
          ) : (
            <Play className="h-4 w-4" />
          )}
          Прослушать отрывок ещё раз
        </button>

        {error && (
          <span className="text-xs font-medium text-rose-300">{error}</span>
        )}
      </div>
    </motion.div>
  );
}

function VideoMediaStage({
  question,
  muted,
  volume,
}: {
  question: ActiveQuestionPublic;
  muted: boolean;
  volume: number;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const safeStartRef = useRef<number>(7.5);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const shouldMute = !question.unmute_media || muted || autoplayBlocked;

  const computeSafeStart = (duration: number): number => {
    if (!Number.isFinite(duration) || duration <= 0) return 0;
    return duration > 16 ? 7.5 : Math.min(4, duration * 0.25);
  };

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.volume = muted ? 0 : volume;
    vid.muted = shouldMute;

    if (question.unmute_media && !muted) {
      const start = Number.isFinite(vid.duration)
        ? computeSafeStart(vid.duration)
        : safeStartRef.current;
      safeStartRef.current = start;
      vid.currentTime = start;
      const playPromise = vid.play();
      if (playPromise) {
        playPromise.catch(() => {
          setAutoplayBlocked(true);
        });
      }
    }
  }, [question.unmute_media, muted, volume, shouldMute]);

  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (!video) return;
    const safeStart = computeSafeStart(video.duration);
    safeStartRef.current = safeStart;
    video.currentTime = safeStart;
    void video.play().catch(() => {});
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid || !Number.isFinite(vid.duration) || vid.duration <= 0) return;

    const safeStart = computeSafeStart(vid.duration);
    safeStartRef.current = safeStart;

    if (!question.unmute_media) {
      const clipLen = Math.max(2, question.clip_duration_sec || 10);
      const safeEnd = Math.max(
        safeStart + 1.5,
        Math.min(vid.duration - 2, safeStart + clipLen),
      );
      if (vid.currentTime < safeStart - 0.25 || vid.currentTime >= safeEnd) {
        vid.currentTime = safeStart;
        void vid.play().catch(() => {});
      }
    } else {
      const revealEnd = Math.min(vid.duration - 0.5, safeStart + 20);
      if (vid.currentTime >= revealEnd) {
        vid.currentTime = safeStart;
        void vid.play().catch(() => {});
      }
    }
  };

  const handleUnlockSound = () => {
    setAutoplayBlocked(false);
    const vid = videoRef.current;
    if (vid) {
      vid.muted = muted;
      vid.volume = muted ? 0 : volume;
      void vid.play().catch(() => {});
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 24 }}
      className="mx-auto w-full max-w-4xl overflow-hidden rounded-2xl border border-indigo-400/30 bg-slate-950/80 p-2 shadow-2xl shadow-blue-950/70 backdrop-blur-xl"
    >
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide ${
            question.unmute_media
              ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
              : "border-indigo-400/50 bg-indigo-500/20 text-indigo-200"
          }`}
        >
          {question.unmute_media ? (
            <Volume2 className="h-3.5 w-3.5" />
          ) : (
            <Film className="h-3.5 w-3.5" />
          )}
          {question.unmute_media
            ? "🔊 ОРИГИНАЛЬНЫЙ КЛИП СО ЗВУКОМ"
            : "🔇 КЛИП БЕЗ ЗВУКА — УГАДАЙ ТРЕК"}
        </span>

        {question.unmute_media && autoplayBlocked && (
          <button
            type="button"
            onClick={handleUnlockSound}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30"
          >
            <VolumeX className="h-4 w-4" />
            Включить звук клипа
          </button>
        )}
      </div>

      <div className="relative mx-auto flex aspect-video max-h-[46dvh] w-full items-center justify-center overflow-hidden rounded-xl bg-black">
        <video
          ref={videoRef}
          src={question.media_url ?? ""}
          autoPlay
          playsInline
          muted={shouldMute}
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          className={`h-full w-full transition-transform duration-300 ${
            question.unmute_media
              ? "scale-100 object-contain"
              : "scale-[1.16] object-cover"
          } ${
            !question.unmute_media && question.media_effect === "video_bw"
              ? "grayscale contrast-125"
              : ""
          }`}
        />
      </div>
    </motion.div>
  );
}
