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
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto flex w-full max-w-[460px] border-t border-white/30 bg-white/40 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-xl">
      <Link to="/inicio" className={ITEM}>
        <Tab icon={House} label="Início" active={true} />
      </Link>
      {isFeatureVisible(features, "poupar") ? (
        <Link to="/poupar" className={ITEM}>
          <Tab icon={Coins} label="Poupar" active={false} />
        </Link>
      ) : null}
      {isFeatureVisible(features, "raio-x") ? (
        <Link to="/raio-x" className={ITEM}>
          <Tab icon={Search} label="Raio-X" active={false} />
        </Link>
      ) : null}
      {isFeatureVisible(features, "futuro") ? (
        <Link to="/futuro" className={ITEM}>
          <Tab icon={TrendingUp} label="Futuro" active={false} />
        </Link>
      ) : null}
      <Link to="/perfil" className={ITEM}>
        <Tab icon={UserRound} label="Perfil" active={false} />
      </Link>
    </nav>
  );
}
