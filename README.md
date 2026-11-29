# Quiver

Um tanque de água para brincar com campos de vetores.

- **Misturar**: jogue tinta (ou gás) na água e ponha peças: redemoinho, ralo, fonte e correnteza. A água leva a tinta, estica e dobra até as cores se misturarem. Na tinta, amarelo com azul dá verde; no gás, as cores são luz e somam.
- **Equações**: escreva ẋ e ẏ e veja setas, linhas e partículas andando. O botão *Misturar tinta neste campo* leva a sua equação para o tanque.

Feito para o [queres.games](https://queres.games).

## Rodar no computador

```
npm install
npm run dev      # abre em http://localhost:8080
npm test         # testes
npm run build    # gera a pasta dist/
```

## Publicar no queres.games

O jogo é estático: depois do `npm run build`, o conteúdo de `dist/` vai para `public/jogar/quiver/` no repositório do site. Antes, rode `npm run verificar` (verificador do queres.games). O passo a passo está em `CLAUDE.md` e nas skills de `.claude/skills/`.
