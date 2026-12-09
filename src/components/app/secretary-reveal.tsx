import type { ReactElement } from "react";

import { secretaryPhoto } from "@/components/app/bits";
import type { Secretary } from "@/lib/secretary";

const PHOTO_WIDTH = 444;
const PHOTO_HEIGHT = 1200;

// The moment the person meets their secretary: the portrait rises in and the name follows.
export function SecretaryReveal({ secretary }: Readonly<{ secretary: Secretary }>): ReactElement {
  return (
    <div key={secretary.code} className="grid justify-items-center gap-4 py-2">
      <div className="relative grid place-items-center">
        <span
          aria-hidden="true"
          className="animate-secretary-ring absolute size-56 rounded-full bg-highlight"
        />
        <span
          aria-hidden="true"
          className="animate-secretary-ring absolute size-56 rounded-full bg-primary [animation-delay:0.5s]"
        />
        <img
          src={secretaryPhoto(secretary.code)}
          alt={`Retrato de ${secretary.name}`}
          width={PHOTO_WIDTH}
          height={PHOTO_HEIGHT}
          fetchPriority="high"
          className="animate-secretary-rise relative h-64 w-52 rounded-card object-cover object-[center_28%] shadow-soft ring-4 ring-highlight"
        />
      </div>
      <p className="animate-secretary-name text-center">
        <span className="block font-display text-[28px] leading-[34px] font-semibold">
          {secretary.name}
        </span>
        <span className="mt-1 inline-block rounded-full bg-highlight px-3 py-1 text-xs font-semibold text-highlight-foreground">
          Assistente virtual com IA
        </span>
      </p>
    </div>
  );
}
