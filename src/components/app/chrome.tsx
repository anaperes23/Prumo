import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowUp, ChevronLeft } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { SecretaryAvatar } from "@/components/app/bits";
import { LogoHorizontal } from "@/components/app/logo";
import { useAccount, useFeatures } from "@/hooks/use-finance";
import { profileOptions } from "@/lib/account";
import type { MonthBar } from "@/lib/finance/groups";
import { formatMonthName, formatReais, formatWhole } from "@/lib/format";
import { readSecretary, toSecretary } from "@/lib/secretary";
import { isFeatureVisible } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

export const CARD = "rounded-card bg-card";
export const LINK = "font-semibold text-primary underline underline-offset-4";
export const PILL =
  "grid h-14 w-full cursor-pointer place-items-center rounded-full bg-primary px-6 text-base font-semibold text-primary-foreground transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50";
export const PILL_OUTLINE =
  "grid h-12 cursor-pointer place-items-center rounded-full border border-foreground bg-card px-5 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-50";
export const ROW = "flex items-baseline justify-between gap-4 border-t border-border py-3";

// The bar at the top of the five main screens.
export function TopBar(): ReactElement {
  return (
    <header className="flex h-14 items-center justify-between gap-3 px-5">
      <LogoHorizontal negative={false} className="h-8" />
    </header>
  );
}

type BackTarget = "/inicio" | "/poupar" | "/raio-x" | "/perfil";

export function BackBar({
  to,
  label,
  aside,
}: Readonly<{ to: BackTarget; label: string; aside?: string | undefined }>): ReactElement {
  return (
    <header className="flex h-14 items-center justify-between gap-3 px-5">
      <Link to={to} className="-ml-1.5 flex h-11 items-center gap-1 text-[15px] font-semibold">
        <ChevronLeft className="size-5" />
        {label}
      </Link>
      {aside === undefined ? null : <span className="text-sm text-muted-foreground">{aside}</span>}
    </header>
  );
}

export function Caps({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>): ReactElement {
  return (
    <p
      className={cn(
        "text-xs font-semibold tracking-[0.8px] text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}

export function Hero({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>): ReactElement {
  return (
    <section className={cn("mx-5 rounded-card bg-primary p-5 text-primary-foreground", className)}>
      {children}
    </section>
  );
}

// A money headline: small "R$" and the number in the display face.
export function Amount({
  value,
  className,
}: Readonly<{ value: string; className?: string }>): ReactElement {
  return (
    <span className={cn("money text-4xl leading-tight font-bold", className)}>
      <span className="mr-1.5 text-[0.5em]">R$</span>
      {value}
    </span>
  );
}

interface AskBarProps {
  // A request the assistant can answer, offered as a starting point.
  readonly example?: string;
  // True on the five main screens, where the bar sits above the tab bar.
  readonly aboveTabs?: boolean;
}

// The way into the assistant from any screen, with an example of what to ask there.
export function AskBar({ example, aboveTabs = false }: AskBarProps): ReactElement | null {
  const { userId } = useAccount();
  const features = useFeatures();
  const { data: profile } = useSuspenseQuery(profileOptions(userId));
  const secretary = readSecretary(profile.secretary);
  if (!isFeatureVisible(features, "assistente")) {
    return null;
  }
  return (
    <div
      className={cn(
        "pointer-events-none fixed inset-x-0 z-30 mx-auto w-full max-w-[460px] px-4",
        aboveTabs
          ? "bottom-[calc(4.75rem+env(safe-area-inset-bottom))]"
          : "bottom-[max(0.75rem,env(safe-area-inset-bottom))]",
      )}
    >
      <Link
        to="/assistente"
        search={{ pedido: example }}
        className="pointer-events-auto grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-full bg-primary p-1.5 text-primary-foreground shadow-soft"
      >
        <SecretaryAvatar code={secretary.code} className="size-10 ring-0" />
        <span className="min-w-0">
          <span className="block truncate font-display text-base leading-tight font-semibold">
            Peça {toSecretary(secretary.code)}
          </span>
          <span className="block truncate text-xs">
            {example === undefined ? "Anote gastos, crie metas, tire dúvidas" : `Ex.: ${example}`}
          </span>
        </span>
        <span className="grid size-10 place-items-center rounded-full bg-highlight text-highlight-foreground">
          <ArrowUp className="size-5" />
        </span>
      </Link>
    </div>
  );
}

interface MonthBarsProps {
  readonly bars: ReadonlyArray<MonthBar>;
  readonly selected: string;
  readonly average: number;
  readonly onSelect: (monthKey: string) => void;
}

const CHART_HEIGHT = 76;
const MINIMUM_BAR = 6;

// Six months as bars on the violet card: the chosen month in lima, the average as a dashed line.
export function MonthBars({ bars, selected, average, onSelect }: MonthBarsProps): ReactElement {
  const top = Math.max(1, average, ...bars.map((bar) => bar.total)) * 1.08;
  const line = Math.round((average / top) * CHART_HEIGHT);
  return (
    <div className="mt-4">
      <div className="relative flex items-end gap-2" style={{ height: CHART_HEIGHT }}>
        {bars.map((bar) => (
          <button
            key={bar.monthKey}
            type="button"
            aria-pressed={bar.monthKey === selected}
            aria-label={`${formatMonthName(bar.monthKey)}: ${formatReais(Math.round(bar.total))}`}
            onClick={() => {
              onSelect(bar.monthKey);
            }}
            className={cn(
              "flex-1 cursor-pointer rounded-t-md",
              bar.monthKey === selected ? "bg-highlight" : "bg-primary-foreground",
            )}
            style={{
              height: Math.max(MINIMUM_BAR, Math.round((bar.total / top) * CHART_HEIGHT)),
            }}
          />
        ))}
        {average > 0 ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-foreground"
            style={{ bottom: line }}
          >
            <span className="absolute -top-6 left-0 rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-primary-foreground">
              média R$ {formatWhole(average)}
            </span>
          </div>
        ) : null}
      </div>
      <div className="mt-1.5 flex gap-2 text-center text-xs">
        {bars.map((bar) => (
          <span
            key={bar.monthKey}
            className={cn("flex-1", bar.monthKey === selected ? "font-bold" : "")}
          >
            {formatMonthName(bar.monthKey).slice(0, 3)}
          </span>
        ))}
      </div>
    </div>
  );
}
