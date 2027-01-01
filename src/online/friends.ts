import type * as THREE from 'three';
import { loadDragon, type Dragon } from '../dragon/dragon';
import { shine } from '../dragon/shine';
import { waterDragon } from '../dragon/shapes';
import { addShadows } from '../world';
import type { Pose } from './connection';
import { createStatusBars } from '../status/statusBars';
import type { Stats } from '../status/stats';

const SILENT = 15; // seconds without a word, and the friend is gone

type Friend = { pose: Pose; stats: Stats; bars: ReturnType<typeof createStatusBars>; heard: number; dragon?: Dragon };

const ELSEWHERE = 50; // this far apart, one is in the cave and the other is not

/** The dragons of the other players. */
export function createFriends(scene: THREE.Scene) {
  const friends = new Map<string, Friend>();

  function hear(id: string, pose: Pose, stats: Stats): void {
    const known = friends.get(id);
    if (known) {
      known.pose = pose;
      known.stats = stats;
      known.heard = 0;
      return;
    }
    const friend: Friend = { pose, stats, bars: createStatusBars(), heard: 0 };
    friends.set(id, friend);
    loadDragon(waterDragon).then((dragon) => {
      if (friends.get(id) !== friend) return; // left while loading
      friend.dragon = dragon;
      dragon.object.position.set(friend.pose.x, friend.pose.y, friend.pose.z);
      addShadows(dragon.object);
      shine(dragon.object);
      scene.add(dragon.object);
    });
  }

  function leave(id: string): void {
    friends.get(id)?.dragon?.object.removeFromParent();
    friends.get(id)?.bars.remove();
    friends.delete(id);
  }

  function update(dt: number, camera: THREE.Camera, mine: THREE.Object3D | undefined): void {
    for (const [id, friend] of friends) {
      friend.heard += dt;
      if (friend.heard > SILENT) {
        leave(id);
        continue;
      }
      friend.dragon?.mimic(friend.pose, dt);
      const object = friend.dragon?.object;
      const near = object && mine && Math.abs(object.position.z - mine.position.z) < ELSEWHERE;
      friend.bars(friend.stats, near ? object : undefined, camera);
    }
  }

  /** The friends' dragons, for whatever runs away from dragons. */
  const dragons = (): Dragon[] => [...friends.values()].flatMap((friend) => friend.dragon ?? []);

  return { hear, leave, update, dragons };
}
