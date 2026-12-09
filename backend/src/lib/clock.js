// Uret, som al forretningslogik bruger. Tests kan styre det (falsk ur).

/**
 * @param {Date | string | number} [fixed] Fast starttidspunkt. Uden det følger uret systemet.
 */
export function createClock(fixed) {
  let current = fixed === undefined ? null : new Date(fixed).getTime();
  return {
    now: () => new Date(current ?? Date.now()),
    /** Sætter uret til et fast tidspunkt. */
    set(ts) {
      current = new Date(ts).getTime();
    },
    /** Flytter et fast ur frem (eller starter et fast ur fra nu). */
    advance(ms) {
      current = (current ?? Date.now()) + ms;
    },
    /** Lader uret følge systemet igen. */
    reset() {
      current = null;
    },
  };
}

export const systemClock = createClock();
