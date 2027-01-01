import type * as THREE from 'three';
import type { Dragon } from '../dragon/dragon';
import { createConnection } from './connection';
import { createFriends } from './friends';
import { createPanel } from './panel';
import { createSample } from './sample';
import type { Shared } from './shared';
import type { Stats } from '../status/stats';

const EVERY = 1 / 15; // seconds between messages

/** Playing with friends: one world, and everyone's dragon in it. */
export function createOnline(scene: THREE.Scene, shared: Shared) {
  const friends = createFriends(scene);
  let sample: ReturnType<typeof createSample> | undefined;
  const panel = createPanel(
    () => connection.host(panel.showCode),
    (code) => connection.join(code),
    () => {
      sample = sample ? undefined : createSample();
      if (!sample) friends.leave('sample');
      return sample !== undefined;
    },
  );
  const connection = createConnection(
    (message) => {
      friends.hear(message.from, message.pose, message.stats);
      shared.take(message.world, message.host);
    },
    friends.leave,
    panel.showStatus,
  );
  let wait = 0;

  function update(dragon: Dragon | undefined, dt: number, stats: Stats, camera: THREE.Camera): void {
    if (sample) friends.hear('sample', sample(dt), { health: 1, food: 1, energy: 1 });
    friends.update(dt, camera, dragon?.object);
    wait -= dt;
    if (!dragon || wait > 0) return;
    wait = EVERY;
    const { position, rotation } = dragon.object;
    connection.send({ x: position.x, y: position.y, z: position.z, rx: rotation.x, ry: rotation.y, rz: rotation.z, flying: dragon.isFlying() }, stats, shared.read());
  }

  return { update, dragons: friends.dragons };
}
