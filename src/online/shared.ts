import type { CampState } from '../camp/camp';
import type { MonsterState } from '../cave/monster';
import type { PreyState } from '../food/prey';
import type { Flowers } from '../scenery/flowers';

/** What happens in the world, as it travels between friends. */
export type World = {
  seconds: number; // since the host's game began: the time of day and the moon
  camp: CampState;
  eaten: string[]; // flowers
  monster: MonsterState;
  prey: PreyState;
};

/**
 * Reads this game's world, and takes in another player's. What anyone did (built a camp,
 * put out a fire, ate a flower, hurt the monster) counts for all; where things are and
 * what time it is are the host's to say.
 */
export interface Shared {
  read(): World;
  take(world: World, fromHost: boolean): void;
}

type Parts = {
  sky: { seconds(): number; sync(seconds: number): void };
  camp: { state(): CampState; adopt(state: CampState): void };
  cave: { state(): MonsterState; adopt(state: MonsterState, fromHost: boolean): void };
  flowers: () => Flowers | undefined;
  prey: () => { state(): PreyState; adopt(state: PreyState): void } | undefined;
};

export function createShared({ sky, camp, cave, flowers, prey }: Parts): Shared {
  return {
    read: () => ({ seconds: sky.seconds(), camp: camp.state(), eaten: flowers()?.eaten() ?? [], monster: cave.state(), prey: prey()?.state() ?? [] }),
    take(world, fromHost) {
      camp.adopt(world.camp);
      flowers()?.remove(world.eaten);
      cave.adopt(world.monster, fromHost);
      if (!fromHost) return;
      sky.sync(world.seconds);
      prey()?.adopt(world.prey);
    },
  };
}
