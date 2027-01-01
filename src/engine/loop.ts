/** Duration of one simulation step in seconds. */
export const STEP = 1 / 60;

/**
 * Fixed time step loop: the simulation always advances in equal slices while
 * rendering follows the display refresh rate.
 */
export function startLoop(update: (step: number) => void, render: (dt: number) => void): void {
  let last = performance.now();
  let accumulator = 0;
  const frame = (now: number): void => {
    // Clamp so that a background tab does not fast-forward the game.
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    accumulator += dt;
    while (accumulator >= STEP) {
      update(STEP);
      accumulator -= STEP;
    }
    render(dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
