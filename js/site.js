import { COMPRAR, LOJA, zap } from "../loja.js";

const raiz = document.documentElement;
const $ = (s, em = document) => em.querySelector(s);
const $$ = (s, em = document) => [...em.querySelectorAll(s)];

// --- Preco, links e checkout (tudo vem de loja.js) --------------------------

for (const el of $$("[data-loja]")) {
  const campo = el.dataset.loja;
  if (campo === "zap") el.href = zap("Olá! Vim pelo site da lista de fornecedores.");
  else if (el.tagName === "A") el.href = LOJA[campo];
  else el.textContent = LOJA[campo];
}
// Os botoes do meio da pagina levam ate a oferta; so o da etiqueta e o da
// barra do celular abrem o pagamento.
for (const el of $$(".etiqueta [data-comprar], .barra-compra [data-comprar]")) el.href = COMPRAR;

// --- Ligar e desligar animacoes ----------------------------------------------

const ligado = raiz.classList.contains("movimento");
for (const b of $$("[data-movimento]")) {
  if (!b.classList.contains("ligar-movimento")) b.textContent = ligado ? "Desligar animações" : "Ligar animações";
  b.addEventListener("click", () => {
    try { localStorage.setItem("onconceito:movimento", ligado ? "off" : "on"); } catch {}
    location.reload();
  });
}

// --- Conta do atravessador ---------------------------------------------------

const reais = (v) => v.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
const precoLista = Number(LOJA.preco.replace(/\./g, "").replace(",", "."));
const regua = { hoje: $("#rHoje"), direto: $("#rDireto"), pecas: $("#rPecas") };

function fazerConta() {
  for (const r of Object.values(regua)) {
    r.style.setProperty("--cheio", ((r.value - r.min) / (r.max - r.min)) * 100 + "%");
  }
  const hoje = +regua.hoje.value, direto = +regua.direto.value, pecas = +regua.pecas.value;
  $("#oHoje").textContent = "R$ " + hoje;
  $("#oDireto").textContent = "R$ " + direto;
  $("#oPecas").textContent = pecas;

  const porPeca = Math.max(0, hoje - direto);
  const simbolo = document.createElement("small");
  simbolo.textContent = "R$";
  $("#contaValor").replaceChildren(simbolo, reais(porPeca * pecas));

  const paga = Math.ceil(precoLista / porPeca);
  $("#contaFrase").textContent = porPeca
    ? `por mês a mais na sua margem. Com essa diferença, a lista se paga em ${paga} ${paga === 1 ? "peça vendida" : "peças vendidas"}.`
    : "Com esses números não tem diferença. Baixe o preço direto para ver quanto sobra.";
}
$("#reguas").addEventListener("input", fazerConta);
$("#reguas").addEventListener("submit", (e) => e.preventDefault());
fazerConta();

// --- Passos: a tela do celular acompanha o texto que esta no meio ------------

const celular = $("#celular");
const estreito = matchMedia("(max-width: 860px)");
const passos = $$(".passos li");
function marcarPasso(li) {
  celular.dataset.passo = li.dataset.passo;
  for (const p of passos) p.classList.toggle("ativo", p === li);
}
marcarPasso(passos[0]);
let vigiaPassos;
function vigiarPassos() {
  vigiaPassos?.disconnect();
  vigiaPassos = new IntersectionObserver(
    (entradas) => { for (const e of entradas) if (e.isIntersecting) marcarPasso(e.target); },
    // No celular a faixa de leitura fica abaixo do aparelho preso.
    { rootMargin: estreito.matches ? "-72% 0px -27% 0px" : "-50% 0px -49% 0px" },
  );
  for (const p of passos) vigiaPassos.observe(p);
}
vigiarPassos();
estreito.addEventListener("change", vigiarPassos);

// --- Barra de compra no celular: depois do hero, e some na oferta ------------

const barra = $("#barraCompra");
const cobrindo = new Set();
const vigiaBarra = new IntersectionObserver((entradas) => {
  for (const e of entradas) e.isIntersecting ? cobrindo.add(e.target) : cobrindo.delete(e.target);
  barra.classList.toggle("visivel", cobrindo.size === 0);
});
vigiaBarra.observe($(".palco"));
vigiaBarra.observe($("#oferta"));

// --- Fileiras de contatos no fundo do portal ----------------------------------

const DDD = [11, 62, 27, 47, 37, 85, 21, 31, 81, 41];
const PECAS = ["Camisetas", "Polos", "Bermudas", "Calças", "Moletom", "Tênis", "Bags"];
$(".fileiras").replaceChildren(
  ...Array.from({ length: 4 }, (_, c) => {
    const coluna = document.createElement("div");
    for (let i = 0; i < 26; i++) {
      const linha = document.createElement("div");
      linha.textContent = `${PECAS[(i * 3 + c * 2) % PECAS.length]} (${DDD[(i * 7 + c * 3) % DDD.length]}) 9••••-••••`;
      coluna.append(linha);
    }
    return coluna;
  }),
);

// --- Movimento ------------------------------------------------------------------

if (ligado) {
  if (window.gsap && window.ScrollTrigger) {
    document.fonts.ready.then(animar);
  } else {
    // CDN fora do ar: sem a biblioteca as secoes presas ficariam cortadas.
    raiz.classList.replace("movimento", "parado");
  }
}

function animar() {
  const { gsap, ScrollTrigger } = window;
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  if (window.Lenis) {
    const lenis = new window.Lenis({ lerp: 0.12 });
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);

    // A opcao `anchors` do Lenis deixa o navegador saltar junto, e a pagina
    // pisca indo e voltando. Aqui o salto e cancelado e so o Lenis rola.
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const id = e.target.closest?.('a[href^="#"]')?.hash.slice(1);
      const alvo = id && document.getElementById(id);
      if (!alvo) return;
      e.preventDefault();
      history.pushState(null, "", "#" + id);
      lenis.scrollTo(alvo, { duration: 1.4, onComplete: () => {
        if (!alvo.matches("a, button, input, [tabindex]")) alvo.tabIndex = -1;
        alvo.focus({ preventScroll: true });
      } });
    });
  }

  gsap.to(".progresso", { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: true } });

  portal(gsap);
  arara(gsap);
  pendulos(gsap);

  // Palavras gigantes andando em sentidos alternados.
  $$(".bonus li h3").forEach((h, i) => {
    const folga = () => Math.max(innerWidth * 0.12, h.offsetWidth - innerWidth + innerWidth * 0.1);
    const [de, ate] = i % 2 ? [() => -folga() * 0.5, () => folga() * 0.3] : [() => folga() * 0.6, () => -folga() * 0.4];
    gsap.fromTo(h, { x: de }, { x: ate, ease: "none", scrollTrigger: { trigger: h, start: "top bottom", end: "bottom top", scrub: 0.4, invalidateOnRefresh: true } });
  });

  // O simbolo se monta peca por peca.
  gsap.timeline({ defaults: { ease: "power2.out" }, scrollTrigger: { trigger: ".loja", start: "top 78%", end: "top 8%", scrub: 0.5 } })
    .fromTo(".s-quadro", { strokeDashoffset: 1.05 }, { strokeDashoffset: 0, ease: "none", duration: 1 })
    .from(".s-tri", { x: -90, y: 90, duration: 0.7 }, 0.15)
    .from(".s-n", { x: -90, y: 90, duration: 0.7 }, 0.25)
    .from(".s-anel", { x: 130, y: -60, duration: 0.7 }, 0.4)
    .from(".s-ponto", { y: -120, duration: 0.5, ease: "bounce.out" }, 0.75);

  // A etiqueta de preco chega balancando no fio.
  gsap.fromTo(".etiqueta", { rotation: -13 }, { rotation: 0, duration: 2.6, ease: "elastic.out(1.1, 0.32)", scrollTrigger: { trigger: ".oferta", start: "top 62%" } });

  gsap.fromTo(".rodape-on", { yPercent: 45 }, { yPercent: 0, ease: "none", scrollTrigger: { trigger: ".rodape", start: "top bottom", end: "bottom bottom", scrub: true } });

  ScrollTrigger.refresh();
}

/**
 * O anel do "ON" cresce ate a pessoa passar por dentro dele. O recorte da
 * secao preta (clip-path) e o circulo branco usam o mesmo raio, calculado aqui.
 */
function portal(gsap) {
  const palco = $(".palco"), secao = $(".portal"), anel = $("#anel");
  const desenho = $(".anel-portal"), circulo = $("circle", desenho);

  const manifesto = $(".manifesto");
  const texto = manifesto.textContent.trim();
  manifesto.setAttribute("aria-label", texto);
  manifesto.setAttribute("role", "text");
  const palavras = texto.split(" ").map((p) => {
    const s = document.createElement("span");
    s.setAttribute("aria-hidden", "true");
    s.textContent = p;
    if (/^sua\.?$/.test(p)) s.className = "forte";
    return s;
  });
  manifesto.replaceChildren(...palavras.flatMap((s) => [s, " "]));

  const entrada = gsap.timeline({ defaults: { ease: "power4.out", duration: 0.9 } })
    .from(".hero .l1", { yPercent: 60, clipPath: "inset(0 0 100% 0)" })
    .from(".hero .l2 > span:first-child", { yPercent: 60, clipPath: "inset(0 0 100% 0)" }, 0.12)
    .from(".caixa-on", { scaleX: 0, transformOrigin: "0 50%" }, 0.3);

  let m;
  const medir = () => {
    entrada.progress(1);
    const a = anel.getBoundingClientRect(), p = palco.getBoundingClientRect();
    m = {
      x: a.left - p.left + a.width / 2, y: a.top - p.top + a.height / 2,
      // Raio interno do anel no desenho: (38 - 21/2) de 100.
      r: a.width * 0.275, traco: a.width * 0.21,
      cx: p.width / 2, cy: p.height / 2, fim: Math.hypot(p.width, p.height) / 2 + 10,
    };
  };

  const zoom = { t: 0 };
  const pintar = () => {
    if (zoom.t > 0 && !m) medir();
    const aberto = zoom.t > 0;
    anel.style.visibility = aberto ? "hidden" : "";
    desenho.style.visibility = aberto ? "visible" : "hidden";
    if (!aberto) { secao.style.clipPath = "circle(0)"; return; }
    const r = m.r * (m.fim / m.r) ** zoom.t;
    const puxa = zoom.t ** 1.5;
    const x = m.x + (m.cx - m.x) * puxa, y = m.y + (m.cy - m.y) * puxa;
    const traco = Math.min((m.traco / m.r) * r, innerWidth * 0.14);
    secao.style.clipPath = `circle(${r + 1}px at ${x}px ${y}px)`;
    circulo.setAttribute("cx", x);
    circulo.setAttribute("cy", y);
    circulo.setAttribute("r", r + traco / 2);
    circulo.setAttribute("stroke-width", traco);
  };

  gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger: palco, start: "top top", end: "+=230%", pin: true, scrub: 0.5,
      onRefresh: () => { m = null; pintar(); },
    },
  })
    .to(".hero .l1", { xPercent: -14, duration: 0.45 }, 0)
    .to(".hero-peca", { xPercent: 16, duration: 0.45 }, 0)
    .to(zoom, { t: 1, duration: 0.5, ease: "power1.in", onUpdate: pintar }, 0)
    .fromTo(".fileiras > :nth-child(odd)", { yPercent: 6 }, { yPercent: -16, duration: 1 }, 0)
    .fromTo(".fileiras > :nth-child(even)", { yPercent: -16 }, { yPercent: 6, duration: 1 }, 0)
    // As palavras acendem uma a uma, como quem liga a loja.
    .fromTo(palavras, { opacity: 0.16 }, { opacity: 1, duration: 0.06, stagger: 0.034 }, 0.42)
    .to({}, { duration: 0.08 });
}

function arara(gsap) {
  const trilho = $(".arara-trilho");
  const passeio = () => Math.max(0, trilho.scrollWidth - innerWidth);
  gsap.to(trilho, {
    x: () => -passeio(), ease: "none",
    scrollTrigger: { trigger: ".arara", start: "top top", end: () => "+=" + passeio(), pin: true, scrub: 0.6, invalidateOnRefresh: true },
  });
}

/** Tudo que esta pendurado balanca com a velocidade do scroll, como mola. */
function pendulos(gsap) {
  const itens = $$(".pendura").map((el, i) => ({ el, ang: i ? 0 : 7, vel: 0, peso: 0.8 + ((i * 37) % 10) / 22, visivel: false }));
  const vigia = new IntersectionObserver((es) => {
    for (const e of es) itens.find((p) => p.el === e.target).visivel = e.isIntersecting;
  }, { rootMargin: "20%" });
  for (const p of itens) vigia.observe(p.el);

  let antes = scrollY;
  gsap.ticker.add((_, ms) => {
    const dt = Math.min(ms, 40) / 1000;
    if (!dt) return;
    const vel = (scrollY - antes) / dt;
    antes = scrollY;
    const empurra = gsap.utils.clamp(-260, 260, vel * 0.13);
    for (const p of itens) {
      if (!p.visivel) continue;
      p.vel += (-38 * p.ang - 2.6 * p.vel + empurra * p.peso) * dt;
      p.ang = gsap.utils.clamp(-16, 16, p.ang + p.vel * dt);
      p.el.style.transform = `rotate(${p.ang.toFixed(2)}deg)`;
    }
  });
}
