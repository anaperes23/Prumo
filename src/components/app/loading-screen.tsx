import type { ReactElement } from "react";

import { LogoMark } from "@/components/app/logo";

// Full-screen professional loading state: brand primary, centered logo,
// concentric pulse rings and a soft rotating halo.
export function LoadingScreen(): ReactElement {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="fixed inset-0 z-[200] grid place-items-center overflow-hidden bg-primary"
    >
      {/* Soft radial glow behind the logo */}
      <div className="pointer-events-none absolute size-[420px] rounded-full bg-primary-foreground/10 blur-3xl" />

      <div className="relative grid place-items-center">
        {/* Expanding pulse rings */}
        <span className="absolute size-32 animate-ping rounded-full bg-primary-foreground/20 [animation-duration:2.4s]" />
        <span className="absolute size-44 animate-ping rounded-full bg-primary-foreground/10 [animation-duration:2.4s] [animation-delay:0.6s]" />

        {/* Rotating dashed halo */}
        <span className="absolute size-36 animate-spin rounded-full border-2 border-dashed border-primary-foreground/40 [animation-duration:8s]" />

        {/* Logo */}
        <LogoMark className="relative z-10 size-20 drop-shadow-lg" />
      </div>

      {/* Progress dots */}
      <div className="absolute bottom-16 flex gap-2">
        <span className="size-2 animate-bounce rounded-full bg-primary-foreground [animation-delay:0ms]" />
        <span className="size-2 animate-bounce rounded-full bg-primary-foreground [animation-delay:150ms]" />
        <span className="size-2 animate-bounce rounded-full bg-primary-foreground [animation-delay:300ms]" />
      </div>
    </div>
  );
}
