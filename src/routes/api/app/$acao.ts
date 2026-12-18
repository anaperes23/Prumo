// Porta do app do iPhone para as ações que precisam do servidor. O app manda o token da sessão
// no cabeçalho Authorization (Bearer) e o corpo { data }; cada ação é a mesma função de servidor
// que o site usa, com o mesmo middleware (requireSupabaseAuth) conferindo quem é a pessoa.
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

import { decideAgentProposal, sendToAgent } from "@/lib/data/agent.functions";
import {
  createConnectToken,
  disconnectItem,
  refreshItem,
  registerItem,
  syncMyBanks,
} from "@/lib/data/banks.functions";
import {
  acceptTerms,
  checkSignupField,
  deleteAccount,
  finishOnboarding,
  saveContact,
  saveCpf,
} from "@/lib/data/profile.functions";
import {
  cancelShareRequest,
  decideShare,
  requestShare,
  revokeGrant,
  updateGrant,
} from "@/lib/data/sharing.functions";
import { recategorize } from "@/lib/data/transactions.functions";

const MAXIMUM_BODY = 100_000;

// O corpo é { data }, com o mesmo formato que o site manda para cada função; cada função
// confere o seu "data" com o próprio schema.
const bodySchema = z.object({ data: z.json().optional() });
type Payload = z.infer<typeof bodySchema>["data"];

async function readPayload(request: Request): Promise<Payload> {
  const text = await request.text();
  if (text.length > MAXIMUM_BODY) {
    throw new Error("Corpo grande demais.");
  }
  const parsed = bodySchema.safeParse(text === "" ? {} : JSON.parse(text));
  if (!parsed.success) {
    throw new Error("Corpo inválido.");
  }
  return parsed.data.data ?? {};
}

async function run(action: string, data: Payload): Promise<Response | null> {
  switch (action) {
    case "agente":
      return Response.json({ result: await sendToAgent({ data }) });
    case "agente-decidir":
      return Response.json({ result: await decideAgentProposal({ data }) });
    case "banco-token":
      return Response.json({ result: await createConnectToken({ data }) });
    case "banco-registrar":
      return Response.json({ result: await registerItem({ data }) });
    case "banco-atualizar":
      return Response.json({ result: await refreshItem({ data }) });
    case "banco-sincronizar":
      return Response.json({ result: await syncMyBanks({ data }) });
    case "banco-desconectar":
      return Response.json({ result: await disconnectItem({ data }) });
    case "recategorizar":
      return Response.json({ result: await recategorize({ data }) });
    case "cadastro-cpf":
      return Response.json({ result: await saveCpf({ data }) });
    case "cadastro-conferir":
      return Response.json({ result: await checkSignupField({ data }) });
    case "cadastro-contato":
      return Response.json({ result: await saveContact({ data }) });
    case "cadastro-termos":
      return Response.json({ result: await acceptTerms({ data }) });
    case "cadastro-concluir":
      return Response.json({ result: await finishOnboarding() });
    case "conta-excluir":
      return Response.json({ result: await deleteAccount() });
    case "compartilhar-pedir":
      return Response.json({ result: await requestShare({ data }) });
    case "compartilhar-decidir":
      return Response.json({ result: await decideShare({ data }) });
    case "compartilhar-permissoes":
      return Response.json({ result: await updateGrant({ data }) });
    case "compartilhar-encerrar":
      return Response.json({ result: await revokeGrant({ data }) });
    case "compartilhar-cancelar":
      return Response.json({ result: await cancelShareRequest({ data }) });
    default:
      return null;
  }
}

export const Route = createFileRoute("/api/app/$acao")({
  server: {
    handlers: {
      POST: async ({ request, params }) => {
        // Só a conferência de CPF, e-mail e celular do cadastro vem antes de existir login.
        if (params.acao !== "cadastro-conferir" && request.headers.get("authorization") === null) {
          return Response.json({ error: "Sem login." }, { status: 401 });
        }
        try {
          const answer = await run(params.acao, await readPayload(request));
          return answer ?? Response.json({ error: "Ação desconhecida." }, { status: 404 });
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          const status = message.startsWith("Unauthorized") ? 401 : 400;
          return Response.json({ error: "Não deu certo agora." }, { status });
        }
      },
    },
  },
});
