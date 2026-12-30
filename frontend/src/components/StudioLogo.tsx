export function StudioLogo({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient
          id="nq-bg"
          x1="0"
          y1="0"
          x2="64"
          y2="64"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#10172A" />
          <stop offset="100%" stopColor="#05070E" />
        </linearGradient>
        <linearGradient
          id="nq-gold"
          x1="16"
          y1="10"
          x2="48"
          y2="54"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#F5B841" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient
          id="nq-cobalt"
          x1="10"
          y1="12"
          x2="54"
          y2="52"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="16"
        fill="url(#nq-bg)"
        stroke="url(#nq-gold)"
        strokeWidth="2.5"
      />
      <circle
        cx="32"
        cy="32"
        r="21"
        stroke="url(#nq-cobalt)"
        strokeWidth="1.5"
        strokeOpacity="0.45"
      />
      <path
        d="M35.5 11L19 34.5H30.5L27.5 53L45 29.5H33.5L35.5 11Z"
        fill="url(#nq-gold)"
        stroke="#05070E"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}
