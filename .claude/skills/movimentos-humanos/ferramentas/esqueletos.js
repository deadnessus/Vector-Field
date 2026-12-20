// Os dois tipos de esqueleto de gente mais comuns em animações grátis, osso por osso:
// - "ual": Universal Animation Library (Quaternius) e Mesh2Motion (ossos pelvis, spine_01, thigh_l...);
// - "mixamo": Mixamo, da Adobe (ossos Hips, Spine, LeftUpLeg..., quase sempre com o começo "mixamorig").
// Usado pelas páginas das ferramentas (no navegador).

const PARES = [['pelvis', 'Hips'], ['spine_01', 'Spine'], ['spine_02', 'Spine1'], ['spine_03', 'Spine2'], ['neck_01', 'Neck'], ['head', 'Head']];
for (const [s, L] of [['l', 'Left'], ['r', 'Right']]) {
  PARES.push(['clavicle_' + s, L + 'Shoulder'], ['upperarm_' + s, L + 'Arm'], ['lowerarm_' + s, L + 'ForeArm'], ['hand_' + s, L + 'Hand'],
    ['thigh_' + s, L + 'UpLeg'], ['calf_' + s, L + 'Leg'], ['foot_' + s, L + 'Foot'], ['ball_' + s, L + 'ToeBase']);
  for (const [f, F] of [['thumb', 'Thumb'], ['index', 'Index'], ['middle', 'Middle'], ['ring', 'Ring'], ['pinky', 'Pinky']])
    for (let i = 1; i <= 3; i++) PARES.push([`${f}_0${i}_${s}`, `${L}Hand${F}${i}`]);
}
const COL = { ual: 0, mixamo: 1 };
// filho usado para saber para onde o osso aponta (quando o osso tem mais de um filho)
const FILHO = {
  ual: { pelvis: 'spine_01', spine_03: 'neck_01', hand_l: 'middle_01_l', hand_r: 'middle_01_r' },
  mixamo: { Hips: 'Spine', Spine2: 'Neck', LeftHand: 'LeftHandMiddle1', RightHand: 'RightHandMiddle1' },
};
// ossos que servem de referência (bacia, cabeça, coxas, pés e mãos), pelo nome comum
export const REF = ['pelvis', 'head', 'thigh_l', 'thigh_r', 'foot_l', 'foot_r', 'hand_l', 'hand_r', 'calf_l', 'calf_r'];

// descobre o tipo do esqueleto de uma cena e devolve um jeito de achar os ossos pelo nome comum (o da UAL)
export function lerEsqueleto(cena) {
  const ossos = []; cena.traverse((o) => { if (o.name) ossos.push(o); });
  const quadrilMixamo = ossos.find((o) => /Hips$/.test(o.name));
  let tipo, prefixo = '';
  if (ossos.some((o) => o.name.toLowerCase() === 'pelvis')) tipo = 'ual';
  else if (quadrilMixamo) { tipo = 'mixamo'; prefixo = quadrilMixamo.name.slice(0, -4); }
  else throw new Error('esqueleto desconhecido: não achei "pelvis" (UAL/Mesh2Motion) nem "Hips" (Mixamo)');
  const porNome = {}; for (const o of ossos) porNome[o.name.toLowerCase()] = o;
  const nomeDe = (comum) => { const p = PARES.find((x) => x[0] === comum); return p ? prefixo + p[COL[tipo]] : null; };
  const comumDe = (nome) => { const n = nome.slice(prefixo.length); const p = PARES.find((x) => x[COL[tipo]] === n); return p ? p[0] : null; };
  const osso = (comum) => { const n = nomeDe(comum); return n ? porNome[n.toLowerCase()] : null; };
  // o filho que diz para onde o osso aponta
  const filho = (comum) => {
    const o = osso(comum); if (!o) return null;
    const curto = o.name.slice(prefixo.length);
    const f = FILHO[tipo][curto];
    if (f) return porNome[(prefixo + f).toLowerCase()] || null;
    return o.children.find((c) => c.isBone || c.type === 'Bone') || null;
  };
  return { tipo, prefixo, osso, filho, nomeDe, comumDe, comuns: PARES.map((p) => p[0]) };
}
