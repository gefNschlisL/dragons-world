// Seconds from full to empty, or from empty to full.
const FOOD_LASTS = 10 * 60;
const WALK_LASTS = 2 * 60;
const FLIGHT_LASTS = 60;
const REST_FILLS = 30;
const HEALTH_CHANGES = 60;

const MEAL = 0.2; // how much one animal fills
export const FULL = 0.99; // from here up there is no eating

export type Activity = 'resting' | 'walking' | 'flying';

/** Life, food and energy of the dragon, each from 0 to 1. */
export function createStats() {
  const stats = { health: 1, food: 1, energy: 1 };
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  let last = Date.now();

  return (meals: number, activity: Activity) => {
    const now = Date.now();
    const seconds = (now - last) / 1000;
    last = now;

    stats.food = clamp(stats.food - seconds / FOOD_LASTS + meals * MEAL);
    const tiring = activity === 'flying' ? -1 / FLIGHT_LASTS : activity === 'walking' ? -1 / WALK_LASTS : 1 / REST_FILLS;
    stats.energy = clamp(stats.energy + seconds * tiring);
    // Starving hurts; with food in the stomach it heals.
    stats.health = clamp(stats.health + ((stats.food > 0 ? 1 : -1) * seconds) / HEALTH_CHANGES);
    return stats;
  };
}

export type Stats = ReturnType<ReturnType<typeof createStats>>;
