import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Coins, House, Search, TrendingUp, UserRound } from "lucide-react";
import type { ReactElement } from "react";

import { useFeatures } from "@/hooks/use-finance";
import { isFeatureVisible } from "@/lib/shortcuts";
import { cn } from "@/lib/utils";

const ITEM = "flex flex-1 flex-col items-center gap-1 py-1 text-[13px] font-medium";

function Tab({
  icon: Icon,
  label,
  active,
}: Readonly<{ icon: LucideIcon; label: string; active: boolean }>): ReactElement {
  return (
    <>
      <span
        className={cn(
          "grid h-8 w-14 place-items-center rounded-full",
          active ? "bg-primary text-primary-foreground" : "",
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className={active ? "font-semibold text-primary" : ""}>{label}</span>
    </>
  );
}

export function BottomNav(): ReactElement {
  const features = useFeatures();
  const future = isFeatureVisible(features, "investimentos") || isFeatureVisible(features, "metas");
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[460px] border-t border-border bg-card px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <Link to="/inicio" className={ITEM}>
        {({ isActive }) => <Tab icon={House} label="Início" active={isActive} />}
      </Link>
      {isFeatureVisible(features, "poupar") ? (
        <Link to="/poupar" className={ITEM}>
          {({ isActive }) => <Tab icon={Coins} label="Poupar" active={isActive} />}
        </Link>
      ) : null}
      {isFeatureVisible(features, "gastos") ? (
        <Link to="/raio-x" className={ITEM}>
          {({ isActive }) => <Tab icon={Search} label="Raio-X" active={isActive} />}
        </Link>
      ) : null}
      {future ? (
        <Link to="/futuro" className={ITEM}>
          {({ isActive }) => <Tab icon={TrendingUp} label="Futuro" active={isActive} />}
        </Link>
      ) : null}
      <Link to="/perfil" className={ITEM}>
        {({ isActive }) => <Tab icon={UserRound} label="Perfil" active={isActive} />}
      </Link>
    </nav>
  );
}
