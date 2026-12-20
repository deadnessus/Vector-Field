# Receitas para ligar os movimentos no jogo (three.js)

Exemplos do ERMO (`deadnessus/Bento-4`: `src/modelo.js`, `src/main.js`, `src/carro.js`). Adapte os nomes ao jogo.

## 1. Carregar
```js
const lista = await (await fetch('modelos/movimentos.json')).json();
for (const j of lista) {
  const clip = THREE.AnimationClip.parse(j);
  acoes[clip.name] = mixer.clipAction(clip);   // mesmo mixer do personagem
  acoes[clip.name].play(); acoes[clip.name].setEffectiveWeight(0);
  if (j.raiz) raizes[clip.name] = j.raiz;      // ver receita 4
}
```
Se o personagem for maior ou menor que o original, a posição do quadril (`...Hips.position` ou `pelvis.position`)
precisa da mesma escala (o adaptar já usa a altura do personagem do `--personagem`).

## 2. Misturar sem tremer e sem "pose T"
- A cada quadro, monte os pesos que você quer (`alvo[nome] = 0..1`), **divida pela soma** (nunca soma zero: senão aparece a pose T) e aplique.
- Movimentos comuns (parado, andar, correr) mudam de peso aos poucos: `peso += (alvo - peso) * (1 - Math.exp(-10 * dt))`.
- Movimentos que o jogo comanda (escada, deslizar, mortal, dirigir...) são **diretos**: o peso entra na hora, e o jogo diz o instante (`acao.time = t`), em vez de deixar o mixer correr. Assim o corpo e a física andam juntos.
- Movimentos por cima (dano, morte): `w` sobe e desce (ex.: `Math.sin(Math.PI * t / duracao) * 0.75`) e os outros pesos são multiplicados por `1 - w`.
- No ERMO: lista `especiais` (`{ nome, t, peso, repetir }`) e o teste `DIRETOS` em `src/modelo.js`.

## 3. Movimento comandado pelo jogo (com física)
Exemplo do deslizar: guarde um estado (`jog.deslize = { t, sai }`) e, a cada quadro, aumente o `t` e calcule o peso
de cada parte (começo, meio que repete, fim). A física decide a velocidade; o movimento só mostra.
- Fim exato = começo de novo: use `Math.min(t, duracao - 0.001)`.
- Movimento que repete: `t % duracao`.
- Troca entre partes (cair de joelhos → deslizar): uma mistura curta (0,1 a 0,2 s) com pesos que somam 1.

## 4. Raiz: o corpo sai do lugar (subir para o andar, escalar)
O `adaptar.mjs` com `"raiz": true` guarda `raiz = { tempos, sobe[], frente[], total: [metros para cima, metros para a frente] }`
e tira esse deslocamento do quadril. O jogo move o personagem:
```js
const r = raizes.EscadaSair, k = indiceDoTempo(r.tempos, t);
jog.pos.y = inicio.y + r.sobe[k] * alturaDoAndar;          // use a altura de verdade do degrau ou do andar
jog.pos.addScaledVector(frente, r.frente[k] * distancia);
```
Comece no instante certo: no ERMO o "Ledge Climb Up" começa pendurado; como o personagem já está na escada, o jogo
começa em `t` = 0,55 s e normaliza a subida a partir dali (`SAIR` e `modo === 'saindo'` em `src/main.js`).

## 5. Juntar dois: pernas de um movimento, braço pelo IK
Quando a posição do braço depende do jogo na hora (mira, objeto que se move) ou não existe pronta. Faça assim (arquivo `para-o-jogo/ik-braco.js`):
```js
mixer.update(dt);                                   // primeiro o movimento (paraquedas, deslizar, dirigir...)
const ombro = pos(bracoD), dir = mira.clone().sub(ombro).normalize();
const mao = ombro.clone().addScaledVector(dir, (comp.a + comp.b) * 0.93);
const polo = ombro.clone().add(new THREE.Vector3(0, -0.45, 0)).addScaledVector(direita, 0.3); // cotovelo para baixo e para fora
ikBraco(bracoD, antebracoD, maoD, mao, polo, comp, peso);
```
- A outra mão pode ficar presa num ponto (volante, corda): `ikBraco(bracoE, ..., pontoDoVolante, poloE, comp, peso)`.
- O tiro joga a mão um pouco para cima (`mao.y += coice * 0.06`). Feche os dedos girando as falanges (`rotation.z`).
- Suba o `peso` aos poucos (0,1 s) para o braço não pular.
- Conte ao dono que foi feito assim (não é um movimento gravado).

## 6. Sentar num veículo (carro, moto, cadeira)
1. Adapte o movimento sentado (UAL1 `Driving_Loop` ou `Sitting_Idle_Loop`) com `"soAltura": true`.
2. Meça onde ficam bacia, mãos e pés: `node fotos.mjs ... --clips Dirigir --tempos 0.5 --medir`.
3. Coloque o assento do veículo onde a bacia fica (posição do personagem = assento − bacia medida) e o volante onde as mãos ficam. No ERMO: `assento` e `volante` em `TIPOS` de `src/carro.js`.
4. Confira de lado e de frente: as pernas não podem atravessar o painel nem o chão do carro.

## 7. Ganchos de teste no jogo
Deixe no jogo (só para testes, não aparecem para quem joga):
- `window.__jogo.poseTeste` (no ERMO, `window.__ermo.poseTeste`): `{ nome: 'Mortal', t: 1.2, peso: 1 }`: o personagem fica parado nesse instante.
- `window.__jogo.camFixa = { pos: [x, y, z], alvo: [x, y, z] }`: câmera parada para a foto.
Com o Playwright: abra o jogo, coloque a pose e a câmera, tire a foto e olhe. Depois teste o movimento de verdade (teclado/toque) e confira que a página não deu erro.

## Conferir (lista para as fotos)
- [ ] O corpo está virado para o lado certo (de frente na foto "frente").
- [ ] Pés no chão quando devem estar (sem afundar, sem flutuar muito); joelhos dobram para a frente.
- [ ] Braços, mãos e pernas não atravessam o corpo nem os objetos (escada, volante, painel).
- [ ] Cotovelos e ombros sem torção estranha; dedos naturais.
- [ ] O começo e o fim combinam com o que vem antes e depois (sem pulo de pose).
- [ ] A velocidade do movimento combina com a velocidade do corpo no jogo (pés não "patinam").
- [ ] No jogo: nenhum erro na página, e o movimento aparece no momento certo.
