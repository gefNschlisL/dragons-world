import * as THREE from 'three';
import { surface } from '../scenery/textures';
import { createSparks } from '../scenery/sparks';
import type { Ground } from '../mountain';
import { isGrass } from '../scenery/scenery';
import { addShadows } from '../world';
import { createTent } from './tent';
import { clearPlants } from '../scenery/wind';

const AWAY = 5; // how far from the dragon the tent goes up
const SIZE = 1.7; // makes the tent big enough for the dragon to walk into
const FIRE = { x: 3, z: 3.6 }; // beside the door, so it does not stand in the way

/** Is a walker stopped here, at this height? */
export type Blocked = (x: number, z: number, y: number) => boolean;

/** Where the camp stands. A later `built` replaces an earlier one; 0 = there is none. */
export type CampState = { built: number; x: number; z: number; heading: number; burning: boolean };

/** Logs, stones, flames and their light. */
function createFire() {
  const wood = surface(new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 1, emissive: '#3a1200' }), 'wood', 2, 1);
  const rock = surface(new THREE.MeshStandardMaterial({ color: '#9a9da3', roughness: 0.9, flatShading: true }), 'rock', 1);
  const fire = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 8), wood);
    log.rotation.set(0, (i / 3) * Math.PI, Math.PI / 2, 'YXZ');
    log.position.y = 0.12;
    fire.add(log);
  }
  for (let i = 0; i < 9; i++) {
    const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.15, 0), rock);
    stone.position.set(Math.cos((i / 9) * Math.PI * 2) * 0.65, 0.08, Math.sin((i / 9) * Math.PI * 2) * 0.65);
    fire.add(stone);
  }
  addShadows(fire);

  // The flames glow by themselves and throw no shadow.
  const flames = [
    ['#ff6a00', 0.3, 0.9],
    ['#ffd23f', 0.17, 0.6],
    ['#fff3b0', 0.08, 0.34],
  ].map(([color, radius, height]) => {
    const geometry = new THREE.ConeGeometry(radius as number, height as number, 8).translate(0, (height as number) / 2, 0);
    const flame = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: color as string, transparent: true, opacity: 0.85, depthWrite: false }));
    flame.position.y = 0.15;
    fire.add(flame);
    return flame;
  });
  const light = new THREE.PointLight('#ff9a3c', 8, 12);
  light.position.y = 1;
  fire.add(light);
  const sparks = createSparks(70, 0.25, 2.4, 0.09);
  fire.add(sparks.points);
  return { fire, flames, light, sparks };
}

/** The "build a camp" button: a tent and a campfire go up near the dragon. */
export function createCamp(scene: THREE.Scene, ground: () => Ground, dragon: () => THREE.Object3D | undefined) {
  const button = document.createElement('button');
  button.id = 'camp';
  button.setAttribute('aria-label', 'לבניית מחנה');
  button.style.backgroundImage = `url(${import.meta.env.BASE_URL}assets/camp_button.webp)`;
  document.body.appendChild(button);

  const tent = createTent();
  tent.scale.setScalar(SIZE);
  addShadows(tent);
  const { fire, flames, light, sparks } = createFire();
  const camp = new THREE.Group();
  camp.add(tent, fire);
  fire.position.set(FIRE.x, 0, FIRE.z);
  // Hidden by size and not by `visible`, so that the light is always part of the scene.
  camp.scale.setScalar(0);
  scene.add(camp);
  let built = 0; // when the camp went up, 0 = never
  let burning = false; // the fire of this camp; once wet it stays out

  /** Is there free flat grass for the tent and the fire? */
  function fits(x: number, z: number, heading: number): boolean {
    // Spots as seen from the tent: around it, in front of the door, and at the fire.
    const spots = [[FIRE.x, FIRE.z]];
    for (const dx of [-2.6, 0, 2.6]) for (const dz of [-2, 0, 2.5, 4]) spots.push([dx, dz]);
    return spots.every(([dx, dz]) => {
      const px = x + Math.cos(heading) * dx! + Math.sin(heading) * dz!;
      const pz = z - Math.sin(heading) * dx! + Math.cos(heading) * dz!;
      return Math.abs(px) < 19 && Math.abs(pz) < 19 && isGrass(ground(), px, pz);
    });
  }

  function pitch(x: number, z: number, heading: number): void {
    camp.position.set(x, 0, z);
    camp.rotation.y = heading;
    camp.scale.setScalar(1);
    clearPlants(x, z, 3.4);
    burning = true; // a new camp has a new fire
    flames.forEach((flame) => (flame.visible = true));
  }

  function putOut(): void {
    burning = false;
    flames.forEach((flame) => (flame.visible = false));
  }

  function state(): CampState {
    return { built, x: camp.position.x, z: camp.position.z, heading: camp.rotation.y, burning };
  }

  /** Takes in a friend's camp: a newer one, or water on this one's fire. */
  function adopt(other: CampState): void {
    if (other.built > built) {
      built = other.built;
      pitch(other.x, other.z, other.heading);
    }
    if (other.built === built && !other.burning && burning) putOut();
  }

  function build(): void {
    button.blur(); // so that the keys keep working
    const near = dragon()?.position;
    if (!near) return;
    // The closest free spot around the dragon, with the door facing it.
    for (let distance = AWAY; distance < 30; distance++) {
      for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 6) {
        const x = near.x - Math.sin(angle) * distance;
        const z = near.z - Math.cos(angle) * distance;
        if (!fits(x, z, angle)) continue;
        built = Date.now();
        pitch(x, z, angle);
        return;
      }
    }
  }
  button.addEventListener('click', () => {
    build();
    button.blur(); // so that the keys keep working
  });

  /** A spot as seen from the tent: x to its side, z towards the door. */
  function fromTent(x: number, z: number) {
    const sin = Math.sin(camp.rotation.y);
    const cos = Math.cos(camp.rotation.y);
    const dx = x - camp.position.x;
    const dz = z - camp.position.z;
    return { x: cos * dx - sin * dz, z: sin * dx + cos * dz };
  }

  /** The sides and the back of the tent. Only the door lets through. */
  const blocked: Blocked = (x, z, y) => {
    if (!built || y > 3.8) return false; // flying over it
    const at = fromTent(x, z);
    const onTent = Math.abs(at.x) < 2.9 && at.z > -2.5 && at.z < 2.05;
    return onTent && (Math.abs(at.x) > 1.2 || at.z < -1.1);
  };

  const inside = ({ x, y, z }: THREE.Vector3): boolean => {
    const at = fromTent(x, z);
    return built > 0 && y < 1 && Math.abs(at.x) <= 1.2 && at.z >= -1.1 && at.z <= 1.5;
  };

  const inFire = ({ x, y, z }: THREE.Vector3): boolean => {
    const at = fromTent(x, z);
    return burning && y < 1.2 && Math.hypot(at.x - FIRE.x, at.z - FIRE.z) < 0.9;
  };

  /** Water has landed here: on the fire, it puts it out. */
  function wet(x: number, z: number): void {
    const at = fromTent(x, z);
    if (!burning || Math.hypot(at.x - FIRE.x, at.z - FIRE.z) > 0.8) return;
    putOut();
  }

  let time = 0;
  function update(dt: number): void {
    time += dt;
    flames.forEach((flame, i) => {
      flame.scale.set(1, 1 + Math.sin(time * 11 + i * 2) * 0.15 + Math.sin(time * 23 + i) * 0.1, 1);
      flame.rotation.y = time * (i ? -3 : 2);
    });
    sparks.points.visible = burning;
    sparks.update(time);
    light.intensity = burning ? 8 + Math.sin(time * 13) * 1.2 : 0;
  }

  return { update, wet, blocked, inside, inFire, state, adopt };
}
