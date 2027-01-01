import type * as THREE from 'three';
import type { Dragon } from '../dragon/dragon';
import { createConnection } from './connection';
import { createFriends } from './friends';
import { createPanel } from './panel';
import type { Shared } from './shared';

const EVERY = 1 / 15; // seconds between messages

/** Playing with friends: one world, and everyone's dragon in it. */
export function createOnline(scene: THREE.Scene, shared: Shared) {
  const friends = createFriends(scene);
  const panel = createPanel(
    () => connection.host(panel.showCode),
    (code) => connection.join(code),
  );
  const connection = createConnection(
    (message) => {
      friends.hear(message.from, message.pose);
      shared.take(message.world, message.host);
    },
    friends.leave,
    panel.showStatus,
  );
  let wait = 0;

  function update(dragon: Dragon | undefined, dt: number): void {
    friends.update(dt);
    wait -= dt;
    if (!dragon || wait > 0) return;
    wait = EVERY;
    const { position, rotation } = dragon.object;
    connection.send({ x: position.x, y: position.y, z: position.z, rx: rotation.x, ry: rotation.y, rz: rotation.z, flying: dragon.isFlying() }, shared.read());
  }

  return { update, dragons: friends.dragons };
}
