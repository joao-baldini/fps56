import * as THREE from 'three';
import { MODEL_IDS, weaponModel } from './weapons.ts';
import { studio } from './env.ts';

/** Fotografa cada modelo de lado uma única vez; loja e placar usam essas imagens. */
export function makeIcons(): Record<string, string> {
  const out: Record<string, string> = {}, r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(320, 120, false);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10), sun = new THREE.DirectionalLight(0xffffff, 3.4); sun.position.set(2, 2, 1);
  for (const id of MODEL_IDS) {
    const s = new THREE.Scene(), m = weaponModel(id).root; s.environment = studio(r); if (id === 'dualies') { const d = weaponModel(id).root; d.position.set(-0.05, -0.02, -0.1); m.add(d); } s.add(m, sun, new THREE.HemisphereLight(0xffffff, 0xb0b4b8, 1.6)); m.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3()), z = b.getSize(new THREE.Vector3()), h = Math.max(z.y * 1.1, z.z * 1.06 * 0.375) / 2;
    Object.assign(cam, { left: -h / 0.375, right: h / 0.375, top: h, bottom: -h }); cam.updateProjectionMatrix(); cam.position.set(c.x + 4, c.y, c.z); cam.lookAt(c); r.render(s, cam); out[id] = r.domElement.toDataURL('image/png');
  }
  r.dispose(); r.forceContextLoss(); return out;
}
