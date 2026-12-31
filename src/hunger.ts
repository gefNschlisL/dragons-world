const EMPTY_AFTER = 10 * 60; // seconds from a full stomach to an empty one
const MEAL = 0.2; // how much one piece of food fills
const FULL = 0.99; // from here up the bar is full, and there is no eating

/** A bar that shows how full the dragon is. It slowly goes down, and eating fills it. */
export function createHunger() {
  const meter = document.createElement('div');
  meter.id = 'hunger';
  meter.innerHTML = '<span>🍖</span><div><i></i></div>';
  document.body.appendChild(meter);
  const bar = meter.querySelector('i')!;
  let full = 1;
  let last = Date.now();

  /** Updates the bar, and says whether there is room for more food. */
  return (meals: number): boolean => {
    const now = Date.now();
    full = Math.max(0, full - (now - last) / 1000 / EMPTY_AFTER);
    full = Math.min(1, full + meals * MEAL);
    last = now;
    bar.style.width = `${full * 100}%`;
    bar.style.background = full > 0.5 ? '#5ecb6b' : full > 0.2 ? '#f2b134' : '#e5484d';
    return full < FULL;
  };
}
