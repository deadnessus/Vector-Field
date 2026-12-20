#!/usr/bin/env bash
# Baixa as duas fontes grátis (CC0) de movimentos para uma pasta de rascunho (NUNCA dentro do repositório):
#   - Mesh2Motion: mais de 200 movimentos, um por arquivo (.glb), esqueleto UAL;
#   - Universal Animation Library 1 e 2 (Quaternius), versão grátis: UAL1.glb e UAL2.glb, dezenas de movimentos cada.
# Uso: bash baixar-fontes.sh <pasta>
# Depois: python3 -I listar-clips.py <pasta> --procura slide,climb,...
set -euo pipefail
DEST="${1:?diga a pasta de destino (a pasta de rascunho da sessão)}"
mkdir -p "$DEST"
cd "$DEST"

if [ ! -d mesh2motion ]; then
  echo "Baixando os movimentos do Mesh2Motion (só a pasta de animações)..."
  git clone --depth 1 --filter=blob:none --sparse https://github.com/Mesh2Motion/mesh2motion-app.git mesh2motion >/dev/null 2>&1
  git -C mesh2motion sparse-checkout set static/assets/human/animations >/dev/null
fi
ln -sfn mesh2motion/static/assets/human/animations m2m
echo "Mesh2Motion: $(ls m2m/*.glb | wc -l) arquivos em $DEST/m2m"

# A UAL oficial fica em quaternius.com / quaternius.itch.io (podem estar fora da internet liberada desta sessão).
# Uma cópia dos arquivos grátis (CC0) está num repositório público do GitHub. Se ele sumir, procure outra cópia:
#   gh api -X GET search/code -f q='UAL1_Standard filename:glb'
if [ ! -s UAL1.glb ] || [ ! -s UAL2.glb ]; then
  echo "Baixando a Universal Animation Library 1 e 2..."
  [ -d ual-copia ] || git clone --depth 1 --filter=blob:none --no-checkout https://github.com/NafisRayan/Animate-Rigged-Humanoid-No-Blender.git ual-copia >/dev/null 2>&1
  for n in 1 2; do
    caminho=$(git -C ual-copia ls-tree -r --name-only HEAD | grep -i "UAL${n}_Standard.glb$" | grep -i "Unreal-Godot" | head -1)
    [ -z "$caminho" ] && caminho=$(git -C ual-copia ls-tree -r --name-only HEAD | grep -i "UAL${n}_Standard.glb$" | head -1)
    if [ -n "$caminho" ]; then git -C ual-copia show "HEAD:$caminho" > "UAL$n.glb"; else echo "Não achei a UAL$n na cópia."; fi
  done
fi
ls -la UAL*.glb 2>/dev/null || true
echo "Pronto. Licença: CC0 (domínio público) nas duas fontes."
