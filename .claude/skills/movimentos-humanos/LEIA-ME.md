# Skill movimentos-humanos: como levar para outros repositórios

Esta pasta é independente: não depende de nada do ERMO. Para outro repositório de jogo, copie a pasta inteira
para `.claude/skills/movimentos-humanos/` desse repositório.

Para distribuir a todos os jogos pelo site (repositório `deadnessus/queres-games`):
1. Copie esta pasta para `modelo-jogos/skills/movimentos-humanos/`.
2. Aumente o número em `modelo-jogos/VERSAO`.
3. Rode `node modelo-jogos/distribuir.mjs <pasta-do-repo> <nome-do-jogo|->` em cada repositório (o script copia todas as skills).

O que tem aqui:
- `SKILL.md`: o passo a passo (é o que o Claude lê).
- `fontes.md`: onde achar movimentos, licenças e palavras para procurar.
- `receitas.md`: como ligar os movimentos no jogo e a lista de conferência das fotos.
- `ferramentas/`: baixar as fontes, listar movimentos, adaptar ao personagem, editar e criar movimentos novos
  (cortar, velocidade, espelhar, juntar, emendar, poses-chave) e tirar fotos (não vão para o jogo).
- `para-o-jogo/ik-braco.js`: IK de um braço, para copiar para o jogo (atirar com uma mão, mão presa no volante).
