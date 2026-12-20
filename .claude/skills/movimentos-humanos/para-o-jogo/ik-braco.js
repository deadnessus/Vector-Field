// IK de um braço (ou de uma perna): leva a mão até um ponto do mundo, com o cotovelo dobrando para o lado do "polo".
// Copie este arquivo para o jogo (ex.: src/ik-braco.js). Só precisa do three.
// Use DEPOIS do mixer.update(dt) de cada quadro, porque ele mexe nos ossos por cima do movimento.
//
//   import { ikBraco, medirBraco } from './ik-braco.js';
//   const comp = medirBraco(ombroD, cotoveloD, maoD);          // uma vez, depois de carregar o personagem
//   ikBraco(ombroD, cotoveloD, maoD, alvo, polo, comp, peso);   // a cada quadro (peso de 0 a 1)
//
// Ossos no Mixamo: mixamorigRightArm, mixamorigRightForeArm, mixamorigRightHand (e Left...).
// Na UAL/Mesh2Motion: upperarm_r, lowerarm_r, hand_r (e _l).
import * as THREE from 'three';

const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const pos = (o) => o.getWorldPosition(new THREE.Vector3());

// gira o osso (no mundo) para que a direção até o filho aponte para "dir"
function apontar(osso, filho, dir, peso) {
  const atual = pos(filho).sub(pos(osso)).normalize();
  const giro = _q.setFromUnitVectors(atual, dir);
  const novoMundo = giro.multiply(osso.getWorldQuaternion(new THREE.Quaternion()));
  const local = osso.parent.getWorldQuaternion(_q2).invert().multiply(novoMundo);
  osso.quaternion.slerp(local, peso);
  osso.updateMatrixWorld(true);
}

// tamanho do braço e do antebraço (no mundo, já com a escala do personagem)
export function medirBraco(ombro, cotovelo, mao) {
  ombro.updateWorldMatrix(true, true);
  return { a: pos(ombro).distanceTo(pos(cotovelo)), b: pos(cotovelo).distanceTo(pos(mao)) };
}

// alvo: onde a mão deve ficar; polo: um ponto para onde o cotovelo deve apontar (ex.: atrás e abaixo do ombro)
export function ikBraco(ombro, cotovelo, mao, alvo, polo, comp, peso = 1) {
  const { a, b } = comp, S = pos(ombro);
  const dist = Math.min(alvo.distanceTo(S), (a + b) * 0.999);
  const dir = alvo.clone().sub(S).normalize();
  const cosA = Math.max(-1, Math.min(1, (a * a + dist * dist - b * b) / (2 * a * dist)));
  const n = polo.clone().sub(S); n.addScaledVector(dir, -n.dot(dir)).normalize();
  const E = S.clone().addScaledVector(dir, a * cosA).addScaledVector(n, a * Math.sqrt(1 - cosA * cosA));
  apontar(ombro, cotovelo, E.clone().sub(S).normalize(), peso);
  apontar(cotovelo, mao, S.clone().addScaledVector(dir, dist).sub(pos(cotovelo)).normalize(), peso);
}
