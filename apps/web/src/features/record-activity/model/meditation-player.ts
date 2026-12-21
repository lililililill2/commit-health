type RecordStatus = 'pending' | 'saving' | 'saved' | 'retry';

export interface MeditationState {
  phase: 'idle' | 'starting' | 'active' | 'finished';
  paused: boolean;
  /** Seconds of guidance followed so far; time spent paused does not count. */
  seconds: number;
  record: RecordStatus;
  message: string;
}

interface Run {
  bindings: AbortController;
  stopTick: () => void;
  id?: string;
  readyAt: number;
  lastPing: number;
  pinging: boolean;
  /** Milliseconds counted before the latest resume. */
  countedMs: number;
  /** When counting last resumed; null while paused. */
  resumedAt: number | null;
  /** Length of this run's guide. */
  total: number;
}

const initialState: MeditationState = {
  phase: 'idle',
  paused: false,
  seconds: 0,
  record: 'pending',
  message: '',
};

/**
 * Times a guided meditation on its own clock and keeps the server's activity session alive.
 * The record is saved once `minimumSeconds` have been followed; the guidance ends by itself
 * at `totalSeconds`.
 */
export function createMeditationPlayer({
  minimumSeconds,
  totalSeconds,
  api,
  now = () => performance.now(),
  every = (tick: () => void) => {
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  },
  onResult,
  describeError,
}: {
  minimumSeconds: number;
  totalSeconds: number;
  api: {
    start: () => Promise<{ id: string }>;
    heartbeat: (id: string) => Promise<unknown>;
    completeMeditation: (id: string, seconds: number) => Promise<unknown>;
    fail: (id: string) => Promise<unknown>;
  };
  now?: () => number;
  every?: (tick: () => void) => () => void;
  onResult: () => void;
  describeError: (error: unknown) => string;
}) {
  const listeners = new Set<() => void>();
  let state = initialState;
  let run: Run | undefined;

  function update(patch: Partial<MeditationState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  function counted(current: Run) {
    const running = current.resumedAt === null ? 0 : now() - current.resumedAt;
    return Math.floor((current.countedMs + running) / 1_000);
  }

  function readClock(current: Run) {
    const seconds = Math.min(counted(current), current.total);
    if (seconds !== state.seconds) update({ seconds });
  }

  function detach(current: Run) {
    current.bindings.abort();
    current.stopTick();
    run = undefined;
  }

  function abandon(id: string) {
    void api
      .fail(id)
      .catch(() => {})
      .finally(onResult);
  }

  async function save(current: Run, leaving = false) {
    if (
      !current.id ||
      state.seconds < minimumSeconds ||
      (!leaving && now() < current.readyAt) ||
      state.record === 'saving' ||
      state.record === 'saved'
    )
      return;
    update({ record: 'saving' });
    try {
      await api.completeMeditation(current.id, minimumSeconds);
      onResult();
      if (run === current) {
        update({ record: 'saved' });
        if (state.phase === 'finished') detach(current);
      }
    } catch {
      if (run === current) update({ record: 'retry' });
    }
  }

  function finish(message?: string) {
    if (!run || state.phase === 'finished') return;
    const current = run;
    readClock(current);
    current.resumedAt = null;
    const qualified = state.seconds >= minimumSeconds;
    update({
      phase: 'finished',
      paused: false,
      message: message ?? (qualified ? '' : '3분 전에 끝나서 기록은 저장되지 않았어요.'),
    });
    if (!qualified || state.record === 'saved') {
      detach(current);
      if (!qualified && current.id) abandon(current.id);
    } else if (state.record === 'pending') {
      void save(current);
    }
  }

  function tick(current: Run) {
    readClock(current);
    if (state.phase === 'active' && state.seconds >= current.total) return finish();
    if (state.record === 'pending') void save(current);
    if (
      !current.id ||
      state.record === 'saved' ||
      current.pinging ||
      now() - current.lastPing < 4_000
    )
      return;
    current.pinging = true;
    current.lastPing = now();
    void api
      .heartbeat(current.id)
      .catch(() => {
        if (run === current && state.seconds < minimumSeconds)
          finish('연결이 끊겨 기록을 저장하지 못했어요. 다시 시작해 주세요.');
      })
      .finally(() => {
        current.pinging = false;
      });
  }

  /** `total` overrides the guide length for this run (each voice reads at its own pace). */
  async function start(total = totalSeconds) {
    if (run) return;
    const current: Run = {
      bindings: new AbortController(),
      stopTick: () => {},
      readyAt: Infinity,
      lastPing: now(),
      pinging: false,
      countedMs: 0,
      resumedAt: now(),
      total,
    };
    run = current;
    update({ ...initialState, phase: 'starting' });
    current.stopTick = every(() => tick(current));
    try {
      const session = await api.start();
      if (run !== current) {
        abandon(session.id);
        return;
      }
      current.id = session.id;
      current.lastPing = now();
      current.readyAt = current.lastPing + minimumSeconds * 1_000;
      update({ phase: 'active' });
    } catch (error) {
      if (run === current) finish(describeError(error));
    }
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    start,
    togglePause() {
      if (!run || state.phase !== 'active') return;
      const current = run;
      if (current.resumedAt === null) {
        current.resumedAt = now();
        update({ paused: false });
      } else {
        current.countedMs += now() - current.resumedAt;
        current.resumedAt = null;
        readClock(current);
        update({ paused: true });
      }
    },
    finish,
    retrySave() {
      if (run && state.record === 'retry') void save(run);
    },
    /** Ends any run (saving it if it already qualified) and returns to idle. */
    leave() {
      const current = run;
      if (current) {
        readClock(current);
        current.resumedAt = null;
        if (state.seconds >= minimumSeconds) void save(current, true);
        else if (current.id) abandon(current.id);
        detach(current);
      }
      if (state !== initialState) update(initialState);
    },
  };
}

export type MeditationPlayer = ReturnType<typeof createMeditationPlayer>;
