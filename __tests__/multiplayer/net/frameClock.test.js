import { frameNow } from '../../../game/multiplayer/net/frameClock.js';

describe('frameNow', () => {
    const hadTimeline = Object.prototype.hasOwnProperty.call(document, 'timeline');
    const original = hadTimeline ? Object.getOwnPropertyDescriptor(document, 'timeline') : null;
    const setTimeline = (value) => Object.defineProperty(document, 'timeline', { value, configurable: true });

    afterEach(() => {
        if (original) Object.defineProperty(document, 'timeline', original);
        else delete document.timeline;
        jest.restoreAllMocks();
    });

    it("is the frame's own time where the page has a document timeline", () => {
        setTimeline({ currentTime: 1234.5 });
        jest.spyOn(performance, 'now').mockReturnValue(1240.1);
        expect(frameNow()).toBe(1234.5);
    });

    it('falls back to performance.now() before the first frame or without a timeline', () => {
        jest.spyOn(performance, 'now').mockReturnValue(777);
        setTimeline({ currentTime: null });
        expect(frameNow()).toBe(777);
        setTimeline(undefined);
        expect(frameNow()).toBe(777);
    });
});
