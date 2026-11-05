/** Counts down `seconds`, calling onTick(secondsLeft) every 100ms, then onEnd(). Returns a cancel function. */
export function countdown(seconds, onTick, onEnd) {
  const end = performance.now() + seconds * 1000;
  const id = setInterval(tick, 100);
  const stop = () => clearInterval(id);

  function tick() {
    const left = Math.max(0, (end - performance.now()) / 1000);
    onTick(left);
    if (left === 0) {
      stop();
      onEnd();
    }
  }

  tick();
  return stop;
}
