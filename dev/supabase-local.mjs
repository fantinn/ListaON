/**
 * Um Supabase em miniatura, so para desenvolvimento e teste.
 *
 * O banco e Postgres de verdade (PGlite) rodando a MESMA migration de
 * producao, com RLS; as Edge Functions sao os MESMOS arquivos de
 * supabase/functions. O que e imitado aqui e so a casca: o login (GoTrue) e a
 * traducao de URL para SQL (PostgREST), restrita ao que o site usa.
 */
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { PGlite } from "@electric-sql/pglite";

const RAIZ = new URL("../", import.meta.url);
const CHAVE_JWT = randomBytes(32);
export const CHAVE_SERVICO = "servico-" + randomUUID();

const json = (status, corpo, extra = {}) =>
  new Response(corpo === null ? null : JSON.stringify(corpo), {
    status, headers: { "Content-Type": "application/json", ...extra },
  });

// --- Tokens e senhas ------------------------------------------------------

const b64 = (v) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");
const assinar = (t) => createHmac("sha256", CHAVE_JWT).update(t).digest("base64url");

function criarToken(id, email) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const t = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: id, email, role: "authenticated", aud: "authenticated", exp })}`;
  return { token: `${t}.${assinar(t)}`, exp };
}
function lerToken(req) {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (token === CHAVE_SERVICO) return { role: "service_role" };
  const [a, b, c] = token.split(".");
  if (!c || assinar(`${a}.${b}`) !== c) return null;
  const dados = JSON.parse(Buffer.from(b, "base64url"));
  return dados.exp > Date.now() / 1000 ? dados : null;
}
function guardarSenha(senha, sal = randomBytes(16).toString("hex")) {
  return sal + ":" + scryptSync(senha, sal, 32).toString("hex");
}
function senhaConfere(senha, guardada) {
  return timingSafeEqual(Buffer.from(guardarSenha(senha, guardada.split(":")[0])), Buffer.from(guardada));
}

export async function criarSupabaseLocal(url, segredos) {
  const db = new PGlite();
  // Propositalmente SEM grants automaticos em public: se a migration esquecer
  // algum, quebra aqui antes de quebrar em producao.
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique not null, senha text not null, criado_em timestamptz default now());
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated, service_role;
  `);
  const pasta = new URL("supabase/migrations/", RAIZ);
  for (const nome of readdirSync(pasta).sort()) await db.exec(readFileSync(new URL(nome, pasta), "utf8"));

  // --- Login --------------------------------------------------------------

  const usuario = (u) => ({
    id: u.id, email: u.email, aud: "authenticated", role: "authenticated",
    app_metadata: {}, user_metadata: {}, created_at: u.criado_em,
  });
  const renovacoes = new Map();

  function sessao(u) {
    const { token, exp } = criarToken(u.id, u.email);
    const refresh_token = randomUUID();
    renovacoes.set(refresh_token, u.id);
    return json(200, { access_token: token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token, user: usuario(u) });
  }

  async function auth(req, caminho, busca) {
    const corpo = ["POST", "PUT"].includes(req.method) ? await req.json().catch(() => ({})) : {};
    const quem = lerToken(req);

    if (caminho === "token") {
      let achado;
      if (busca.get("grant_type") === "password") {
        achado = (await db.query("select * from auth.users where email = $1", [corpo.email])).rows[0];
        if (!achado || !senhaConfere(corpo.password, achado.senha)) achado = null;
      } else {
        const id = renovacoes.get(corpo.refresh_token);
        achado = id && (await db.query("select * from auth.users where id = $1", [id])).rows[0];
      }
      return achado ? sessao(achado) : json(400, { code: "invalid_credentials", msg: "Invalid login credentials" });
    }
    if (caminho === "logout") return new Response(null, { status: 204 });
    if (caminho === "user") {
      const u = quem?.sub && (await db.query("select * from auth.users where id = $1", [quem.sub])).rows[0];
      return u ? json(200, usuario(u)) : json(403, { code: "bad_jwt", msg: "invalid token" });
    }
    if (caminho.startsWith("admin/users")) {
      if (quem?.role !== "service_role") return json(403, { msg: "not admin" });
      const id = caminho.split("/")[2];
      if (req.method === "POST") {
        try {
          const r = await db.query("insert into auth.users (email, senha) values ($1, $2) returning *", [corpo.email, guardarSenha(corpo.password)]);
          return json(200, usuario(r.rows[0]));
        } catch {
          return json(422, { code: "email_exists", msg: "A user with this email address has already been registered" });
        }
      }
      if (req.method === "GET") {
        const u = (await db.query("select * from auth.users where id = $1", [id])).rows[0];
        return u ? json(200, usuario(u)) : json(404, { code: "user_not_found", msg: "User not found" });
      }
      if (req.method === "PUT") {
        const r = await db.query("update auth.users set senha = $2 where id = $1 returning *", [id, guardarSenha(corpo.password)]);
        return json(200, usuario(r.rows[0]));
      }
      if (req.method === "DELETE") {
        await db.query("delete from auth.users where id = $1", [id]);
        return json(200, {});
      }
    }
    return json(404, { msg: `rota de auth nao imitada: ${req.method} ${caminho}` });
  }

  // --- Dados ----------------------------------------------------------------

  const nome = (s) => {
    if (!/^[a-z_]+$/.test(s)) throw new Error("nome invalido: " + s);
    return `"${s}"`;
  };

  async function dados(req, tabela, busca) {
    const quem = lerToken(req);
    const papel = quem?.role ?? "anon";
    const params = [];
    const p = (v) => `$${params.push(v !== null && typeof v === "object" ? JSON.stringify(v) : v)}`;

    // Literal sem tipo, como o PostgREST faz: o Postgres converte sozinho.
    const literal = (v) => `'${v.replaceAll("'", "''")}'`;
    const filtros = [];
    const OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };
    for (const [coluna, bruto] of busca) {
      if (["select", "order", "limit", "on_conflict", "columns"].includes(coluna)) continue;
      const corte = bruto.indexOf(".");
      const op = bruto.slice(0, corte), valor = bruto.slice(corte + 1);
      if (op === "in") {
        const itens = valor.slice(1, -1).split(",").map((v) => literal(v.replace(/^"|"$/g, "")));
        filtros.push(`${nome(coluna)} in (${itens.join(",")})`);
      } else if (OPS[op]) filtros.push(`${nome(coluna)} ${OPS[op]} ${literal(valor)}`);
      else throw new Error("filtro nao imitado: " + bruto);
    }
    const onde = () => (filtros.length ? " where " + filtros.join(" and ") : "");
    const colunas = (busca.get("select") ?? "*").split(",").map((c) => (c.trim() === "*" ? "*" : nome(c.trim()))).join(", ");
    const prefer = req.headers.get("prefer") ?? "";
    const devolver = prefer.includes("return=representation") ? ` returning ${colunas}` : "";
    const alvo = tabela.startsWith("rpc/") ? "" : `public.${nome(tabela)}`;

    let sql;
    // supabase.rpc("f") chega como POST em rpc/f; aqui so funcoes sem argumento.
    if (tabela.startsWith("rpc/")) {
      sql = `select * from public.${nome(tabela.slice(4))}()`;
    } else if (req.method === "GET" || req.method === "HEAD") {
      sql = `select ${colunas} from ${alvo}${onde()}`;
      if (busca.get("order")) {
        sql += " order by " + busca.get("order").split(",").map((parte) => {
          const [c, ...mods] = parte.split(".");
          return nome(c) + (mods.includes("desc") ? " desc" : " asc") +
            (mods.includes("nullslast") ? " nulls last" : mods.includes("nullsfirst") ? " nulls first" : "");
        }).join(", ");
      }
      if (busca.get("limit")) sql += ` limit ${Number(busca.get("limit"))}`;
    } else if (req.method === "POST") {
      const linhas = [await req.json()].flat();
      const cs = [...new Set(linhas.flatMap(Object.keys))];
      const valores = linhas.map((l) => `(${cs.map((c) => (c in l ? p(l[c]) : "default")).join(",")})`);
      sql = `insert into ${alvo} (${cs.map(nome).join(",")}) values ${valores.join(",")}`;
      const conflito = busca.get("on_conflict");
      if (conflito) sql += ` on conflict (${nome(conflito)}) do update set ${cs.map((c) => `${nome(c)} = excluded.${nome(c)}`).join(",")}`;
      sql += devolver;
    } else if (req.method === "PATCH") {
      const corpo = await req.json();
      sql = `update ${alvo} set ${Object.keys(corpo).map((c) => `${nome(c)} = ${p(corpo[c])}`).join(", ")}${onde()}${devolver}`;
    } else if (req.method === "DELETE") {
      sql = `delete from ${alvo}${onde()}${devolver}`;
    }

    try {
      const linhas = await db.transaction(async (tx) => {
        await tx.exec(`set local role ${papel}`);
        await tx.query("select set_config('request.jwt.sub', $1, true)", [quem?.sub ?? ""]);
        return (await tx.query(sql, params)).rows;
      });
      const faixa = { "Content-Range": `0-${Math.max(0, linhas.length - 1)}/${linhas.length}` };
      if (req.method === "HEAD") return new Response(null, { status: 200, headers: faixa });
      if ((req.headers.get("accept") ?? "").includes("vnd.pgrst.object")) {
        return linhas.length === 1
          ? json(200, linhas[0])
          : json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `The result contains ${linhas.length} rows` });
      }
      const escrita = req.method !== "GET" && !devolver && !tabela.startsWith("rpc/");
      return escrita ? new Response(null, { status: req.method === "POST" ? 201 : 204 }) : json(200, linhas, faixa);
    } catch (e) {
      return json(e.code === "42501" ? 403 : 400, { code: e.code, message: e.message });
    }
  }

  // --- Edge Functions -------------------------------------------------------

  const env = { ...segredos, SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: CHAVE_SERVICO };
  let registrada;
  globalThis.Deno = { env: { get: (k) => env[k] }, serve: (f) => { registrada = f; } };
  registerHooks({
    resolve: (alvo, contexto, seguir) =>
      alvo.startsWith("jsr:@supabase/supabase-js")
        ? seguir("@supabase/supabase-js", { ...contexto, parentURL: import.meta.url })
        : seguir(alvo, contexto),
  });
  const funcoes = {};
  for (const f of ["ativar", "criar-membro", "gerenciar-membros", "perfectpay"]) {
    await import(new URL(`supabase/functions/${f}/index.ts`, RAIZ));
    funcoes[f] = registrada;
  }
  const semJwt = [...readFileSync(new URL("supabase/config.toml", RAIZ), "utf8")
    .matchAll(/\[functions\.([\w-]+)\]\s*verify_jwt = false/g)].map((m) => m[1]);

  async function atender(req) {
    const u = new URL(req.url);
    const [, servico, , ...resto] = u.pathname.split("/");
    const caminho = resto.join("/");
    if (servico === "auth") return auth(req, caminho, u.searchParams);
    if (servico === "rest") return dados(req, caminho, u.searchParams);
    if (servico === "functions" && funcoes[caminho]) {
      if (!semJwt.includes(caminho) && req.method !== "OPTIONS" && !lerToken(req)) return json(401, { msg: "Invalid JWT" });
      return funcoes[caminho](req);
    }
    return json(404, { msg: "nao encontrado" });
  }

  async function criarConta({ email, senha, admin = false }) {
    const r = await db.query("insert into auth.users (email, senha) values ($1, $2) returning id", [email, guardarSenha(senha)]);
    await db.query("insert into public.membros (id, email, admin) values ($1, $2, $3)", [r.rows[0].id, email, admin]);
  }

  return { db, atender, criarConta };
}
