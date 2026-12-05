import { countdownTone, waitingTone } from './countdown';
import { FX_STOPS, stepStates } from './stepper';

describe('clock tones', () => {
  it('rate clock: green above 2:00, amber to 0:30, red after, expired at 0', () => {
    expect(countdownTone(121)).toBe('good');
    expect(countdownTone(120)).toBe('warn');
    expect(countdownTone(31)).toBe('warn');
    expect(countdownTone(30)).toBe('bad');
    expect(countdownTone(0)).toBe('expired');
  });

  it('waiting clock: green under 4:00, amber to 6:00, red after', () => {
    expect(waitingTone(239)).toBe('good');
    expect(waitingTone(240)).toBe('warn');
    expect(waitingTone(360)).toBe('warn');
    expect(waitingTone(361)).toBe('bad');
  });
});

describe('stepper states', () => {
  it('marks done, current and to-do', () => {
    expect(stepStates(FX_STOPS, 'price')).toEqual(['done', 'done', 'current', 'todo', 'todo', 'todo']);
  });
  it('marks a stopped ticket', () => {
    expect(stepStates(FX_STOPS, 'offer', { stopped: true })[3]).toBe('stopped');
  });
  it('linked tickets start at Price', () => {
    expect(stepStates(FX_STOPS, 'book', { startAt: 'price' })).toEqual(['skipped', 'skipped', 'done', 'done', 'current', 'todo']);
  });
});
