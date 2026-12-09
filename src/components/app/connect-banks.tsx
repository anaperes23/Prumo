import { FileUp } from "lucide-react";
import type { ReactElement } from "react";
import { useState } from "react";

import { BankLink } from "@/components/app/bank-link";
import { PILL } from "@/components/app/chrome";
import { StatementUpload } from "@/components/app/statement-upload";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useFeatures } from "@/hooks/use-finance";
import { isFeatureVisible } from "@/lib/shortcuts";

interface ConnectBanksProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

// A bank enters the account by a direct connection or through its statement or invoice.
export function ConnectBanks({ open, onOpenChange }: ConnectBanksProps): ReactElement {
  const direct = isFeatureVisible(useFeatures(), "conexao");
  const close = (): void => {
    onOpenChange(false);
  };
  return (
    <Drawer open={open} shouldScaleBackground={false} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-[460px] rounded-t-card">
        <div className="max-h-[80dvh] overflow-y-auto px-5 pb-8">
          <DrawerHeader className="px-0 text-left">
            <DrawerTitle className="text-xl font-bold">
              {direct ? "Conectar um banco" : "Enviar extrato ou fatura"}
            </DrawerTitle>
            <DrawerDescription>
              {direct
                ? "Conecte o banco com a sua autorização, feita no próprio banco, ou envie um extrato ou fatura. O Prumo só lê: nunca movimenta o seu dinheiro. Você desconecta quando quiser, no Perfil."
                : "O Prumo lê o que entrou, o que saiu e o saldo que ficou, e junta ao banco do arquivo. Nunca pedimos a senha do seu banco. Você apaga os arquivos quando quiser, no Perfil."}
            </DrawerDescription>
          </DrawerHeader>
          {direct ? (
            <div className="mb-6 grid gap-4">
              <BankLink className={PILL} onDone={close} />
              <p className="text-center text-sm font-semibold text-muted-foreground">
                ou envie um arquivo
              </p>
            </div>
          ) : null}
          <StatementUpload onDone={close} />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

// What a screen shows while no statement or invoice has been sent.
export function NoBanksYet(): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <div className="mx-5 rounded-card border border-border bg-card p-6 text-center shadow-soft">
      <span className="mx-auto mb-4 grid size-14 place-items-center rounded-card bg-highlight text-highlight-foreground">
        <FileUp className="size-7" />
      </span>
      <h2 className="text-xl font-bold">Conecte seu banco ou envie um arquivo</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Os números desta tela vêm só do banco que você conecta e dos arquivos que você envia. Assim
        que o primeiro chegar, eles aparecem aqui.
      </p>
      <Button
        size="lg"
        className="mt-5 h-12 w-full rounded-full text-base"
        onClick={() => {
          setOpen(true);
        }}
      >
        Adicionar banco
      </Button>
      <ConnectBanks open={open} onOpenChange={setOpen} />
    </div>
  );
}
