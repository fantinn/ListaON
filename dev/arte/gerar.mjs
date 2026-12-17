// Gera a arte 3D do hero: node arte/gerar.mjs saida.png [largura] [amostras]
// Abre a cena no Edge (sem janela), espera o render e grava o PNG.
import { createServer } from "node:http";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";

const [saida, largura = "900", amostras = "40"] = process.argv.slice(2);
const raiz = join(import.meta.dirname, "..", "..");
const tipos = { ".html": "text/html", ".js": "text/javascript", ".svg": "image/svg+xml" };
const arquivos = { "/": "dev/arte/cena.html", "/cena.js": "dev/arte/cena.js", "/img/logo.svg": "img/logo.svg" };
const navegador = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe"].find(existsSync);
let filho;
const servidor = createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://x");
  if (req.method === "POST") {
    const partes = []; for await (const p of req) partes.push(p);
    const corpo = Buffer.concat(partes); res.end();
    if (pathname === "/log") { console.log(corpo.toString()); if (corpo.toString().startsWith("ERRO")) fim(1); return; }
    await writeFile(saida, corpo); console.log("gravado", saida, corpo.length); return fim(0);
  }
  const alvo = arquivos[pathname]; if (!alvo) { res.writeHead(404); return res.end(); }
  res.setHeader("content-type", tipos[extname(alvo)]); res.end(await readFile(join(raiz, alvo)));
});
function fim(codigo) { filho?.kill(); process.exit(codigo); }
servidor.listen(0, "127.0.0.1", async () => {
  const perfil = await mkdtemp(join(tmpdir(), "arte-"));
  filho = spawn(navegador, ["--headless=new", "--no-first-run", "--ignore-gpu-blocklist", "--use-angle=d3d11", `--user-data-dir=${perfil}`, "--window-size=1200,1000", `http://127.0.0.1:${servidor.address().port}/?l=${largura}&n=${amostras}`], { stdio: "ignore" });
});
setTimeout(() => { console.log("demorou demais"); fim(1); }, 560000);
