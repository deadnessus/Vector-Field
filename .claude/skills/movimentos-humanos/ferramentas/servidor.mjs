// Parte comum das ferramentas desta skill: acha o three.js, abre um servidorzinho local
// e uma página no navegador (Playwright) para fazer as contas do 3D.
// Não vai para o jogo.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PASTA = path.dirname(fileURLToPath(import.meta.url));
const VERSAO_THREE = '0.170.0';

// lê --nome valor e --chave (sem valor) da linha de comando
export function argumentos(sim = []) {
  const a = {}, v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) {
    if (!v[i].startsWith('--')) continue;
    const k = v[i].slice(2);
    if (sim.includes(k)) a[k] = true; else a[k] = v[++i];
  }
  return a;
}

// o pacote three: o do --three, o do projeto (node_modules/three) ou um baixado do npm só para as ferramentas
export function acharThree(dado) {
  const ok = (p) => p && fs.existsSync(path.join(p, 'build/three.module.js')) && fs.existsSync(path.join(p, 'examples/jsm/loaders/GLTFLoader.js'));
  if (dado) { if (ok(path.resolve(dado))) return path.resolve(dado); throw new Error('--three não tem build/three.module.js e examples/jsm/'); }
  const doProjeto = path.resolve('node_modules/three');
  if (ok(doProjeto)) return doProjeto;
  const cache = path.join(process.env.CLAUDE_SCRATCHPAD || os.tmpdir(), 'three-para-movimentos');
  const noCache = path.join(cache, 'node_modules/three');
  if (!ok(noCache)) {
    console.log(`Baixando o three ${VERSAO_THREE} do npm (só para as ferramentas, fora do projeto)...`);
    fs.mkdirSync(cache, { recursive: true });
    execSync(`npm install --no-save --no-audit --no-fund --prefix "${cache}" three@${VERSAO_THREE}`, { stdio: 'inherit' });
  }
  return noCache;
}

// servidor local: /three/... (o pacote three), /ferramenta/... (esta pasta) e /arq?c=<caminho> (só os arquivos liberados)
export async function abrirPagina(pagina, { three, liberados }) {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream' };
  const pastas = liberados.map((p) => path.resolve(p));
  const servidor = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    let arq = null;
    if (u.pathname.startsWith('/three/')) arq = path.join(three, decodeURIComponent(u.pathname.slice(7)));
    else if (u.pathname.startsWith('/ferramenta/')) arq = path.join(PASTA, decodeURIComponent(u.pathname.slice(12)));
    else if (u.pathname.startsWith('/arq/')) {
      arq = path.resolve('/' + decodeURIComponent(u.pathname.slice(5)));
      if (!pastas.some((p) => arq === p || arq.startsWith(p + path.sep))) arq = null;
    }
    if (!arq) { res.writeHead(403); res.end(); return; }
    fs.readFile(arq, (e, d) => {
      if (e) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'content-type': tipos[path.extname(arq)] || 'application/octet-stream' }); res.end(d);
    });
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader'] });
  const pag = await nav.newPage({ viewport: { width: 1200, height: 900 } });
  pag.on('console', (m) => { if (m.type() === 'error') console.error('página:', m.text()); });
  pag.on('pageerror', (e) => console.error('página:', e.message));
  await pag.goto(`http://127.0.0.1:${servidor.address().port}/ferramenta/${pagina}`);
  await pag.waitForFunction(() => window.pronto, null, { timeout: 60000 });
  return { pag, fechar: async () => { await nav.close(); servidor.close(); } };
}

// endereço que a página usa para abrir um arquivo do disco
export const url = (caminho) => '/arq' + encodeURI(path.resolve(caminho));
