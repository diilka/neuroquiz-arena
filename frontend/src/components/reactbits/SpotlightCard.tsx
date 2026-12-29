import React, { useRef, useState } from "react";

export interface SpotlightCardProps
  extends React.HTMLAttributes<HTMLDivElement> {
  spotlightColor?: string;
  borderColor?: string;
  children?: React.ReactNode;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = "",
  spotlightColor = "rgba(245, 184, 65, 0.14)",
  borderColor = "rgba(245, 184, 65, 0.38)",
  onPointerMove,
  onPointerEnter,
  onPointerLeave,
  style,
  ...rest
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
      el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    }
    onPointerMove?.(e);
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsHovered(true);
    onPointerEnter?.(e);
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsHovered(false);
    onPointerLeave?.(e);
  };

  return (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      style={
        {
          "--spot-x": "50%",
          "--spot-y": "50%",
          ...style,
        } as React.CSSProperties
      }
      className={`relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0B101E]/90 backdrop-blur-md transition-colors duration-300 ${className}`}
      {...rest}
    >
      {/* 1px border highlight under cursor */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] transition-opacity duration-300"
        style={{
          opacity: isHovered ? 1 : 0,
          padding: "1px",
          background: `radial-gradient(280px circle at var(--spot-x) var(--spot-y), ${borderColor}, transparent 60%)`,
          WebkitMask:
            "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      />

      {/* Soft radial spotlight surface */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-300"
        style={{
          opacity: isHovered ? 1 : 0,
          background: `radial-gradient(480px circle at var(--spot-x) var(--spot-y), ${spotlightColor}, transparent 55%)`,
        }}
      />

      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};
