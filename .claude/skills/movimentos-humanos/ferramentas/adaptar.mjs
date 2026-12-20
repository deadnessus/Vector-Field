// Adapta movimentos de outros personagens ao personagem do jogo e junta tudo num arquivo .json
// (uma lista de AnimationClip.toJSON do three.js, que o jogo lê com THREE.AnimationClip.parse).
//
// Como usar:
//   node adaptar.mjs --personagem <personagem.glb> --origem <pasta com os .glb baixados> \
//                    --lista <lista.json> --saida <movimentos.json> [--three <pasta do pacote three>] [--repouso TPose]
//
// lista.json: [{ "arquivo": "UAL1.glb", "clip": "Driving_Loop", "nome": "Dirigir", "soAltura": true }, ...]
//   arquivo   o .glb dentro da pasta --origem
//   clip      o nome do movimento dentro do arquivo (veja com listar-clips.py)
//   nome      o nome que o movimento ganha no jogo
//   soAltura  o quadril só sobe e desce (não anda para os lados): bom para movimentos no lugar
//   quadril   false: só os giros dos ossos, o quadril fica parado (bom para cair, planar, pular)
//   raiz      true: o quanto o corpo sobe e anda fica separado em "raiz" (o jogo move o personagem)
//   fps       quadros por segundo (padrão 30)
//
// Esqueletos aceitos (na fonte e no personagem): UAL/Mesh2Motion (pelvis, thigh_l...) e Mixamo (Hips, LeftUpLeg...).
// Movimento com o mesmo nome na --saida é trocado; os outros ficam.
// Precisa do Playwright (já vem no ambiente do Claude na nuvem).
import fs from 'node:fs';
import path from 'node:path';
import { argumentos, acharThree, abrirPagina, url } from './servidor.mjs';

const a = argumentos();
for (const k of ['personagem', 'origem', 'lista', 'saida'])
  if (!a[k]) { console.error('Falta --' + k + '. Veja o começo deste arquivo.'); process.exit(1); }
const lista = JSON.parse(fs.readFileSync(a.lista, 'utf8'));
for (const i of lista) {
  const arq = path.join(a.origem, i.arquivo);
  if (!fs.existsSync(arq)) { console.error('Não achei ' + arq); process.exit(1); }
}

const three = acharThree(a.three);
const { pag, fechar } = await abrirPagina('adaptar.html', { three, liberados: [path.dirname(path.resolve(a.personagem)), a.origem] });
let r;
try {
  r = await pag.evaluate((p) => window.adaptar(p), {
    personagem: url(a.personagem), repouso: a.repouso,
    lista: lista.map((i) => ({ ...i, url: url(path.join(a.origem, i.arquivo)) })),
  });
} finally { await fechar(); }

const atuais = fs.existsSync(a.saida) ? JSON.parse(fs.readFileSync(a.saida, 'utf8')) : [];
const nomes = new Set(r.clips.map((c) => c.name));
const juntos = atuais.filter((c) => !nomes.has(c.name)).concat(r.clips);
fs.mkdirSync(path.dirname(path.resolve(a.saida)), { recursive: true });
fs.writeFileSync(a.saida, JSON.stringify(juntos));
console.log('Personagem: esqueleto ' + r.personagem);
for (const c of r.clips) console.log(`${c.name}: ${c.duration.toFixed(2)} s, ${c.tracks.length} trilhas (de ${c.fonte.arquivo} / ${c.fonte.clip}, esqueleto ${c.fonte.esqueleto})` + (c.raiz ? `, corpo sobe ${c.raiz.total[0]} m e anda ${c.raiz.total[1]} m` : ''));
for (const x of r.avisos) console.log('Aviso: ' + x);
console.log(`Gravado em ${a.saida} (${juntos.length} movimentos: ${juntos.map((c) => c.name).join(', ')})`);
