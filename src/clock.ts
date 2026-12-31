/** A small clock at the top: the time left until the night (moon) or until the day (sun). */
export function createClock() {
  const clock = document.createElement('div');
  clock.id = 'clock';
  document.body.appendChild(clock);

  return (isNight: boolean, secondsLeft: number): void => {
    const whole = Math.ceil(secondsLeft);
    const minutes = String(Math.floor(whole / 60)).padStart(2, '0');
    const seconds = String(whole % 60).padStart(2, '0');
    const text = `${isNight ? '☀️' : '🌙'} ${minutes}:${seconds}`;
    if (clock.textContent !== text) clock.textContent = text;
  };
}
