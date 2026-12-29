import React, { Component, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

export interface GsapSplitRevealProps {
  text: string;
  isReading: boolean;
  readingWpm: number;
  readingDurationSec: number;
  paused: boolean;
  cellId: string;
  className?: string;
}

export const GsapSplitReveal: React.FC<GsapSplitRevealProps> = ({
  text,
  isReading,
  readingWpm,
  readingDurationSec,
  paused,
  cellId,
  className = "",
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  const tokens = useMemo(() => {
    if (!text) return [];
    // Split preserving whitespace tokens so words stay at exact final layout positions
    return text.split(/(\s+)/);
  }, [text]);

  useGSAP(
    () => {
      timelineRef.current?.kill();
      timelineRef.current = null;

      const container = containerRef.current;
      if (!container) return;

      const wordEls = container.querySelectorAll<HTMLElement>(".gsap-word");
      if (wordEls.length === 0) return;

      if (!isReading) {
        gsap.set(wordEls, {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
        });
        return;
      }

      const wordCount = wordEls.length;
      const estimatedFromWpm =
        (wordCount / Math.max(60, readingWpm || 180)) * 60;
      const totalSec = Math.max(
        0.9,
        readingDurationSec > 0 ? readingDurationSec : estimatedFromWpm,
      );
      const wordAnimDur = Math.min(0.45, Math.max(0.22, totalSec * 0.25));
      const staggerSpan = Math.max(0.05, totalSec - wordAnimDur);
      const staggerEach = wordCount > 1 ? staggerSpan / (wordCount - 1) : 0;

      const tl = gsap.timeline({ paused });
      tl.fromTo(
        wordEls,
        {
          opacity: 0.06,
          y: 6,
          filter: "blur(7px)",
        },
        {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: wordAnimDur,
          stagger: staggerEach,
          ease: "power2.out",
          clearProps: "filter",
        },
      );

      timelineRef.current = tl;
    },
    { scope: containerRef, dependencies: [cellId, text] },
  );

  useEffect(() => {
    const tl = timelineRef.current;
    if (!tl) return;
    if (!isReading) {
      tl.progress(1);
      return;
    }
    if (paused) {
      tl.pause();
    } else {
      tl.play();
    }
  }, [isReading, paused]);

  return (
    <div ref={containerRef} className={className}>
      {tokens.map((token, idx) => {
        if (/^\s+$/.test(token)) {
          return <React.Fragment key={idx}>{token}</React.Fragment>;
        }
        return (
          <span
            key={idx}
            className="gsap-word inline-block will-change-[transform,opacity,filter]"
          >
            {token}
          </span>
        );
      })}
    </div>
  );
};

export interface GsapScoreCounterProps {
  value: number;
  className?: string;
  prefix?: string;
}

export const GsapScoreCounter: React.FC<GsapScoreCounterProps> = ({
  value,
  className = "",
  prefix = "",
}) => {
  const [displayValue, setDisplayValue] = useState<number>(value);
  const counterRef = useRef<{ val: number }>({ val: value });

  useGSAP(
    () => {
      gsap.to(counterRef.current, {
        val: value,
        duration: 0.55,
        ease: "power3.out",
        onUpdate: () => {
          setDisplayValue(Math.round(counterRef.current.val));
        },
      });
    },
    { dependencies: [value] },
  );

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {displayValue.toLocaleString("ru-RU")}
    </span>
  );
};

export interface StudioErrorBoundaryProps {
  children: React.ReactNode;
  resetKey?: string | number;
  fallbackTitle?: string;
  onReset?: () => void;
}

interface StudioErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class StudioErrorBoundary extends Component<
  StudioErrorBoundaryProps,
  StudioErrorBoundaryState
> {
  constructor(props: StudioErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): StudioErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidUpdate(prevProps: StudioErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="mx-auto my-8 max-w-xl rounded-2xl border border-[#F43F5E]/40 bg-[#0B101E]/95 p-6 text-slate-100 shadow-2xl backdrop-blur-md">
          <div className="typo-label text-[#F43F5E]">Сбой отображения</div>
          <h2 className="typo-title mt-2 text-white">
            {this.props.fallbackTitle ?? "Экран временно перезагружается"}
          </h2>
          <p className="mt-2 text-sm text-slate-300/85">
            {this.state.error?.message ||
              "Произошла непредвиденная ошибка интерфейса."}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="mt-5 inline-flex items-center justify-center rounded-xl border border-[#F5B841]/50 bg-[#F5B841]/15 px-4 py-2.5 text-sm font-bold text-[#F5B841] transition hover:bg-[#F5B841]/25"
          >
            Восстановить экран
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
