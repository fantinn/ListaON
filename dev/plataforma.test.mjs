import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { COMPRA_SEM_ACESSO, CONTAS, FORNECEDORES } from "./dados-exemplo.mjs";
import { iniciar, venderTeste } from "./servidor.mjs";

let s;
before(async () => { s = await iniciar(4399); });
after(() => s.fechar());

const cliente = () => createClient(s.url, "publica", { auth: { persistSession: false, autoRefreshToken: false } });
async function entrar(email, password) {
  const c = cliente();
  const { error } = await c.auth.signInWithPassword({ email, password });
  assert.equal(error, null, error?.message);
  return c;
}
let ipSeguinte = 1;
const ativar = (corpo, ip = `10.0.0.${ipSeguinte++}`) =>
  fetch(`${s.url}/functions/v1/ativar`, { method: "POST", headers: { "x-forwarded-for": ip }, body: JSON.stringify(corpo) });
const [ADMIN, COMPRADOR] = CONTAS;
const lerLista = async (c) => (await c.from("fornecedores").select("id, ativo")).data ?? [];

test("quem nao entrou nao le nada", async () => {
  for (const t of ["fornecedores", "categorias", "membros", "compras", "tentativas_ativacao"]) {
    const { data } = await cliente().from(t).select("*");
    assert.ok(!data?.length, t);
  }
});

test("comprador le a lista mas nao escreve nem vira admin", async () => {
  const c = await entrar(COMPRADOR.email, COMPRADOR.senha);
  assert.equal((await lerLista(c)).length, FORNECEDORES.length);
  assert.ok((await c.from("fornecedores").insert({ nome: "intruso" })).error);
  assert.ok((await c.from("membros").update({ admin: true }).eq("email", COMPRADOR.email)).error);
  assert.ok((await c.from("compras").select("*")).error);
  const { data } = await c.from("fornecedores").delete().eq("nome", FORNECEDORES[0].nome).select();
  assert.equal(data.length, 0);
  assert.ok((await c.functions.invoke("criar-membro", { body: { email: "x@x.com" } })).error);
  assert.ok((await c.functions.invoke("gerenciar-membros", { body: { acao: "vendas" } })).error);
});

test("fornecedor oculto some so para o comprador", async () => {
  const a = await entrar(ADMIN.email, ADMIN.senha);
  const c = await entrar(COMPRADOR.email, COMPRADOR.senha);
  const { data: f } = await a.from("fornecedores").insert({ nome: "Oculto", ativo: false }).select().single();
  assert.ok(!(await lerLista(c)).some((x) => x.id === f.id));
  assert.ok((await lerLista(a)).some((x) => x.id === f.id));
  await a.from("fornecedores").delete().eq("id", f.id);
});

test("contato do assessor so sai para quem comprou o upsell", async () => {
  const anonimo = await cliente().rpc("contato_assessor");
  assert.ok(anonimo.error || !anonimo.data?.length, "visitante");
  assert.ok((await cliente().from("extras").select("*")).data?.length !== 1, "tabela fechada");

  const c = await entrar(COMPRADOR.email, COMPRADOR.senha);
  assert.deepEqual((await c.rpc("contato_assessor")).data, [], "sem upsell");
  assert.ok(!(await c.from("extras").select("*")).data?.length, "comprador nao le a tabela");

  await venderTeste(s.url, { email: COMPRADOR.email, cpf: "52998224725", codigo: "PPUPSELL1", produto: "Contato do assessor" });
  const { data } = await c.rpc("contato_assessor");
  assert.equal(data?.[0]?.telefone, "11900000000", "com upsell");

  const a = await entrar(ADMIN.email, ADMIN.senha);
  assert.equal((await a.rpc("contato_assessor")).data?.length, 1, "admin");
});

test("seguidores: todos leem, so admin muda", async () => {
  const ler = async (c) => (await c.from("site_config").select("valor").eq("chave", "seguidores")).data?.[0]?.valor;
  assert.equal(await ler(cliente()), "15900", "visitante le");
  assert.ok((await cliente().from("site_config").upsert({ chave: "seguidores", valor: "1" }, { onConflict: "chave" })).error, "visitante nao muda");
  const c = await entrar(COMPRADOR.email, COMPRADOR.senha);
  assert.ok((await c.from("site_config").upsert({ chave: "seguidores", valor: "1" }, { onConflict: "chave" })).error, "comprador nao muda");
  const a = await entrar(ADMIN.email, ADMIN.senha);
  assert.equal((await a.from("site_config").upsert({ chave: "seguidores", valor: "16200" }, { onConflict: "chave" })).error, null, "admin muda");
  assert.equal(await ler(cliente()), "16200");
  await a.from("site_config").upsert({ chave: "seguidores", valor: "15900" }, { onConflict: "chave" });
});

test("postback sem token certo e recusado", async () => {
  assert.equal((await venderTeste(s.url, { email: "a@a.com", cpf: "12345678901", codigo: "X", token: "errado" })).status, 401);
});

test("postback nao guarda token nem CPF em claro", async () => {
  const { rows } = await s.local.db.query("select * from public.compras");
  const tudo = JSON.stringify(rows);
  assert.ok(rows.length && !tudo.includes("token-de-teste") && !tudo.includes("11122233396") && !tudo.includes(COMPRA_SEM_ACESSO.cpf));
});

test("compra, ativacao, reembolso e nova compra", async () => {
  const { email, cpf } = COMPRA_SEM_ACESSO;
  const senha = "minha-senha-9";
  assert.equal((await ativar({ email, documento: "00000000000", senha })).status, 404);
  assert.equal((await ativar({ email, documento: cpf, senha: "fraca" })).status, 400);
  assert.equal((await ativar({ email, documento: cpf, senha })).status, 200);
  const c = await entrar(email, senha);
  assert.equal((await lerLista(c)).length, FORNECEDORES.length);

  await venderTeste(s.url, { email, cpf, codigo: "PPTESTE001", status: 7 });
  assert.equal((await lerLista(c)).length, 0, "reembolso corta na hora, com a sessao aberta");
  await venderTeste(s.url, { email, cpf, codigo: "PPTESTE001", status: 2 });
  assert.equal((await lerLista(c)).length, 0, "reenvio da venda reembolsada nao reativa");
  await venderTeste(s.url, { email, cpf, codigo: "PPTESTE002" });
  assert.equal((await lerLista(c)).length, FORNECEDORES.length, "compra nova reativa");
});

test("CNPJ ativa; venda concluida mantem; Pix vencido nao bloqueia", async () => {
  const email = "loja@teste.local", cpf = "12.345.678/0001-95", senha = "senha-loja-1";
  await venderTeste(s.url, { email, cpf, codigo: "PPCNPJ1" });
  assert.equal((await ativar({ email, documento: "12345678000195", senha })).status, 200);
  const c = await entrar(email, senha);
  await venderTeste(s.url, { email, cpf, codigo: "PPCNPJ1", status: 10 });
  await venderTeste(s.url, { email, cpf, codigo: "PPCNPJ2", status: 1 });
  await venderTeste(s.url, { email, cpf, codigo: "PPCNPJ2", status: 6 });
  assert.equal((await lerLista(c)).length, FORNECEDORES.length);
  await venderTeste(s.url, { email, cpf, codigo: "PPCNPJ1", status: 6 });
  assert.equal((await lerLista(c)).length, 0);
});

test("ativacao trava depois de 4 erros do mesmo lugar", async () => {
  const chute = () => ativar({ email: "x@x.com", documento: "12345678901", senha: "abcdef-1" }, "9.9.9.9");
  for (let i = 0; i < 4; i++) assert.equal((await chute()).status, 404);
  assert.equal((await chute()).status, 429);
});

test("painel cria, bloqueia, redefine e exclui comprador", async () => {
  const a = await entrar(ADMIN.email, ADMIN.senha);
  const fazer = async (f, body) => {
    const { data, error } = await a.functions.invoke(f, { body });
    assert.equal(error, null);
    return data;
  };
  const email = "manual@teste.local";
  const { senha } = await fazer("criar-membro", { email });
  const c = await entrar(email, senha);
  assert.ok((await lerLista(c)).length);
  await fazer("gerenciar-membros", { acao: "alternar", email });
  assert.equal((await lerLista(c)).length, 0);
  await fazer("gerenciar-membros", { acao: "alternar", email });
  const nova = await fazer("gerenciar-membros", { acao: "redefinir-senha", email });
  await entrar(email, nova.senha);
  await fazer("gerenciar-membros", { acao: "excluir", email });
  assert.ok((await cliente().auth.signInWithPassword({ email, password: nova.senha })).error);
  const { vendas } = await fazer("gerenciar-membros", { acao: "vendas" });
  assert.ok(vendas.length && !("payload" in vendas[0]) && !("documento_hash" in vendas[0]));
});
