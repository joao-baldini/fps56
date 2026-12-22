import * as THREE from 'three';
import { point } from '../../shared/maps/mirage.ts';

let plaque: THREE.Mesh | undefined;

// Uma placa de esmalte na face externa do lintel, voltada para o meio.
export function windowTribute(): THREE.Mesh {
  if (plaque) return plaque.clone();
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#252521';
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#c9a566';
  g.lineWidth = 5;
  g.strokeRect(13, 13, 998, 230);
  g.fillStyle = '#c9a566';
  g.fillRect(247, 48, 4, 160);
  g.textAlign = 'center';
  g.font = 'bold 91px Arial, sans-serif';
  g.fillStyle = '#fff2d7';
  g.fillText('FURIA CAMPEÃ', 626, 123, 686);
  g.font = 'bold 48px Arial, sans-serif';
  g.fillStyle = '#efc785';
  g.fillText('PGL MAJOR SINGAPURA 2026', 626, 195, 686);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const crest = new Image();
  crest.onload = () => {
    g.drawImage(crest, 38, 34, 193, 188);
    map.needsUpdate = true;
  };
  crest.src = new URL('./furia.png', import.meta.url).href;

  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.84, 0.71), new THREE.MeshLambertMaterial({ map }));
  mesh.rotation.y = Math.PI / 2;
  mesh.position.copy(point(-1087, -624, -20));
  mesh.receiveShadow = true;
  plaque = mesh;
  return mesh.clone();
}
