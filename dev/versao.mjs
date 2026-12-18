/**
 * Carimba os arquivos de visual nas paginas (site.css?v=abc123).
 *
 * A hospedagem deixa o navegador guardar cada arquivo por alguns minutos. Sem o
 * carimbo, quem ja visitou recebe a pagina nova com o visual antigo, e ela quebra.
 * Rode antes de publicar: npm run versao
 */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const ler = (p) => readFileSync(new URL(p, raiz), "utf8").replace(/\r\n/g, "\n");
const carimbo = (p) => createHash("sha256").update(ler(p)).digest("hex").slice(0, 8);

// loja.js (preco, links, depoimentos) tambem leva carimbo onde e importado.
// Primeiro nos scripts de js/, porque o carimbo deles depende disso.
const comLoja = (texto) =>
  texto.replace(/from "(\.{1,2}\/)loja\.js(?:\?v=\w+)?"/g, (_, pre) => `from "${pre}loja.js?v=${carimbo("loja.js")}"`);

for (const script of readdirSync(new URL("js/", raiz)).filter((f) => f.endsWith(".js"))) {
  const p = `js/${script}`;
  const antes = ler(p);
  const depois = comLoja(antes);
  if (depois !== antes) { writeFileSync(new URL(p, raiz), depois); console.log("atualizado:", p); }
}

for (const pagina of readdirSync(raiz).filter((f) => f.endsWith(".html"))) {
  const antes = ler(pagina);
  const depois = comLoja(antes).replace(/(href|src)="((?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=\w+)?"/g, (_, a, p) => `${a}="${p}?v=${carimbo(p)}"`);
  if (depois !== antes) { writeFileSync(new URL(pagina, raiz), depois); console.log("atualizada:", pagina); }
}
