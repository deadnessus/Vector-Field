// Tira fotos do personagem fazendo os movimentos (uma folha .png com várias fotos), para conferir com os olhos
// se o movimento ficou bom no personagem do jogo. Também mede onde ficam os ossos principais.
//
// Como usar:
//   node fotos.mjs --personagem <personagem.glb> [--movimentos <movimentos.json>] [--clips Dirigir,Mortal]
//                  [--tempos 0,0.25,0.5,0.75] [--lados frente,lado] [--saida fotos.png] [--medir] [--three <pasta>]
//   --clips   os movimentos (padrão: todos). Vêm do .glb do personagem e do --movimentos (a lista que o adaptar.mjs grava).
//   --tempos  momentos de cada movimento, de 0 (começo) a 1 (fim)
//   --lados   frente, lado, outrolado, costas, cima, tras-alto
//   --medir   escreve a posição dos ossos principais em cada momento, em metros: x para a esquerda do personagem,
//             y para cima, z para a frente (bom para encaixar o personagem num banco, num volante, numa escada...)
// Depois abra a foto (com a ferramenta de ler imagens) e confira a lista de conferência da skill.
import fs from 'node:fs';
import path from 'node:path';
import { argumentos, acharThree, abrirPagina, url } from './servidor.mjs';

const a = argumentos(['medir']);
if (!a.personagem) { console.error('Falta --personagem. Veja o começo deste arquivo.'); process.exit(1); }
const saida = a.saida || 'fotos-movimentos.png';
const three = acharThree(a.three);
const liberados = [path.dirname(path.resolve(a.personagem))];
if (a.movimentos) liberados.push(path.dirname(path.resolve(a.movimentos)));
const { pag, fechar } = await abrirPagina('fotos.html', { three, liberados });
let r;
try {
  r = await pag.evaluate((p) => window.fotos(p), {
    personagem: url(a.personagem), movimentos: a.movimentos ? url(a.movimentos) : null,
    clips: a.clips ? a.clips.split(',') : null,
    tempos: (a.tempos || '0,0.25,0.5,0.75').split(',').map(Number),
    lados: (a.lados || 'frente,lado').split(','), medir: !!a.medir,
  });
} finally { await fechar(); }
fs.mkdirSync(path.dirname(path.resolve(saida)), { recursive: true });
fs.writeFileSync(saida, Buffer.from(r.png.split(',')[1], 'base64'));
console.log(`Esqueleto ${r.esqueleto}, altura ${r.altura} m. Movimentos: ${r.movimentos.join(', ')}`);
for (const m of r.medidas) {
  console.log(`${m.movimento} em ${m.tempo} s (x esquerda, y cima, z frente):`);
  for (const [k, v] of Object.entries(m)) if (Array.isArray(v)) console.log(`  ${k.padEnd(8)} ${v.map((x) => x.toFixed(2).padStart(6)).join(' ')}`);
}
console.log('Foto gravada em ' + path.resolve(saida));
