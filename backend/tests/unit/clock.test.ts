import { afterEach, describe, expect, it, vi } from 'vitest';

describe('jam aplikasi (clock)', () => {
  afterEach(() => { delete process.env.DEMO_NOW; vi.resetModules(); });

  it('tanpa DEMO_NOW = jam sistem', async () => {
    vi.resetModules();
    const c = await import('../../src/lib/clock.js');
    expect(c.isDemoClock).toBe(false);
    expect(Math.abs(c.appNowMs() - Date.now())).toBeLessThan(50);
  });

  it('DEMO_NOW mengunci tanggal lalu berjalan maju', async () => {
    process.env.DEMO_NOW = '2026-12-26T03:00:00Z';
    vi.resetModules();
    const c = await import('../../src/lib/clock.js');
    expect(c.isDemoClock).toBe(true);
    const a = c.appNow();
    expect(a.toISOString().slice(0, 16)).toBe('2026-12-26T03:00');
    await new Promise((r) => setTimeout(r, 30));
    expect(c.appNowMs() - a.getTime()).toBeGreaterThanOrEqual(25);
  });

});
