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
}, { threshold: 0.2 }).observe($(".etiqueta"));
