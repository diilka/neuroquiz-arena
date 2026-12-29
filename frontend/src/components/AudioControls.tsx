import { Volume2, VolumeX } from "lucide-react";

export interface AudioControlsProps {
  muted: boolean;
  volume: number;
  onToggleMute: () => void;
  onVolumeChange: (val: number) => void;
  compact?: boolean;
}

export function AudioControls({
  muted,
  volume,
  onToggleMute,
  onVolumeChange,
  compact = false,
}: AudioControlsProps) {
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0B101E]/90 px-2.5 py-1.5 backdrop-blur-md ${
        compact ? "h-8" : "h-9"
      }`}
    >
      <button
        type="button"
        onClick={onToggleMute}
        title={muted ? "Включить звук" : "Выключить звук"}
        aria-label={muted ? "Включить звук" : "Выключить звук"}
        className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition hover:bg-white/[0.06] hover:text-white"
      >
        {muted || volume === 0 ? (
          <VolumeX className="h-4 w-4 text-[#F43F5E]" />
        ) : (
          <Volume2 className="h-4 w-4 text-[#F5B841]" />
        )}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={muted ? 0 : volume}
        onChange={(e) => {
          const next = Number.parseFloat(e.target.value);
          if (muted && next > 0) {
            onToggleMute();
          }
          onVolumeChange(next);
        }}
        aria-label="Громкость"
        className="h-1.5 w-16 cursor-pointer accent-[#F5B841] sm:w-20"
      />
    </div>
  );
}
