// Avatar do agente: a ilustração do banco de imagens, ou a inicial enquanto ela não existe.
import { useState } from "react";
import type { ReactElement } from "react";

import { AGENT_IMAGES } from "@/lib/images";
import { cn } from "@/lib/utils";

export function AgentAvatar({
  name,
  className,
}: Readonly<{ name: "Julia" | "Nick"; className?: string }>): ReactElement {
  const [missing, setMissing] = useState(false);
  const src = name === "Nick" ? AGENT_IMAGES.nick : AGENT_IMAGES.julia;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full bg-linear-to-br from-violeta to-lilas font-display font-bold text-white",
        className,
      )}
    >
      {missing ? (
        name.charAt(0)
      ) : (
        <img
          src={src}
          alt=""
          className="size-full object-cover object-[50%_32%]"
          onError={() => {
            setMissing(true);
          }}
        />
      )}
    </span>
  );
}
