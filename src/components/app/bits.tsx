import { Link } from "@tanstack/react-router";
import { ArrowLeft, TrendingDown, TrendingUp, Minus } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import juliaPhoto from "@/assets/julia.jpg.asset.json";
import nickPhoto from "@/assets/nick.jpg.asset.json";
import type { SpendingLevel } from "@/lib/finance/analysis";
import type { Bank } from "@/lib/finance/banks";
import { formatPercent } from "@/lib/format";
import type { SecretaryCode } from "@/lib/secretary";
import { cn } from "@/lib/utils";

export function BankBadge({
  bank,
  className,
}: Readonly<{ bank: Bank; className?: string }>): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-card font-display text-sm font-bold",
        bank.toneClass,
        className,
      )}
    >
      {bank.initials}
    </span>
  );
}

function levelLabel(level: SpendingLevel): string {
  switch (level) {
    case "acima": {
      return "Acima da média";
    }
    case "abaixo": {
      return "Abaixo da média";
    }
    case "dentro": {
      return "Dentro da média";
    }
    default: {
      return level;
    }
  }
}

function levelClass(level: SpendingLevel): string {
  switch (level) {
    case "acima": {
      return "bg-alert text-foreground";
    }
    case "abaixo": {
      return "bg-highlight text-foreground";
    }
    case "dentro": {
      return "bg-secondary text-secondary-foreground";
    }
    default: {
      return level;
    }
  }
}

export function LevelBadge({ level }: Readonly<{ level: SpendingLevel }>): ReactElement {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        levelClass(level),
      )}
    >
      {level === "acima" ? <TrendingUp className="size-3.5" /> : null}
      {level === "abaixo" ? <TrendingDown className="size-3.5" /> : null}
      {level === "dentro" ? <Minus className="size-3.5" /> : null}
      {levelLabel(level)}
    </span>
  );
}

// A percentage on lima when it went up and on coral when it went down.
export function Change({ percent }: Readonly<{ percent: number }>): ReactElement {
  if (percent === 0) {
    return <span className="text-xs font-semibold text-muted-foreground">estável</span>;
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold",
        percent > 0 ? "bg-highlight text-highlight-foreground" : "bg-alert text-alert-foreground",
      )}
    >
      {percent > 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
      {formatPercent(percent)}
    </span>
  );
}

// A gain on lima or a loss on coral, always with dark text.
export function ResultPill({
  text,
  gain,
}: Readonly<{ text: string; gain: boolean }>): ReactElement {
  return (
    <span
      className={cn(
        "money inline-block rounded-full px-2 py-0.5 text-xs font-semibold",
        gain ? "bg-highlight text-highlight-foreground" : "bg-alert text-alert-foreground",
      )}
    >
      {text}
    </span>
  );
}

interface SectionProps {
  readonly title: string;
  readonly aside?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

export function Section({ title, aside, children, className }: SectionProps): ReactElement {
  return (
    <section className={cn("px-5", className)}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-bold">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function DemoNote({ children }: Readonly<{ children: ReactNode }>): ReactElement {
  return (
    <p className="mx-5 rounded-card border border-dashed border-input px-4 py-3 text-xs leading-relaxed text-muted-foreground">
      {children}
    </p>
  );
}

// Title bar of the screens opened from Início, with the way back.
export function ScreenHeader({
  title,
  text,
}: Readonly<{ title: string; text: string }>): ReactElement {
  return (
    <header className="px-5 pt-5">
      <Link
        to="/inicio"
        aria-label="Voltar para o início"
        className="-ml-2 grid size-11 place-items-center rounded-full text-primary hover:bg-muted"
      >
        <ArrowLeft className="size-6" />
      </Link>
      <h1 className="mt-2 text-[28px] leading-[34px] font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{text}</p>
    </header>
  );
}

export function secretaryPhoto(code: SecretaryCode): string {
  return code === "nick" ? nickPhoto.url : juliaPhoto.url;
}

const AVATAR_SIDE = 96;

export function SecretaryAvatar({
  code,
  className,
}: Readonly<{ code: SecretaryCode; className?: string }>): ReactElement {
  return (
    <img
      src={secretaryPhoto(code)}
      alt=""
      width={AVATAR_SIDE}
      height={AVATAR_SIDE}
      className={cn(
        "size-12 shrink-0 rounded-full object-cover object-[center_30%] ring-2 ring-highlight",
        className,
      )}
    />
  );
}

export const FIELD_CLASS = "h-12 rounded-field bg-background text-base";
