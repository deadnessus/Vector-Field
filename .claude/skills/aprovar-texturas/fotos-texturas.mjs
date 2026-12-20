#!/usr/bin/env node
// Fotos das texturas do jogo, para o agente "aprovador-texturas" conferir (skill aprovar-texturas).
// Abre o jogo num navegador sem janela e anota TODA textura que o jogo manda para a placa de vídeo (arquivos de
// imagem, desenhos feitos em canvas pelo código, dados), tira fotos das cenas e salva em fotos-texturas/ (fora do git):
//   texturas/NNN-*.png   cada textura (e NNN-*-repetida.png: ela repetida lado a lado, para ver as emendas)
//   prancha-N.png        folhas com várias texturas, com número, tamanho, origem e avisos
//   cena-NN-*.png        fotos do jogo em cada cena (e uma da primeira cena no celular)
//   LEIA.md              versão, erros, cenas e a tabela das texturas com avisos automáticos
//   texturas.json        a mesma lista, para programas
// Serve para qualquer jogo WebGL (Three.js, WebGL puro...). Não muda nada no jogo.
//
// Uso (na raiz do repositório do jogo):
//   node .claude/skills/aprovar-texturas/fotos-texturas.mjs               todas as cenas
//   node .claude/skills/aprovar-texturas/fotos-texturas.mjs centro,loja   só algumas cenas
//   node .claude/skills/aprovar-texturas/fotos-texturas.mjs --config outro.json
// Configuração (opcional): texturas.config.json na raiz do repositório (o formato está na SKILL.md).
// Sem ela, abre o index.html, espera 4 segundos e fotografa a primeira tela.
// Precisa do Playwright com o Chromium (já vem nas sessões do Claude na nuvem). Se faltar, na raiz do jogo:
//   npm i -D playwright && npx playwright install chromium
// Sai com código 1 se algo falhou ou se a página teve erro de JavaScript.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const USO = 'Uso: node .claude/skills/aprovar-texturas/fotos-texturas.mjs [cena1,cena2] [--config arquivo.json]\n' +
  '  Sem cenas: todas as cenas do texturas.config.json (sem configuração: só a primeira tela).\n' +
  '  As fotos e a lista vão para fotos-texturas/ (fora do git).';
const sair = (msg) => { console.error(`ERRO: ${msg}`); process.exit(1); };
const MB = 1024 * 1024;

// ---------- Argumentos ----------
const args = process.argv.slice(2);
let arqConfig = null;
const soCenas = [];
for (let k = 0; k < args.length; k++) {
  const a = args[k];
  if (a === '--ajuda' || a === '--help' || a === '-h') { console.log(USO); process.exit(0); }
  if (a === '--config') { arqConfig = args[++k]; if (!arqConfig) sair('faltou o nome do arquivo depois de --config.'); }
  else if (a.startsWith('--config=')) arqConfig = a.slice('--config='.length);
  else if (a.startsWith('-')) sair(`opção desconhecida: ${a}\n${USO}`);
  else soCenas.push(...a.split(',').map((s) => s.trim()).filter(Boolean));
}

// ---------- Raiz do repositório e configuração ----------
const git = (cmd) => execSync(`git ${cmd}`, { cwd: RAIZ, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
let RAIZ = process.cwd();
try { RAIZ = git('rev-parse --show-toplevel') || RAIZ; } catch { /* não é um repositório git: usa a pasta atual */ }

const caminhoConfig = arqConfig ? path.resolve(process.cwd(), arqConfig) : path.join(RAIZ, 'texturas.config.json');
let cfg = {};
if (fs.existsSync(caminhoConfig)) {
  try { cfg = JSON.parse(fs.readFileSync(caminhoConfig, 'utf8')); } catch (e) { sair(`${caminhoConfig} não é um JSON válido: ${e.message}`); }
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) sair(`${caminhoConfig} precisa ser um objeto JSON ({ ... }).`);
} else if (arqConfig) sair(`não achei o arquivo de configuração ${caminhoConfig}.`);

const numero = (v, padrao) => (v !== null && v !== '' && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : padrao);
const pastaRel = cfg.pasta || (!fs.existsSync(path.join(RAIZ, 'index.html')) && fs.existsSync(path.join(RAIZ, 'public', 'index.html')) ? 'public' : '.');
const PASTA = path.resolve(RAIZ, pastaRel);
const PAGINA = String(cfg.pagina || 'index.html').replace(/^\/+/, '');
if (!fs.existsSync(path.join(PASTA, PAGINA.split(/[?#]/)[0]))) {
  sair(`não achei ${path.join(pastaRel, PAGINA)} em ${RAIZ}. Diga onde está o jogo no texturas.config.json ("pasta" e "pagina").`);
}
const ESPERAR = numero(cfg.esperar, 4000);
const CELULAR = cfg.celular !== false;
const TROCAR = cfg.trocar && typeof cfg.trocar === 'object' ? cfg.trocar : {};
const todasCenas = (Array.isArray(cfg.cenas) && cfg.cenas.length ? cfg.cenas : [{ nome: 'inicio' }]).map((c, k) => ({
  nome: String((c && c.nome) || `cena-${k + 1}`), endereco: String((c && c.endereco) || ''), js: String((c && c.js) || ''),
  esperar: c && c.esperar !== undefined ? numero(c.esperar, ESPERAR) : ESPERAR, descricao: String((c && c.descricao) || ''),
}));
const desconhecidas = soCenas.filter((n) => !todasCenas.some((c) => c.nome === n));
if (desconhecidas.length) console.log(`Aviso: cena(s) que não existem: ${desconhecidas.join(', ')} (as cenas são: ${todasCenas.map((c) => c.nome).join(', ')})`);
const CENAS = soCenas.length ? todasCenas.filter((c) => soCenas.includes(c.nome)) : todasCenas;
if (!CENAS.length) sair('nenhuma cena para fotografar.');

// ---------- Playwright (vem de NODE_PATH nas sessões na nuvem, por isso createRequire e não import) ----------
function carregarPlaywright() {
  const lugares = [import.meta.url, pathToFileURL(path.join(RAIZ, 'package.json')).href, pathToFileURL(path.join(process.cwd(), 'package.json')).href];
  for (const lugar of lugares) {
    try { return createRequire(lugar)('playwright'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
  }
  return null;
}
const pw = carregarPlaywright();
if (!pw) sair('não achei o Playwright (o navegador sem janela que tira as fotos).\nPara instalar, rode na raiz do jogo:\n  npm i -D playwright && npx playwright install chromium');
const { chromium, devices } = pw;

// ---------- Versão do jogo (antes de mexer em qualquer arquivo) ----------
function versao() {
  try {
    const v = git('rev-parse --short HEAD');
    return v + (git('status --porcelain') ? ' + mudanças ainda não salvas' : '');
  } catch { return '? (sem git)'; }
}
const VERSAO = versao();
const QUANDO = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

// ---------- Pasta das fotos (apaga a anterior) e .gitignore ----------
const OUT = path.join(RAIZ, 'fotos-texturas');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'texturas'), { recursive: true });
const arqIgnore = path.join(RAIZ, '.gitignore');
if (fs.existsSync(arqIgnore)) {
  const texto = fs.readFileSync(arqIgnore, 'utf8');
  if (!texto.split(/\r?\n/).some((l) => /^\/?fotos-texturas\/?$/.test(l.trim()))) {
    fs.appendFileSync(arqIgnore, (texto && !texto.endsWith('\n') ? '\n' : '') + 'fotos-texturas/\n');
    console.log('.gitignore: acrescentei "fotos-texturas/" (as fotos não vão para o git; faça o commit do .gitignore)');
  }
} else if (fs.existsSync(path.join(RAIZ, '.git'))) console.log('Aviso: não há .gitignore na raiz. Não faça commit da pasta fotos-texturas/.');

// ---------- Servidor de arquivos do jogo (só neste computador) ----------
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.bmp': 'image/bmp',
  '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.ktx2': 'image/ktx2',
  '.basis': 'application/octet-stream', '.hdr': 'application/octet-stream', '.exr': 'image/x-exr', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
  '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf',
};
const mime = (arq) => MIME[path.extname(arq).toLowerCase()] || 'application/octet-stream';
const naoAchados = new Set();

function servir(pasta, anotar404) {
  const raiz = path.resolve(pasta);
  const servidor = http.createServer((req, res) => {
    let pedido = null;
    try { pedido = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { /* endereço quebrado: 404 */ }
    let arq = pedido !== null ? path.resolve(raiz, '.' + pedido) : null;
    const dentro = arq && (arq === raiz || arq.startsWith(raiz + path.sep)); // bloqueia "../" para fora da pasta
    if (dentro) { try { if (fs.statSync(arq).isDirectory()) arq = path.join(arq, 'index.html'); } catch { /* não existe: 404 abaixo */ } }
    const naoAchou = () => {
      if (anotar404 && pedido && pedido !== '/favicon.ico') naoAchados.add(pedido);
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      res.end('não encontrado');
    };
    if (!dentro) return naoAchou();
    fs.readFile(arq, (erro, corpo) => {
      if (erro) return naoAchou();
      res.writeHead(200, { 'content-type': mime(arq), 'cache-control': 'no-store' });
      res.end(corpo);
    });
  });
  return new Promise((pronto) => servidor.listen(0, '127.0.0.1', () => pronto({
    url: `http://127.0.0.1:${servidor.address().port}/`,
    fechar: () => new Promise((f) => { servidor.closeAllConnections?.(); servidor.close(() => f()); }),
  })));
}

// ---------- Rede: endereços de fora do jogo ----------
// Os jogos não devem usar outros sites. Para testar mesmo assim, o que está em "trocar" (e bibliotecas do jsdelivr/unpkg
// que existem em node_modules) é entregue a partir dos arquivos do repositório. O resto segue, mas fica anotado.
const externos = new Set(), trocados = new Map(), avisosRede = new Set(), versoesConferidas = new Set();
const semConsulta = (u) => String(u).split(/[?#]/)[0];
const ehLocal = (host) => ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host);
const ehArquivo = (arq) => { try { return fs.statSync(arq).isFile(); } catch { return false; } };

function arquivoLocal(url) {
  const limpo = semConsulta(url);
  for (const [de, para] of Object.entries(TROCAR)) {
    const pasta = de.endsWith('/');
    if (pasta ? !limpo.startsWith(de) : url !== de && limpo !== semConsulta(de)) continue;
    const arq = path.resolve(RAIZ, String(para), pasta ? limpo.slice(de.length) : '');
    if (ehArquivo(arq)) return { arquivo: arq };
    return { aviso: `O "trocar" do texturas.config.json manda "${limpo}" para "${path.relative(RAIZ, arq)}", mas esse arquivo não existe.` };
  }
  const m = /^https:\/\/(cdn\.jsdelivr\.net\/npm|unpkg\.com)\/((?:@[^/@]+\/)?[^/@]+)(?:@([^/]+))?\/(.+)$/.exec(limpo);
  if (!m) return null;
  const [, site, pacote, pedida, resto] = m;
  for (const base of [RAIZ, PASTA]) {
    const dirPacote = path.join(base, 'node_modules', pacote);
    const arq = path.resolve(dirPacote, resto);
    if (!arq.startsWith(dirPacote + path.sep) || !ehArquivo(arq)) continue;
    conferirVersao(pacote, pedida, dirPacote);
    return { arquivo: arq };
  }
  const nome = pacote + (pedida ? `@${pedida}` : '');
  return { aviso: `O jogo pede ${nome} do site ${site.split('/')[0]} e ele não está em node_modules. Para testar sem internet, rode na raiz do jogo: npm install ${nome} (ou npm install, se já estiver no package.json). Melhor ainda: guarde a biblioteca dentro do jogo (pasta vendor/).` };
}
function conferirVersao(pacote, pedida, dirPacote) {
  if (!pedida || !/^\d+\.\d+\.\d+/.test(pedida) || versoesConferidas.has(pacote)) return;
  versoesConferidas.add(pacote);
  try {
    const instalada = JSON.parse(fs.readFileSync(path.join(dirPacote, 'package.json'), 'utf8')).version;
    if (instalada && instalada !== pedida) avisosRede.add(`O jogo pede ${pacote}@${pedida}, mas em node_modules está a ${instalada} (usei a ${instalada}). Para usar a mesma: npm install ${pacote}@${pedida}`);
  } catch { /* sem package.json: não dá para conferir a versão */ }
}
async function rede(route) {
  const url = route.request().url();
  const achado = arquivoLocal(url);
  let corpo = null;
  if (achado && achado.arquivo) {
    try { corpo = fs.readFileSync(achado.arquivo); } catch (e) { avisosRede.add(`Não consegui ler ${achado.arquivo}: ${e.message}`); }
  }
  if (corpo) {
    trocados.set(semConsulta(url), path.relative(RAIZ, achado.arquivo));
    await route.fulfill({ status: 200, body: corpo, headers: { 'content-type': mime(achado.arquivo), 'access-control-allow-origin': '*', 'cache-control': 'no-store' } }).catch(() => { /* a página já fechou */ });
    return;
  }
  if (achado && achado.aviso) avisosRede.add(achado.aviso);
  externos.add(semConsulta(url));
  await route.continue().catch(() => { /* a página já fechou */ });
}

// ---------- O que roda DENTRO da página, antes do código do jogo ----------
// Embrulha as funções do WebGL que enviam texturas e anota cada textura: de onde veio (o lugar do código que criou o
// canvas, ou o arquivo da imagem), tamanho, repetição, mipmap e uma cópia da imagem. Sempre chama a função original
// e nunca deixa um erro desta ferramenta chegar ao jogo (os erros dela ficam em __texturasCapturadas.falhas).
function capturaNaPagina() {
  'use strict';
  if (window.__texturasCapturadas) return;
  const BIBLIOTECA = /three\.module|three\.min|three\.core|three\.webgpu|babylon|pixi|phaser|playcanvas|\/vendor\/|\/node_modules\/|\/lib\/three|\/examples\/jsm\/|\/addons\//i;
  const T2D = 0x0DE1, CUBO = 0x8513, FACE0 = 0x8515, UNIDADE0 = 0x84C0, CLAMP = 0x812F, REPEAT = 0x2901;
  const WRAP_S = 0x2802, WRAP_T = 0x2803, FILTRO_MIN = 0x2801, FLIP_Y = 0x9240, ALINHAMENTO = 0x0CF5, UBYTE = 0x1401, LUM_ALFA = 0x190A;
  const CANAIS = { 0x1908: 4, 0x1907: 3, 0x190A: 2, 0x1909: 1, 0x1906: 1, 0x1903: 1, 0x8227: 2 }; // RGBA RGB LUMINANCE_ALPHA LUMINANCE ALPHA RED RG
  const CANAIS_OUTROS = { 0x1902: 1, 0x84F9: 1, 0x8D94: 1, 0x8228: 2, 0x8D98: 3, 0x8D99: 4 }; // profundidade e formatos inteiros
  const BYTES_CANAL = { 0x1400: 1, 0x1401: 1, 0x1402: 2, 0x1403: 2, 0x1404: 4, 0x1405: 4, 0x1406: 4, 0x140B: 2, 0x8D61: 2 };
  const BYTES_PACOTE = { 0x8033: 2, 0x8034: 2, 0x8363: 2, 0x84FA: 4, 0x8368: 4, 0x8C3B: 4, 0x8C3E: 4, 0x8DAD: 8 };
  const BYTES_INTERNO = { 0x8229: 1, 0x822B: 2, 0x8051: 4, 0x8058: 4, 0x8C41: 4, 0x8C43: 4, 0x881A: 8, 0x881B: 8, 0x8814: 16, 0x8815: 16, 0x822D: 2, 0x822E: 4,
    0x822F: 4, 0x8230: 8, 0x81A5: 2, 0x81A6: 4, 0x8CAC: 4, 0x88F0: 4, 0x8CAD: 8, 0x8D62: 2, 0x8056: 2, 0x8057: 2, 0x8059: 4, 0x8C3A: 4 };
  const FILTROS = { 0x2600: 'NEAREST', 0x2601: 'LINEAR', 0x2700: 'NEAREST_MIPMAP_NEAREST', 0x2701: 'LINEAR_MIPMAP_NEAREST', 0x2702: 'NEAREST_MIPMAP_LINEAR', 0x2703: 'LINEAR_MIPMAP_LINEAR' };
  const ehComprimido = (f) => (f >= 0x83F0 && f <= 0x83F3) || (f >= 0x8C4C && f <= 0x8C4F) || f === 0x8D64 || (f >= 0x9270 && f <= 0x9279) ||
    (f >= 0x8C00 && f <= 0x8C03) || (f >= 0x93B0 && f <= 0x93BD) || (f >= 0x93D0 && f <= 0x93DD) || (f >= 0x8E8C && f <= 0x8E8F) || (f >= 0x8DBB && f <= 0x8DBE);
  const FONTES = [['canvas', 'HTMLCanvasElement'], ['canvas', 'OffscreenCanvas'], ['imagem', 'HTMLImageElement'], ['bitmap', 'ImageBitmap'],
    ['video', 'HTMLVideoElement'], ['video', 'VideoFrame'], ['dados', 'ImageData']];

  const criarElemento = Document.prototype.createElement;
  const getContextOriginal = HTMLCanvasElement.prototype.getContext;
  const paraDataURL = HTMLCanvasElement.prototype.toDataURL;
  const canvasOrigem = new WeakMap(), bitmapOrigem = new WeakMap(), blobOrigem = new WeakMap();
  const estados = new WeakMap(), infoDe = new WeakMap(), todas = [], falhas = [];
  let proximo = 1;
  const anotarFalha = (onde, e) => { if (falhas.length < 20) falhas.push(onde + ': ' + String((e && e.message) || e)); };

  // ----- de onde veio: a pilha de chamadas, sem esta ferramenta e sem as bibliotecas (three.js etc.) -----
  function pilha() {
    const limite = Error.stackTraceLimit, preparo = Error.prepareStackTrace;
    try { Error.stackTraceLimit = 50; Error.prepareStackTrace = undefined; return String(new Error().stack || ''); }
    finally { Error.stackTraceLimit = limite; Error.prepareStackTrace = preparo; }
  }
  function caminho(url) {
    const u = String(url).split(/[?#]/)[0], base = location.origin + '/';
    return u.startsWith(base) ? u.slice(base.length) : u;
  }
  function cadeia(texto) {
    const jogo = []; let lib = '';
    for (const linha of String(texto).split('\n')) {
      const m = /^\s*at (?:async )?(?:(.+?) \()?((?:https?|file):\/\/[^\s)]+?):(\d+):\d+\)?\s*$/.exec(linha);
      if (!m) continue; // esta ferramenta (fotos-texturas-ferramenta.js), código do navegador e eval não têm endereço
      if (BIBLIOTECA.test(m[2])) { if (!lib) lib = caminho(m[2]).split('/').pop(); continue; }
      let nome = (m[1] || '').replace(/^new /, '').replace(/^(?:Object|Window|HTMLDocument|Document|globalThis|Array|Function|Promise)\./, '');
      if (nome.includes('<anonymous>')) nome = '';
      const quadro = caminho(m[2]) + ':' + m[3] + (nome ? ' (' + nome + ')' : '');
      if (jogo[jogo.length - 1] !== quadro) jogo.push(quadro);
      if (jogo.length === 3) break;
    }
    if (jogo.length) return { texto: jogo.join(' ← '), conhecida: true };
    return { texto: lib ? 'criada dentro da biblioteca ' + lib : '', conhecida: false };
  }
  function srcCurto(u) {
    if (!u) return '';
    if (u.startsWith('data:')) return 'imagem embutida (' + u.slice(0, Math.max(5, u.search(/[;,]/))) + ')';
    if (u.startsWith('blob:')) return 'imagem embutida (blob)';
    return caminho(u);
  }
  function tipoDaFonte(x) {
    if (!x || typeof x !== 'object' || ArrayBuffer.isView(x)) return null;
    for (const [tipo, nome] of FONTES) { const C = window[nome]; if (typeof C === 'function' && x instanceof C) return tipo; }
    return null;
  }
  function origemDaFonte(f, tipo) {
    if (tipo === 'canvas') return canvasOrigem.get(f) || { texto: '', conhecida: false };
    if (tipo === 'imagem' || tipo === 'video') { const s = srcCurto(f.currentSrc || f.src || ''); return { texto: s, conhecida: !!s && !s.startsWith('imagem embutida') }; }
    if (tipo === 'bitmap') return bitmapOrigem.get(f) || { texto: '', conhecida: false };
    return { texto: '', conhecida: false };
  }
  function descreverFonte(f) {
    if (typeof Blob === 'function' && f instanceof Blob) {
      const u = blobOrigem.get(f);
      return u ? { texto: u, conhecida: !u.startsWith('imagem embutida') } : { texto: 'imagem embutida (' + (f.type || 'blob') + ')', conhecida: false };
    }
    const tipo = tipoDaFonte(f);
    return tipo ? origemDaFonte(f, tipo) : null;
  }

  // ----- canvas: anota onde cada um ganhou o primeiro contexto (é onde a textura é desenhada) -----
  function embrulharGetContext(proto) {
    const orig = proto && proto.getContext;
    if (typeof orig !== 'function') return;
    proto.getContext = function () {
      const ctx = orig.apply(this, arguments);
      try { if (ctx && !canvasOrigem.has(this)) canvasOrigem.set(this, cadeia(pilha())); } catch (e) { anotarFalha('getContext', e); }
      return ctx;
    };
  }
  embrulharGetContext(HTMLCanvasElement.prototype);
  if (typeof OffscreenCanvas === 'function') embrulharGetContext(OffscreenCanvas.prototype);

  // ----- imagens carregadas como bitmap (ex.: modelos .glb): guarda o nome do arquivo -----
  if (typeof Response === 'function' && typeof Response.prototype.blob === 'function') {
    const orig = Response.prototype.blob;
    Response.prototype.blob = function () {
      const url = this.url, p = orig.apply(this, arguments);
      if (!url || !p || typeof p.then !== 'function') return p;
      return p.then((b) => { try { blobOrigem.set(b, srcCurto(url)); } catch (e) { anotarFalha('blob', e); } return b; });
    };
  }
  if (typeof window.createImageBitmap === 'function') {
    const orig = window.createImageBitmap;
    window.createImageBitmap = function (fonte) {
      const p = orig.apply(this || window, arguments);
      let d = null;
      try { d = descreverFonte(fonte); } catch (e) { anotarFalha('createImageBitmap', e); }
      if (!d || !p || typeof p.then !== 'function') return p;
      return p.then((b) => { try { bitmapOrigem.set(b, d); } catch (e) { anotarFalha('createImageBitmap', e); } return b; });
    };
  }

  // ----- telas auxiliares (usam o getContext original, para não entrarem na lista) -----
  function novaTela(w, h) { const c = criarElemento.call(document, 'canvas'); c.width = w; c.height = h; return c; }
  function ctx2d(c, ler) { return getContextOriginal.call(c, '2d', ler ? { willReadFrequently: true } : undefined); }
  function tamanhoDe(f) {
    if (!f) return [0, 0];
    return [f.naturalWidth || f.videoWidth || f.displayWidth || f.width || 0, f.naturalHeight || f.videoHeight || f.displayHeight || f.height || 0];
  }
  function foto(fonte, max) { // cópia reduzida (no máximo "max" px no lado maior) do que foi enviado, na hora do envio
    const [w, h] = tamanhoDe(fonte);
    if (!(w > 0 && h > 0)) return null;
    const k = Math.min(1, max / Math.max(w, h));
    const t = novaTela(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))), g = ctx2d(t);
    g.imageSmoothingQuality = 'high';
    if (typeof ImageData === 'function' && fonte instanceof ImageData) {
      const tmp = novaTela(w, h); ctx2d(tmp).putImageData(fonte, 0, 0); g.drawImage(tmp, 0, 0, t.width, t.height);
    } else g.drawImage(fonte, 0, 0, t.width, t.height);
    return t;
  }
  function bytesPorPixel(formato, tipo) {
    if (BYTES_PACOTE[tipo]) return BYTES_PACOTE[tipo];
    return (CANAIS[formato] || CANAIS_OUTROS[formato] || 4) * (BYTES_CANAL[tipo] || 1);
  }
  function copiarDados(d, off, w, h, formato, tipo, e) { // números (Uint8Array): copia para dar para ver depois
    const canais = CANAIS[formato];
    if (tipo !== UBYTE || !canais || !(w > 0 && h > 0) || w * h > 1024 * 1024 || !d || d.BYTES_PER_ELEMENT !== 1) return null;
    const alinhamento = [1, 2, 4, 8].includes(e.alinhamento) ? e.alinhamento : 4;
    const linha = Math.ceil(w * canais / alinhamento) * alinhamento, precisa = linha * (h - 1) + w * canais, ini = off || 0;
    if (ini + precisa > d.length) return null;
    return { bytes: d.slice(ini, ini + precisa), w, h, canais, formato, linha, flipY: e.flipY };
  }
  function hash(bytes, extra) {
    let a = 0x811c9dc5, b = 0x9747b28c;
    const s = String(extra || '');
    for (let k = 0; k < s.length; k++) { a = Math.imul(a ^ s.charCodeAt(k), 0x01000193); b = Math.imul(b ^ s.charCodeAt(k), 0x5bd1e995); }
    for (let k = 0; k < bytes.length; k++) { a = Math.imul(a ^ bytes[k], 0x01000193); b = Math.imul(b ^ bytes[k], 0x5bd1e995); b ^= b >>> 15; }
    return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
  }
  function impressaoDados(d) { // para dados que não dá para mostrar: uma amostra dos bytes
    try {
      const b = new Uint8Array(d.buffer, d.byteOffset, d.byteLength), n = Math.min(b.length, 4096), passo = Math.max(1, Math.floor(b.length / 4096)), am = new Uint8Array(n);
      for (let k = 0; k < n; k++) am[k] = b[k * passo];
      return hash(am, b.length);
    } catch (e) { anotarFalha('impressaoDados', e); return null; }
  }

  // ----- estado de cada contexto WebGL e de cada textura -----
  function estado(gl) {
    let e = estados.get(gl);
    if (!e) { e = { unidade: 0, d2: [], cubo: [], flipY: false, alinhamento: 4 }; estados.set(gl, e); }
    return e;
  }
  function ligada(gl, alvo) {
    const e = estado(gl);
    if (alvo === T2D) return { tex: e.d2[e.unidade], face: -1 };
    if (alvo === CUBO) return { tex: e.cubo[e.unidade], face: -1 };
    if (alvo >= FACE0 && alvo < FACE0 + 6) return { tex: e.cubo[e.unidade], face: alvo - FACE0 };
    return null;
  }
  function info(tex) {
    let i = infoDe.get(tex);
    if (!i) {
      i = { id: proximo++, wrapS: REPEAT, wrapT: REPEAT, filtroMin: 0x2702, mipmap: false, niveis: 1, envios: 0, largura: 0, altura: 0, bpp: 0,
        cubo: false, comprimida: false, parcial: false, alocada: false, apagada: false, conteudo: null, faces: null, origemEnvio: '', bytesComprimidos: {} };
      infoDe.set(tex, i); todas.push(i);
    }
    return i;
  }
  function registrar(gl, i, face, fonte, dados, off, w, h, formato, tipo) {
    const de = fonte ? tipoDaFonte(fonte) : null;
    let novo;
    if (de) novo = { de, ref: fonte, fonte };
    else if (dados === null || dados === undefined) return; // só reservou espaço: alvo de desenho (sombra, reflexo...)
    else if (ArrayBuffer.isView(dados)) novo = { de: 'dados', ref: dados };
    else novo = { de: 'dados', ref: null }; // veio de um buffer da placa: não dá para ver
    const atual = face >= 0 ? i.faces && i.faces[face] : i.conteudo;
    if (atual && novo.ref && atual.ref === novo.ref && i.envios > 3 && i.envios % 30 !== 0) return; // a mesma fonte enviada de novo (animação): não copia toda vez
    if (novo.fonte) {
      novo.foto = foto(fonte, face >= 0 ? 256 : 1024);
      const o = origemDaFonte(fonte, de); novo.origem = o.texto; novo.conhecida = o.conhecida;
    } else if (novo.ref) {
      novo.dados = copiarDados(dados, off, w, h, formato, tipo, estado(gl));
      if (!novo.dados) novo.impressao = impressaoDados(dados);
    }
    if (!novo.origem && !i.origemEnvio) i.origemEnvio = cadeia(pilha()).texto;
    if (face >= 0) { if (!i.faces) i.faces = []; i.faces[face] = novo; } else i.conteudo = novo;
  }
  function aoEnviar(gl, a, sub) { // texImage2D e texSubImage2D, com todas as formas de chamar
    const l = ligada(gl, a[0]);
    if (!l || !l.tex) return;
    const i = info(l.tex), curta = a.length === (sub ? 7 : 6), p = sub ? 4 : 3;
    let w, h, formato, tipo, fonte = null, dados = null, off = 0;
    if (curta) { formato = a[p]; tipo = a[p + 1]; fonte = a[p + 2]; [w, h] = tamanhoDe(fonte); }
    else { w = a[p]; h = a[p + 1]; formato = a[6]; tipo = a[7]; if (tipoDaFonte(a[8])) fonte = a[8]; else dados = a[8]; off = a[9] || 0; }
    i.alocada = true;
    if (a[1] > 0) { i.mipmap = true; return; } // mipmap feito à mão
    if (l.face >= 0) i.cubo = true;
    if (sub) {
      i.envios++;
      if (!i.largura) { i.largura = w; i.altura = h; }
      if (!i.bpp) i.bpp = fonte ? 4 : bytesPorPixel(formato, tipo);
      if (a[2] !== 0 || a[3] !== 0 || w < i.largura || h < i.altura) { i.parcial = true; return; } // só um pedaço
    } else {
      i.largura = w; i.altura = h; i.bpp = fonte ? 4 : bytesPorPixel(formato, tipo);
      if (fonte || (dados !== null && dados !== undefined)) i.envios++;
    }
    registrar(gl, i, l.face, fonte, dados, off, w, h, formato, tipo);
  }
  function aoComprimida(gl, a, sub) {
    const l = ligada(gl, a[0]);
    if (!l || !l.tex) return;
    const i = info(l.tex), d = sub ? a[7] : a[6];
    i.alocada = true; i.comprimida = true;
    if (l.face >= 0) i.cubo = true;
    if (ArrayBuffer.isView(d)) i.bytesComprimidos[l.face + ':' + a[1]] = d.byteLength;
    if (a[1] > 0) { i.mipmap = true; return; }
    i.envios++;
    if (!sub || !i.largura) { i.largura = sub ? a[4] : a[3]; i.altura = sub ? a[5] : a[4]; }
    if (!i.impressaoDados && ArrayBuffer.isView(d)) i.impressaoDados = impressaoDados(d);
    if (!i.origemEnvio) i.origemEnvio = cadeia(pilha()).texto;
  }
  function depois(proto, nome, fn) {
    const orig = proto && proto[nome];
    if (typeof orig !== 'function') return;
    proto[nome] = function () {
      const r = orig.apply(this, arguments);
      try { fn(this, arguments); } catch (e) { anotarFalha(nome, e); }
      return r;
    };
  }
  for (const nomeClasse of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
    const C = window[nomeClasse];
    if (typeof C !== 'function') continue;
    const p = C.prototype;
    depois(p, 'activeTexture', (gl, a) => { estado(gl).unidade = a[0] - UNIDADE0; });
    depois(p, 'bindTexture', (gl, a) => { const e = estado(gl); if (a[0] === T2D) e.d2[e.unidade] = a[1]; else if (a[0] === CUBO) e.cubo[e.unidade] = a[1]; });
    depois(p, 'pixelStorei', (gl, a) => { const e = estado(gl); if (a[0] === FLIP_Y) e.flipY = !!a[1]; else if (a[0] === ALINHAMENTO) e.alinhamento = a[1]; });
    const parametro = (gl, a) => {
      const l = ligada(gl, a[0]);
      if (!l || !l.tex) return;
      const i = info(l.tex);
      if (a[1] === WRAP_S) i.wrapS = a[2]; else if (a[1] === WRAP_T) i.wrapT = a[2]; else if (a[1] === FILTRO_MIN) i.filtroMin = a[2];
    };
    depois(p, 'texParameteri', parametro);
    depois(p, 'texParameterf', parametro);
    depois(p, 'generateMipmap', (gl, a) => { const l = ligada(gl, a[0]); if (l && l.tex) info(l.tex).mipmap = true; });
    depois(p, 'texImage2D', (gl, a) => aoEnviar(gl, a, false));
    depois(p, 'texSubImage2D', (gl, a) => aoEnviar(gl, a, true));
    depois(p, 'compressedTexImage2D', (gl, a) => aoComprimida(gl, a, false));
    depois(p, 'compressedTexSubImage2D', (gl, a) => aoComprimida(gl, a, true));
    depois(p, 'texStorage2D', (gl, a) => { // WebGL2 (o Three.js reserva com texStorage2D e envia com texSubImage2D)
      const l = ligada(gl, a[0]);
      if (!l || !l.tex) return;
      const i = info(l.tex);
      i.alocada = true; i.niveis = a[1]; i.largura = a[3]; i.altura = a[4]; i.bpp = BYTES_INTERNO[a[2]] || 4;
      if (a[0] === CUBO) i.cubo = true;
      if (ehComprimido(a[2])) i.comprimida = true;
    });
    depois(p, 'deleteTexture', (gl, a) => { const i = a[0] && infoDe.get(a[0]); if (i) i.apagada = true; });
  }

  // ----- montar a lista: a mesma imagem em várias texturas vira uma linha só (com "copias") -----
  function tipoDe(i) {
    if (i.comprimida) return 'comprimida';
    if (i.cubo) return i.faces && i.faces.some(Boolean) ? 'cubo' : 'alvo';
    if (i.conteudo) return i.conteudo.de;
    return i.parcial ? 'dados' : 'alvo';
  }
  function memoria(i, tipo) {
    if (tipo === 'comprimida') { let s = 0; for (const k in i.bytesComprimidos) s += i.bytesComprimidos[k]; return s; }
    return i.largura * i.altura * (i.bpp || 4) * (i.cubo ? 6 : 1) * (i.mipmap || i.niveis > 1 ? 4 / 3 : 1);
  }
  function montar() {
    const lista = [], porFonte = new Map();
    for (const i of todas) {
      if (!i.alocada) continue;
      const tipo = tipoDe(i);
      if (tipo === 'alvo' && i.apagada) continue; // alvo temporário, já apagado
      const fonte = tipo !== 'cubo' && tipo !== 'comprimida' && i.conteudo && i.conteudo.fonte;
      const g = fonte && porFonte.get(fonte);
      if (g) { g.outras.push(i); continue; }
      const novo = { i, tipo, outras: [] };
      if (fonte) porFonte.set(fonte, novo);
      lista.push(novo);
    }
    return lista;
  }
  function telaDosDados(c) {
    const t = novaTela(c.w, c.h), g = ctx2d(t), img = g.createImageData(c.w, c.h), o = img.data, b = c.bytes;
    for (let y = 0; y < c.h; y++) {
      const yy = c.flipY ? y : c.h - 1 - y; // sem flipY, a 1ª linha dos dados fica embaixo (como aparece num plano)
      for (let x = 0; x < c.w; x++) {
        const s = y * c.linha + x * c.canais, d = (yy * c.w + x) * 4;
        if (c.canais >= 3) { o[d] = b[s]; o[d + 1] = b[s + 1]; o[d + 2] = b[s + 2]; o[d + 3] = c.canais === 4 ? b[s + 3] : 255; }
        else if (c.canais === 2 && c.formato === LUM_ALFA) { o[d] = o[d + 1] = o[d + 2] = b[s]; o[d + 3] = b[s + 1]; }
        else if (c.canais === 2) { o[d] = b[s]; o[d + 1] = b[s + 1]; o[d + 2] = 0; o[d + 3] = 255; }
        else { o[d] = o[d + 1] = o[d + 2] = b[s]; o[d + 3] = 255; }
      }
    }
    g.putImageData(img, 0, 0);
    return t;
  }
  function reduzir(t, max) {
    if (!t || Math.max(t.width, t.height) <= max) return t;
    const k = max / Math.max(t.width, t.height), r = novaTela(Math.max(1, Math.round(t.width * k)), Math.max(1, Math.round(t.height * k))), g = ctx2d(r);
    g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, 0, r.width, r.height);
    return r;
  }
  function desenhar(c, max) {
    if (!c) return null;
    return reduzir(c.foto || (c.dados && telaDosDados(c.dados)) || (c.fonte && foto(c.fonte, max)) || null, max);
  }
  function desenharCubo(i, grade) { // cruz (para ver) ou grade 3x2 (para medir)
    const faces = [0, 1, 2, 3, 4, 5].map((k) => desenhar(i.faces && i.faces[k], 256));
    const ok = faces.filter(Boolean);
    if (!ok.length) return null;
    const s = Math.max.apply(null, ok.map((f) => Math.max(f.width, f.height)));
    const pos = grade ? [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1]] : [[2, 1], [0, 1], [1, 0], [1, 2], [1, 1], [3, 1]]; // +X -X +Y -Y +Z -Z
    const t = novaTela(s * (grade ? 3 : 4), s * (grade ? 2 : 3)), g = ctx2d(t);
    faces.forEach((f, k) => { if (f) g.drawImage(f, pos[k][0] * s, pos[k][1] * s, s, s); });
    return t;
  }
  function repetida(t, nx, ny) {
    const k = Math.min(1, 512 / Math.max(t.width, t.height)), w = Math.max(1, Math.round(t.width * k)), h = Math.max(1, Math.round(t.height * k));
    const r = novaTela(w * nx, h * ny), g = ctx2d(r);
    g.imageSmoothingQuality = 'high';
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) g.drawImage(t, x * w, y * h, w, h);
    return r;
  }
  function medir(tela, W, H) { // numa cópia de até 256 px; o transparente conta como cinza médio
    const k = Math.min(1, 256 / Math.max(tela.width, tela.height)), w = Math.max(1, Math.round(tela.width * k)), h = Math.max(1, Math.round(tela.height * k));
    const t = novaTela(w, h), g = ctx2d(t, true);
    g.imageSmoothingQuality = 'high'; g.drawImage(tela, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, n = w * h, rgb = new Float32Array(n * 3), vistas = new Uint8Array(4096);
    let soma = 0, soma2 = 0, transp = 0, cores = 0;
    for (let q = 0; q < n; q++) {
      const a = d[q * 4 + 3], f = a / 255, r = d[q * 4] * f + 128 * (1 - f), gg = d[q * 4 + 1] * f + 128 * (1 - f), b = d[q * 4 + 2] * f + 128 * (1 - f);
      rgb[q * 3] = r; rgb[q * 3 + 1] = gg; rgb[q * 3 + 2] = b;
      const luz = 0.299 * r + 0.587 * gg + 0.114 * b; soma += luz; soma2 += luz * luz;
      if (a < 250) transp++;
      if (a >= 8) { const cor = ((d[q * 4] >> 4) << 8) | ((d[q * 4 + 1] >> 4) << 4) | (d[q * 4 + 2] >> 4); if (!vistas[cor]) { vistas[cor] = 1; cores++; } }
    }
    const media = soma / n;
    const dif = (p, q) => (Math.abs(rgb[p * 3] - rgb[q * 3]) + Math.abs(rgb[p * 3 + 1] - rgb[q * 3 + 1]) + Math.abs(rgb[p * 3 + 2] - rgb[q * 3 + 2])) / 3;
    let emendaX = null, emendaY = null; // borda contra borda, dividido pela diferença normal entre vizinhos (1 = sem costura)
    if (w >= 4) {
      let borda = 0, dentro = 0;
      for (let y = 0; y < h; y++) { const l0 = y * w; borda += dif(l0, l0 + w - 1); for (let x = 0; x < w - 1; x++) dentro += dif(l0 + x, l0 + x + 1); }
      emendaX = (borda / h) / Math.max(dentro / (h * (w - 1)), 0.5);
    }
    if (h >= 4) {
      let borda = 0, dentro = 0;
      for (let x = 0; x < w; x++) { borda += dif(x, (h - 1) * w + x); for (let y = 0; y < h - 1; y++) dentro += dif(y * w + x, (y + 1) * w + x); }
      emendaY = (borda / w) / Math.max(dentro / (w * (h - 1)), 0.5);
    }
    const t16 = novaTela(16, 16), g16 = ctx2d(t16, true);
    g16.imageSmoothingQuality = 'high'; g16.drawImage(tela, 0, 0, 16, 16);
    const arred = (v, c) => (v === null ? null : Math.round(v * c) / c);
    return { luz: arred(media, 10), contraste: arred(Math.sqrt(Math.max(0, soma2 / n - media * media)), 10), transparencia: arred(100 * transp / n, 10), cores,
      emendaX: arred(emendaX, 100), emendaY: arred(emendaY, 100), impressao: hash(g16.getImageData(0, 0, 16, 16).data, W + 'x' + H) };
  }
  const pot2 = (n) => n > 0 && (n & (n - 1)) === 0;
  function completar(g, comImagens) {
    const i = g.i, grupo = [i].concat(g.outras), tipo = g.tipo, cubo = tipo === 'cubo', algum = (f) => grupo.some(f);
    const c = cubo ? (i.faces || []).find(Boolean) : i.conteudo;
    const e = {
      id: i.id, tipo, largura: i.largura, altura: i.altura, potenciaDe2: pot2(i.largura) && pot2(i.altura),
      repeteS: !cubo && algum((x) => x.wrapS !== CLAMP), repeteT: !cubo && algum((x) => x.wrapT !== CLAMP), mipmap: algum((x) => x.mipmap),
      mipmapFaltando: tipo !== 'alvo' && algum((x) => x.filtroMin >= 0x2700 && x.filtroMin <= 0x2703 && !x.mipmap),
      filtro: FILTROS[i.filtroMin] || String(i.filtroMin), envios: grupo.reduce((s, x) => s + x.envios, 0), copias: grupo.length,
      memoriaBytes: Math.round(grupo.reduce((s, x) => s + memoria(x, tipo), 0)),
      origem: (c && c.origem) || (i.origemEnvio ? 'enviada por ' + i.origemEnvio : ''), origemConhecida: !!(c && c.origem && c.conhecida),
      faces: cubo ? (i.faces || []).filter(Boolean).length : undefined, parcial: i.parcial || undefined,
      luz: null, contraste: null, transparencia: null, cores: null, emendaX: null, emendaY: null,
      impressao: (c && c.impressao) || i.impressaoDados || null, png: null, pngRepetida: null, falha: null,
    };
    if (tipo === 'alvo' || tipo === 'comprimida') return e;
    try {
      const tela = cubo ? desenharCubo(i, false) : desenhar(c, 1024);
      if (!tela) return e;
      Object.assign(e, medir(cubo ? desenharCubo(i, true) : tela, e.largura, e.altura));
      if (comImagens) {
        e.png = paraDataURL.call(tela, 'image/png');
        if (e.repeteS || e.repeteT) e.pngRepetida = paraDataURL.call(repetida(tela, e.repeteS ? 2 : 1, e.repeteT ? 2 : 1), 'image/png');
      }
    } catch (err) { e.falha = String((err && err.message) || err); e.png = e.pngRepetida = null; }
    return e;
  }
  // __texturasCapturadas() → lista de todas as texturas (sem imagens: { imagens: false }; em partes: { de: 0, ate: 6 })
  const api = function (opcoes) {
    const o = opcoes || {}, lista = montar(), saida = [];
    const de = Math.max(0, Number(o.de) || 0), ate = Math.min(lista.length, typeof o.ate === 'number' ? o.ate : lista.length);
    for (let k = de; k < ate; k++) saida.push(completar(lista[k], o.imagens !== false));
    return saida;
  };
  api.falhas = falhas;
  Object.defineProperty(window, '__texturasCapturadas', { value: api, configurable: true });
}
const SCRIPT_PAGINA = `(${capturaNaPagina.toString()})();\n//# sourceURL=fotos-texturas-ferramenta.js`;

// ---------- Ajudantes ----------
const virgula = (v, casas = 1) => (v === null || v === undefined || !Number.isFinite(v) ? '—' : v.toFixed(casas).replace('.', ','));
const tamanhoTexto = (b) => (b >= MB ? `${virgula(b / MB)} MB` : b >= 1024 ? `${Math.round(b / 1024)} KB` : `${b} B`);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const celula = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const slug = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
function textoErro(e) {
  let m = String((e && e.message) || e || '');
  m = m.split('\n=====')[0].split('\nCall log:')[0].replace(/^(?:page|frame|browserContext|browser|locator)\.\w+: /, '');
  return m.trim().split('\n').filter((l) => !/^\s+at /.test(l)).slice(0, 3).join(' ').slice(0, 600); // sem a pilha de chamadas
}
function erroDaPagina(e) {
  const pilha = String((e && e.stack) || '');
  const onde = /\(?(https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\/[^\s)]+?):(\d+):\d+\)?/.exec(pilha);
  return `${(e && e.name) || 'Erro'}: ${(e && e.message) || e}` + (onde ? ` (em ${onde[1].replace(/^https?:\/\/[^/]+\//, '')}:${onde[2]})` : '');
}
function comLimite(promessa, ms, oQue) {
  let relogio;
  return Promise.race([promessa, new Promise((_, nao) => { relogio = setTimeout(() => nao(new Error(`${oQue} demorou mais de ${Math.round(ms / 1000)} s`)), ms); })])
    .finally(() => clearTimeout(relogio));
}
const anotar = (lista, texto) => { if (lista.length < 200) lista.push(texto); };
const pngTamanho = (buf) => (buf && buf.length > 24 ? [buf.readUInt32BE(16), buf.readUInt32BE(20)] : [1, 1]);
const deDataURL = (u) => (u ? Buffer.from(u.slice(u.indexOf(',') + 1), 'base64') : null);

// ---------- Uma cena: abre o jogo do zero, prepara, espera, fotografa e lê as texturas ----------
async function rodarJs(page, codigo, oQue) {
  try {
    await comLimite(page.evaluate(async (c) => { const r = (0, eval)(c); if (r && typeof r.then === 'function') await r; }, codigo), 180000, `o código ${oQue}`);
  } catch (e) { throw new Error(`o código ${oQue} deu erro: ${textoErro(e)}`); }
}
async function lerTexturas(page, r) {
  if (!(await page.evaluate(() => typeof window.__texturasCapturadas === 'function'))) throw new Error('a parte desta ferramenta que roda na página não rodou');
  const PARTE = 6;
  for (let de = 0; de < 100000; de += PARTE) {
    const parte = await comLimite(page.evaluate(([a, b]) => window.__texturasCapturadas({ de: a, ate: b }), [de, de + PARTE]), 120000, 'ler as texturas');
    for (const t of parte) {
      if (t.tipo === 'alvo') { r.alvos++; r.alvosBytes += t.memoriaBytes; continue; }
      if (t.largura <= 1 && t.altura <= 1) { r.umPixel++; continue; }
      t.png = deDataURL(t.png); t.pngRepetida = deDataURL(t.pngRepetida);
      r.texturas.push(t);
    }
    if (parte.length < PARTE) break;
  }
  r.falhasFerramenta = await page.evaluate(() => window.__texturasCapturadas.falhas.slice(0, 10));
}
async function rodarCena(browser, base, cena, n, celular) {
  const nome = `cena-${String(n).padStart(2, '0')}-${slug(cena.nome) || 'cena'}${celular ? '-celular' : ''}.png`;
  const r = { nome: cena.nome, rotulo: cena.nome + (celular ? ' (celular)' : ''), celular, descricao: cena.descricao, foto: null, erros: [], falha: null,
    texturas: [], alvos: 0, alvosBytes: 0, umPixel: 0, falhasFerramenta: [] };
  let ctx;
  try {
    const tela = celular ? { ...devices['Pixel 5'], deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 };
    ctx = await browser.newContext({ ...tela, bypassCSP: true, serviceWorkers: 'block' });
    await ctx.addInitScript({ content: SCRIPT_PAGINA });
    await ctx.route((u) => !ehLocal(u.hostname), rede);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => anotar(r.erros, erroDaPagina(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/i.test(m.text())) anotar(r.erros, `console.error: ${m.text().slice(0, 500)}`); });
    page.on('websocket', (ws) => { try { if (!ehLocal(new URL(ws.url()).hostname)) externos.add(ws.url()); } catch { /* endereço estranho: ignora */ } });
    try {
      await page.goto(base + PAGINA + cena.endereco, { waitUntil: 'load', timeout: 90000 });
      if (cfg.pronto) {
        await page.waitForFunction((x) => { try { return !!(0, eval)(x); } catch (e) { return false; } }, String(cfg.pronto), { timeout: 90000, polling: 250 })
          .catch((e) => { throw e && e.name === 'TimeoutError' ? new Error(`o jogo não ficou pronto em 90 s ("pronto": ${cfg.pronto})`) : e; });
      }
      if (cfg.antes) await rodarJs(page, String(cfg.antes), '"antes"');
      if (cena.js) await rodarJs(page, cena.js, `"js" da cena ${cena.nome}`);
      await page.waitForTimeout(cena.esperar);
    } catch (e) { r.falha = textoErro(e); }
    // mesmo se algo falhou, tenta a foto e as texturas (ajuda a entender o que aconteceu)
    try { await page.screenshot({ path: path.join(OUT, nome), timeout: 60000 }); r.foto = nome; } catch (e) { r.falha = r.falha || `não consegui tirar a foto: ${textoErro(e)}`; }
    try { await lerTexturas(page, r); } catch (e) { r.falha = r.falha || `não consegui ler as texturas: ${textoErro(e)}`; }
  } catch (e) { r.falha = r.falha || textoErro(e); }
  finally { if (ctx) await ctx.close().catch(() => { /* já fechado */ }); }
  return r;
}

// ---------- Juntar as cenas numa lista só ----------
// A mesma textura aparece em várias cenas: junta pela origem (lugar no código ou arquivo) + tamanho + tipo e pela
// "impressão" (a imagem reduzida). Texturas diferentes criadas pelo mesmo ajudante do código ficam separadas.
const inventario = [];
function juntar(r) {
  const chaveDe = (t) => (t.origemConhecida ? `${t.tipo}|${t.largura}x${t.altura}|${t.origem}` : null);
  const naCena = new Map();
  for (const t of r.texturas) { const c = chaveDe(t); if (c) naCena.set(c, (naCena.get(c) || 0) + 1); }
  const usadas = new Set();
  for (const t of r.texturas) {
    const chave = chaveDe(t);
    let g = t.impressao ? inventario.find((x) => !usadas.has(x) && x.impressao === t.impressao && x.tipo === t.tipo && (!chave || !x.chave || x.chave === chave)) : null;
    if (!g && chave && naCena.get(chave) === 1) { // única com essa origem nas duas cenas: é ela, mesmo que o desenho tenha mudado um pouco
      const mesmas = inventario.filter((x) => x.chave === chave);
      if (mesmas.length === 1 && !usadas.has(mesmas[0])) g = mesmas[0];
    }
    if (!g) { g = { ...t, chave, cenas: [] }; inventario.push(g); }
    else {
      if (!g.png && t.png) Object.assign(g, { png: t.png, pngRepetida: t.pngRepetida, luz: t.luz, contraste: t.contraste, transparencia: t.transparencia, cores: t.cores, emendaX: t.emendaX, emendaY: t.emendaY, falha: t.falha });
      else if (!g.pngRepetida && t.pngRepetida) g.pngRepetida = t.pngRepetida;
      g.repeteS = g.repeteS || t.repeteS; g.repeteT = g.repeteT || t.repeteT; g.mipmap = g.mipmap || t.mipmap; g.mipmapFaltando = g.mipmapFaltando || t.mipmapFaltando;
      g.copias = Math.max(g.copias, t.copias); g.envios = Math.max(g.envios, t.envios); g.memoriaBytes = Math.max(g.memoriaBytes, t.memoriaBytes);
    }
    usadas.add(g);
    if (!g.cenas.includes(r.rotulo)) g.cenas.push(r.rotulo);
  }
}
function avisosDe(t, igualA) {
  const a = [], lado = Math.max(t.largura, t.altura), opaca = t.transparencia === null || t.transparencia < 50;
  if ((t.repeteS || t.repeteT) && !t.potenciaDe2) a.push('não é potência de 2');
  if (lado > 2048) a.push('muito grande');
  if (t.memoriaBytes > 8 * MB) a.push('pesada');
  if (t.repeteS && t.emendaX > 3) a.push('emenda visível (horizontal)');
  if (t.repeteT && t.emendaY > 3) a.push('emenda visível (vertical)');
  if (t.contraste !== null && t.contraste < 4 && lado >= 64) a.push('quase lisa');
  if (t.luz !== null && t.luz < 25 && opaca) a.push('muito escura');
  if (t.luz !== null && t.luz > 240 && opaca) a.push('muito clara');
  if (igualA) a.push(`repetida igual à #${igualA}`);
  if (t.mipmapFaltando) a.push('pede mipmap e não tem (pode ficar preta)');
  return a;
}
function nomeArquivo(t) {
  let base = '';
  if (t.origemConhecida) {
    const funcoes = [...t.origem.matchAll(/\(([^()]+)\)/g)].map((m) => m[1]);
    base = funcoes.length ? funcoes.join('-') : t.origem.split(' ← ')[0].split('/').pop().replace(/\.(m?js|png|jpe?g|webp|gif|svg|avif|bmp|mp4|webm|ogv)\b/i, '');
  }
  return `${String(t.numero).padStart(3, '0')}-${slug(base) || `${t.tipo}-${t.largura}x${t.altura}`}`;
}

// ---------- Pranchas: várias texturas numa folha, com a versão repetida ao lado ----------
async function fazerPranchas(browser, lista) {
  const saida = await servir(OUT, false), arquivos = [], POR = 20, CAIXA = 170;
  const caixa = (arq, buf, rotulo) => {
    const [w, h] = pngTamanho(buf), k = Math.min(CAIXA / w, CAIXA / h);
    return `<div><div class="caixa"><img src="${saida.url}texturas/${encodeURIComponent(arq)}" width="${Math.max(1, Math.round(w * k))}" height="${Math.max(1, Math.round(h * k))}"${k > 1 ? ' class="pix"' : ''}></div><div class="rot">${rotulo}</div></div>`;
  };
  try {
    const ctx = await browser.newContext({ viewport: { width: 1560, height: 400 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const folhas = Math.ceil(lista.length / POR);
    for (let f = 0; f < folhas; f++) {
      const parte = lista.slice(f * POR, (f + 1) * POR);
      const cels = parte.map((t) => {
        const rep = t.repeteS && t.repeteT ? 'repetida 2×2' : t.repeteS ? 'repetida de lado' : 'repetida para cima';
        const info = [t.repeteS || t.repeteT ? (t.repeteS && t.repeteT ? 'repete' : t.repeteS ? 'repete de lado' : 'repete para cima') : 'não repete', t.mipmap ? 'mipmap' : 'sem mipmap',
          tamanhoTexto(t.memoriaBytes) + (t.copias > 1 ? ` (${t.copias} cópias)` : '')].join(' · ');
        return `<div class="cel"><div class="imgs">${caixa(t.arquivo, t.png, t.tipo === 'cubo' ? 'cubo (os 6 lados)' : 'textura')}${t.pngRepetida ? caixa(t.arquivoRepetida, t.pngRepetida, rep) : ''}</div>
          <div class="meta"><span class="n">#${t.numero}</span> ${t.largura}×${t.altura} · ${esc(t.tipo)}</div><div class="info">${esc(info)}</div>
          <div class="origem">${esc(t.origem || '(origem desconhecida)')}</div><div class="info">cenas: ${esc(t.cenas.join(', '))}</div>
          ${t.avisos.map((a) => `<span class="av">⚠ ${esc(a)}</span>`).join('')}</div>`;
      }).join('');
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        body{margin:0;background:#14181c;color:#e8ecef;font:13px/1.35 system-ui,sans-serif}
        .topo{padding:10px 14px 2px}.topo b{font-size:16px}.topo span{color:#9aa7b1}
        .grade{display:grid;grid-template-columns:repeat(4,372px);gap:8px;padding:8px 14px 14px}
        .cel{background:#1f252b;border-radius:6px;padding:8px}.imgs{display:flex;gap:8px}
        .caixa{width:${CAIXA}px;height:${CAIXA}px;display:flex;align-items:center;justify-content:center;background:#2c333b}
        .caixa img{display:block;background:repeating-conic-gradient(#b98aa0 0 25%,#dcbccb 0 50%) 0 0/14px 14px}
        .pix{image-rendering:pixelated}.rot{font-size:11px;color:#9aa7b1;margin-top:2px}.meta{margin-top:5px}.n{font-weight:700;font-size:14px}
        .info{color:#aab5be;font-size:12px}.origem{font:11px/1.3 ui-monospace,monospace;color:#c7d0d8;word-break:break-word;margin-top:3px}
        .av{display:inline-block;background:#7a4b00;color:#ffe2b0;border-radius:4px;padding:0 5px;margin:3px 3px 0 0;font-size:11px}
        </style></head><body><div class="topo"><b>Texturas ${parte[0].numero} a ${parte[parte.length - 1].numero}</b> <span>· prancha ${f + 1} de ${folhas} · versão ${esc(VERSAO)} · fundo xadrez rosa = transparente</span></div>
        <div class="grade">${cels}</div></body></html>`;
      await page.setContent(html, { waitUntil: 'load' });
      const arq = `prancha-${f + 1}.png`;
      await page.screenshot({ path: path.join(OUT, arq), fullPage: true });
      arquivos.push(arq);
    }
    await ctx.close();
  } finally { await saida.fechar(); }
  return arquivos;
}

// ---------- Rodar tudo ----------
const servidor = await servir(PASTA, true);
const feitas = [];
let falhaGeral = null, pranchas = [], lista = [], umPixel = 0;
console.log(`Texturas de ${RAIZ} (página ${path.join(pastaRel, PAGINA)}, versão ${VERSAO})`);
let browser;
try {
  try { browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); }
  catch (e) { throw new Error(/Executable doesn't exist/i.test(e.message) ? 'o Chromium do Playwright não está instalado. Rode: npx playwright install chromium' : textoErro(e)); }
  const rodadas = CENAS.map((c, k) => [c, k + 1, false]);
  if (CELULAR) rodadas.push([CENAS[0], 1, true]);
  for (const [cena, n, celular] of rodadas) {
    process.stdout.write(`${celular ? 'celular' : `cena ${n}/${CENAS.length}`}: ${cena.nome} ... `);
    const r = await rodarCena(browser, servidor.url, cena, n, celular);
    feitas.push(r);
    juntar(r);
    console.log(`${r.texturas.length} textura(s)${r.erros.length ? `, ${r.erros.length} erro(s) na página` : ''}${r.falha ? ` — FALHOU: ${r.falha}` : ''}`);
  }
  umPixel = Math.max(0, ...feitas.map((r) => r.umPixel));
  // numera, dá nome aos arquivos e calcula os avisos
  const primeiraCom = new Map();
  lista = inventario;
  lista.forEach((t, k) => {
    t.numero = k + 1;
    const igual = t.impressao && primeiraCom.get(t.impressao);
    if (t.impressao && !igual) primeiraCom.set(t.impressao, t.numero);
    t.avisos = avisosDe(t, igual);
    if (t.png) {
      const base = nomeArquivo(t);
      t.arquivo = `${base}.png`; fs.writeFileSync(path.join(OUT, 'texturas', t.arquivo), t.png);
      if (t.pngRepetida) { t.arquivoRepetida = `${base}-repetida.png`; fs.writeFileSync(path.join(OUT, 'texturas', t.arquivoRepetida), t.pngRepetida); }
    }
  });
  const comImagem = lista.filter((t) => t.arquivo);
  if (comImagem.length) pranchas = await fazerPranchas(browser, comImagem);
} catch (e) {
  falhaGeral = textoErro(e);
} finally {
  if (browser) await browser.close().catch(() => { /* já fechado */ });
  await servidor.fechar();
}

// ---------- LEIA.md e texturas.json ----------
const errosTodos = feitas.flatMap((r) => r.erros.map((e) => `[${r.rotulo}] ${e}`));
const contados = new Map();
for (const e of errosTodos) contados.set(e, (contados.get(e) || 0) + 1);
const errosTexto = [...contados].map(([e, n]) => (n > 1 ? `${e} (${n} vezes)` : e));
const falhas = [falhaGeral && `Geral: ${falhaGeral}`, ...feitas.filter((r) => r.falha).map((r) => `Cena ${r.rotulo}: ${r.falha}`)].filter(Boolean);
const falhasFerramenta = [...new Set(feitas.flatMap((r) => r.falhasFerramenta))];
const memTotal = lista.reduce((s, t) => s + t.memoriaBytes, 0);
const alvosMax = feitas.reduce((m, r) => (r.alvos > m.n ? { n: r.alvos, bytes: r.alvosBytes } : m), { n: 0, bytes: 0 });
const comprimidas = lista.filter((t) => t.tipo === 'comprimida').length;
const semImagem = lista.filter((t) => !t.arquivo && t.tipo !== 'comprimida').length;
const naoAchadosLista = [...naoAchados].sort();
const repeteTexto = (t) => (t.repeteS && t.repeteT ? 'sim' : t.repeteS ? 'de lado' : t.repeteT ? 'para cima' : 'não');
const emendasTexto = (t) => [t.repeteS && t.emendaX !== null ? `h ${virgula(t.emendaX)}` : '', t.repeteT && t.emendaY !== null ? `v ${virgula(t.emendaY)}` : ''].filter(Boolean).join(' · ') || '—';
const listaMd = (itens, vazio) => (itens.length ? itens.map((x) => `- ${x}`).join('\n') : vazio);
const linhasCenas = feitas.map((r, k) => {
  const mem = r.texturas.reduce((s, t) => s + t.memoriaBytes, 0);
  return `| ${k + 1} | ${celula(r.rotulo)} | ${r.foto ? `\`${r.foto}\`` : '(sem foto)'} | ${r.texturas.length} (${tamanhoTexto(mem)}) | ${r.alvos ? `${r.alvos} (${tamanhoTexto(r.alvosBytes)})` : '0'} | ${celula(r.descricao) || '—'}${r.falha ? ` **FALHOU:** ${celula(r.falha)}` : ''} |`;
}).join('\n');
const linhasTexturas = lista.map((t) => `| ${t.numero} | ${t.arquivo ? `\`texturas/${t.arquivo}\`` : `(sem imagem${t.falha ? `: ${celula(t.falha)}` : ''})`} | ${t.largura}×${t.altura}${t.tipo === 'cubo' ? ' ×6' : ''} | ${t.tipo} | ${celula(t.origem) || '?'} | ${repeteTexto(t)} | ${t.mipmap ? 'sim' : 'não'} | ${tamanhoTexto(t.memoriaBytes)}${t.copias > 1 ? ` (${t.copias} cópias)` : ''} | ${virgula(t.luz, 0)} | ${virgula(t.contraste)} | ${emendasTexto(t)} | ${(t.avisos || []).map((a) => `⚠ ${a}`).join('; ')} |`).join('\n');

const leia = `# Texturas do jogo para revisão

Versão: ${VERSAO} · ${QUANDO}
Jogo: \`${path.join(pastaRel, PAGINA)}\` · computador 1280×720${CELULAR ? ' · celular (Pixel 5 em pé, só a primeira cena)' : ''}

**${lista.length} textura(s)** · memória estimada na placa de vídeo: **${tamanhoTexto(memTotal)}** (soma de todas as cenas)
${pranchas.length ? `Imagens: ${pranchas.map((p) => `\`${p}\``).join(', ')} (até 20 por folha) e uma por arquivo em \`texturas/\`.` : 'Nenhuma prancha (nenhuma textura com imagem).'}
- Alvos de desenho (sombras, reflexos, efeitos: a placa desenha neles, não são imagens): até ${alvosMax.n} por cena (${tamanhoTexto(alvosMax.bytes)}). Não aparecem nas pranchas.
- Texturas comprimidas (não dá para mostrar a imagem): ${comprimidas}.${semImagem ? `\n- Texturas sem imagem (dados que não são cores, como números com vírgula): ${semImagem}. Estão na tabela.` : ''}
- Texturas de 1 pixel (quase sempre vazias, da biblioteca): ${umPixel}, fora da lista.
${lista.length ? '' : '\n**Nenhuma textura foi enviada para a placa de vídeo.** Talvez o jogo só mostre o mundo 3D depois de um toque: use "antes" ou "js" no texturas.config.json (veja a SKILL.md).\n'}
## Erros
${falhas.length ? `**A ferramenta não conseguiu fazer tudo:**\n${listaMd(falhas, '')}\n\n` : ''}Erros de JavaScript na página: ${errosTexto.length ? `\n\n\`\`\`\n${errosTexto.join('\n')}\n\`\`\`` : 'nenhum'}
${falhasFerramenta.length ? `\nProblemas desta ferramenta dentro da página (não são do jogo; a lista pode estar incompleta):\n${listaMd(falhasFerramenta, '')}\n` : ''}
## Endereços externos
${externos.size ? `O jogo pediu coisas de outros sites (não deve: tudo tem que estar dentro do jogo):\n${listaMd([...externos].slice(0, 30).map((u) => `\`${u}\``), '')}` : 'Nenhum (bom: o jogo não usa outros sites).'}
${trocados.size ? `\nTrocados por arquivos do repositório (para o teste funcionar sem internet):\n${listaMd([...trocados].map(([u, a]) => `\`${u}\` → \`${a}\``), '')}\n` : ''}${avisosRede.size ? `\n${listaMd([...avisosRede].map((a) => `⚠ ${a}`), '')}\n` : ''}${naoAchadosLista.length ? `\nArquivos que o jogo pediu e não existem na pasta${naoAchadosLista.some((p) => /^\/(conta|telemetria)\.js$/.test(p)) ? ' (/conta.js e /telemetria.js só existem no site: normal)' : ''}:\n${listaMd(naoAchadosLista.slice(0, 30).map((p) => `\`${p}\``), '')}\n` : ''}
## Cenas
| # | cena | foto | texturas (memória) | alvos de desenho | o que deve aparecer |
|---|---|---|---|---|---|
${linhasCenas || '| — | — | — | — | — | — |'}

## Texturas
${lista.length ? `| # | arquivo | tamanho | tipo | origem | repete | mipmap | memória | luz | contraste | emendas | avisos |
|---|---|---|---|---|---|---|---|---|---|---|---|
${linhasTexturas}` : 'Nenhuma.'}

## Como ler a tabela
- **origem**: onde a textura nasce. Desenho em canvas: o lugar do código onde o canvas foi criado, \`arquivo:linha (função)\`, do mais perto para o mais longe, separados por "←". Imagem: o arquivo. "enviada por ...": não deu para saber onde nasceu; é o lugar de onde ela foi mandada para a placa.
- **tipo**: canvas (desenhada pelo código), imagem (arquivo), bitmap (imagem já aberta), dados (números gerados pelo código), video, cubo (6 lados, como um céu), comprimida.
- **repete**: se a textura se repete no objeto (de lado, para cima ou os dois). Quando repete, \`texturas/\` também tem a \`-repetida.png\`, com ela repetida, para ver as emendas.
- **mipmap**: cópias menores que a placa usa de longe. Sem mipmap, uma textura com desenho fino pode chiar (pixels piscando) de longe.
- **memória**: estimativa na placa de vídeo (largura × altura × 4 bytes, mais 1/3 com mipmap). "N cópias": a mesma imagem foi mandada N vezes, para N texturas.
- **luz**: brilho médio, de 0 (preto) a 255 (branco). **contraste**: quanto o desenho varia (0 = uma cor só). Nos dois, o transparente conta como cinza.
- **emendas**: quanto a borda de um lado combina com a do outro, quando repete: perto de 1 = sem costura; acima de 3 = costura visível. "h" = ao repetir de lado; "v" = ao repetir para cima.

## Avisos automáticos (⚠)
São dicas para olhar com atenção; quem decide é o aprovador.
- **não é potência de 2**: repete, mas a largura ou a altura não é 2, 4, 8, 16 … 256, 512, 1024, 2048. Em celulares antigos pode ficar preta, e o mipmap fica pior.
- **muito grande**: lado maior que 2048 px. Muitos celulares não aguentam.
- **pesada**: mais de 8 MB na placa de vídeo.
- **emenda visível (horizontal/vertical)**: ao repetir, aparece uma linha onde uma cópia encosta na outra (veja a \`-repetida.png\`).
- **quase lisa**: quase sem desenho (contraste abaixo de 4); talvez só a cor do material resolva. Num mapa de relevo (a imagem azulada), quer dizer relevo fraco.
- **muito escura / muito clara**: brilho médio abaixo de 25 ou acima de 240 (só nas que não são quase todas transparentes). Pode ser de propósito, por exemplo uma textura clarinha que só multiplica a cor do material.
- **repetida igual à #N**: a mesma imagem já está na textura #N (gasta memória à toa).
- **pede mipmap e não tem**: o filtro da textura usa mipmap, mas ele não foi feito; ela pode aparecer preta.
`;
fs.writeFileSync(path.join(OUT, 'LEIA.md'), leia);
const paraJson = (t) => { const { png, pngRepetida, chave, ...resto } = t; return resto; };
fs.writeFileSync(path.join(OUT, 'texturas.json'), JSON.stringify({
  versao: VERSAO, quando: QUANDO, raiz: RAIZ, pasta: pastaRel, pagina: PAGINA, configuracao: fs.existsSync(caminhoConfig) ? caminhoConfig : null,
  memoriaTotalBytes: memTotal, alvosPorCenaMax: alvosMax, umPixel, pranchas, erros: errosTexto, falhas, falhasFerramenta,
  externos: [...externos], trocados: Object.fromEntries(trocados), avisosRede: [...avisosRede], naoEncontrados: naoAchadosLista,
  cenas: feitas.map((r) => ({ nome: r.nome, celular: r.celular, foto: r.foto, descricao: r.descricao, texturas: r.texturas.length, memoriaBytes: r.texturas.reduce((s, t) => s + t.memoriaBytes, 0), alvos: r.alvos, alvosBytes: r.alvosBytes, erros: r.erros, falha: r.falha })),
  texturas: lista.map(paraJson),
}, null, 2));

const avisosN = lista.filter((t) => t.avisos && t.avisos.length).length;
if (externos.size) console.log(`Atenção: o jogo pediu ${externos.size} endereço(s) de outros sites (lista no LEIA.md).`);
for (const a of avisosRede) console.log(`Atenção: ${a}`);
if (!lista.length && !falhas.length) console.log('Atenção: nenhuma textura foi enviada para a placa de vídeo. O jogo precisa de um toque para começar? Veja "antes" e "js" na SKILL.md.');
const ruim = falhas.length > 0 || errosTexto.length > 0;
console.log(ruim
  ? `Terminou com ${falhas.length} falha(s) e ${errosTexto.length} erro(s) na página: veja fotos-texturas/LEIA.md`
  : `Pronto: ${lista.length} textura(s) (${avisosN} com aviso), ${tamanhoTexto(memTotal)}, ${pranchas.length} prancha(s) em fotos-texturas/ (lista em fotos-texturas/LEIA.md)`);
process.exit(ruim ? 1 : 0);
