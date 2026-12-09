import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccount } from "@/hooks/use-finance";
import { supabase } from "@/integrations/supabase/client";
import { profileOptions } from "@/lib/account";
import { parseMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

const MAX_FIXED = 1_000_000;
const OPTION =
  "w-full cursor-pointer rounded-card border px-4 py-3 text-left text-sm transition-colors";

interface LimitSettingsProps {
  readonly open: boolean;
  readonly fixed: boolean;
  readonly amount: number;
  readonly onOpenChange: (open: boolean) => void;
}

// Lets the person choose between the calculated limit and an amount of their own per day.
export function LimitSettings({
  open,
  fixed,
  amount,
  onOpenChange,
}: LimitSettingsProps): ReactElement {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const [useFixed, setUseFixed] = useState(fixed);
  const [text, setText] = useState(fixed ? String(amount).replace(".", ",") : "");
  const value = parseMoney(text);
  const valid = !useFixed || (value !== null && value > 0 && value <= MAX_FIXED);

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ fixed_daily_limit: useFixed ? value : null })
        .eq("id", userId);
      if (error !== null) {
        throw new Error(error.message);
      }
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: profileOptions(userId).queryKey });
      toast.success(useFixed ? "Valor fixo por dia salvo" : "Limite calculado pelo Prumo");
      onOpenChange(false);
    },
    onError: () => {
      toast.error("Não foi possível salvar. Tente de novo.");
    },
  });

  return (
    <Drawer
      open={open}
      shouldScaleBackground={false}
      onOpenChange={(next) => {
        if (next) {
          setUseFixed(fixed);
          setText(fixed ? String(amount).replace(".", ",") : "");
        }
        onOpenChange(next);
      }}
    >
      <DrawerContent className="mx-auto max-w-[460px] rounded-t-card">
        <form
          className="px-5 pb-8"
          onSubmit={(event) => {
            event.preventDefault();
            if (valid) {
              save.mutate();
            }
          }}
        >
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle className="text-xl font-bold">Limite do dia</DrawerTitle>
            <DrawerDescription>Escolha como o valor de cada dia é definido.</DrawerDescription>
          </DrawerHeader>
          <div className="grid gap-3">
            <button
              type="button"
              aria-pressed={!useFixed}
              onClick={() => {
                setUseFixed(false);
              }}
              className={cn(
                OPTION,
                useFixed ? "border-border bg-card" : "border-primary bg-accent",
              )}
            >
              <span className="block font-semibold">Calculado pelo Prumo</span>
              <span className="mt-0.5 block text-muted-foreground">
                Estimativa baseada nos seus gastos médios, no seu saldo e nas contas a vencer.
              </span>
            </button>
            <button
              type="button"
              aria-pressed={useFixed}
              onClick={() => {
                setUseFixed(true);
              }}
              className={cn(
                OPTION,
                useFixed ? "border-primary bg-accent" : "border-border bg-card",
              )}
            >
              <span className="block font-semibold">Valor fixo por dia</span>
              <span className="mt-0.5 block text-muted-foreground">
                Você define quanto quer gastar em cada dia.
              </span>
            </button>
            {useFixed ? (
              <div className="grid gap-1.5">
                <Label htmlFor="limite-fixo">Quanto por dia (R$)</Label>
                <Input
                  id="limite-fixo"
                  inputMode="decimal"
                  placeholder="Ex.: 80,00"
                  value={text}
                  className="h-12 rounded-field text-base"
                  onChange={(event) => {
                    setText(event.target.value);
                  }}
                />
              </div>
            ) : null}
          </div>
          <Button
            type="submit"
            className="mt-5 h-12 w-full rounded-full text-base"
            disabled={!valid || save.isPending}
          >
            Salvar
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
