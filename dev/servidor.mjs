/**
 * npm install && npm run dev   (dentro de dev/)
 *
 * Serve o site em http://localhost:4310 com banco e funcoes locais. Os dados
 * vivem na memoria: reiniciou, voltou ao exemplo de dados-exemplo.mjs.
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
import { CATEGORIAS, COMPRA_SEM_ACESSO, CONTAS, FORNECEDORES, SEGREDOS } from "./dados-exemplo.mjs";
import { criarSupabaseLocal } from "./supabase-local.mjs";

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
};
const RAIZ = new URL("../", import.meta.url);

export async function iniciar(porta = 4310) {
  const url = `http://localhost:${porta}`;
  const local = await criarSupabaseLocal(url, SEGREDOS);

  for (const c of CONTAS) await local.criarConta(c);
  for (const [i, nome] of CATEGORIAS.entries()) {
    await local.db.query("insert into public.categorias (chave, nome, ordem) values ($1, $2, $3)", [
      nome.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase(), nome, i + 1,
    ]);
  }
  for (const f of FORNECEDORES) {
    await local.db.query(
      "insert into public.fornecedores (nome, categoria, telefone, instagram, cidade, estado, observacoes) values ($1,$2,$3,$4,$5,$6,$7)",
      [f.nome, f.categoria, f.telefone, f.instagram, f.cidade, f.estado, f.observacoes],
    );
  }

  // Contato do upsell "assessor" (numero de mentira; o real so no banco do ar).
  await local.db.query("insert into public.extras (chave, nome, telefone) values ('assessor', 'Assessora Teste', '11900000000')");

  const servidor = createServer(async (pedido, saida) => {
    try {
      const caminho = new URL(pedido.url, url).pathname;
      let resposta;
      if (/^\/(auth|rest|functions)\/v1\//.test(caminho)) {
        const partes = [];
        for await (const b of pedido) partes.push(b);
        resposta = await local.atender(new Request(url + pedido.url, {
          method: pedido.method, headers: pedido.headers,
          body: partes.length ? Buffer.concat(partes) : undefined,
        }));
      } else {
        const arquivo = caminho === "/" ? "/index.html" : caminho;
        // So o que vai para o ar: paginas da raiz, css/, js/ e img/.
        const publico = /^\/(?:(?:css|js|img)\/)?[\w-]+(?:\.[\w-]+)*\.\w+$/.test(arquivo) && TIPOS[extname(arquivo)];
        const corpo = publico ? await readFile(new URL("." + arquivo, RAIZ)).catch(() => null) : null;
        resposta = corpo
          ? new Response(corpo, { headers: { "Content-Type": TIPOS[extname(arquivo)], "Cache-Control": "no-store" } })
          : new Response("nao encontrado", { status: 404 });
      }
      saida.writeHead(resposta.status, Object.fromEntries(resposta.headers));
      saida.end(Buffer.from(await resposta.arrayBuffer()));
    } catch (e) {
      console.error(e);
      if (!saida.headersSent) saida.writeHead(500);
      saida.end();
    }
  });
  await new Promise((ok) => servidor.listen(porta, "127.0.0.1", ok));

  // Entra pela porta da frente, pelo mesmo postback que a PerfectPay manda.
  await venderTeste(url, { ...COMPRA_SEM_ACESSO, codigo: "PPTESTE001" });
  return { url, local, fechar: () => new Promise((ok) => servidor.close(ok)) };
}

export function venderTeste(url, { email, cpf, codigo, status = 2, token = SEGREDOS.PERFECTPAY_TOKEN, produto = "Lista de fornecedores" }) {
  return fetch(`${url}/functions/v1/perfectpay`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      token, code: codigo, sale_status_enum: status, sale_status_detail: "teste", sale_amount: 497,
      product: { name: produto, code: "PPTESTE" },
      customer: { email, identification_number: cpf },
    }),
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replaceAll("\\", "/").split("/").pop())) {
  const { url } = await iniciar(Number(process.env.PORT) || 4310);
  console.log(`\nO.N Conceito local: ${url}\nContas de teste em dev/dados-exemplo.mjs\n`);
}
