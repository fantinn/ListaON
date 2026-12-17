import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { WebGLPathTracer, GradientEquirectTexture } from "three-gpu-pathtracer";

const q = new URLSearchParams(location.search);
const L = +(q.get("l") || 900), A = Math.round(L * 0.9), AMOSTRAS = +(q.get("n") || 40);
const avisar = (t) => fetch("/log", { method: "POST", body: String(t) });
addEventListener("error", (e) => avisar("ERRO " + e.message + " " + e.filename + ":" + e.lineno));
addEventListener("unhandledrejection", (e) => avisar("ERRO " + (e.reason?.stack || e.reason)));

await Promise.all(["500", "600", "700", "800"].map((p) => document.fonts.load(p + " 40px Montserrat", "Aã")));
const logo = new Image(); logo.width = 1468; logo.height = 480; logo.src = "/img/logo.svg"; await logo.decode();

// --- Ruido e texturas ---------------------------------------------------------
let semente = 7;
const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
const tabela = Array.from({ length: 4096 }, rnd);
const h3 = (x, y, z) => tabela[(x * 73 + y * 179 + z * 283) & 4095];
const s = (t) => t * t * (3 - 2 * t);
function ruido(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = s(x - X), v = s(y - Y), w = s(z - Z);
  const m = T.MathUtils.lerp, e = (k) => m(m(h3(X, Y, k), h3(X + 1, Y, k), u), m(h3(X, Y + 1, k), h3(X + 1, Y + 1, k), u), v);
  return m(e(Z), e(Z + 1), w) * 2 - 1;
}
function tela(w, h, f) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; f(c.getContext("2d"), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function normal(n, altura, forca) {
  const d = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) d[y * n + x] = altura(x, y, n);
  const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), im = g.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (d[y * n + ((x + 1) % n)] - d[y * n + ((x + n - 1) % n)]) * forca, dy = (d[((y + 1) % n) * n + x] - d[((y + n - 1) % n) * n + x]) * forca, i = (y * n + x) * 4, r = 1 / Math.hypot(dx, dy, 1);
    im.data[i] = (-dx * r * 0.5 + 0.5) * 255; im.data[i + 1] = (dy * r * 0.5 + 0.5) * 255; im.data[i + 2] = (r * 0.5 + 0.5) * 255; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
const malha = normal(512, (x, y, n) => Math.sin((x / n) * Math.PI * 2 * 64) * Math.abs(Math.cos((y / n) * Math.PI * 2 * 40 + (Math.floor((x / n) * 64) % 2) * 1.5)) * 0.5 + rnd() * 0.5, 1.1);
const sarja = normal(512, (x, y, n) => Math.sin(((x + y) / n) * Math.PI * 2 * 48) * 0.6 + rnd() * 0.4, 1.2);
const fibra = normal(512, (x, y, n) => Math.sin((x / n) * Math.PI * 2 * 22) * 0.28 + rnd() * 0.35, 0.5);
const papelao = tela(1024, 1024, (g, w, h) => {
  g.fillStyle = "#b5854f"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26000; i++) { g.globalAlpha = rnd() * 0.13; g.fillStyle = rnd() > 0.5 ? "#6d4a24" : "#e3bd88"; g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 16, 1 + rnd()); }
});
papelao.wrapS = papelao.wrapT = T.RepeatWrapping;

const tecido = (cor, n = malha, rep = 3) => { const m = n.clone(); m.repeat.set(rep, rep); m.needsUpdate = true; return new T.MeshPhysicalMaterial({ color: cor, roughness: 0.95, normalMap: m, normalScale: new T.Vector2(0.75, 0.75), sheen: 0.6, sheenRoughness: 0.6, sheenColor: new T.Color(cor).lerp(new T.Color("#ffffff"), 0.25), side: T.DoubleSide }); };
const kraft = new T.MeshPhysicalMaterial({ map: papelao, roughness: 0.88, normalMap: fibra, normalScale: new T.Vector2(0.5, 0.5) });

const cena = new T.Scene();
const por = (pai, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); pai.add(m); return m; };

// --- Roupa dobrada: corte lateral em "U" duplo, esticado na largura ---------------
function dobrada({ larg, prof, esp, pano, sem }) {
  const pts = [], u = (z0, y0, y1, n) => { const r = (y1 - y0) / 2, zc = prof / 2 - r; for (let i = 0; i <= 16; i++) pts.push([T.MathUtils.lerp(z0, zc, i / 16), y0]); for (let i = 1; i < n; i++) { const a = -Math.PI / 2 + (Math.PI * i) / n; pts.push([zc + Math.cos(a) * r, y0 + r + Math.sin(a) * r]); } for (let i = 0; i <= 16; i++) pts.push([T.MathUtils.lerp(zc, z0, i / 16), y1]); };
  const g = new T.Group();
  const folha = (y0, y1, recuo) => {
    pts.length = 0; u(-prof / 2, y0, y1, 14);
    const c = pts.map(([z, y]) => [z - recuo, y]), N = c.length, M = 90, pos = [], uv = [], idx = [], cont = [];
    const nor = c.map((p, i) => { const a = c[Math.max(0, i - 1)], b = c[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
    for (let i = 0; i < N; i++) cont.push([c[i][0] + nor[i][0] * pano / 2, c[i][1] + nor[i][1] * pano / 2]);
    for (let i = N - 1; i >= 0; i--) cont.push([c[i][0] - nor[i][0] * pano / 2, c[i][1] - nor[i][1] * pano / 2]);
    cont.push(cont[0]);
    const K = cont.length; let ac = 0;
    for (let k = 0; k < K; k++) {
      if (k) ac += Math.hypot(cont[k][0] - cont[k - 1][0], cont[k][1] - cont[k - 1][1]);
      for (let j = 0; j <= M; j++) {
        const t = j / M, x = (t - 0.5) * larg, [z, y] = cont[k], borda = Math.pow(Math.abs(t - 0.5) * 2, 8);
        const n1 = ruido(x * 0.9 + sem, z * 0.8, sem), n2 = ruido(x * 2.6 + sem * 3, z * 2.2 + y, sem + 5), n3 = ruido(x * 6, y * 6 + sem, z * 3);
        pos.push(x * (1 + 0.012 * n2) - Math.sign(x) * borda * 0.03 * (1 + n1), y + n1 * 0.035 * (y / esp + 0.2) + n2 * 0.016 + n3 * 0.004 - borda * 0.03 * (y / esp), z + n1 * 0.045 + n2 * 0.02);
        uv.push(x / 2, ac / 2);
      }
    }
    for (let k = 0; k < K - 1; k++) for (let j = 0; j < M; j++) { const a = k * (M + 1) + j, b = a + M + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const ge = new T.BufferGeometry(); ge.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); ge.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); ge.setIndex(idx); ge.computeVertexNormals(); return ge;
  };
  g.userData = [folha(pano / 2, esp - pano / 2, 0), folha(pano * 1.65, esp - pano * 1.65, pano * 1.2)];
  return g;
}
function roupa(pai, op, cor, y, ry = 0, n, rep) { const g = dobrada(op), mat = tecido(cor, n, rep); g.userData.forEach((ge) => g.add(new T.Mesh(ge, mat))); g.userData = {}; g.position.y = y; g.rotation.y = ry; pai.add(g); return g; }

// --- Caixa aberta -------------------------------------------------------------------
const caixa = new T.Group(); caixa.rotation.y = 0.5; caixa.position.set(-0.55, 0, -0.3); cena.add(caixa);
const W = 4.3, H = 2.15, P = 3.2, e = 0.07;
const chapa = (w, h, d) => { const g = new RoundedBoxGeometry(w, h, d, 2, 0.018); return g; };
por(caixa, chapa(W, H, e), kraft, 0, H / 2, P / 2); por(caixa, chapa(W, H, e), kraft, 0, H / 2, -P / 2);
por(caixa, chapa(e, H, P), kraft, W / 2, H / 2, 0); por(caixa, chapa(e, H, P), kraft, -W / 2, H / 2, 0);
por(caixa, chapa(W, e, P), kraft, 0, e / 2, 0);
const aba = (w, d, x, z, ry, ang) => { const g = new T.Group(); g.position.set(x, H, z); g.rotation.y = ry; caixa.add(g); const f = new T.Group(); f.rotation.x = ang; g.add(f); por(f, chapa(w, e * 0.9, d), kraft, 0, 0, d / 2); };
aba(W - 0.06, 1.25, 0, P / 2, 0, 1.12); aba(W - 0.06, 1.35, 0, -P / 2, Math.PI, -0.55);
aba(P - 0.1, 1.3, W / 2, 0, Math.PI / 2, 0.42); aba(P - 0.1, 1.3, -W / 2, 0, -Math.PI / 2, 0.3);

const pilha = new T.Group(); caixa.add(pilha);
const base = { larg: 3.65, prof: 2.6, pano: 0.075 }; let y = 0.95;
por(pilha, chapa(3.7, 0.9, 2.65), tecido("#151515"), 0, 0.5, 0);
[["#1a1a1b", 0.4, 0.02], ["#8d8b88", 0.36, -0.03], ["#16181d", 0.42, 0.02, sarja], ["#ff6a00", 0.36, -0.015], ["#26262a", 0.4, 0.03], ["#efebe3", 0.38, -0.02]].forEach(([cor, esp, ry, n], i) => { roupa(pilha, { ...base, esp, sem: 3 + i * 7.3 }, cor, y, ry, n).position.x = (rnd() - 0.5) * 0.1; y += esp * 0.97; });

// Bone preto em cima da pilha
const bone = new T.Group(); bone.position.set(-0.35, y - 0.05, 0.05); bone.rotation.y = 0.35; bone.scale.setScalar(1.08); pilha.add(bone);
const mb = tecido("#111112", sarja, 3);
{
  const g = new T.SphereGeometry(0.98, 120, 50, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), yy = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), gomo = Math.pow(Math.abs(Math.cos(a * 3 + Math.PI / 2)), 24), f = 1 - 0.018 * gomo + 0.02 * ruido(x * 2, yy * 2, z * 2); p.setXYZ(i, x * f * 0.92, Math.pow(Math.max(yy, 0), 0.86) * 0.98 * f, z * f * 1.06); }
  g.computeVertexNormals(); por(bone, g, mb);
  por(bone, new T.SphereGeometry(0.075, 24, 12), mb, 0, 0.985, 0).scale.y = 0.55;
  const N = 60, M = 24, pos = [], uv = [], idx = [];
  for (const lado of [1, -1]) for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) {
    const a = T.MathUtils.lerp(0.12, Math.PI - 0.12, i / N), t = j / M, xi = Math.cos(a) * 0.91, zi = Math.sin(a) * 1.04, c = Math.pow(Math.sin(a), 0.55), x = xi * (1 + 0.04 * t), z = zi + t * 0.98 * c;
    pos.push(x, 0.1 - x * x * 0.22 - t * t * 0.1 + lado * 0.022 * (1 - Math.pow(t, 10)), z); uv.push(x / 2, z / 2);
  }
  for (const b of [0, (N + 1) * (M + 1)]) for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const k = b + j * (N + 1) + i; idx.push(k, k + N + 1, k + 1, k + 1, k + N + 1, k + N + 2); }
  const v = new T.BufferGeometry(); v.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); v.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); v.setIndex(idx); v.computeVertexNormals(); por(bone, v, mb);
}

// Marca impressa na caixa
const impresso = tela(1468, 480, (g, w, h) => { g.drawImage(logo, 0, 0, w, h); g.globalCompositeOperation = "source-in"; g.fillStyle = "#17110b"; g.fillRect(0, 0, w, h); });
por(caixa, new T.PlaneGeometry(1.9, 0.62), new T.MeshPhysicalMaterial({ map: impresso, transparent: true, roughness: 0.8, opacity: 0.9 }), -0.95, 0.55, P / 2 + e / 2 + 0.006);

// --- Celular --------------------------------------------------------------------------
const cel = new T.Group(); cel.position.set(2.08, 1.93, 2.35); cel.rotation.set(-0.13, -0.2, 0.0); cena.add(cel);
const CW = 1.82, CH = 3.82, forma = (w, h, r) => { const f = new T.Shape(), x = -w / 2, yy = -h / 2; f.moveTo(x + r, yy); f.lineTo(x + w - r, yy); f.absarc(x + w - r, yy + r, r, -Math.PI / 2, 0); f.lineTo(x + w, yy + h - r); f.absarc(x + w - r, yy + h - r, r, 0, Math.PI / 2); f.lineTo(x + r, yy + h); f.absarc(x + r, yy + h - r, r, Math.PI / 2, Math.PI); f.lineTo(x, yy + r); f.absarc(x + r, yy + r, r, Math.PI, Math.PI * 1.5); return f; };
const corpo = new T.ExtrudeGeometry(forma(CW - 0.06, CH - 0.06, 0.27), { depth: 0.12, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 6, curveSegments: 32 });
por(cel, corpo, new T.MeshPhysicalMaterial({ color: "#77736e", metalness: 1, roughness: 0.26 }), 0, 0, -0.09);
por(cel, new T.ShapeGeometry(forma(CW - 0.05, CH - 0.05, 0.27), 32), new T.MeshPhysicalMaterial({ color: "#040404", roughness: 0.12 }), 0, 0, 0.0615);
const PX = 860, PY = Math.round((PX * (CH - 0.17)) / (CW - 0.17));
const ui = tela(PX, PY, (g, w, h) => {
  const rr = (x, yy, ww, hh, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, yy, ww, hh, r); g.fill(); }, tx = (t, x, yy, f, c) => { g.font = f + " Montserrat"; g.fillStyle = c; g.fillText(t, x, yy); };
  g.fillStyle = "#12110f"; g.fillRect(0, 0, w, h); rr(w / 2 - 120, 34, 240, 62, 31, "#000");
  tx("9:41", 70, 82, "700 38px", "#fff"); rr(w - 130, 54, 62, 28, 8, "#fff");
  g.drawImage(logo, 62, 150, 270, 88);
  g.letterSpacing = "-3px"; tx("Sua lista tá", 62, 358, "800 76px", "#fff"); const m = g.measureText("Sua lista tá").width; rr(62 + m + 22, 290, 148, 88, 10, "#ff7a0f"); tx("ON", 62 + m + 38, 359, "800 76px", "#0d0d0d"); g.letterSpacing = "0px";
  rr(62, 420, w - 124, 104, 26, "#26231f"); tx("Buscar nome, cidade ou @", 100, 485, "500 36px", "#a39d95");
  let x = 62; [["Todas", 1], ["Camisetas"], ["Polos"], ["Calças"]].forEach(([t, on]) => { g.font = "700 33px Montserrat"; const l = g.measureText(t).width + 52; rr(x, 560, l, 72, 36, on ? "#ff7a0f" : "#26231f"); tx(t, x + 26, 608, "700 33px", on ? "#0d0d0d" : "#d8d3cc"); x += l + 14; });
  [["Fornecedor 01", "São Paulo - SP"], ["Fornecedor 02", "Goiânia - GO"], ["Fornecedor 03", "Vila Velha - ES"], ["Fornecedor 04", "Brusque - SC"], ["Fornecedor 05", "Nova Serrana - MG"], ["Fornecedor 06", "Caruaru - PE"]].forEach(([a, b], i) => {
    const yy = 672 + i * 178; rr(62, yy, w - 124, 158, 30, "#1f1d1a"); g.save(); g.beginPath(); g.roundRect(88, yy + 32, 94, 94, 24); g.clip(); g.fillStyle = "#3a3631"; g.fillRect(88, yy + 32, 94, 94); g.fillStyle = "#ff7a0f"; g.beginPath(); g.moveTo(88, yy + 32); g.lineTo(88, yy + 126); g.lineTo(182, yy + 126); g.fill(); g.restore();
    tx(a, 212, yy + 73, "700 40px", "#fff"); tx(b, 212, yy + 118, "500 31px", "#a39d95");
    g.fillStyle = "#25d366"; g.beginPath(); g.arc(w - 134, yy + 79, 43, 0, 7); g.fill(); g.strokeStyle = "#06210f"; g.lineWidth = 6; g.lineJoin = "round"; g.stroke(new Path2D(`M${w - 156} ${yy + 101}l6-17a24 24 0 1 1 11 11z`));
  });
});
const fs = new T.ShapeGeometry(forma(CW - 0.17, CH - 0.17, 0.21), 32); { const p = fs.attributes.position, v = fs.attributes.uv; for (let i = 0; i < p.count; i++) v.setXY(i, p.getX(i) / (CW - 0.17) + 0.5, p.getY(i) / (CH - 0.17) + 0.5); }
por(cel, fs, new T.MeshPhysicalMaterial({ color: "#000", emissive: "#fff", emissiveMap: ui, emissiveIntensity: 1, roughness: 0.16, specularIntensity: 0.5 }), 0, 0, 0.066);

// --- Etiqueta pendurada na caixa ---------------------------------------------------------
const et = new T.Group(); et.position.set(0.72, 1.0, P / 2 + 0.16); et.rotation.set(-0.04, 0.05, 0.09); caixa.add(et);
const fe = new T.Shape(); [[-0.42, -0.78], [0.42, -0.78], [0.42, 0.5], [0.2, 0.76], [-0.2, 0.76], [-0.42, 0.5]].forEach(([a, b], i) => fe[i ? "lineTo" : "moveTo"](a, b)); fe.closePath();
const furo = new T.Path(); furo.absarc(0, 0.56, 0.065, 0, Math.PI * 2, true); fe.holes.push(furo);
por(et, new T.ExtrudeGeometry(fe, { depth: 0.025, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 24 }), new T.MeshPhysicalMaterial({ color: "#ff5f00", roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.4 }));
por(et, new T.TorusGeometry(0.08, 0.018, 12, 40), new T.MeshPhysicalMaterial({ color: "#1a1a1a", metalness: 1, roughness: 0.3 }), 0, 0.56, 0.03);
const te = tela(672, 900, (g) => { g.drawImage(logo, 0, 0, 488, 480, 176, 150, 320, 315); g.globalCompositeOperation = "source-in"; g.fillStyle = "#0d0d0d"; g.fillRect(0, 0, 672, 900); g.globalCompositeOperation = "source-over"; g.font = "800 62px Montserrat"; g.textAlign = "center"; g.fillText("ATACADO", 336, 600); g.fillRect(150, 660, 372, 8); g.font = "700 44px Montserrat"; g.fillText("DIRETO", 336, 740); });
por(et, new T.PlaneGeometry(0.8, 1.07), new T.MeshPhysicalMaterial({ map: te, transparent: true, roughness: 0.6 }), 0, -0.2, 0.036);
const corda = (p) => por(caixa, new T.TubeGeometry(new T.CatmullRomCurve3(p.map((a) => new T.Vector3(...a))), 80, 0.02, 8), tecido("#1b1a19", sarja, 8));
corda([[0.67, 1.56, P / 2 + 0.2], [0.6, 1.85, P / 2 + 0.3], [0.5, 2.2, P / 2 + 0.1], [0.45, 2.3, P / 2 - 0.25]]); corda([[0.67, 1.56, P / 2 + 0.17], [0.75, 1.85, P / 2 + 0.3], [0.72, 2.2, P / 2 + 0.1], [0.6, 2.3, P / 2 - 0.25]]);

// --- Chao, luz, camera ------------------------------------------------------------------------
por(cena, new T.PlaneGeometry(60, 60), new T.MeshPhysicalMaterial({ color: "#0c0b0b", roughness: 0.42, specularIntensity: 0.6 }), 0, 0, 0, -Math.PI / 2);
const luz = (cor, i, w, h, x, yy, z, ax = 0, ay = 1.8, az = 0) => { const l = new T.RectAreaLight(cor, i, w, h); l.position.set(x, yy, z); l.lookAt(ax, ay, az); cena.add(l); };
luz("#fff4e8", 11, 5, 5, -6, 8.5, 6.5); luz("#ff7a1a", 26, 2.2, 6, 6.5, 4.6, -5); luz("#ffffff", 3.2, 4, 6, 8, 4, 7.5); luz("#ffd9b8", 9, 6, 1.6, -5, 6, -6);
const ceu = new GradientEquirectTexture(); ceu.topColor.set("#3a3a3d"); ceu.bottomColor.set("#050505"); ceu.update(); cena.environment = ceu; cena.environmentIntensity = 0.5; cena.background = new T.Color("#000");
const cam = new T.PerspectiveCamera(27, L / A, 0.1, 100); cam.position.set(0.9, 4.7, 14.6); cam.lookAt(0.28, 2.02, 0); cam.updateMatrixWorld(); cena.updateMatrixWorld(true);

const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(L, A); r.toneMapping = T.AgXToneMapping; r.toneMappingExposure = +(q.get("e") || 1.25); document.body.append(r.domElement);
const gl = r.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info"); avisar("gpu " + (dbg && gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)));
const pt = new WebGLPathTracer(r); pt.tiles.set(2, 2); pt.bounces = 6; pt.filterGlossyFactor = 0.6; pt.renderDelay = 0; pt.fadeDuration = 0; pt.minSamples = 0; pt.rasterizeScene = false; pt.dynamicLowRes = false;
pt.setScene(cena, cam); avisar("cena pronta");
let ultimo = 0;
async function passo() {
  for (let i = 0; i < 4; i++) pt.renderSample();
  if (pt.samples >= ultimo + 20) { ultimo = pt.samples; avisar("amostras " + Math.round(ultimo)); }
  if (pt.samples < AMOSTRAS) return setTimeout(passo, 0);
  r.domElement.toBlob((b) => fetch("/salvar", { method: "POST", body: b }));
}
passo();
