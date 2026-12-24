import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refresh = vi.hoisted(() => vi.fn());
vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { refresh } }));

import { scheduleScrollRefresh } from './scrollRefresh';

describe('scheduleScrollRefresh', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    refresh.mockReset();
  });

  it('coalesces requests into one safe refresh, which waits for a scroll in progress to end', () => {
    scheduleScrollRefresh();
    scheduleScrollRefresh();
    vi.advanceTimersByTime(200);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(refresh).toHaveBeenCalledWith(true);
  });
});
