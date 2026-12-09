import type { ReactElement } from "react";

import { LogoMark } from "@/components/app/logo";

// Full-screen professional loading state: brand primary background, logo centered.
export function LoadingScreen(): ReactElement {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="fixed inset-0 z-[200] grid place-items-center bg-primary"
    >
      <div className="flex flex-col items-center gap-6">
        <LogoMark className="size-20 animate-pulse" />
        <div className="flex gap-1.5">
          <span className="size-2 animate-bounce rounded-full bg-primary-foreground [animation-delay:0ms]" />
          <span className="size-2 animate-bounce rounded-full bg-primary-foreground [animation-delay:150ms]" />
          <span className="size-2 animate-bounce rounded-full bg-primary-foreground [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}
