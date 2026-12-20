// Edita e cria movimentos a partir dos que o personagem já tem (no .glb dele e no movimentos.json do jogo).
// Serve quando não existe um movimento pronto igual ao pedido: dá para cortar, mudar a velocidade, espelhar,
// juntar partes do corpo de movimentos diferentes, emendar um no outro e criar um novo com poses-chave.
//
// Como usar:
//   node editar.mjs --personagem <personagem.glb> --movimentos <movimentos.json> --receita <receita.json> [--saida <arquivo>]
// Sem --saida, grava no próprio --movimentos (movimento com o mesmo nome é trocado; os outros ficam).
//
// receita.json: uma lista de operações, feitas em ordem (uma pode usar o que a anterior criou):
//   { "op": "cortar",     "de": "Mortal", "nome": "MortalCurto", "inicio": 0.2, "fim": 1.8 }
//   { "op": "velocidade", "de": "Run", "nome": "CorrerRapido", "fator": 1.4 }
//   { "op": "espelhar",   "de": "Chutar", "nome": "ChutarEsquerda" }
//   { "op": "juntar",     "nome": "AndarAcenando", "partes": [{ "de": "Walk" }, { "de": "Acenar", "ossos": "braco_d" }] }
//   { "op": "emendar",    "nome": "CairELevantar", "sequencia": [{ "de": "Morte", "fim": 1.5 }, { "de": "Levantar" }], "transicao": 0.25 }
//   { "op": "poses",      "nome": "Acenar", "base": "Idle", "duracao": 1.2, "repetir": true,
//                         "chaves": [{ "t": 0,   "giros": { "upperarm_r": { "z": -150 }, "lowerarm_r": { "z": -10 } } },
//                                    { "t": 0.6, "giros": { "upperarm_r": { "z": -150 }, "lowerarm_r": { "z": -60 } } }] }
//   { "op": "poses",      "nome": "Apontar", "base": "Idle", "duracao": 0.8,
//                         "chaves": [{ "t": 0 }, { "t": 0.5, "alvos": { "hand_l": [0.25, 1.3, 0.6] } }] }
// Numa chave de "poses": "giros" (graus), "alvos" (onde a mão ou o pé fica: hand_l, hand_r, foot_l, foot_r, em metros
// a partir da raiz do personagem; o cotovelo e o joelho dobram sozinhos) e "quadril" (quanto o quadril sai do lugar).
// Uma chave vazia ({ "t": 0 }) é a própria base. Sem "base", começa da pose do arquivo (em geral a pose T).
// Partes do corpo (em "ossos" e "giros"): quadril, tronco, cabeca, braco_e, braco_d, bracos, maos, perna_e, perna_d,
// pernas, cima, baixo, ou o nome de um osso (nomes da UAL: upperarm_r, lowerarm_l, thigh_r, calf_l, head...; valem
// também para personagens do Mixamo). Giros em graus no espaço do personagem: x = eixo para a esquerda dele,
// y = para cima, z = para a frente. Exemplos (personagem de pé): braço direito para o lado e para cima = upperarm_r z negativo;
// braço esquerdo para o lado = upperarm_l z positivo; braço para a frente = x negativo; inclinar o tronco para a frente = tronco x positivo;
// virar a cabeça para a esquerda = cabeca y positivo. Confira sempre com o fotos.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { argumentos, acharThree, abrirPagina, url } from './servidor.mjs';

const a = argumentos();
for (const k of ['personagem', 'receita']) if (!a[k]) { console.error('Falta --' + k + '. Veja o começo deste arquivo.'); process.exit(1); }
const saida = a.saida || a.movimentos;
if (!saida) { console.error('Diga --saida (ou --movimentos, que é usado como saída).'); process.exit(1); }
const receita = JSON.parse(fs.readFileSync(a.receita, 'utf8'));
const movimentos = a.movimentos && fs.existsSync(a.movimentos) ? JSON.parse(fs.readFileSync(a.movimentos, 'utf8')) : [];
const three = acharThree(a.three);
const { pag, fechar } = await abrirPagina('editar.html', { three, liberados: [path.dirname(path.resolve(a.personagem))] });
let r;
try { r = await pag.evaluate((p) => window.editar(p), { personagem: url(a.personagem), movimentos, operacoes: [].concat(receita) }); }
finally { await fechar(); }
const atuais = fs.existsSync(saida) ? JSON.parse(fs.readFileSync(saida, 'utf8')) : [];
const nomes = new Set(r.clips.map((c) => c.name));
const juntos = atuais.filter((c) => !nomes.has(c.name)).concat(r.clips);
fs.mkdirSync(path.dirname(path.resolve(saida)), { recursive: true });
fs.writeFileSync(saida, JSON.stringify(juntos));
for (const c of r.clips) console.log(`${c.name}: ${c.duration.toFixed(2)} s (${c.feito.op}${c.feito.de ? ' de ' + c.feito.de : ''})`);
console.log(`Gravado em ${saida} (${juntos.length} movimentos). Confira com: node fotos.mjs --personagem ... --movimentos ${saida} --clips ${[...nomes].join(',')}`);
