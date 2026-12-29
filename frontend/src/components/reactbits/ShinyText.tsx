import React from "react";

export interface ShinyTextProps {
  text: string;
  disabled?: boolean;
  speed?: number;
  className?: string;
}

export const ShinyText: React.FC<ShinyTextProps> = ({
  text,
  disabled = false,
  speed = 4,
  className = "",
}) => {
  return (
    <span
      className={`inline-block bg-clip-text ${
        disabled ? "" : "text-transparent"
      } ${className}`}
      style={
        disabled
          ? undefined
          : {
              backgroundImage:
                "linear-gradient(120deg, rgba(248, 250, 252, 0.72) 32%, #F5B841 48%, #FEF08A 52%, rgba(248, 250, 252, 0.72) 68%)",
              backgroundSize: "240% 100%",
              WebkitBackgroundClip: "text",
              animation: `shine ${speed}s linear infinite`,
            }
      }
    >
      {text}
    </span>
  );
};

export interface StarBorderProps extends React.HTMLAttributes<HTMLDivElement> {
  active?: boolean;
  color?: string;
  speed?: string;
  className?: string;
  children: React.ReactNode;
}

export const StarBorder: React.FC<StarBorderProps> = ({
  active = true,
  color = "#F5B841",
  speed = "4.5s",
  className = "",
  children,
  ...rest
}) => {
  return (
    <div
      className={`relative inline-flex rounded-2xl p-[1px] overflow-hidden ${className}`}
      {...rest}
    >
      {active ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 h-[260%] w-[260%] rounded-full"
          style={{
            background: `conic-gradient(from 0deg, transparent 0deg, transparent 275deg, ${color} 325deg, #ffffff 345deg, transparent 360deg)`,
            animation: `star-border ${speed} linear infinite`,
            willChange: "transform",
          }}
        />
      ) : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] border border-white/[0.08]"
        />
      )}
      <div className="relative z-10 h-full w-full rounded-[calc(1rem-1px)] bg-[#0B101E]">
        {children}
      </div>
    </div>
  );
};
