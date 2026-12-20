# queres.games: medição de uso, boas práticas e melhorias

Este repositório é de um jogo do queres.games (o site dos jogos do Jojô e do Bento), feito pelo **Pai** (confirmado pelo dono em 29/11/2026) e publicado em https://queres.games/jogar/quiver/ por outro repositório (`deadnessus/queres-games`). É um build Vite (React + TypeScript + Tailwind): para publicar, rode `npm install` e `npm run build` aqui e copie o **conteúdo de `dist/`** para `public/jogar/quiver/` (como o Origines). A tinta e o gás estão em `src/lib/ink/`; as equações, em `src/lib/field/`.

## Skills deste repositório (em `.claude/skills/`)
Use-as: elas têm o passo a passo e um verificador automático.
- **`preparar-jogo-para-queres-games`**: antes de pedir para publicar, ao começar um jogo ou ao conferir. Rode o verificador e siga o checklist.
- **`telemetria-queres-games`**: botões com nomes claros e `QG.evento`.
- **`privacidade-infantil`**: o que nunca coletar (LGPD, crianças), conta de apelido, online sem chat.
- **`melhorias-por-issues`**: como transformar os números do painel em issues.

## Regras que nunca mudam
- É um site para **crianças**: sem dado pessoal, sem chat, sem texto livre enviado a servidor, sem rastreadores.
- **Tudo dentro do jogo**: nada de CDN, Google Fonts ou outro site. Caminhos relativos.
- **A telemetria é automática pelo site.** Não crie analytics próprio nem importe script de medição.
- Login e ranking só pela conta do site (`/conta.js`); nada de telas de login próprias.
- Português do Brasil, linguagem simples (o dono não é programador).

## Medição (resumo)
O site mede, de forma anônima, sessões, tempo de uso, erros de JavaScript, celular ou computador, tamanho de tela, retorno em outro dia, **quantas vezes cada botão é usado** (pelo `id` ou `data-...`, nunca pelo texto) e a versão (commit) do jogo. Por isso dê **`id` ou `data-...` claros e estáveis** aos botões, sem dado pessoal.

Avisar um acontecimento do jogo (opcional): `window.QG?.evento?.('fase_concluida', { fase: 3 });`. O nome precisa estar em `qg-eventos.json` na **raiz** deste repositório (`{ "eventos": ["fase_concluida"] }`; até 12 nomes, minúsculas/números/`_`). Dados: até 2 pares, número inteiro ou palavra curta, **nunca** nome de pessoa, texto digitado, pontuação exata ou código de sala. Só aplique eventos a pedido do dono.

## Sugestões de melhoria ficam nas issues deste repositório
Quando alguém (uma pessoa ou uma rotina automática) achar um problema ou uma ideia a partir dos números do site, a sugestão vira uma **issue** aqui, em português simples, com: o que foi observado, em qual versão (commit), e uma ideia do que mudar. Não faça a mudança sem que alguém aprove a issue.

## Como rodar e testar este jogo
- `npm install` e `npm run dev` (abre em http://localhost:8080).
- `npm test`: testes da tinta/gás e das equações (pasta `tests/`).
- `npm run build`: gera `dist/` (caminhos relativos `./assets/...`, fontes dentro do jogo, nada de site externo). Depois `npm run verificar` roda o verificador do queres.games em `dist/`.
- Onde fica cada coisa: `src/components/app.tsx` (abas Misturar e Equações, pausa), `ink-studio.tsx` e `ink-canvas.tsx` (tela Misturar), `field-studio.tsx` e `field-canvas.tsx` (tela Equações), `src/lib/ink/` (simulação da tinta e do gás, peças, cores), `src/lib/field/` (parser de equações próprio, sem `eval`).
- Os botões têm `id` ou `data-…` estáveis (`data-ferramenta`, `data-cor`, `data-agua`, `btn-pausar`…): a medição do site usa esses nomes. Não troque à toa.

## Texturas: aprovação antes de subir para o jogo
O agente **`aprovador-texturas`** (`.claude/agents/aprovador-texturas.md`) confere **toda textura nova ou que mudou** antes de ela subir para o jogo (prévia, site ou merge), do mesmo jeito que o revisor 3D (decisão do dono, 29/11/2026).
- **Quando chamar:** imagem nova ou trocada, textura desenhada pelo código (canvas), mapas de material (cor, relevo, aspereza, brilho, transparência, reflexo) ou mudança de tamanho e repetição. **Não chamar** para interface 2D (botões, menus), som ou regras do jogo.
- **Fotos:** `node .claude/skills/aprovar-texturas/fotos-texturas.mjs` (todas as cenas) ou `... cena1,cena2`. Vão para `fotos-texturas/` (fora do git), com a lista `fotos-texturas/LEIA.md`. As cenas ficam no `texturas.config.json` (ver a skill `aprovar-texturas`).
- **No máximo 2 rodadas por mudança.** Avise o aprovador de qual rodada se trata (1 ou 2). Não existe 3ª.
- **Termina sempre aprovado:** **APROVADO** (nada a corrigir) ou **APROVADO COM RECOMENDAÇÕES** (o que vale melhorar vai para o `pendencias.md`, seção "Texturas", que o aprovador atualiza; faça o commit desse arquivo junto). Depois da 1ª rodada, dá para corrigir e chamar a 2ª.
- **Registro:** o que já foi aprovado fica no `revisoes-texturas.md`. Textura registrada não é revisada de novo, a menos que o dono peça.
- Salvar o trabalho na branch antes do veredito pode, desde que a mensagem do commit diga "em aprovação de texturas".
