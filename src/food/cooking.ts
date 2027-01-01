import * as THREE from 'three';
import type { Dragon } from '../dragon/dragon';

const WASHING = 2; // seconds in the lake
const ROASTING = 4; // seconds by the fire
const COOLING = 10; // seconds, anywhere
const DIRTY = '#6b5a45';
const RAW = '#b5523b';
const ROASTED = '#6e3716';

/** A catch cannot be eaten at once: wash it in the lake, roast it by the fire, and let it cool. */
export function createCooking() {
  const sign = document.createElement('div');
  sign.id = 'cooking';
  sign.dir = 'rtl';
  sign.hidden = true;
  document.body.appendChild(sign);

  let meat: THREE.Object3D | undefined;
  let stage: 'wash' | 'roast' | 'cool' = 'wash';
  let passed = 0; // seconds spent on this stage
  let held = false; // it is in the mouth

  function paint(color: string): void {
    const body = meat!.children[0] as THREE.Mesh;
    (body.material as THREE.MeshStandardMaterial).color.set(color);
  }

  function next(to: typeof stage, color: string): void {
    stage = to;
    passed = 0;
    paint(color);
  }

  /** A piece of meat was just caught. */
  function take(piece: THREE.Object3D): void {
    meat = piece;
    held = false;
    next('wash', DIRTY);
  }

  /** Call every frame. */
  function update(dragon: Dragon, inLake: boolean, byFire: boolean, dt: number): void {
    sign.hidden = !meat;
    if (!meat) return;
    if (!held) dragon.hold(meat);
    held = true;

    if (stage === 'wash') {
      passed = inLake ? passed + dt : 0;
      sign.textContent = inLake ? '🥩 שוטפים…' : '🥩 לשטוף באגם';
      if (passed >= WASHING) next('roast', RAW);
    } else if (stage === 'roast') {
      passed = byFire ? passed + dt : 0;
      sign.textContent = byFire ? '🔥 צולים…' : '🔥 לצלות ליד האש של המחנה';
      if (passed >= ROASTING) next('cool', ROASTED);
    } else {
      passed += dt;
      sign.textContent = `💨 מתקרר… ${Math.max(0, Math.ceil(COOLING - passed))}`;
      if (passed < COOLING) return;
      dragon.chew(meat);
      meat = undefined;
    }
  }

  return { take, update, holding: () => meat !== undefined, step: () => (meat ? stage : undefined) };
}
