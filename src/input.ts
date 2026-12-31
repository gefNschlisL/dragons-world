/** Remembers which game keys (arrows, WASD, Q, E, R, space and Ctrl) are held down. */
export function createInput() {
  const pressed = new Set<string>();

  const keys = /^(Arrow|Key[WASDEQR]$|Space$|Control)/;

  window.addEventListener('keydown', (e) => {
    if (!keys.test(e.code) || e.metaKey || e.altKey) return;
    e.preventDefault();
    pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => pressed.delete(e.code));
  window.addEventListener('blur', () => pressed.clear());

  const down = (codes: string[]) => Number(codes.some((code) => pressed.has(code)));
  const axis = (negative: string[], positive: string[]) => down(positive) - down(negative);

  return () => ({
    right: axis(['ArrowLeft', 'KeyA'], ['ArrowRight', 'KeyD']),
    forward: axis(['ArrowDown', 'KeyS'], ['ArrowUp', 'KeyW']),
    spit: pressed.has('KeyE'),
    jump: pressed.has('KeyQ'),
    flip: pressed.has('KeyR'),
    rise: pressed.has('Space'),
    fast: down(['ControlLeft', 'ControlRight']) === 1,
  });
}
