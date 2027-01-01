import * as THREE from 'three';
import { surface } from '../scenery/textures';

const HALF = 1.5; // half the width
const HEIGHT = 2.1;
const LONG = 2.4;

/** Cloth with wide stripes, a fine weave and stitched seams, painted on a canvas. */
function createCloth(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const paint = canvas.getContext('2d')!;
  for (let i = 0; i < 6; i++) {
    paint.fillStyle = i % 2 ? '#b8552f' : '#e8c37a';
    paint.fillRect((i * 256) / 6, 0, 256 / 6 + 1, 256);
  }
  for (let i = 0; i < 2600; i++) {
    paint.fillStyle = i % 2 ? 'rgba(255, 255, 255, 0.08)' : 'rgba(60, 30, 10, 0.1)';
    paint.fillRect(Math.random() * 256, Math.random() * 256, 1, 3 + Math.random() * 5);
  }
  paint.strokeStyle = 'rgba(80, 45, 20, 0.7)';
  paint.lineWidth = 2;
  paint.setLineDash([7, 5]);
  for (const y of [8, 246]) {
    paint.beginPath();
    paint.moveTo(0, y);
    paint.lineTo(256, y);
    paint.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** A flat piece through the given corners (three or four), with the cloth stretched over it. */
function panel(corners: [number, number, number][], uv: [number, number][], material: THREE.Material): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv.flat(), 2));
  geometry.setIndex(corners.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2]);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

/** A thin round stick from one point to another. */
function stick(from: THREE.Vector3, to: THREE.Vector3, thickness: number, material: THREE.Material): THREE.Mesh {
  const along = to.clone().sub(from);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(thickness, thickness, along.length(), 8), material);
  mesh.position.copy(from).addScaledVector(along, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), along.normalize());
  return mesh;
}

/** A tent whose open side looks towards +z. */
export function createTent(): THREE.Group {
  const cloth = new THREE.MeshStandardMaterial({ map: createCloth(), roughness: 0.9, side: THREE.DoubleSide });
  const lining = new THREE.MeshStandardMaterial({ color: '#4a2f1c', roughness: 1, side: THREE.DoubleSide });
  const wood = surface(new THREE.MeshStandardMaterial({ color: '#8d5c34', roughness: 0.9 }), 'wood', 1, 1, 1);
  const rope = new THREE.MeshStandardMaterial({ color: '#efe3c2', roughness: 1 });
  const rug = new THREE.MeshStandardMaterial({ color: '#9b3d35', roughness: 1 });
  const tent = new THREE.Group();
  const front = LONG / 2;
  const back = -LONG / 2;

  // The two slopes of the roof, and the closed back.
  for (const side of [-1, 1]) {
    tent.add(
      panel(
        [[side * HALF, 0.02, back], [side * HALF, 0.02, front], [0, HEIGHT, front], [0, HEIGHT, back]],
        [[0, 0], [1, 0], [1, 1], [0, 1]],
        cloth,
      ),
    );
    // A door flap, pulled open and tied to the side.
    tent.add(
      panel(
        [[side * HALF, 0.02, front], [side * HALF * 0.95, 0.02, front + 0.35], [0, HEIGHT, front]],
        [[0, 0], [0.33, 0], [0.16, 1]],
        cloth,
      ),
    );
    tent.add(stick(new THREE.Vector3(side * 1.02, 0.7, front + 0.19), new THREE.Vector3(side * 1.34, 0.7, front + 0.05), 0.035, rope));
  }
  tent.add(panel([[-HALF, 0.02, back], [HALF, 0.02, back], [0, HEIGHT, back]], [[0, 0], [1, 0], [0.5, 1]], cloth));

  // Inside: darkness at the far end, and a rug that reaches out of the door.
  tent.add(panel([[-HALF, 0.02, back + 0.03], [HALF, 0.02, back + 0.03], [0, HEIGHT - 0.04, back + 0.03]], [[0, 0], [1, 0], [0.5, 1]], lining));
  const mat = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.02, LONG + 0.5), rug);
  mat.position.set(0, 0.012, 0.25); // thin, so that paws and tail do not sink into it
  tent.add(mat);

  // Wooden frame: crossed poles at both ends and a beam along the top.
  tent.add(stick(new THREE.Vector3(0, HEIGHT, back - 0.15), new THREE.Vector3(0, HEIGHT, front + 0.15), 0.06, wood));
  for (const z of [back - 0.02, front + 0.02]) {
    for (const side of [-1, 1]) {
      tent.add(stick(new THREE.Vector3(side * (HALF + 0.03), 0, z), new THREE.Vector3(-side * 0.22, HEIGHT + 0.3, z), 0.055, wood));
    }
  }

  // Ropes from the top to pegs in the ground.
  for (const [end, out] of [[front, 1], [back, -1]] as const) {
    for (const side of [-1, 1]) {
      const peg = new THREE.Vector3(side * 1.5, 0.1, end + out * 0.9);
      tent.add(stick(new THREE.Vector3(0, HEIGHT, end + out * 0.12), peg, 0.012, rope));
      tent.add(stick(new THREE.Vector3(peg.x, -0.05, peg.z + out * 0.04), new THREE.Vector3(peg.x, 0.28, peg.z - out * 0.06), 0.04, wood));
    }
  }
  return tent;
}
