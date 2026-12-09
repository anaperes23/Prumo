import type { ReactElement, ReactNode } from "react";

import { cn } from "@/lib/utils";

interface PhoneFrameProps {
  readonly children: ReactNode;
  readonly className?: string;
}

// The phone-width column every screen lives in, centred on wider displays.
export function PhoneFrame({ children, className }: PhoneFrameProps): ReactElement {
  return (
    <div className="min-h-dvh bg-mesa">
      <div
        className={cn(
          "relative mx-auto min-h-dvh w-full max-w-[460px] overflow-x-clip bg-background/80 pt-[env(safe-area-inset-top)] shadow-app backdrop-blur-xl",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}
