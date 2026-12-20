# Lista os movimentos (animações) que existem dentro de arquivos .glb (ou de um movimentos.json do jogo), sem abrir o 3D.
# Uso: python3 -I listar-clips.py arquivo1.glb [arquivo2.glb movimentos.json ...]
#      python3 -I listar-clips.py pasta/ --procura slide,flip,roll   (só os nomes com estas palavras)
import json, struct, sys, os

def ler(caminho):
    b = open(caminho, 'rb').read()
    if b[:4] != b'glTF':
        raise ValueError('não é um .glb')
    n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n])

args = [a for a in sys.argv[1:] if not a.startswith('--')]
procura = []
if '--procura' in sys.argv:
    procura = [p.strip().lower() for p in sys.argv[sys.argv.index('--procura') + 1].split(',') if p.strip()]
    args = [a for a in args if a != sys.argv[sys.argv.index('--procura') + 1]]

arquivos = []
for a in args:
    if os.path.isdir(a):
        arquivos += [os.path.join(a, f) for f in sorted(os.listdir(a)) if f.lower().endswith('.glb')]
    else:
        arquivos.append(a)

for f in arquivos:
    if f.lower().endswith('.json'):
        try:
            lista = json.load(open(f))
            nomes = ['%s (%.2f s)' % (c.get('name', '?'), c.get('duration', 0)) for c in lista]
        except Exception as e:
            print('==', f, '(não deu para ler:', e, ')'); continue
        if procura: nomes = [n for n in nomes if any(p in n.lower() for p in procura)]
        if nomes:
            print('==', f, '| movimentos do jogo |', len(nomes), 'movimento(s)')
            for n in nomes: print('   ', n)
        continue
    try:
        d = ler(f)
    except Exception as e:
        print('==', f, '(não deu para ler:', e, ')'); continue
    nomes = [a.get('name', '?') for a in d.get('animations', [])]
    ossos = [n.get('name', '') for n in d.get('nodes', [])]
    esqueleto = 'Mixamo' if any('mixamo' in o.lower() or o.endswith('Hips') for o in ossos) else ('UAL/Mesh2Motion' if 'pelvis' in [o.lower() for o in ossos] else 'outro')
    if procura:
        nomes = [n for n in nomes if any(p in n.lower() for p in procura)]
        if not nomes:
            continue
    print('==', f, '| esqueleto:', esqueleto, '|', len(nomes), 'movimento(s)')
    for n in nomes:
        print('   ', n)
