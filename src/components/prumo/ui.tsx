// Peças do design Prumo: fundo tinta com vidro suave, lima para ação, coral para alerta.
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowLeft, Building2, ChartColumn, House, UserRound } from "lucide-react";
import type { ButtonHTMLAttributes, ReactElement, ReactNode } from "react";

import { showCents } from "@/lib/core/money";
import { cn } from "@/lib/utils";

export function Screen({
  children,
  nav,
  agent = false,
  className,
}: Readonly<{
  children: ReactNode;
  nav: boolean;
  agent?: boolean;
  className?: string;
}>): ReactElement {
  return (
    <div className="min-h-dvh bg-tinta">
      <div
        className={cn(
          "app-fundo relative mx-auto min-h-dvh w-full max-w-[460px] overflow-x-hidden pt-[env(safe-area-inset-top)] text-foreground",
          nav && agent && "pb-[calc(10.5rem+env(safe-area-inset-bottom))]",
          nav && !agent && "pb-[calc(6.5rem+env(safe-area-inset-bottom))]",
          !nav && "pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function Glass({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>): ReactElement {
  return <div className={cn("glass rounded-card p-4", className)}>{children}</div>;
}

export function Money({
  cents,
  hidden,
  className,
}: Readonly<{ cents: number; hidden: boolean; className?: string }>): ReactElement {
  return <span className={cn("money", className)}>{showCents(cents, hidden)}</span>;
}

export function Label({
  children,
  className,
}: Readonly<{ children: ReactNode; className?: string }>): ReactElement {
  return <div className={cn("text-xs text-suave", className)}>{children}</div>;
}

export function Badge({
  children,
  tone,
}: Readonly<{ children: ReactNode; tone: "neutro" | "lima" | "coral" }>): ReactElement {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-3 py-1.5 text-xs",
        tone === "neutro" && "bg-accent text-foreground",
        tone === "lima" && "bg-lima text-tinta",
        tone === "coral" && "bg-coral text-tinta",
      )}
    >
      {children}
    </span>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly tone?: "lima" | "vidro" | "coral";
};

export function Button({
  tone = "lima",
  className,
  type = "button",
  ...rest
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-opacity disabled:cursor-not-allowed disabled:opacity-40",
        tone === "lima" && "bg-lima text-tinta",
        tone === "vidro" && "glass text-foreground",
        tone === "coral" && "bg-coral text-tinta",
        className,
      )}
      {...rest}
    />
  );
}

export function Initial({
  name,
  color,
  size = "md",
}: Readonly<{ name: string; color: string; size?: "sm" | "md" | "lg" }>): ReactElement {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "grid shrink-0 place-items-center rounded-full font-bold text-tinta",
        size === "sm" && "size-8 text-sm",
        size === "md" && "size-10",
        size === "lg" && "size-16 text-2xl",
        color,
      )}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}

// Logo do banco quando a Pluggy manda; senão as iniciais na cor do banco.
export function BankDot({
  name,
  logo,
  color,
}: Readonly<{ name: string; logo: string | null; color: string | null }>): ReactElement {
  if (logo !== null && logo !== "") {
    return (
      <img src={logo} alt="" className="size-9 shrink-0 rounded-full bg-white object-contain p-1" />
    );
  }
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-full bg-lilas text-xs font-bold text-tinta"
      style={color === null ? undefined : { background: `#${color.replace("#", "")}` }}
    >
      {name.slice(0, 2)}
    </span>
  );
}

export function BackBar({ title, to }: Readonly<{ title: string; to: string }>): ReactElement {
  return (
    <div className="flex items-center gap-2 px-3 pt-4 pb-2">
      <Link
        to={to}
        aria-label="Voltar"
        className="grid size-11 place-items-center rounded-full hover:bg-accent"
      >
        <ArrowLeft className="size-5" />
      </Link>
      <h1 className="text-lg font-semibold">{title}</h1>
    </div>
  );
}

const TOP_TABS = [
  { to: "/inicio", label: "Visão geral" },
  { to: "/cartoes", label: "Cartões" },
  { to: "/investimentos", label: "Investimentos" },
] as const;

export function TopTabs(): ReactElement {
  const path = useLocation({ select: (location) => location.pathname });
  return (
    <nav aria-label="Seções" className="no-scrollbar flex gap-2 overflow-x-auto">
      {TOP_TABS.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          className={cn(
            "shrink-0 rounded-full px-4 py-2 text-sm",
            path === tab.to
              ? "bg-white font-semibold text-tinta"
              : "border border-white/35 text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

const BOTTOM = [
  {
    to: "/inicio",
    label: "Início",
    icon: House,
    also: ["/cartoes", "/investimentos", "/atividades"],
  },
  { to: "/gastos", label: "Saídas", icon: ChartColumn, also: [] },
  { to: "/contas", label: "Contas", icon: Building2, also: [] },
  { to: "/perfil", label: "Perfil", icon: UserRound, also: ["/compartilhar"] },
] as const;

export function BottomNav(): ReactElement {
  const path = useLocation({ select: (location) => location.pathname });
  return (
    <nav
      aria-label="Principal"
      className="glass fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto flex h-16 max-w-[428px] items-center justify-around rounded-[32px]"
    >
      {BOTTOM.map((item) => {
        const active =
          path === item.to ||
          path.startsWith(`${item.to}/`) ||
          item.also.some((other) => path === other);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
            className={cn(
              "grid size-11 place-items-center rounded-full",
              active ? "bg-lima text-tinta" : "text-foreground",
            )}
          >
            <Icon className="size-5" />
          </Link>
        );
      })}
    </nav>
  );
}

export function Empty({
  title,
  text,
  action,
}: Readonly<{ title: string; text: string; action?: ReactNode }>): ReactElement {
  return (
    <Glass className="flex flex-col items-start gap-2">
      <div className="text-sm font-semibold">{title}</div>
      <p className="text-sm text-suave">{text}</p>
      {action}
    </Glass>
  );
}

export function Problem({ text }: Readonly<{ text: string }>): ReactElement | null {
  if (text === "") {
    return null;
  }
  return (
    <p role="alert" className="text-sm text-coral">
      {text}
    </p>
  );
}
