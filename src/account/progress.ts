import type * as THREE from 'three';
import type { Shared, World } from '../online/shared';
import type { Stats } from '../status/stats';

/** What a user gets back on the next visit, kept in this browser. */
type Save = { stats: Stats; at: { x: number; z: number; heading: number }; world: World };

const EVERY = 2; // seconds between savings
const OUTSIDE = 50; // farther than this is the cave, where nobody is put back

export function createProgress(name: string, shared: Shared, setStats: (stats: Stats) => void) {
  const keyOf = (user: string) => `dragons-save:${user}`;
  let key = keyOf(name);
  const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as Save | null;
  let at = saved?.at;
  let loaded = false;
  let gone = false; // lost or deleted: nothing more is saved
  let wait = EVERY;

  /** Call every frame, once the dragon and the world are there. */
  function update(dragon: THREE.Object3D, stats: Stats, dt: number): void {
    if (!loaded) {
      loaded = true;
      if (!saved) return;
      setStats(saved.stats);
      shared.take(saved.world, false);
      dragon.position.set(saved.at.x, 0, saved.at.z);
      dragon.rotation.y = saved.at.heading;
      return;
    }
    wait -= dt;
    if (gone || wait > 0) return;
    wait = EVERY;
    const { x, z } = dragon.position;
    if (z < OUTSIDE) at = { x, z, heading: dragon.rotation.y };
    if (at) localStorage.setItem(key, JSON.stringify({ stats, at, world: shared.read() } satisfies Save));
  }

  /** After losing, the next game starts over. */
  function forget(): void {
    gone = true;
    localStorage.removeItem(key);
  }

  const player = {
    name,
    /** The saved game goes with the user to the new name. */
    rename(newName: string): void {
      const kept = localStorage.getItem(key);
      localStorage.removeItem(key);
      key = keyOf(newName);
      if (kept) localStorage.setItem(key, kept);
      player.name = newName;
    },
    forget,
    update,
  };
  return player;
}
