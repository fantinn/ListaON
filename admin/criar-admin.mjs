/**
 * Cria (ou promove) um administrador.
 *
 *   node admin/criar-admin.mjs voce@email.com
 *
 * Comprador comum se cadastra sozinho em ativar.html ou pelo painel. Admin so
 * sai daqui, de proposito: assim nenhum erro no painel fabrica um admin.
 *
 * Usa a service_role key de admin/.env, que nunca vai para o site.
 */
import { randomInt } from "node:crypto";
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const email = (process.argv[2] ?? "").trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error("Uso: node admin/criar-admin.mjs voce@email.com");
  process.exit(1);
}

let env;
try {
  env = Object.fromEntries(
    readFileSync(new URL(".env", import.meta.url), "utf8")
      .split(/\r?\n/)
      .filter((l) => l.trim() && !l.startsWith("#") && l.includes("="))
      .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
  );
} catch {
  console.error("Faltou o arquivo admin/.env. Copie admin/.env.example e preencha.");
  process.exit(1);
}

const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function parar(oque, erro) {
  if (!erro) return;
  console.error(`${oque}:`, erro.message);
  process.exit(1);
}

const { data: existente, error: erroLeitura } = await supabase
  .from("membros").select("id").eq("email", email).maybeSingle();
parar("Nao consegui ler a tabela membros", erroLeitura);

if (existente) {
  const { error } = await supabase.from("membros").update({ admin: true, ativo: true }).eq("id", existente.id);
  parar("Nao consegui promover", error);
  console.log(`\n${email} agora e admin. A senha continua a mesma.\n`);
  process.exit(0);
}

const letras = "abcdefghjkmnpqrstuvwxyz23456789";
const sortear = (n) => Array.from({ length: n }, () => letras[randomInt(letras.length)]).join("");
const senha = `on-${sortear(6)}-${sortear(6)}-${randomInt(10)}a`;

const { data: criado, error: erroAuth } = await supabase.auth.admin.createUser({
  email, password: senha, email_confirm: true,
});
parar("Nao consegui criar o usuario", erroAuth);

const { error: erroMembro } = await supabase
  .from("membros").insert({ id: criado.user.id, email, admin: true });
if (erroMembro) {
  await supabase.auth.admin.deleteUser(criado.user.id);
  parar("Nao consegui registrar o admin", erroMembro);
}

console.log(`\nAdmin criado.\n  E-mail: ${email}\n  Senha:  ${senha}\n\nEntre em login.html e guarde essa senha: ela nao aparece de novo.\n`);
