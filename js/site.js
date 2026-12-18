import * as loja from "../loja.js?v=dfcc57ff";

// Os import de loja.js levam carimbo (npm run versao). O ?? [] segura quem ainda
// tem guardada uma copia antiga, sem DEPOIMENTOS.
const { COMPRAR, LOJA, zap } = loja;
const DEPOIMENTOS = loja.DEPOIMENTOS ?? [];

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
const PASSOS = $$(".passos li", como).length;
como.classList.add("vivo");
let marcado = false;

function andarPassos() {
  marcado = false;
  const { top, height } = como.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, -top / (height - innerHeight)));
  const posicao = Math.min(p * PASSOS, PASSOS - 0.001);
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

// --- Depoimentos: so aparecem quando houver algum em loja.js -------------------

const blocoDepo = $("#depoimentos");
if (DEPOIMENTOS.length) {
  const lista = $("ul", blocoDepo);
  for (const d of DEPOIMENTOS) {
    const li = document.createElement("li");
    li.innerHTML = '<p class="estrelas" aria-label="5 estrelas">★★★★★</p><blockquote></blockquote><p class="quem"><i></i><span><b></b><small></small></span></p>';
    $("blockquote", li).textContent = d.texto;
    $("i", li).textContent = d.nome.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
    $("b", li).textContent = d.nome;
    $("small", li).textContent = d.detalhe ?? "";
    lista.append(li);
  }
  // Carrossel que passa sozinho: a copia da fila faz o laco fechar sem emenda.
  for (const li of [...lista.children]) {
    const copia = li.cloneNode(true);
    copia.setAttribute("aria-hidden", "true");
    lista.append(copia);
  }
  $(".depo-aviso", blocoDepo).hidden = !loja.DEPOIMENTOS_EXEMPLO;
  blocoDepo.hidden = false;
}

// --- Entradas: cada bloco sobe uma vez, quando aparece na tela ------------------

const entradas = new IntersectionObserver((itens) => {
  for (const { isIntersecting, target } of itens) {
    if (!isIntersecting) continue;
    // No celular o feedback vira carrossel: os cartoes fora da tela entram junto
    // com o primeiro, senao apareceriam vazios ao arrastar.
    const grupo = target.matches(".depoimentos li") ? [...target.parentElement.children] : [target];
    for (const alvo of grupo) {
      alvo.classList.replace("espera", "entrou");
      entradas.unobserve(alvo);
    }
  }
}, { rootMargin: "0px 0px -8% 0px" });

const GRADES = ".pecas li, .fatos li, .perfis li, .produto, .pontos-fortes li, .numeros li, .depoimentos li";
for (const alvo of $$(`.lista h2, .lista > .btn, .marcas h2, .marcas ul, .nota, main .selo, main .sub, .publico h2, .inclui h2, .numeros h2, .depoimentos h2, .depo-aviso, .loja-texto, .duvidas-cabeca, .duvidas details, ${GRADES}`)) {
  if (alvo.closest(".como")) continue;
  const irmaos = [...alvo.parentElement.children];
  if (alvo.matches(GRADES)) alvo.style.setProperty("--atraso", `${(irmaos.indexOf(alvo) % 4) * 0.09}s`);
  alvo.classList.add("espera");
  entradas.observe(alvo);
}

// --- Animacoes em laco so rodam com a secao na tela ------------------------------

const vigiaLaco = new IntersectionObserver((itens) => {
  for (const e of itens) e.target.classList.toggle("parado", !e.isIntersecting);
});
for (const alvo of $$(".hero, .depoimentos, .rodape")) vigiaLaco.observe(alvo);

// --- Numeros contam de 0 ate o valor quando aparecem -------------------------------

const formato = (n, casas) => n.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
// Todos os numeros de um bloco sobem juntos, com a barrinha de cada cartao
// enchendo ao mesmo tempo. Comecam em zero para ninguem ver o valor final antes.
// Roda mesmo com "reduzir movimento": so troca o texto, nada se desloca na tela.
const DURACAO = 2400;
const contador = new IntersectionObserver((itens) => {
  for (const { isIntersecting, target: bloco } of itens) {
    if (!isIntersecting) continue;
    contador.unobserve(bloco);
    const numeros = $$("[data-ate]", bloco).map((el) => ({
      el, cartao: el.closest("li"), ate: Number(el.dataset.ate), casas: Number(el.dataset.casas ?? 0),
    }));
    const inicio = performance.now();
    const passo = (agora) => {
      const t = Math.min(1, (agora - inicio) / DURACAO);
      const k = 1 - (1 - t) ** 3;
      for (const n of numeros) {
        n.el.textContent = formato(n.ate * k, n.casas);
        n.cartao?.style.setProperty("--subiu", k);
      }
      if (t < 1) requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
}, { rootMargin: "0px 0px -22% 0px" });
for (const bloco of $$(".numeros ul")) {
  for (const el of $$("[data-ate]", bloco)) el.textContent = formato(0, Number(el.dataset.casas ?? 0));
  bloco.style.setProperty("--subiu", 0);
  contador.observe(bloco);
}
