# Onde achar movimentos (e o que pode usar)

## Fontes, na ordem de preferência
| Fonte | Licença | O que tem | Como pegar |
|---|---|---|---|
| **Mesh2Motion** (github.com/Mesh2Motion/mesh2motion-app, `static/assets/human/animations/`) | CC0 (domínio público) | 250 arquivos `.glb`, um movimento por arquivo: escada, pendurar, escalar borda, queda livre, planar, paraquedas (`Glide`), mortal, pulo correndo, pistola, magia, luta... Esqueleto UAL. Vêm comprimidos (meshopt). | `bash ferramentas/baixar-fontes.sh <rascunho>` (pasta `m2m/`) |
| **Universal Animation Library 1 e 2** (Quaternius; quaternius.com e quaternius.itch.io) | CC0 | `UAL1.glb` e `UAL2.glb`, cerca de 45 movimentos cada: andar, correr, agachar, pular, nadar, dirigir, sentar, dano, morte, rolar, socar, espada, pistola, deslizar (UAL2), ninja, parkour curto... Esqueleto UAL. | Mesmo script (cópia pública no GitHub: `NafisRayan/Animate-Rigged-Humanoid-No-Blender`; o site oficial pode estar fora da internet liberada) |
| **Mixamo** (mixamo.com, Adobe) | Grátis em jogos; **não** pode ser distribuído solto | Milhares de movimentos de captura (muito realistas). Esqueleto Mixamo. | Só o dono (login Adobe): baixar "FBX" ou "glTF/GLB", **Without Skin**, e mandar o arquivo. Converta FBX em GLB fora do repositório (ex.: `npx fbx2gltf`). Nunca ponha o arquivo do Mixamo no repositório público: só o `.json` adaptado. |
| **CMU Motion Capture** (mocap.cs.cmu.edu; cópias `.bvh` no GitHub) | Livre para usar (pedem crédito) | 2.500 capturas de pessoas de verdade. | BVH com outro esqueleto: precisa converter para glb e acrescentar o esqueleto em `esqueletos.js`. Use só quando nada acima servir. |
| **Kenney** (kenney.nl), **OpenGameArt**, **Poly Pizza** | Item por item | Poucos movimentos humanos. | Prefira CC0. CC-BY pode, com crédito. |

## Nunca usar
- Movimentos tirados de jogos comerciais (Fortnite, GTA, Free Fire...) ou de vídeos deles.
- Arquivo sem licença clara, ou licença "NC" (não comercial), "ND" (sem modificação), "NoAI".
- Marcas: "um carro como o Lamborghini" vira um superesportivo sem nome nem logotipo; "o movimento do Fortnite" vira um movimento do mesmo tipo de uma fonte acima.

## Internet desta sessão
Só alguns sites abrem (o GitHub abre). Site recusado ("Host not in allowlist"): procure o mesmo arquivo no GitHub
(`gh api -X GET search/code -f q='<nome do arquivo> filename:glb'`) ou peça ao dono para liberar o site nas
configurações do ambiente. Repositórios de fora da lista da sessão: use `git clone --depth 1 --filter=blob:none`
(o `gh api .../contents` é recusado). Nunca peça senha ou chave na conversa.

## Palavras para procurar (português → inglês)
| Pedido | Procure |
|---|---|
| andar, correr, correr rápido | walk, jog, run, sprint |
| agachar, andar agachado | crouch, sneak |
| pular, pulo correndo, aterrissar | jump, run jump, land, landing |
| cair, queda livre, cair de costas | fall, freefall, falling |
| mortal, cambalhota, rolar | backflip, flip, somersault, roll, dodge |
| deslizar, escorregar | slide |
| subir escada, parado na escada | climb ladder, ladder idle |
| escalar, pendurar, subir na borda | climb, ledge, hang, ledge climb up |
| levantar do chão, levantar | get up, stand up, laytoidle |
| ajoelhar, sentar | kneel, sit, sitting |
| dirigir | driving, drive, car |
| planar, paraquedas, voar | glide, flying, skydive, parachute |
| nadar, boiar | swim, tread water |
| levar tiro, morrer | hit, hit reaction, death, die |
| atirar, mirar, recarregar | shoot, fire, aim, reload, pistol, rifle |
| socar, chutar, espada | punch, kick, sword, attack |
| empurrar, pegar, abrir | push, pick up, interact, open |
| dançar, comemorar, acenar | dance, cheer, victory, wave |
