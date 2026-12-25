import { PartnerHud, PANEL_WIDTH, PARTNER_LIVES_RIGHT_X, PARTNER_LEGACY_LIFT } from '../../game/multiplayer/partnerHud.js';
import { NAME_TAG_COLOURS } from '../../game/multiplayer/nameTags.js';

const makeCtx = () => {
    const ctx = {
        dy: 0,
        stack: [],
        strokeText: jest.fn(),
        measureText: jest.fn((text) => ({ width: String(text).length * 10 })),
        texts: [],
    };
    ctx.save = jest.fn(() => ctx.stack.push(ctx.dy));
    ctx.restore = jest.fn(() => { ctx.dy = ctx.stack.pop() ?? 0; });
    ctx.translate = jest.fn((x, y) => { ctx.dy += y; });
    ctx.fillText = jest.fn((text, x, y) => ctx.texts.push({ text, x, y, colour: ctx.fillStyle }));
    return ctx;
};

const besideName = (letters) => 255 - letters * 10 - 14;

const fakeHud = (style = 'compact') => ({
    getHudLayoutStyle: () => style,
    game: { fontColor: 'white' },
    fontString: '30px Love Ya Like A Sister',
    energy: jest.fn(),
    drawLives: jest.fn(),
    firedogAbilityUI: jest.fn(),
    drawNegativeStatusUI: jest.fn(),
    abilityRowY: jest.fn(() => 138),
    syncLivesState: jest.fn(),
});

const setUp = (players, style = 'compact') => {
    const game = { width: 1920, players };
    const huds = [];
    const makeHud = jest.fn(() => {
        const hud = fakeHud(style);
        huds.push(hud);
        return hud;
    });
    return { game, huds, makeHud, partnerHud: new PartnerHud(game, makeHud) };
};

describe('PartnerHud', () => {
    it('draws nothing with only one Firedog', () => {
        const { partnerHud, makeHud } = setUp([{}]);
        const ctx = makeCtx();

        partnerHud.draw(ctx);

        expect(makeHud).not.toHaveBeenCalled();
        expect(ctx.fillText).not.toHaveBeenCalled();
    });

    it("two players at one screen: labels Player 1's panel and draws a full panel for the partner at the right edge", () => {
        const p1 = {};
        const p2 = {};
        const { partnerHud, makeHud, huds } = setUp([p1, p2]);
        const ctx = makeCtx();

        partnerHud.draw(ctx);

        expect(makeHud).toHaveBeenCalledTimes(1);
        expect(makeHud.mock.calls[0][0] === p2).toBe(true);
        expect(ctx.translate).toHaveBeenCalledWith(1920 - PANEL_WIDTH, 0);
        for (const part of ['energy', 'drawLives', 'firedogAbilityUI', 'drawNegativeStatusUI']) {
            expect(huds[0][part]).toHaveBeenCalledWith(ctx);
        }
        expect(ctx.texts).toEqual([
            { text: 'P1', x: 255, y: 30, colour: NAME_TAG_COLOURS[0] },
            { text: 'P2', x: 255, y: 30, colour: NAME_TAG_COLOURS[1] },
        ]);
    });

    it("online: the other player's panel is named in its seat's colour (the host's, on the guest's screen); this player's own is not named", () => {
        const { partnerHud } = setUp([{ displayName: 'Ember', seat: 1 }, { displayName: 'Dan', seat: 0, isRemote: true, hasSnapshot: true }]);
        const ctx = makeCtx();
        partnerHud.draw(ctx);
        expect(ctx.texts.map((t) => [t.text, t.colour])).toEqual([
            ['Dan', NAME_TAG_COLOURS[0]],
        ]);
        expect(ctx.strokeText.mock.calls.map((call) => call[0])).toEqual(['Dan']);
    });

    it("online: the other player's panel shows its lives, energy and debuffs, not its ability icons (the debuffs where they would be)", () => {
        const { partnerHud, huds } = setUp([{ displayName: 'Ember' }, { displayName: 'Dan', isRemote: true, hasSnapshot: true }]);
        const ctx = makeCtx();
        partnerHud.draw(ctx);
        const [hud] = huds;
        expect(hud.energy).toHaveBeenCalledWith(ctx);
        expect(hud.drawLives).toHaveBeenCalledWith(ctx);
        expect(hud.firedogAbilityUI).not.toHaveBeenCalled();
        expect(hud.drawNegativeStatusUI).toHaveBeenCalledTimes(1);
        expect(hud.drawNegativeStatusUI).toHaveBeenCalledWith(ctx, { top: 138 });
    });

    it("online: the other player's blue-fire countdown is still shown in its panel, beside its name", () => {
        const { partnerHud } = setUp([{}, { displayName: 'Dan', isRemote: true, hasSnapshot: true, isBluePotionActive: true, blueFireTimer: 3240 }]);
        const ctx = makeCtx();
        partnerHud.draw(ctx);
        expect(ctx.texts).toContainEqual({ text: '3.2 s', x: besideName(3), y: 30, colour: 'blue' });
    });

    describe('where a partner panel puts things (it has no timer)', () => {
        const drawnAt = (style, partner = { isRemote: true, hasSnapshot: true }) => {
            const { partnerHud, huds } = setUp([{}, partner], style);
            const ctx = makeCtx();
            const at = {};
            const hud = () => huds[0];
            partnerHud.hudFor(partner);
            for (const part of ['energy', 'drawLives', 'firedogAbilityUI', 'drawNegativeStatusUI']) {
                hud()[part].mockImplementation(() => { at[part] = ctx.dy; });
            }
            partnerHud.draw(ctx);
            return { at, ctx, hud: hud() };
        };

        it('its lives are on the right, ending where its energy bar ends, in either layout', () => {
            for (const style of ['compact', 'legacy']) {
                const { hud } = drawnAt(style);
                expect(hud.livesRightX).toBe(PARTNER_LIVES_RIGHT_X);
            }
            expect(PARTNER_LIVES_RIGHT_X).toBe(260);
        });

        it('compact: nothing moves up', () => {
            const { at } = drawnAt('compact');
            expect(at).toEqual({ energy: 0, drawLives: 0, drawNegativeStatusUI: 0 });
        });

        it('legacy: the energy bar, the hearts and the debuffs go up into the empty row; the name stays', () => {
            const { at, ctx } = drawnAt('legacy', { displayName: 'Dan', isRemote: true, hasSnapshot: true });
            expect(PARTNER_LEGACY_LIFT).toBe(40);
            expect(at).toEqual({ energy: -40, drawLives: -40, drawNegativeStatusUI: -40 });
            expect(ctx.texts).toContainEqual({ text: 'Dan', x: 255, y: 30, colour: expect.any(String) });
            expect(ctx.dy).toBe(0);
        });

        it("legacy, two at one screen: the partner's ability icons go up too", () => {
            const { at } = drawnAt('legacy', {});
            expect(at).toEqual({ energy: -40, drawLives: -40, firedogAbilityUI: -40, drawNegativeStatusUI: -40 });
        });
    });

    it("uses a Firedog's display name for its label", () => {
        const { partnerHud } = setUp([{ displayName: 'Ana' }, { displayName: 'Ben' }]);
        const ctx = makeCtx();

        partnerHud.draw(ctx);

        expect(ctx.texts.map(t => t.text)).toEqual(['Ana', 'Ben']);
    });

    it('keeps one HUD per partner across frames, and a new one for the new partner after a reset', () => {
        const p1 = {};
        const { game, partnerHud, makeHud } = setUp([p1, {}]);

        partnerHud.draw(makeCtx());
        partnerHud.draw(makeCtx());
        expect(makeHud).toHaveBeenCalledTimes(1);

        game.players = [p1, {}];
        partnerHud.draw(makeCtx());
        expect(makeHud).toHaveBeenCalledTimes(2);
        expect(partnerHud.huds.size).toBe(1);
    });

    it("shows a partner's blue-fire countdown in its own panel, beside its name (P2)", () => {
        const { partnerHud } = setUp([{}, { isBluePotionActive: true, blueFireTimer: 3240 }]);
        const ctx = makeCtx();

        partnerHud.draw(ctx);

        expect(ctx.texts).toContainEqual({ text: '3.2 s', x: besideName(2), y: 30, colour: 'blue' });
    });

    describe("online: the other player's lives are their game's (no animation that is not theirs)", () => {
        const remote = (fields = {}) => ({ displayName: 'Dan', isRemote: true, hasSnapshot: true, spawn: 1, lives: 3, ...fields });

        it('nothing of their panel is drawn before their game has said how their Firedog is', () => {
            const partner = remote({ hasSnapshot: false });
            const { partnerHud, makeHud } = setUp([{}, partner]);
            const ctx = makeCtx();
            partnerHud.draw(ctx);
            expect(makeHud).not.toHaveBeenCalled();
            expect(ctx.fillText).not.toHaveBeenCalled();

            partner.hasSnapshot = true;
            partnerHud.draw(ctx);
            expect(makeHud).toHaveBeenCalledTimes(1);
            expect(ctx.texts).toContainEqual(expect.objectContaining({ text: 'Dan' }));
        });

        it("their panel starts afresh, as Player 1's does on a restart, when their game makes a new Firedog; not for the same one", () => {
            const partner = remote();
            const { partnerHud, huds } = setUp([{}, partner]);
            partnerHud.draw(makeCtx());
            expect(huds[0].syncLivesState).toHaveBeenCalledTimes(1);
            partnerHud.draw(makeCtx());
            partner.lives = 2;
            partnerHud.draw(makeCtx());
            expect(huds[0].syncLivesState).toHaveBeenCalledTimes(1);

            Object.assign(partner, { spawn: 2, lives: 5 });
            partnerHud.draw(makeCtx());
            expect(huds[0].syncLivesState).toHaveBeenCalledTimes(2);
            expect(huds).toHaveLength(1);
        });

        it("this game starting over starts every panel afresh (a local Player 2's lives are set by it)", () => {
            const p2 = {};
            const { partnerHud, huds } = setUp([{}, p2]);
            partnerHud.draw(makeCtx());
            expect(huds[0].syncLivesState).not.toHaveBeenCalled();
            partnerHud.syncLivesState();
            expect(huds[0].syncLivesState).toHaveBeenCalledTimes(1);
        });
    });

    it('the countdown is not moved up with the legacy panel', () => {
        const { partnerHud } = setUp([{}, { displayName: 'Pyro', isBluePotionActive: true, blueFireTimer: 1000 }], 'legacy');
        const ctx = makeCtx();
        const at = [];
        ctx.fillText.mockImplementation((text) => { if (text === '1.0 s') at.push(ctx.dy); });
        partnerHud.draw(ctx);
        expect(at).toEqual([0]);
    });
});
