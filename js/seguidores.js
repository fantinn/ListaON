// Seguidores do Instagram: o dono atualiza no painel (tabela site_config) e a
// pagina de venda e a de links trocam o numero escrito no HTML pelo do banco.
// O HTML ja vem com um valor, entao se o banco nao responder nada quebra.
//
//   <b data-seguidores="pessoas">15,9 mil pessoas</b>   -> "16,2 mil pessoas"
//   <span data-ate="15.9" data-casas="1" data-seguidores-contador>  (contador animado)
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, CONFIGURADO } from "../supabase-config.js";

/** 15900 -> "15,9 mil"; 16000 -> "16 mil"; 850 -> "850". Arredonda para baixo. */
export function textoSeguidores(n) {
  if (n < 1000) return String(n);
  const mil = Math.floor(n / 100) / 10;
  return mil.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " mil";
}

async function aplicar() {
  if (!CONFIGURADO || !document.querySelector("[data-seguidores], [data-seguidores-contador]")) return;
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/site_config?select=valor&chave=eq.seguidores`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
  });
  if (!resp.ok) return;
  const n = parseInt(String((await resp.json())?.[0]?.valor ?? "").replace(/\D/g, ""), 10);
  if (!Number.isFinite(n) || n <= 0) return;

  const texto = textoSeguidores(n);
  for (const el of document.querySelectorAll("[data-seguidores]")) {
    const sufixo = el.dataset.seguidores;
    el.textContent = sufixo ? `${texto} ${sufixo}` : texto;
  }

  // Contador da secao de numeros: so muda o alvo; a animacao le na hora de contar.
  for (const el of document.querySelectorAll("[data-seguidores-contador]")) {
    const mil = n >= 1000;
    const ate = mil ? Math.floor(n / 100) / 10 : n;
    const casas = mil && ate % 1 ? 1 : 0;
    const antes = el.textContent;
    el.dataset.ate = String(ate);
    el.dataset.casas = String(casas);
    const sufixo = el.parentElement?.querySelector("small");
    if (sufixo) sufixo.hidden = !mil;
    // Se ja contou (texto diferente de zero), mostra o valor final direto.
    if (!/^0(,0)?$/.test(antes)) el.textContent = ate.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
  }
}

aplicar().catch((e) => console.warn("seguidores:", e));
