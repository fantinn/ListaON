// Endereco publico do Supabase da O.N Conceito.
// A chave publishable e publica por design: quem protege a lista sao as
// politicas de RLS. A service_role key NUNCA entra aqui.
//
// Preencha os dois valores abaixo depois de criar o projeto (ver README).
const URL_PRODUCAO = "";
const CHAVE_PRODUCAO = "";

// `npm run dev` (pasta dev/) serve o site com banco proprio, em memoria.
// Nessa porta nunca se fala com producao.
const local = ["localhost", "127.0.0.1"].includes(location.hostname) && location.port === "4310";

export const CONFIGURADO = local || Boolean(URL_PRODUCAO && CHAVE_PRODUCAO);
export const SUPABASE_URL = local ? location.origin : URL_PRODUCAO || "https://nao-configurado.invalid";
export const SUPABASE_PUBLISHABLE_KEY = local ? "local" : CHAVE_PRODUCAO || "nao-configurado";
