import { COMPRAR, LOJA, zap } from "../loja.js";

const $ = (s, em = document) => em.querySelector(s);
const $$ = (s, em = document) => [...em.querySelectorAll(s)];

// --- Preco, links e checkout (tudo vem de loja.js) --------------------------

for (const el of $$("[data-loja]")) {
  const campo = el.dataset.loja;
  if (campo === "zap") el.href = zap("Olá! Vim pelo site da lista de fornecedores.");
  else if (el.tagName === "A") el.href = LOJA[campo];
  else el.textContent = LOJA[campo];
}
// O botao do topo leva ate a oferta; os outros abrem o pagamento.
for (const el of $$("main [data-comprar], .barra-compra [data-comprar]")) el.href = COMPRAR;

// --- Barra de compra no celular: depois do hero, e some na oferta ------------

const barra = $("#barraCompra");
const cobrindo = new Set();
const vigiaBarra = new IntersectionObserver((entradas) => {
  for (const e of entradas) e.isIntersecting ? cobrindo.add(e.target) : cobrindo.delete(e.target);
  barra.classList.toggle("visivel", cobrindo.size === 0);
});
vigiaBarra.observe($(".hero"));
vigiaBarra.observe($("#oferta"));

// --- A etiqueta de preco balanca uma vez quando aparece -----------------------

new IntersectionObserver((entradas, vigia) => {
  if (!entradas[0].isIntersecting) return;
  entradas[0].target.classList.add("chegou");
  vigia.disconnect();
}, { threshold: 0.4 }).observe($(".etiqueta"));

// --- Passo a passo: o celular acompanha a rolagem ------------------------------

const como = $(".como");
como.classList.add("vivo");
let marcado = false;

function andarPassos() {
  marcado = false;
  const { top, height } = como.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, -top / (height - innerHeight)));
  const posicao = Math.min(p * 3, 2.999);
  como.dataset.passo = Math.floor(posicao) + 1;
  como.classList.toggle("feito", posicao % 1 > 0.42);
  como.style.setProperty("--p", p);
}
function pedirPasso() {
  if (!marcado) marcado = !!requestAnimationFrame(andarPassos);
}
addEventListener("scroll", pedirPasso, { passive: true });
addEventListener("resize", pedirPasso);
andarPassos();

// --- Entradas: cada bloco sobe uma vez, quando aparece na tela ------------------

const entradas = new IntersectionObserver((itens) => {
  for (const { isIntersecting, target } of itens) {
    if (!isIntersecting) continue;
    target.classList.replace("espera", "entrou");
    entradas.unobserve(target);
  }
}, { rootMargin: "0px 0px -8% 0px" });

for (const alvo of document.querySelectorAll(".lista h2, .pecas li, .lista > .btn, .marcas h2, .marcas ul, .loja-texto, .fatos li, .duvidas-cabeca, .duvidas details")) {
  const irmaos = [...alvo.parentElement.children];
  if (alvo.matches(".pecas li, .fatos li")) alvo.style.setProperty("--atraso", `${(irmaos.indexOf(alvo) % 4) * 0.09}s`);
  alvo.classList.add("espera");
  entradas.observe(alvo);
}

// --- Animacoes em laco so rodam com a secao na tela ------------------------------

const vigiaLaco = new IntersectionObserver((itens) => {
  for (const e of itens) e.target.classList.toggle("parado", !e.isIntersecting);
});
for (const alvo of $$(".hero, main > .faixa")) vigiaLaco.observe(alvo);
