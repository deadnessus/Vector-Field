---
name: movimentos-humanos
description: Cria qualquer movimento humano para um personagem 3D (three.js) — os que existem prontos em sites de animações grátis (Mesh2Motion, Universal Animation Library, Mixamo, CMU) e os que não existem em lugar nenhum (cortando, espelhando, juntando partes do corpo, emendando, criando com poses-chave ou comandando braços e pernas pelo código). Adapta ao esqueleto do personagem (UAL/Mesh2Motion ou Mixamo), confere em fotos e liga no jogo. Use sempre que pedirem um movimento, ação ou animação de gente ("pesquise o movimento de...", "faça ele dançar/escalar/nadar/sentar/atirar com uma mão...", "movimento mais realista").
---

# Movimentos humanos: qualquer movimento, do pedido ao jogo

Esta skill **não tem uma lista fechada de movimentos**. Ela dá um caminho e ferramentas para fazer o movimento
que o desenvolvedor imaginar: o que existe pronto se adapta; o que não existe se monta. Os exemplos (escada,
paraquedas, deslizar, dirigir...) vêm do ERMO (`deadnessus/Bento-4`) e são só exemplos.

As ferramentas ficam em `ferramentas/` (dentro desta pasta) e **não vão para o jogo**. Usam o Playwright (já vem
no ambiente do Claude na nuvem) e o pacote `three` (o do projeto ou um baixado só para elas, na pasta de rascunho).
Abaixo, `F` é o caminho de `ferramentas/` (ex.: `F=.claude/skills/movimentos-humanos/ferramentas`).

| Ferramenta | Para quê |
|---|---|
| `baixar-fontes.sh <rascunho>` | baixa o Mesh2Motion (250 movimentos) e a UAL 1 e 2 (cerca de 90), todos CC0 |
| `listar-clips.py <arquivos ou pasta> --procura a,b` | nomes dos movimentos e tipo do esqueleto, sem abrir o 3D |
| `adaptar.mjs` | passa movimentos de outro personagem para o do jogo |
| `editar.mjs` | faz movimentos novos: cortar, velocidade, espelhar, juntar partes do corpo, emendar, poses-chave |
| `fotos.mjs` | folha de fotos de vários momentos e lados, e medidas dos ossos (`--medir`) |
| `../para-o-jogo/ik-braco.js` | copiar para o jogo: braço ou perna comandado pelo código (atirar com uma mão, mão no volante, pé no degrau) |

## 1. Entender o pedido
- Diga com as suas palavras o movimento, o momento do jogo (no chão, no ar, sentado, numa escada) e se o corpo
  sai do lugar ou não. Se for ambíguo, descreva o que vai fazer e siga; o dono corrige olhando o resultado.
- Separe em partes: o que as pernas fazem, o que o tronco faz, o que cada braço faz, quanto tempo dura, se repete.
- Veja o que o jogo já tem: `python3 -I $F/listar-clips.py <personagem.glb> <movimentos.json>`.

## 2. Escolher o caminho (do mais fácil ao mais trabalhoso; pode misturar)
1. **Existe pronto** numa fonte (`fontes.md`): baixe, procure com sinônimos em inglês e adapte (passo 3).
2. **Existe parecido**: adapte e ajuste com `editar.mjs`: `cortar` (só um pedaço), `velocidade`, `espelhar` (com a outra mão ou perna).
3. **Existe em pedaços**: `juntar` partes do corpo de movimentos diferentes (as pernas de correr + os braços de dirigir) ou `emendar` um no outro (cair + levantar).
4. **Não existe**: crie com `poses` (poses-chave: giros dos ossos, alvos das mãos e dos pés, altura do quadril), em cima de uma base (ex.: parado).
5. **Depende do jogo na hora** (mirar para onde a câmera olha, mão presa num objeto que se move, pé num degrau de altura variável): movimento gravado + braço ou perna pelo código, no jogo (`para-o-jogo/ik-braco.js`, `receitas.md`).
6. **Realismo de captura que nenhuma fonte livre tem**: Mixamo, baixado pelo dono (`fontes.md`).
Diga ao dono qual caminho usou: "veio pronto do site X", "juntei Y e Z", "criei com poses-chave".

## 3. Adaptar (movimentos de outro personagem)
`lista.json` na pasta de rascunho:
```json
[{ "arquivo": "m2m/backflip.glb", "clip": "Backflip", "nome": "Mortal", "quadril": false },
 { "arquivo": "UAL1.glb", "clip": "Driving_Loop", "nome": "Dirigir", "soAltura": true },
 { "arquivo": "m2m/ledge-climb-up.glb", "clip": "Ledge Climb Up", "nome": "EscadaSair", "raiz": true }]
```
- `soAltura`: o quadril só sobe e desce (movimento no lugar). `quadril: false`: só os giros (o jogo move o corpo).
  `raiz`: o quanto o corpo sobe e anda fica à parte, para o jogo mover o personagem junto. Sem nenhum: como na fonte.
```
node $F/adaptar.mjs --personagem <personagem.glb> --origem <rascunho> --lista lista.json --saida <jogo>/<movimentos.json>
```
Funciona de UAL/Mesh2Motion para Mixamo, de Mixamo para UAL e entre iguais (mãos, pés e dedos juntos).
Esqueleto de outro tipo (CMU/BVH, Rigify, VRoid): acrescente uma coluna em `PARES` de `ferramentas/esqueletos.js`.

## 4. Editar e criar
`receita.json` (lista de operações, em ordem; uma pode usar o que a anterior criou):
```json
[{ "op": "espelhar", "de": "Chutar", "nome": "ChutarEsquerda" },
 { "op": "juntar", "nome": "CorrerAcenando", "partes": [{ "de": "Run" }, { "de": "Acenar", "ossos": "braco_d" }] },
 { "op": "emendar", "nome": "CairELevantar", "sequencia": [{ "de": "Morte", "fim": 1.5 }, { "de": "Levantar" }], "transicao": 0.25 },
 { "op": "poses", "nome": "Apontar", "base": "Idle", "duracao": 0.8,
   "chaves": [{ "t": 0 }, { "t": 0.5, "alvos": { "hand_l": [0.25, 1.3, 0.6] } }] }]
```
```
node $F/editar.mjs --personagem <personagem.glb> --movimentos <jogo>/<movimentos.json> --receita receita.json
```
Todas as opções (partes do corpo, giros, alvos, quadril, repetir) estão no começo de `ferramentas/editar.mjs`.
Dicas para poses-chave:
- Comece de uma base parecida (parado, agachado) e mude só o que precisa. Uma chave vazia volta para a base.
- Para mãos e pés, prefira `alvos` (um ponto em metros: x esquerda, y cima, z frente): cotovelo e joelho dobram sozinhos.
  Pés com alvo ficam presos no chão enquanto o quadril desce. Se a mão não alcança, desça o quadril ou incline o tronco.
- Use `--medir` do `fotos.mjs` para achar os números (onde a mão está agora, onde fica o pé).
- Mais chaves = movimento mais natural. Um pouco de antecipação (dobrar antes de pular) e de exagero ajuda.

## 5. Conferir em fotos (sempre, antes de ligar no jogo)
```
node $F/fotos.mjs --personagem <personagem.glb> --movimentos <movimentos.json> --clips A,B --tempos 0,0.25,0.5,0.75 --lados frente,lado --saida <rascunho>/fotos.png
```
Abra a foto e confira pela lista de `receitas.md` ("Conferir"). Corrija e fotografe de novo até ficar bom.
Lados: frente, lado, outrolado, costas, cima, tras-alto. `--medir` mostra onde ficam bacia, cabeça, mãos, pés e joelhos.

## 6. Ligar no jogo e testar
Receitas em `receitas.md`: carregar, misturar sem tremer, movimento comandado pelo jogo (com a física), raiz,
juntar movimento gravado com braço pelo código, sentar em veículo, ganchos de teste. Teste no jogo com o Playwright
(o movimento no momento certo, a física junto e nenhum erro na página) antes de salvar.

## 7. Crédito e explicação ao dono
- No arquivo de créditos do jogo (ex.: `modelos/LEIA.txt`): de onde veio cada movimento (site, nome original, licença),
  ou como foi feito (juntado de A e B, poses-chave, braço pelo código).
- Ao dono, em português simples: o caminho usado, o que ficou diferente do pedido e como ver no jogo.

## Lições aprendidas
- A versão grátis de uma fonte pode não ter o movimento (a UAL não tem escada nem paraquedas; o Mesh2Motion tem): procure nas outras antes de criar.
- Movimento muito curto pode não servir (ex.: subir 1 m em 0,7 s): veja a duração e o `raiz.total`.
- "Com uma mão" em cima de outro movimento (atirar no paraquedas, deslizando, dirigindo) quase nunca existe pronto: braço pelo código.
- Movimento com `raiz` pode começar no meio (o personagem já está na escada, não pendurado): ajuste o instante inicial no jogo.
- Para um inimigo com os mesmos movimentos, use o mesmo corpo com outra pintura.
- Arquivos do Mesh2Motion vêm comprimidos (meshopt): as ferramentas abrem; o jogo usa só os `.json` gerados.
- Mixamo: só o dono baixa (login Adobe) e o arquivo não vai solto para o repositório público; o `.json` adaptado pode.
