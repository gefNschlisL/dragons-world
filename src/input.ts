/** Remembers which game keys (arrows and space) are held down. */
export function createInput() {
  const pressed = new Set<string>();

  window.addEventListener('keydown', (e) => {
    if (!e.code.startsWith('Arrow') && e.code !== 'Space') return;
    e.preventDefault();
    pressed.add(e.code);
  });
  window.addEventListener('keyup', (e) => pressed.delete(e.code));
  window.addEventListener('blur', () => pressed.clear());

  const axis = (negative: string, positive: string) =>
    Number(pressed.has(positive)) - Number(pressed.has(negative));

  return () => ({
    right: axis('ArrowLeft', 'ArrowRight'),
    forward: axis('ArrowDown', 'ArrowUp'),
    spit: pressed.has('Space'),
  });
}
