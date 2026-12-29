import React from "react";

export interface AuroraBackgroundProps {
  className?: string;
}

export const AuroraBackground: React.FC<AuroraBackgroundProps> = ({
  className = "",
}) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#05070E] ${className}`}
    >
      {/* Primary sapphire-indigo northern ribbon */}
      <div
        className="absolute -top-[30%] -left-[15%] h-[78vh] w-[95vw] rounded-full opacity-75 blur-[110px]"
        style={{
          background:
            "radial-gradient(ellipse at 35% 40%, rgba(59, 130, 246, 0.24) 0%, rgba(16, 23, 42, 0.45) 45%, transparent 72%)",
          animation: "aurora-drift-a 18s ease-in-out infinite",
          willChange: "transform",
        }}
      />

      {/* Secondary liquid-gold & deep-cobalt ribbon */}
      <div
        className="absolute top-[10%] -right-[20%] h-[72vh] w-[85vw] rounded-full opacity-70 blur-[120px]"
        style={{
          background:
            "radial-gradient(ellipse at 65% 45%, rgba(245, 184, 65, 0.13) 0%, rgba(59, 130, 246, 0.12) 38%, transparent 72%)",
          animation: "aurora-drift-b 24s ease-in-out infinite",
          willChange: "transform",
        }}
      />

      {/* Subtle architectural floor glow */}
      <div
        className="absolute -bottom-[28%] left-[15%] h-[55vh] w-[70vw] rounded-full opacity-60 blur-[110px]"
        style={{
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(16, 185, 129, 0.08) 0%, rgba(11, 16, 30, 0.3) 50%, transparent 75%)",
          willChange: "transform",
        }}
      />

      {/* Vignette for contrast & focus */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 35%, transparent 25%, rgba(5, 7, 14, 0.78) 100%)",
        }}
      />
    </div>
  );
};
