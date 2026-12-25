import { CoopSession, Hold } from '../../game/multiplayer/coopSession.js';
import { TOAST_Y } from '../../game/config/constants.js';

const SAID = 'Only Dan can continue or skip the cutscene.';
const texts = (coop) => coop.notices.map((n) => n.text);

function guestInCutscene() {
    const game = { width: 1920, height: 1080, cutsceneActive: true, menu: {} };
    const coop = new CoopSession(game);
    coop.partnerName = 'Dan';
    const follows = jest.spyOn(coop, 'followsHost', 'get').mockReturnValue(true);
    return { game, coop, follows };
}

beforeEach(() => {
    jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ({
        save() {}, restore() {}, setTransform() {}, strokeText() {}, fillText() {},
        measureText: (text) => ({ width: String(text).length * 20 }),
    }));
});
afterEach(() => jest.restoreAllMocks());

describe('the guest told that only the host moves the cutscene on (tellHostLeads)', () => {
    it("one notice, where the session's other notices show, however often the guest presses", () => {
        const { coop } = guestInCutscene();
        coop.tellHostLeads();
        coop.tellHostLeads();
        coop._updateNotices(500);
        coop.tellHostLeads();
        expect(texts(coop)).toEqual([SAID]);
        expect(coop.notices[0].y).toBe(TOAST_Y);
    });

    it('goes by itself after a moment (2.5 s); the next press says it again', () => {
        const { coop } = guestInCutscene();
        coop.tellHostLeads();
        coop._updateNotices(2400);
        expect(texts(coop)).toEqual([SAID]);
        coop._updateNotices(200);
        expect(texts(coop)).toEqual([]);
        coop.tellHostLeads();
        expect(texts(coop)).toEqual([SAID]);
    });

    it('the cutscene over: it fades out at once, not staying its 2.5 s', () => {
        const { game, coop } = guestInCutscene();
        coop.tellHostLeads();
        coop._updateNotices(100);
        game.cutsceneActive = false;
        coop._updateNotices(16);
        expect(texts(coop)).toEqual([SAID]);
        coop._updateNotices(300);
        expect(texts(coop)).toEqual([]);
    });

    it("tells nothing on the host's game (or a game alone), nor outside a cutscene", () => {
        const { game, coop, follows } = guestInCutscene();
        follows.mockReturnValue(false);
        coop.tellHostLeads();
        expect(texts(coop)).toEqual([]);

        follows.mockReturnValue(true);
        game.cutsceneActive = false;
        coop.tellHostLeads();
        expect(texts(coop)).toEqual([]);
    });

    it('tells nothing while the waiting notice says why nothing moves, which takes its place; play going on, a press tells it again', () => {
        const { coop } = guestInCutscene();
        coop.tellHostLeads();
        coop._showWaiting(Hold.SILENT);
        expect(texts(coop)).toEqual(['Waiting for Dan']);
        coop.tellHostLeads();
        expect(texts(coop)).toEqual(['Waiting for Dan']);

        coop._showWaiting(null);
        coop._updateNotices(300);
        expect(texts(coop)).toEqual([]);
        coop.tellHostLeads();
        expect(texts(coop)).toEqual([SAID]);
    });

    it('names the host, or says "the host" with no name to give', () => {
        const { coop } = guestInCutscene();
        coop.partnerName = null;
        coop.tellHostLeads();
        expect(texts(coop)).toEqual(['Only the host can continue or skip the cutscene.']);
    });

    it('goes at once when the session is over here', () => {
        const { coop } = guestInCutscene();
        coop.tellHostLeads();
        coop._stop();
        expect(texts(coop)).toEqual([]);
        coop._updateNotices(16);
        expect(coop._hostLeads).toBeNull();
    });
});
