import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, FileUp, Trash2, X } from "lucide-react";
import type { ReactElement } from "react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { BankBadge } from "@/components/app/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAccount } from "@/hooks/use-finance";
import { supabase } from "@/integrations/supabase/client";
import { readStatementFile } from "@/lib/assistant.functions";
import { removeBankLink } from "@/lib/bank-link.functions";
import type { StatementUploadRow } from "@/lib/features";
import { check, statementEntriesOptions, statementUploadsOptions } from "@/lib/features";
import { BANKS, findBank } from "@/lib/finance/banks";
import type { StatementFacts, StatementKind, StatementLine } from "@/lib/finance/statements";
import { summarizeStatement } from "@/lib/finance/statements";
import { reportStatementChange } from "@/lib/panel-events.functions";
import { formatAmount, formatMoney, formatShortDay, parseMoney } from "@/lib/format";
import { canUploadStatement, INLINE_STATEMENT_BYTES } from "@/lib/statement-file-policy";
import {
  readLargeStatementImage,
  readLargeStatementPdf,
  readStatementTextPrefix,
  statementDataUrl,
} from "@/lib/statement-file-reading";
import {
  removeStatementOriginal,
  statementOriginalUrl,
  uploadStatementOriginal,
} from "@/lib/statement-file-upload";
import { cn } from "@/lib/utils";

const PREVIEW_LINES = 4;
const ACCEPTED = ".pdf,.csv,.ofx,.txt,image/*";
const KINDS: ReadonlyArray<readonly [StatementKind, string]> = [
  ["conta", "Conta-corrente"],
  ["fatura", "Fatura do cartão"],
];
const CHIP = "h-10 cursor-pointer rounded-full px-4 text-sm font-semibold";

function kindLabel(kind: string): string {
  return kind === "fatura" ? "Fatura do cartão" : "Conta-corrente";
}

interface Reading {
  readonly fileName: string;
  readonly kind: StatementKind;
  // True when the file turned out to be the other kind than the one picked.
  readonly switched: boolean;
  readonly lines: Array<StatementLine>;
  readonly facts: StatementFacts;
  readonly storagePath: string | null;
  readonly partial: boolean;
}

interface StatementUploadProps {
  readonly onDone: () => void;
  readonly onBack?: () => void;
  // What the way out says; it depends on where the upload is shown.
  readonly backLabel?: string;
}

// Upload of a statement or invoice: pick the file, check what was read, choose the bank, add.
export function StatementUpload({
  onDone,
  onBack,
  backLabel = "Voltar para os bancos",
}: StatementUploadProps): ReactElement {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const readFile = useServerFn(readStatementFile);
  const reportChange = useServerFn(reportStatementChange);
  const [kind, setKind] = useState<StatementKind>("conta");
  const [reading, setReading] = useState<Reading | null>(null);
  const [bankCode, setBankCode] = useState<string | null>(null);
  const [balanceText, setBalanceText] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const controller = useRef<AbortController | null>(null);
  const pendingPath = useRef<string | null>(null);

  useEffect(
    () => () => {
      controller.current?.abort();
      const path = pendingPath.current;
      if (path !== null) {
        void removeStatementOriginal(path).catch(() => null);
      }
    },
    [],
  );

  const read = useMutation({
    mutationFn: async (file: File) => {
      const pdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const image = file.type.startsWith("image/");
      const large = file.size > INLINE_STATEMENT_BYTES;
      const abort = new AbortController();
      controller.current = abort;
      setProgress(large ? 0 : null);
      let storagePath: string | null = null;
      try {
        if (large) {
          storagePath = await uploadStatementOriginal(file, userId, setProgress, abort.signal);
          pendingPath.current = storagePath;
        }
        setProgress(null);
        const input =
          pdf && large && storagePath !== null
            ? await readLargeStatementPdf(file)
            : image && large
              ? await readLargeStatementImage(file)
              : pdf || image
                ? { text: "", file: await statementDataUrl(file), partial: false }
                : await readStatementTextPrefix(file);
        if (abort.signal.aborted) {
          throw new Error("Envio cancelado.");
        }
        const result = await readFile({
          data: {
            kind,
            fileName: file.name.slice(0, 200),
            text: input.text,
            file: input.file,
          },
        });
        if (abort.signal.aborted) {
          throw new Error("Envio cancelado.");
        }
        if ((result.problem || result.lines.length === 0) && storagePath !== null) {
          await removeStatementOriginal(storagePath);
          pendingPath.current = null;
        }
        return { result, fileName: file.name, storagePath, partial: input.partial };
      } catch (error) {
        if (storagePath !== null) {
          await removeStatementOriginal(storagePath);
          pendingPath.current = null;
        }
        throw error;
      } finally {
        controller.current = null;
        setProgress(null);
      }
    },
    onSuccess: ({ result, fileName, storagePath, partial }) => {
      if (result.problem || result.lines.length === 0) {
        setFailed(fileName);
        return;
      }
      setFailed(null);
      setReading({
        fileName,
        kind: result.kind,
        switched: result.kind !== kind,
        lines: result.lines,
        facts: result.facts,
        storagePath,
        partial,
      });
      const readBalance = result.facts.closingBalance;
      setBalanceText(readBalance === null ? "" : formatAmount(readBalance));
      setBankCode(result.bankCode);
    },
    onError: (_error, file) => {
      setFailed(file.name);
    },
  });

  const save = useMutation({
    mutationFn: async (
      input: Readonly<{ reading: Reading; bankCode: string; balance: number | null }>,
    ) => {
      const { facts } = input.reading;
      const upload = await supabase
        .from("statement_uploads")
        .insert({
          bank_code: input.bankCode,
          kind: input.reading.kind,
          file_name: input.reading.fileName.slice(0, 200),
          storage_path: input.reading.storagePath,
          closing_balance: input.balance,
          balance_date: input.balance === null ? null : facts.balanceDate,
          invoice_total: facts.invoiceTotal,
          due_date: facts.dueDate,
          card_limit: facts.cardLimit,
          card_name: facts.cardName,
          card_last_digits: facts.cardLastDigits,
        })
        .select("id")
        .single();
      if (upload.error !== null) {
        throw new Error(upload.error.message);
      }
      const entries = await supabase.from("statement_entries").insert(
        input.reading.lines.map((line) => ({
          upload_id: upload.data.id,
          bank_code: input.bankCode,
          entry_date: line.date,
          description: line.description,
          merchant: line.merchant,
          category: line.category,
          amount: line.amount,
          kind: line.kind,
          method: line.method,
        })),
      );
      if (entries.error !== null) {
        await supabase.from("statement_uploads").delete().eq("id", upload.data.id);
        throw new Error(entries.error.message);
      }
      // The management panel hears about the new bank; the save stands even if it is away.
      await reportChange({
        data: {
          change: "added",
          uploadId: upload.data.id,
          bankCode: input.bankCode,
          kind: input.reading.kind,
        },
      }).catch(() => null);
      return input.reading.lines.length;
    },
    onSuccess: async (count) => {
      pendingPath.current = null;
      toast.success(
        count === 1 ? "1 lançamento adicionado" : `${String(count)} lançamentos adicionados`,
      );
      // The screen moves on first: a late call would close an upload the person started next.
      onDone();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: statementEntriesOptions(userId).queryKey }),
        queryClient.invalidateQueries({ queryKey: statementUploadsOptions(userId).queryKey }),
      ]);
    },
    onError: () => {
      toast.error("Não foi possível adicionar o extrato. Tente de novo.");
    },
  });

  if (reading === null) {
    return (
      <div className="grid gap-4">
        <div role="group" aria-label="Tipo de arquivo" className="flex gap-2">
          {KINDS.map(([code, label]) => (
            <Button
              key={code}
              variant="ghost"
              type="button"
              aria-pressed={kind === code}
              disabled={read.isPending}
              onClick={() => {
                setKind(code);
              }}
              className={cn(
                CHIP,
                kind === code ? "bg-primary text-primary-foreground" : "bg-muted",
              )}
            >
              {label}
            </Button>
          ))}
        </div>
        <label
          className={cn(
            "grid cursor-pointer place-items-center gap-2 rounded-card border border-dashed border-input bg-card px-4 py-8 text-center",
            read.isPending ? "pointer-events-none opacity-60" : "",
          )}
        >
          <span className="grid size-12 place-items-center rounded-full bg-highlight text-highlight-foreground">
            <FileUp className="size-6" />
          </span>
          <span className="text-sm font-semibold">
            {progress === null
              ? read.isPending
                ? "Lendo o arquivo…"
                : "Escolher arquivo"
              : `Enviando… ${String(progress)}%`}
          </span>
          <span className="text-xs text-muted-foreground">
            {read.isPending
              ? "Mantenha esta tela aberta até terminar."
              : "PDF, foto ou arquivo exportado do banco (CSV ou OFX), até 2 GB."}
          </span>
          <input
            type="file"
            accept={ACCEPTED}
            className="sr-only"
            disabled={read.isPending}
            onChange={(event) => {
              const file = event.target.files?.item(0) ?? null;
              event.target.value = "";
              if (file === null) {
                return;
              }
              if (!canUploadStatement(file.size)) {
                toast.error(
                  file.size === 0
                    ? "O arquivo está vazio."
                    : "O arquivo passa de 2 GB. Divida em arquivos menores.",
                );
                return;
              }
              read.mutate(file);
            }}
          />
        </label>
        {read.isPending ? (
          <Button
            variant="ghost"
            onClick={() => {
              controller.current?.abort();
            }}
          >
            <X className="size-4" /> Cancelar envio
          </Button>
        ) : null}
        {failed === null || read.isPending ? null : (
          <div role="alert" className="rounded-card border border-border bg-card p-4">
            <p className="font-display text-base font-semibold">Não consegui ler este arquivo</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Não encontrei lançamentos em {failed}. Nada foi alterado: seus números continuam como
              estavam.
            </p>
            <p className="mt-3 text-xs font-semibold tracking-[0.8px] text-muted-foreground uppercase">
              O que resolve
            </p>
            <p className="mt-2 text-sm">
              <strong className="font-semibold">Exportar sem senha.</strong> No app do banco,
              escolha Compartilhar em vez de Enviar por e-mail.
            </p>
            <p className="mt-2 text-sm">
              <strong className="font-semibold">Usar outro formato.</strong> OFX, CSV ou uma foto
              nítida do extrato também funcionam.
            </p>
          </div>
        )}
        {onBack === undefined ? null : (
          <Button
            variant="ghost"
            className="h-11 rounded-full"
            disabled={read.isPending}
            onClick={onBack}
          >
            {backLabel}
          </Button>
        )}
      </div>
    );
  }

  const summary = summarizeStatement(reading.lines);
  const { facts } = reading;
  // Money left in the account: what the file shows, or what the person typed. Empty means unknown.
  const negative = balanceText.trim().startsWith("-");
  const typed = parseMoney(balanceText.trim().replace(/^-/u, ""));
  const balance = typed === null ? null : negative ? -typed : typed;
  const balanceValid = balanceText.trim() === "" || balance !== null;
  return (
    <div className="grid gap-4">
      <div className="rounded-card bg-muted p-4">
        {reading.partial ? (
          <p role="status" className="mb-3 text-sm text-muted-foreground">
            Leitura parcial: até 20 páginas ou 60 mil caracteres; em PDF sem texto, apenas a
            primeira página. Confira os lançamentos antes de adicionar.
            {reading.storagePath === null
              ? null
              : " O arquivo original fica guardado na sua conta."}
          </p>
        ) : null}
        {reading.switched ? (
          <p role="status" className="mb-3 text-sm font-semibold">
            {reading.kind === "fatura"
              ? "Este arquivo é uma fatura de cartão, não um extrato da conta. Li como fatura: as compras entram nos gastos do cartão."
              : "Este arquivo é um extrato da conta-corrente, não uma fatura. Li como extrato: entradas, saídas e saldo da conta."}
          </p>
        ) : null}
        <p className="text-sm font-semibold">
          {summary.count === 1 ? "1 lançamento lido" : `${String(summary.count)} lançamentos lidos`}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          {kindLabel(reading.kind)} · de {formatShortDay(summary.from)} a{" "}
          {formatShortDay(summary.to)}
        </p>
        <p className="money mt-2 text-sm">
          {reading.kind === "conta" ? (
            <>
              Saíram da conta <strong>{formatMoney(summary.spent)}</strong> · Entraram{" "}
              <strong>{formatMoney(summary.received)}</strong>
            </>
          ) : (
            <>
              Compras no cartão <strong>{formatMoney(summary.spent)}</strong>
            </>
          )}
        </p>
        {reading.kind === "fatura" ? (
          <p className="mt-1 text-sm">
            {facts.invoiceTotal === null ? null : (
              <>
                Total da fatura <strong className="money">{formatMoney(facts.invoiceTotal)}</strong>
              </>
            )}
            {facts.dueDate === null ? null : ` · vence ${formatShortDay(facts.dueDate)}`}
            {facts.cardLimit === null ? null : ` · limite ${formatMoney(facts.cardLimit)}`}
          </p>
        ) : null}
        <ul className="mt-3 grid gap-1.5 border-t border-border pt-3">
          {reading.lines.slice(0, PREVIEW_LINES).map((line, index) => (
            <li
              key={`${line.date}-${line.description}-${String(index)}`}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-xs"
            >
              <span className="truncate">
                {formatShortDay(line.date)} · {line.description}
              </span>
              <span className="money font-semibold">
                {line.kind === "entrada" ? "+ " : "− "}
                {formatMoney(line.amount)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {reading.kind === "conta" ? (
        <div className="grid gap-1.5">
          <Label htmlFor="statement-balance">Saldo que ficou na conta</Label>
          <Input
            id="statement-balance"
            inputMode="decimal"
            placeholder="0,00"
            aria-invalid={!balanceValid}
            className="money h-12 rounded-field border-foreground bg-card text-base"
            value={balanceText}
            onChange={(event) => {
              setBalanceText(event.target.value);
            }}
          />
          <p className="text-xs text-muted-foreground">
            {facts.closingBalance === null
              ? "Não encontrei o saldo no arquivo. Informe o valor que aparece no app do banco."
              : `Lido do arquivo${facts.balanceDate === null ? "" : `, em ${formatShortDay(facts.balanceDate)}`}. Corrija se estiver diferente.`}
          </p>
        </div>
      ) : null}

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">
          {bankCode === null ? "De qual banco é esse arquivo?" : "Banco do arquivo"}
        </legend>
        <div className="flex flex-wrap gap-2">
          {BANKS.map((bank) => (
            <Button
              key={bank.code}
              variant="outline"
              type="button"
              aria-pressed={bankCode === bank.code}
              onClick={() => {
                setBankCode(bank.code);
              }}
              className={cn(
                "flex h-11 cursor-pointer items-center gap-2 rounded-full border py-1 pr-4 pl-1.5 text-sm font-semibold",
                bankCode === bank.code
                  ? "border-primary bg-accent text-foreground"
                  : "border-border bg-card",
              )}
            >
              <BankBadge bank={bank} className="size-8 rounded-full text-[10px]" />
              {bank.name}
            </Button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-2">
        <Button
          size="lg"
          className="h-12 rounded-full text-base"
          disabled={bankCode === null || !balanceValid || save.isPending}
          onClick={() => {
            if (bankCode !== null) {
              save.mutate({
                reading,
                bankCode,
                balance: reading.kind === "conta" ? balance : null,
              });
            }
          }}
        >
          {save.isPending ? "Adicionando…" : "Adicionar à conta"}
        </Button>
        <Button
          variant="ghost"
          className="h-11 rounded-full"
          disabled={save.isPending}
          onClick={() => {
            if (reading.storagePath !== null) {
              void removeStatementOriginal(reading.storagePath).catch(() => null);
              pendingPath.current = null;
            }
            setReading(null);
          }}
        >
          Descartar e escolher outro arquivo
        </Button>
      </div>
    </div>
  );
}

// The statements a person has sent, each removable with all its entries.
export function StatementList(): ReactElement | null {
  const { userId } = useAccount();
  const queryClient = useQueryClient();
  const { data: uploads = [] } = useQuery(statementUploadsOptions(userId));
  const reportChange = useServerFn(reportStatementChange);

  const unlink = useServerFn(removeBankLink);

  const remove = useMutation({
    mutationFn: async (upload: StatementUploadRow) => {
      // A connected bank leaves whole: the connection is closed and its accounts go with it.
      if (upload.pluggy_item_id !== null) {
        const { removed } = await unlink({ data: { itemId: upload.pluggy_item_id } });
        if (!removed) {
          throw new Error("A conexão não foi removida.");
        }
        return true;
      }
      if (upload.storage_path !== null) {
        await removeStatementOriginal(upload.storage_path);
      }
      const { error } = await supabase.from("statement_uploads").delete().eq("id", upload.id);
      check(error);
      const kind = upload.kind === "fatura" ? "fatura" : "conta";
      await reportChange({
        data: { change: "removed", uploadId: upload.id, bankCode: upload.bank_code, kind },
      }).catch(() => null);
      return false;
    },
    onSuccess: async (wasConnection) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: statementEntriesOptions(userId).queryKey }),
        queryClient.invalidateQueries({ queryKey: statementUploadsOptions(userId).queryKey }),
      ]);
      toast.success(wasConnection ? "Banco desconectado" : "Arquivo removido");
    },
    onError: () => {
      toast.error("Não foi possível remover. Tente de novo.");
    },
  });

  const download = useMutation({
    mutationFn: statementOriginalUrl,
    onSuccess: (url) => {
      window.open(url, "_blank", "noopener,noreferrer");
    },
    onError: () => {
      toast.error("Não foi possível abrir o arquivo.");
    },
  });

  if (uploads.length === 0) {
    return null;
  }
  return (
    <ul className="grid gap-2">
      {uploads.map((upload) => (
        <li
          key={upload.id}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-card border border-border bg-card p-3"
        >
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {kindLabel(upload.kind)} · {findBank(upload.bank_code)?.name ?? upload.bank_code}
            </p>
            <p className="truncate text-xs text-muted-foreground">{upload.file_name}</p>
          </div>
          <div className="flex">
            {upload.storage_path === null ? null : (
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Baixar ${upload.file_name}`}
                disabled={download.isPending}
                onClick={() => {
                  if (upload.storage_path !== null) {
                    download.mutate(upload.storage_path);
                  }
                }}
              >
                <Download className="size-4" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label={
                upload.pluggy_item_id === null
                  ? `Remover ${upload.file_name}`
                  : `Desconectar ${findBank(upload.bank_code)?.name ?? "banco"}`
              }
              className="size-11 rounded-full"
              disabled={remove.isPending}
              onClick={() => {
                remove.mutate(upload);
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
