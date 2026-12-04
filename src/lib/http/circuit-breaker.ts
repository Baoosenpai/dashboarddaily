export type CircuitBreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface UpstreamCircuitBreakerOptions {
  failureThreshold?: number;
  failureWindowMs?: number;
  openDurationMs?: number;
  now?: () => number;
  store?: Map<string, CircuitRecord>;
}

export interface CircuitRecord {
  state: CircuitBreakerState;
  consecutiveFailures: number;
  firstFailureAt: number | null;
  openedAt: number | null;
  halfOpenProbeInFlight: boolean;
}

export interface CircuitCheckResult {
  allowed: boolean;
  state: CircuitBreakerState;
  retryAfterMs: number;
}

export class CircuitBreakerOpenError extends Error {
  readonly sourceKey: string;
  readonly retryAfterMs: number;

  constructor(sourceKey: string, retryAfterMs: number) {
    super(`Upstream circuit breaker is OPEN for ${sourceKey}`);
    this.name = 'CircuitBreakerOpenError';
    this.sourceKey = sourceKey;
    this.retryAfterMs = Math.max(0, retryAfterMs);
  }
}

export const DEFAULT_CB_FAILURE_THRESHOLD = 5;
export const DEFAULT_CB_FAILURE_WINDOW_MS = 5 * 60_000;
export const DEFAULT_CB_OPEN_DURATION_MS = 10 * 60_000;

export class UpstreamCircuitBreaker {
  private readonly failureThreshold: number;
  private readonly failureWindowMs: number;
  private readonly openDurationMs: number;
  private readonly nowProvider: () => number;
  private readonly circuits: Map<string, CircuitRecord>;

  constructor(options: UpstreamCircuitBreakerOptions = {}) {
    this.failureThreshold = options.failureThreshold ?? DEFAULT_CB_FAILURE_THRESHOLD;
    this.failureWindowMs = options.failureWindowMs ?? DEFAULT_CB_FAILURE_WINDOW_MS;
    this.openDurationMs = options.openDurationMs ?? DEFAULT_CB_OPEN_DURATION_MS;
    this.nowProvider = options.now ?? Date.now;
    this.circuits = options.store ?? new Map<string, CircuitRecord>();
  }

  getState(sourceKey: string, now: number = this.nowProvider()): CircuitBreakerState {
    const record = this.circuits.get(sourceKey);
    if (!record) {
      return 'CLOSED';
    }
    if (
      record.state === 'OPEN' &&
      record.openedAt !== null &&
      now - record.openedAt >= this.openDurationMs
    ) {
      return 'HALF_OPEN';
    }
    return record.state;
  }

  canRequest(sourceKey: string, now: number = this.nowProvider()): CircuitCheckResult {
    const record = this.circuits.get(sourceKey);
    if (!record) {
      return { allowed: true, state: 'CLOSED', retryAfterMs: 0 };
    }

    if (record.state === 'CLOSED') {
      return { allowed: true, state: 'CLOSED', retryAfterMs: 0 };
    }

    if (record.state === 'OPEN') {
      const openedAt = record.openedAt ?? now;
      const elapsed = now - openedAt;
      if (elapsed < this.openDurationMs) {
        return {
          allowed: false,
          state: 'OPEN',
          retryAfterMs: this.openDurationMs - elapsed,
        };
      }

      // Cool-down elapsed: transition to HALF_OPEN for a single recovery probe
      record.state = 'HALF_OPEN';
      record.halfOpenProbeInFlight = true;
      return { allowed: true, state: 'HALF_OPEN', retryAfterMs: 0 };
    }

    // HALF_OPEN: allow one recovery probe at a time
    if (record.halfOpenProbeInFlight) {
      return { allowed: false, state: 'HALF_OPEN', retryAfterMs: 1000 };
    }

    record.halfOpenProbeInFlight = true;
    return { allowed: true, state: 'HALF_OPEN', retryAfterMs: 0 };
  }

  recordSuccess(sourceKey: string): void {
    this.circuits.delete(sourceKey);
  }

  recordFailure(
    sourceKey: string,
    now: number = this.nowProvider(),
  ): CircuitBreakerState {
    let record = this.circuits.get(sourceKey);
    if (!record) {
      record = {
        state: 'CLOSED',
        consecutiveFailures: 0,
        firstFailureAt: null,
        openedAt: null,
        halfOpenProbeInFlight: false,
      };
      this.circuits.set(sourceKey, record);
    }

    if (record.state === 'HALF_OPEN') {
      record.state = 'OPEN';
      record.openedAt = now;
      record.firstFailureAt = now;
      record.consecutiveFailures = this.failureThreshold;
      record.halfOpenProbeInFlight = false;
      console.warn('[circuit-breaker]', {
        source: sourceKey,
        state: 'OPEN',
        reason: 'half-open-probe-failed',
      });
      return 'OPEN';
    }

    if (record.state === 'OPEN') {
      return 'OPEN';
    }

    if (
      record.firstFailureAt === null ||
      now - record.firstFailureAt > this.failureWindowMs
    ) {
      record.firstFailureAt = now;
      record.consecutiveFailures = 1;
    } else {
      record.consecutiveFailures += 1;
    }

    if (record.consecutiveFailures >= this.failureThreshold) {
      record.state = 'OPEN';
      record.openedAt = now;
      record.halfOpenProbeInFlight = false;
      console.warn('[circuit-breaker]', {
        source: sourceKey,
        state: 'OPEN',
        failures: record.consecutiveFailures,
        openMinutes: Math.round(this.openDurationMs / 60_000),
      });
      return 'OPEN';
    }

    return 'CLOSED';
  }

  reset(sourceKey?: string): void {
    if (sourceKey) {
      this.circuits.delete(sourceKey);
      return;
    }
    this.circuits.clear();
  }
}

const globalForCircuitBreaker = globalThis as typeof globalThis & {
  __dashboardUpstreamCircuitBreakers__?: Map<string, CircuitRecord>;
};

const sharedCircuitStore =
  globalForCircuitBreaker.__dashboardUpstreamCircuitBreakers__ ??
  new Map<string, CircuitRecord>();

if (!globalForCircuitBreaker.__dashboardUpstreamCircuitBreakers__) {
  globalForCircuitBreaker.__dashboardUpstreamCircuitBreakers__ = sharedCircuitStore;
}

export const upstreamCircuitBreaker = new UpstreamCircuitBreaker({
  store: sharedCircuitStore,
});

export function resetUpstreamCircuitBreakers(sourceKey?: string): void {
  upstreamCircuitBreaker.reset(sourceKey);
}
