import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Finish, Kit } from './kit.ts';

/**
 * Modelos de terceiros (CC-BY-4.0), adaptados: escala, cores, sombra nas dobras e peças separadas em corpo, pente e ferrolho.
 * AK-47: "AK47 Low Poly", de pachu11. M4A1-S: "Colt M4A1 (Low-Poly)", de GoldbergR, sem a argola da bandoleira e com silenciador do projeto.
 * M4A4: "M4A4 Low Poly", de Ivan Goryachev. M9 Baioneta: "M9 Bayonet (Low-Poly)", de GoldbergR. Links no README.
 * Nome de cada malha: arma_peça_acabamento. As cores vêm em sRGB para caber em 8 bits.
 */
const PARTS = ['corpo', 'mag', 'slide'];
const list = new Map<string, [number, Finish, THREE.BufferGeometry][]>();
const load = async (tries: number): Promise<THREE.Group> => { try { return (await new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}armas.glb`)).scene; } catch (e) { if (tries < 2) throw e; await new Promise((r) => setTimeout(r, 700)); return load(tries - 1); } };
// quem importa este módulo já recebe as armas prontas: os ícones e as mãos dependem delas
await load(3).then((scene) => {
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return; const [id, part, fin] = m.name.split('_'), s = m.geometry, g = new THREE.BufferGeometry(), P = s.attributes.position, N = s.attributes.normal, C = s.attributes.color, I = s.index!, n = I.count;
    const p = new Float32Array(n * 3), q = new Float32Array(n * 3), c = new Float32Array(n * 3), v = new THREE.Vector3(), k = new THREE.Color();
    for (let i = 0; i < n; i++) { const j = I.getX(i); v.fromBufferAttribute(P, j).applyMatrix4(m.matrixWorld).toArray(p, i * 3); v.fromBufferAttribute(N, j).normalize().toArray(q, i * 3); k.setRGB(C.getX(j), C.getY(j), C.getZ(j), THREE.SRGBColorSpace).toArray(c, i * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    list.set(id, [...(list.get(id) ?? []), [PARTS.indexOf(part), fin as Finish, g]]);
  });
}).catch((e) => { document.querySelector('#menu')!.textContent = 'Não foi possível baixar as armas. Confira a conexão e recarregue a página.'; throw e; });

/** Põe as malhas de uma arma nos kits de corpo, pente e ferrolho. far = versão leve, quando existe. */
export function model(id: string, kits: Kit[], far = false): void { for (const [part, f, g] of (far && list.get(`${id}-longe`)) || list.get(id) || []) kits[part].mesh(g, f); }
