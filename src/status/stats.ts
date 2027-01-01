// Seconds from full to empty, or from empty to full.
const FOOD_LASTS = 10 * 60;
const WALK_LASTS = 2 * 60;
const FLIGHT_LASTS = 60;
const SPRINT_LASTS = 20; // walking or flying fast
const REST_FILLS = 30;
const SLEEP_FILLS = 6;
const STARVES_IN = 60;
const BURNS_IN = 10;
const HEALS_IN = 30;
const HEAL_COST = 0.3; // food and energy used up to heal from nothing to full
const ENOUGH = 0.1; // less food or energy than this cannot heal

const MEAL = 0.2; // how much one animal fills
export const FULL = 0.99; // from here up there is no eating

export type Activity = 'resting' | 'walking' | 'flying' | 'sprinting' | 'sleeping';

/** Life, food and energy of the dragon, each from 0 to 1. */
export function createStats() {
  const stats = { health: 1, food: 1, energy: 1 };
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  let last: number | undefined; // time stands still until the first call

  const update = (meals: number, activity: Activity, burning: boolean) => {
    const now = Date.now();
    const seconds = (now - (last ?? now)) / 1000;
    last = now;

    stats.food = clamp(stats.food - seconds / FOOD_LASTS + meals * MEAL);
    const tiring = activity === 'sprinting' ? -1 / SPRINT_LASTS : activity === 'flying' ? -1 / FLIGHT_LASTS : activity === 'walking' ? -1 / WALK_LASTS : activity === 'sleeping' ? 1 / SLEEP_FILLS : 1 / REST_FILLS;
    stats.energy = clamp(stats.energy + seconds * tiring);
    // Fire and hunger hurt. Healing is paid for with food and energy.
    if (burning) stats.health = clamp(stats.health - seconds / BURNS_IN);
    else if (stats.food === 0) stats.health = clamp(stats.health - seconds / STARVES_IN);
    else if (stats.food > ENOUGH && stats.energy > ENOUGH) {
      const healed = Math.min(seconds / HEALS_IN, 1 - stats.health);
      stats.health += healed;
      stats.food = clamp(stats.food - healed * HEAL_COST);
      stats.energy = clamp(stats.energy - healed * HEAL_COST);
    }
    return stats;
  };

  /** Goes on from where a saved game stopped. */
  return Object.assign(update, { load: (saved: typeof stats): void => void Object.assign(stats, saved) });
}

export type Stats = ReturnType<ReturnType<typeof createStats>>;
