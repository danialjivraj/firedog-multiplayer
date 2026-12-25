import { WaitingNotice, formatTimeLeft } from '../../game/multiplayer/waitingNotice.js';
import { TOAST_Y } from '../../game/config/constants.js';

function recorder() {
  const drawn = [];
  const context = {
    font: '', textAlign: '', textBaseline: '', lineWidth: 0, strokeStyle: '', shadowColor: '', shadowBlur: 0,
    fillStyle: '', globalAlpha: 1,
    save: jest.fn(),
    restore: jest.fn(),
    measureText: (text) => ({ width: text.length * 10 }),
    strokeText: jest.fn(),
    fillText: jest.fn((text, x, y) => drawn.push({ text, x, y, font: context.font, align: context.textAlign })),
  };
  return { context, drawn };
}

describe('formatTimeLeft', () => {
  it('minutes and seconds, rounded up: 0:00 only once the time is up', () => {
    expect([60000, 59001, 42000, 41999, 1000, 1, 0].map(formatTimeLeft))
      .toEqual(['1:00', '1:00', '0:42', '0:42', '0:01', '0:01', '0:00']);
  });

  it('a time that makes no sense is 0:00', () => {
    expect([-5, NaN, undefined, null, Infinity].map(formatTimeLeft)).toEqual(['0:00', '0:00', '0:00', '0:00', '0:00']);
  });
});

describe('WaitingNotice', () => {
  const game = { width: 1920 };

  it('says what this game waits for, its dots counting; no time left until the session gives one', () => {
    const notice = new WaitingNotice(game, 'Waiting for Ember');
    expect(notice.left).toBeNull();
    const { context, drawn } = recorder();
    notice.draw(context);
    expect(drawn.map((line) => line.text)).toEqual(['Waiting for Ember.']);
    expect(drawn[0].y).toBe(TOAST_Y);
  });

  it('under it, centred, the time left before the wait is given up on (and the run is over)', () => {
    const notice = new WaitingNotice(game, 'Waiting for Ember to reconnect');
    notice.left = 42000;
    const { context, drawn } = recorder();
    notice.draw(context);
    expect(drawn.map((line) => line.text)).toEqual(['Waiting for Ember to reconnect.', 'Time left: 0:42']);
    expect(drawn[1]).toMatchObject({ x: 960, align: 'center' });
    expect(drawn[1].y).toBeGreaterThan(drawn[0].y);
    expect(drawn[1].font).not.toBe(drawn[0].font);

    notice.left = null;
    const again = recorder();
    notice.draw(again.context);
    expect(again.drawn.map((line) => line.text)).toEqual(['Waiting for Ember to reconnect.']);
  });

  it('fades in, and once finished fades out and is gone', () => {
    const notice = new WaitingNotice(game, 'Reconnecting');
    expect(notice.alpha).toBe(0);
    notice.update(1000);
    expect(notice.alpha).toBe(1);
    notice.finish();
    notice.update(125);
    expect(notice.alpha).toBeCloseTo(0.5);
    expect(notice.markedForDeletion).toBe(false);
    notice.update(200);
    expect(notice.markedForDeletion).toBe(true);
    const { context, drawn } = recorder();
    notice.draw(context);
    expect(drawn).toEqual([]);
  });
});
