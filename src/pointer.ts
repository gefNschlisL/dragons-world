/** While the mouse button is down the pointer is a hand, and every press is heard. */
export function createPointer(clicked: () => void): void {
  const root = document.documentElement;
  // Captured on the way down, so that nothing on the page can hide a press from it.
  window.addEventListener(
    'pointerdown',
    () => {
      root.classList.add('pressing');
      clicked();
    },
    true,
  );
  for (const end of ['pointerup', 'pointercancel', 'blur']) {
    window.addEventListener(end, () => root.classList.remove('pressing'), true);
  }
}
