import * as THREE from 'three';

const cache = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
/** Ambiente de estúdio para o metal ter o que refletir: céu, chão claro e duas janelas de luz. */
export function studio(rd: THREE.WebGLRenderer): THREE.Texture {
  let t = cache.get(rd); if (t) return t;
  const s = new THREE.Scene(), box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, i: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(x, y, z); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){float y=normalize(d).y;vec3 c=mix(vec3(.62,.66,.7),vec3(.34,.48,.68),smoothstep(0.,.8,y));c=mix(c,vec3(.3,.26,.2),smoothstep(.05,-.25,y));gl_FragColor=vec4(c*.8,1.);}' })));
  box(9, 0.2, 5, 0, 12, 1, 0xffffff, 7); box(0.2, 4, 9, 12, 4, 0, 0xfff0d8, 4); box(0.2, 3, 7, -12, 3, -2, 0xd8e8ff, 2.4);
  const g = new THREE.PMREMGenerator(rd); t = g.fromScene(s, 0.03).texture; g.dispose(); cache.set(rd, t); return t;
}
