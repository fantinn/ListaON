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

for (const pagina of readdirSync(raiz).filter((f) => f.endsWith(".html"))) {
  const antes = ler(pagina);
  const depois = antes.replace(/(href|src)="((?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=\w+)?"/g, (_, a, p) => `${a}="${p}?v=${carimbo(p)}"`);
  if (depois !== antes) { writeFileSync(new URL(pagina, raiz), depois); console.log("atualizada:", pagina); }
}
