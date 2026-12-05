export interface BackoffOptions {
  /** Delay ceiling for the first retry. */
  baseMs: number;
  /** Hard cap for any delay. */
  maxMs: number;
  factor: number;
}

export const DEFAULT_BACKOFF: BackoffOptions = {
  baseMs: 2_000,
  maxMs: 5 * 60_000,
  factor: 2,
};

/**
 * Exponential backoff with "equal jitter": half of the ceiling is fixed, the
 * other half is random. That spreads out retries without ever collapsing to ~0
 * and hammering the sign server.
 *
 * @param attempt zero-based retry number
 * @param random returns a value in [0, 1)
 */
export function backoffDelay(
  attempt: number,
  options: BackoffOptions = DEFAULT_BACKOFF,
  random: () => number = Math.random,
): number {
  const ceiling = Math.min(options.maxMs, options.baseMs * options.factor ** attempt);
  return Math.floor(ceiling / 2 + random() * (ceiling / 2));
}
