import type { ReactElement } from "react";

import { LogoMark } from "@/components/app/logo";

// Liquid Glass loading screen: frosted translucent layers, soft blur,
// violeta da marca (o lima fica para ações) e o logo no centro.
export function LoadingScreen(): ReactElement {
  return (
    <div
      role="status"
      aria-label="Carregando"
      className="fixed inset-0 z-[200] grid place-items-center overflow-hidden bg-linear-to-br from-violeta via-tinta to-tinta backdrop-blur-2xl"
    >
      {/* Ambient liquid blobs */}
      <div className="pointer-events-none absolute -left-20 top-10 size-72 rounded-full bg-lilas/35 blur-3xl" />
      <div className="pointer-events-none absolute -right-16 bottom-10 size-80 rounded-full bg-violeta/40 blur-3xl" />

      {/* Glass card */}
      <div className="relative grid place-items-center">
        {/* Expanding soft rings */}
        <span className="absolute size-40 animate-ping rounded-full border border-white/20 bg-white/5 [animation-duration:2.8s]" />
        <span className="absolute size-52 animate-ping rounded-full border border-white/10 bg-white/5 [animation-duration:2.8s] [animation-delay:0.7s]" />

        {/* Frosted glass panel */}
        <div className="relative z-10 grid size-36 place-items-center rounded-[2rem] border border-white/30 bg-white/10 shadow-2xl shadow-black/10 backdrop-blur-xl">
          <div className="absolute inset-0 rounded-[2rem] bg-gradient-to-br from-white/20 to-transparent" />
          <LogoMark className="relative size-16 drop-shadow-md" />
        </div>
      </div>

      {/* Glass dots */}
      <div className="absolute bottom-16 flex gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 backdrop-blur-md">
        <span className="size-2 animate-bounce rounded-full bg-white [animation-delay:0ms]" />
        <span className="size-2 animate-bounce rounded-full bg-white [animation-delay:150ms]" />
        <span className="size-2 animate-bounce rounded-full bg-white [animation-delay:300ms]" />
      </div>
    </div>
  );
}
