import type { ReactElement } from "react";

import { cn } from "@/lib/utils";

// The brand symbol, copied from the brand guide's prumo-simbolo.svg: its colours are part of the mark.
export function LogoMark({ className }: Readonly<{ className?: string }>): ReactElement {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={cn("size-10", className)}>
      <rect width="120" height="120" rx="28" fill="#5B2EFF" />
      <path
        d="M34 26H86M60 26V62"
        stroke="#FFFFFF"
        strokeWidth="8"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M60 54L80 74L60 102L40 74Z"
        fill="#C8F53C"
        stroke="#C8F53C"
        strokeWidth="6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// The horizontal logo, copied from the brand guide: dark letters, or white ones on the dark background.
export function LogoHorizontal({
  negative,
  className,
}: Readonly<{ negative: boolean; className?: string }>): ReactElement {
  return (
    <svg
      viewBox="0 0 440 120"
      role="img"
      aria-label="Prumo"
      className={cn("h-10 w-auto min-w-[110px]", className)}
    >
      <rect width="120" height="120" rx="28" fill="#5B2EFF" />
      <path
        d="M34 26H86M60 26V62"
        stroke="#FFFFFF"
        strokeWidth="8"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M60 54L80 74L60 102L40 74Z"
        fill="#C8F53C"
        stroke="#C8F53C"
        strokeWidth="6"
        strokeLinejoin="round"
      />
      <g transform="translate(150,14)">
        <g
          fill="none"
          stroke={negative ? "#FFFFFF" : "#14123A"}
          strokeWidth="10"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M5 25V88M5 45a20 20 0 1 1 0 .1" />
          <path d="M62 65V27M62 45Q66 26 86 27" />
          <path d="M104 27V47a19 19 0 0 0 38 0V27M142 27V65" />
          <path d="M162 65V27M162 43a15 15 0 0 1 30 0V65M192 43a15 15 0 0 1 30 0V65" />
          <circle cx="262" cy="46" r="19" />
        </g>
      </g>
    </svg>
  );
}
