import { drawNameTags, nameTagColour, nameTagLabel, NAME_TAG_COLOURS, NAME_TAG_LINE } from '../../game/multiplayer/nameTags.js';

const makeCtx = () => {
    const fills = [];
    const ctx = {
        save: jest.fn(),
        restore: jest.fn(),
        strokeText: jest.fn(),
        fillText: jest.fn((text, x, y) => fills.push({ text, x, y, fillStyle: ctx.fillStyle })),
        fillStyle: '',
    };
    return { ctx, fills };
};

const firedog = (x, y, extra = {}) => ({ x, y, width: 100, height: 90, ...extra });

describe('nameTagLabel', () => {
    it('uses the display name, or P1 / P2 by position', () => {
        expect(nameTagLabel({ displayName: 'Ember' }, 0)).toBe('Ember');
        expect(nameTagLabel({}, 0)).toBe('P1');
        expect(nameTagLabel({ displayName: null }, 1)).toBe('P2');
    });
});

describe('nameTagColour', () => {
    it("goes by the Firedog's seat in online co-op, so both games agree", () => {
        expect(nameTagColour({ seat: 1 }, 0)).toBe(NAME_TAG_COLOURS[1]);
        expect(nameTagColour({ seat: 0 }, 1)).toBe(NAME_TAG_COLOURS[0]);
    });

    it('goes by place in the list otherwise', () => {
        expect(nameTagColour({}, 0)).toBe(NAME_TAG_COLOURS[0]);
        expect(nameTagColour({ seat: null }, 1)).toBe(NAME_TAG_COLOURS[1]);
    });
});

describe('drawNameTags', () => {
    it("colours each tag by its Firedog's seat when it has one", () => {
        const { ctx, fills } = makeCtx();
        const guestHere = firedog(0, 300, { displayName: 'Ember', seat: 1 });
        const hostThere = firedog(500, 300, { displayName: 'Dan', seat: 0 });
        drawNameTags(ctx, [guestHere, hostThere], guestHere);
        expect(fills.map((f) => [f.text, f.fillStyle])).toEqual([
            ['Dan', NAME_TAG_COLOURS[0]],
            ['Ember', NAME_TAG_COLOURS[1]],
        ]);
    });

    it('draws nothing with a single Firedog (singleplayer)', () => {
        const { ctx } = makeCtx();
        drawNameTags(ctx, [firedog(0, 300)]);
        expect(ctx.fillText).not.toHaveBeenCalled();
        expect(ctx.save).not.toHaveBeenCalled();
    });

    it('draws each name centred just above its Firedog, in its own colour', () => {
        const { ctx, fills } = makeCtx();

        drawNameTags(ctx, [firedog(0, 300), firedog(500, 250, { displayName: 'P2' })]);

        expect(fills).toEqual([
            { text: 'P2', x: 550, y: 246, fillStyle: NAME_TAG_COLOURS[1] },
            { text: 'P1', x: 50, y: 296, fillStyle: NAME_TAG_COLOURS[0] },
        ]);
        expect(ctx.strokeText).toHaveBeenCalledTimes(2);
        expect(ctx.save).toHaveBeenCalledTimes(1);
        expect(ctx.restore).toHaveBeenCalledTimes(1);
    });

    it("draws this machine's Firedog's tag last, in its own colour", () => {
        const { ctx, fills } = makeCtx();
        const p1 = firedog(0, 300);
        const p2 = firedog(500, 300);

        drawNameTags(ctx, [p1, p2], p2);

        expect(fills.map(f => f.text)).toEqual(['P1', 'P2']);
        expect(fills[1].fillStyle).toBe(NAME_TAG_COLOURS[1]);
    });

    it('on the same spot, the other tag is raised above the local one, which stays just above its head', () => {
        const { ctx, fills } = makeCtx();
        const p1 = firedog(0, 300);
        const p2 = firedog(10, 300);

        drawNameTags(ctx, [p1, p2], p2);
        expect(fills).toEqual([
            { text: 'P1', x: 50, y: 296 - NAME_TAG_LINE, fillStyle: NAME_TAG_COLOURS[0] },
            { text: 'P2', x: 60, y: 296, fillStyle: NAME_TAG_COLOURS[1] },
        ]);

        const other = makeCtx();
        drawNameTags(other.ctx, [p1, p2], p1);
        expect(other.fills).toEqual([
            { text: 'P2', x: 60, y: 296 - NAME_TAG_LINE, fillStyle: NAME_TAG_COLOURS[1] },
            { text: 'P1', x: 50, y: 296, fillStyle: NAME_TAG_COLOURS[0] },
        ]);
    });

    it('tags apart from each other are not moved', () => {
        const { ctx, fills } = makeCtx();
        ctx.measureText = (text) => ({ width: text.length * 10 });

        drawNameTags(ctx, [firedog(0, 300, { displayName: 'Ember' }), firedog(200, 300, { displayName: 'Ash' })]);

        expect(fills.map(f => f.y)).toEqual([296, 296]);
    });
});
