import assert from 'node:assert/strict';
import { describe, it, mock } from 'node:test';

import { jobChanged, oneAtATime, onJobChanged, setLive } from './job-changes.ts';

describe('changes of a job', () => {
  it('a change during a request asks once more, however many changes', async () => {
    const waiting: (() => void)[] = [];
    let times = 0;
    const ask = oneAtATime(() => {
      times++;
      return new Promise<void>((done) => waiting.push(done));
    });
    const first = ask();
    void ask();
    void ask();
    assert.equal(times, 1);
    waiting[0]();
    await new Promise(setImmediate);
    assert.equal(times, 2);
    waiting[1]();
    await first;
    assert.equal(times, 2);
  });

  it('listens to its own job, and asks less often while the updates are live', () => {
    mock.timers.enable({ apis: ['setInterval', 'Date'] });
    const page = { visibilityState: 'visible', addEventListener() {}, removeEventListener() {} };
    (globalThis as { document?: unknown }).document = page;
    let times = 0;
    const stop = onJobChanged(12, () => void times++);
    // No await: nothing to wait for between the calls in this test.
    jobChanged(99);
    assert.equal(times, 0);
    jobChanged(12);
    assert.equal(times, 1);
    stop();
    jobChanged(12);
    assert.equal(times, 1);

    for (const [on, expected] of [
      [false, 1],
      [true, 0],
    ] as const) {
      let asked = 0;
      setLive(on);
      const end = onJobChanged(12, () => void asked++);
      mock.timers.tick(3000);
      assert.equal(asked, expected);
      end();
    }
    setLive(false);
    mock.timers.reset();
  });
});
