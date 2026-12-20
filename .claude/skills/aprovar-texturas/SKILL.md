---
name: aprovar-texturas
description: Use antes de qualquer textura nova ou mudada entrar no jogo (arquivo de imagem, textura desenhada em canvas pelo código, mapas dos materiais). Gera as fotos e a lista das texturas e chama o agente aprovador-texturas, no máximo 2 rodadas por mudança.
---

<!-- versao-modelo: 2026-11-30.1 (vem do repositório deadnessus/queres-games, pasta modelo-jogos/) -->

# Aprovar texturas

Toda textura nova ou mudada passa pelo agente **`aprovador-texturas`** (`.claude/agents/aprovador-texturas.md`) **antes** de subir para o jogo (prévia, site ou merge).

## Quando usar
- **Sim:** arquivo de imagem novo ou trocado que vira textura (`.png`, `.jpg`, `.webp`...); textura desenhada pelo código num `<canvas>` (`CanvasTexture`, `texImage2D`); mapas dos materiais (`map`, `normalMap`, `roughnessMap`, `emissiveMap`, `alphaMap`, `envMap`...); mudança de tamanho, de repetição (`wrapS`, `repeat`) ou de mipmap de uma textura.
- **Não:** interface 2D (botões, menus, textos, ícones do HTML), som e regras do jogo.

## 1. Gerar as fotos
Na raiz do repositório:
```
node .claude/skills/aprovar-texturas/fotos-texturas.mjs               # todas as cenas
node .claude/skills/aprovar-texturas/fotos-texturas.mjs centro,loja   # só algumas
node .claude/skills/aprovar-texturas/fotos-texturas.mjs --config outro.json
```
Serve para qualquer jogo WebGL (Three.js, WebGL puro...). Abre o jogo num navegador sem janela, anota **toda textura que o jogo manda para a placa de vídeo** e salva tudo em **`fotos-texturas/`**, que fica **fora do git** (a ferramenta põe a linha no `.gitignore`; faça o commit dele):
- `LEIA.md`: versão, erros, endereços externos, cenas e a tabela das texturas (tamanho, onde nasce no código, repetição, mipmap, memória, luz, contraste, emendas e avisos ⚠).
- `prancha-N.png`: folhas com até 20 texturas cada, com a versão repetida ao lado (para ver emendas).
- `texturas/NNN-*.png` (e `-repetida.png`), `cena-NN-*.png` (fotos do jogo; a primeira cena também no celular) e `texturas.json`.

Leva de 30 segundos a alguns minutos (use um tempo limite de 10 minutos). Sai com código 1 se algo falhou ou se a página teve erro de JavaScript: veja o `LEIA.md`.

## 2. Configurar as cenas (opcional)
Sem configuração, abre o `index.html`, espera 4 segundos e fotografa a primeira tela. A placa só recebe uma textura quando ela aparece na tela; então, se o mundo 3D só aparece depois de um toque, ou se há fases com texturas diferentes, crie o **`texturas.config.json`** na raiz (todos os campos são opcionais):
```json
{
  "pasta": "public",
  "pagina": "index.html",
  "trocar": { "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js": "node_modules/three/build/three.module.js" },
  "esperar": 4000,
  "pronto": "window.__game",
  "antes": "window.__game.startGame('offline')",
  "celular": true,
  "cenas": [
    { "nome": "centro", "endereco": "?fotos=centro", "js": "", "esperar": 2500, "descricao": "a praça com chão de pedra e as casas" }
  ]
}
```
- `pasta` e `pagina`: onde está o jogo. Sem `pasta`, usa `.` ou `public` (onde estiver o `index.html`).
- `trocar`: endereço de outro site → arquivo do repositório (termine os dois com `/` para trocar uma pasta inteira). Pedidos ao jsdelivr ou ao unpkg já são trocados sozinhos por `node_modules/<pacote>/...`, se o arquivo existir.
- `esperar`: milissegundos antes da foto (cada cena pode ter o seu).
- `pronto`: código que fica verdadeiro quando o jogo terminou de carregar (espera até 90 segundos).
- `antes`: código que roda em todas as cenas, depois do `pronto` (ex.: `document.querySelector('#btn-jogar').click()`).
- `cenas`: cada cena abre o jogo do zero (o `endereco` vai depois da página), roda o `js` dela, espera e tira a foto. A `descricao` diz ao aprovador o que deve aparecer.
- `celular`: `false` para não tirar a foto no celular (Pixel 5 em pé, só da primeira cena).

A lista junta as texturas de todas as cenas: faça cenas que mostrem todas as texturas que mudaram.

## 3. Se faltar o Playwright
Nas sessões do Claude na nuvem ele já vem. Em outro computador, na raiz do jogo:
```
npm i -D playwright && npx playwright install chromium
```

## 4. A revisão
Quem olha as fotos e decide é o agente **`aprovador-texturas`** (`.claude/agents/aprovador-texturas.md`). Diga a ele o que mudou e qual é a rodada.
- **No máximo 2 rodadas por mudança.** Não existe 3ª.
- **Termina sempre aprovado:** **APROVADO** ou **APROVADO COM RECOMENDAÇÕES**.
- As recomendações vão para o `pendencias.md`, seção **"Texturas"** (faça o commit dele junto); o histórico das revisões fica no `revisoes-texturas.md`.
