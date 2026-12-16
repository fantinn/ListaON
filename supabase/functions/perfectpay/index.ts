/**
 * Recebe o postback de venda da PerfectPay.
 *
 * verify_jwt fica desligado de proposito: quem chama e a PerfectPay, que
 * nao tem JWT do Supabase. A conferencia e feita aqui dentro, comparando o
 * campo `token` do corpo com o segredo PERFECTPAY_TOKEN.
 *
 * PENDENTE: a documentacao avisa que esse token e um identificador estatico e
 * recomenda validar tambem o cabecalho X-Webhook-Signature com o "Signing
 * secret" do webhook, mas nao publica o algoritmo. Confirmar com o suporte
 * deles antes de ligar: validar errado recusaria venda boa.
 *
 * Comportamento:
 *   - registra/atualiza a compra na tabela `compras` (sempre);
 *   - em reembolso ou chargeback, desativa o membro daquele e-mail, a nao ser
 *     que ele tenha outra compra aprovada;
 *   - em compra nova de quem tinha sido reembolsado, reativa.
 *
 * A criacao de conta NAO acontece aqui: quem cria e a pagina de ativacao,
 * onde o comprador confirma e-mail e CPF. Assim uma venda com e-mail errado
 * nao vira conta orfa, e nao dependemos de enviar e-mail.
 *
 * Segredos (nunca commitar), com `supabase secrets set`:
 *   PERFECTPAY_TOKEN    token do webhook de vendas
 *   CPF_SEGREDO         chave do HMAC do CPF/CNPJ (ver _shared/documento.ts)
 *   PERFECTPAY_PRODUTO  opcional: codigo do produto. Com ele, vendas de outros
 *                       produtos da mesma conta sao ignoradas.
 * Publicar: supabase functions deploy perfectpay
 */

import { createClient } from "jsr:@supabase/supabase-js@2";
import { hashDocumento } from "../_shared/documento.ts";

// Codigos da documentacao da PerfectPay (app.perfectpay.com.br/docs/api).
// Ela diz que ja manda normalizado; repetir aqui protege se um escapar.
const APROVADO = 2;
const CANCELADO = 6;
const NORMALIZAR: Record<number, number> = {
  8: APROVADO, // authorized
  10: APROVADO, // completed: venda que passou da garantia, NAO e cancelamento
  11: CANCELADO, // checkout_error
  17: 9, // pre_chargeback
  18: 7, // pre_refunded
  19: 7, // med (devolucao de Pix)
  20: 7, // pre_med
};
const DEVOLVIDO = new Set([7, 9]); // refunded, charged_back

function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/** Compara sem vazar o tempo de comparacao. */
function igualSeguro(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

/**
 * Insiste numa escrita antes de desistir.
 *
 * Nao e precaucao teorica: em 12/09/2026 uma aprovacao real se perdeu aqui.
 * O banco devolveu 504 na gravacao, a funcao respondeu 500, e a PerfectPay
 * nao reenviou o postback. A venda ficou "pending" para sempre e o
 * comprador nunca conseguiu liberar o acesso - dinheiro entrou, produto
 * nao saiu, e nada avisou.
 */
async function insistir<T extends { error: { message: string } | null }>(
  acao: () => PromiseLike<T>,
  oque: string,
  tentativas = 3,
): Promise<T> {
  let ultimo!: T;
  for (let i = 0; i < tentativas; i++) {
    ultimo = await acao();
    if (!ultimo.error) return ultimo;
    console.warn(`${oque}: tentativa ${i + 1}/${tentativas} falhou -`, ultimo.error.message);
    if (i < tentativas - 1) await new Promise((r) => setTimeout(r, 600 * (i + 1)));
  }
  return ultimo;
}

/**
 * O que vai para a coluna payload: o postback serve para diagnosticar
 * mapeamento, mas o token e o documento do comprador nao podem ficar em claro.
 */
function semSegredos(corpo: Record<string, unknown>) {
  const { token: _token, ...resto } = corpo;
  const cliente = { ...((resto.customer ?? {}) as Record<string, unknown>) };
  if (cliente.identification_number) cliente.identification_number = "(removido)";
  return { ...resto, customer: cliente };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "metodo nao permitido" }, 405);

  const segredo = Deno.env.get("PERFECTPAY_TOKEN");
  if (!segredo || !Deno.env.get("CPF_SEGREDO")) {
    // Falha fechada: sem segredo configurado, nao processa nada.
    console.error("faltam PERFECTPAY_TOKEN ou CPF_SEGREDO");
    return json({ erro: "nao configurado" }, 503);
  }

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return json({ erro: "corpo invalido" }, 400);
  }

  const token = String(corpo.token ?? "");
  if (!igualSeguro(token, segredo)) {
    console.warn("postback recusado: token nao confere");
    return json({ erro: "nao autorizado" }, 401);
  }

  const soProduto = Deno.env.get("PERFECTPAY_PRODUTO");
  const codigoProduto = String((corpo.product as Record<string, unknown>)?.code ?? "");
  if (soProduto && codigoProduto !== soProduto) {
    return json({ ok: true, ignorado: "outro produto" });
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );

  const cliente = (corpo.customer ?? {}) as Record<string, string>;
  const produto = (corpo.product ?? {}) as Record<string, string>;
  const email = String(cliente.email ?? "").trim().toLowerCase();
  const recebido = Number(corpo.sale_status_enum ?? 0);
  const status = NORMALIZAR[recebido] ?? recebido;
  const codigo = String(corpo.code ?? corpo.sale_code ?? "") || null;

  if (!email) {
    // Registra mesmo assim: serve para diagnosticar o mapeamento.
    await supabase.from("compras").insert({
      email: "(sem email no payload)",
      status_enum: status,
      payload: semSegredos(corpo),
    });
    return json({ ok: true, aviso: "payload sem customer.email" });
  }

  const registro = {
    email,
    documento_hash: await hashDocumento(String(cliente.identification_number ?? "")),
    codigo_venda: codigo,
    status_enum: status,
    status_texto: String(corpo.sale_status_detail ?? ""),
    produto: String(produto.name ?? ""),
    valor: Number(corpo.sale_amount ?? 0) || null,
    payload: semSegredos(corpo),
    atualizado_em: new Date().toISOString(),
  };

  // onConflict no codigo da venda: a PerfectPay reenvia o mesmo postback a
  // cada mudanca de status, e nao pode virar linha nova toda vez.
  const gravar = () =>
    codigo
      ? supabase.from("compras").upsert(registro, { onConflict: "codigo_venda" })
      : supabase.from("compras").insert(registro);

  // Cancelar so tira acesso se ESTA venda chegou a ser aprovada: um Pix que
  // venceu sem pagar nao pode bloquear quem ja e comprador.
  let eraAprovada = false;
  if (status === CANCELADO && codigo) {
    const { data: antes } = await supabase
      .from("compras")
      .select("status_enum")
      .eq("codigo_venda", codigo)
      .maybeSingle();
    eraAprovada = antes?.status_enum === APROVADO;
  }

  const { error } = await insistir(gravar, "gravar compra");

  if (error) {
    console.error("falha ao gravar compra:", error.message);
    return json({ erro: "falha ao gravar" }, 500);
  }

  // Reembolso/chargeback tira o acesso de quem ja ativou. Tambem insiste:
  // perder uma revogacao e pior que perder uma aprovacao - quem pediu
  // reembolso continuaria com a lista.
  if (DEVOLVIDO.has(status) || eraAprovada) {
    const { data: outras } = await supabase
      .from("compras")
      .select("id")
      .eq("email", email)
      .eq("status_enum", APROVADO);

    if (!outras?.length) {
      const revogar = () =>
        supabase
          .from("membros")
          .update({
            ativo: false,
            desativado_em: new Date().toISOString(),
            motivo_desativacao: `venda ${codigo ?? ""} devolvida ou contestada`,
            bloqueado_pela_venda: codigo,
          })
          .eq("email", email)
          .eq("ativo", true)
          .eq("admin", false);

      const { error: erroRevoga } = await insistir(revogar, "revogar acesso");
      if (erroRevoga) {
        console.error("falha ao revogar:", erroRevoga.message);
        return json({ erro: "falha ao revogar" }, 500);
      }
    }
  }

  // Comprou de novo depois de um reembolso: volta a entrar. So desfaz
  // bloqueio automatico, e so se a venda for outra - bloqueio feito pelo
  // admin (bloqueado_pela_venda nulo) continua valendo.
  if (status === APROVADO && codigo) {
    const reativar = () =>
      supabase
        .from("membros")
        .update({
          ativo: true,
          desativado_em: null,
          motivo_desativacao: null,
          bloqueado_pela_venda: null,
        })
        .eq("email", email)
        .eq("ativo", false)
        .neq("bloqueado_pela_venda", codigo);

    const { error: erroReativa } = await insistir(reativar, "reativar acesso");
    if (erroReativa) console.error("falha ao reativar:", erroReativa.message);
  }

  return json({ ok: true, status, liberado: status === APROVADO });
});
