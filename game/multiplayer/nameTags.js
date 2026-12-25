// A name above each Firedog (none with only one). A tag that would overlap this machine's own is
// raised above it, so both stay readable.

export const NAME_TAG_FONT = 'bold 20px Love Ya Like A Sister';
export const NAME_TAG_COLOURS = ['#ffd27f', '#8fd3ff'];
export const NAME_TAG_LINE = 22;

export function nameTagLabel(player, index) {
    return player.displayName || `P${index + 1}`;
}

// By seat online, so both players see the same colours; otherwise by place in game.players.
export function nameTagColour(player, index) {
    const seat = Number.isInteger(player?.seat) ? player.seat : index;
    return NAME_TAG_COLOURS[seat % NAME_TAG_COLOURS.length];
}

function tagWidth(context, label) {
    return typeof context.measureText === 'function'
        ? context.measureText(label).width
        : label.length * 11;
}

const tagsOverlap = (a, b) =>
    Math.abs(a.x - b.x) < (a.width + b.width) / 2 && Math.abs(a.y - b.y) < NAME_TAG_LINE;

export function drawNameTags(context, players, local = players?.[0]) {
    if (!players || players.length < 2) return;

    context.save();
    context.font = NAME_TAG_FONT;
    context.textAlign = 'center';
    context.textBaseline = 'bottom';
    context.lineWidth = 4;
    context.strokeStyle = 'rgba(0, 0, 0, 0.85)';

    const tags = players.map((player, i) => {
        const label = nameTagLabel(player, i);
        return {
            player,
            label,
            colour: nameTagColour(player, i),
            x: player.x + player.width / 2,
            y: player.y - 4,
            width: tagWidth(context, label),
        };
    });
    const mine = tags.find(tag => tag.player === local) ?? tags[0];
    const others = tags.filter(tag => tag !== mine);

    const placed = [mine];
    for (const tag of others) {
        while (placed.some(other => tagsOverlap(other, tag))) tag.y -= NAME_TAG_LINE;
        placed.push(tag);
    }

    for (const tag of [...others, mine]) {
        context.strokeText(tag.label, tag.x, tag.y);
        context.fillStyle = tag.colour;
        context.fillText(tag.label, tag.x, tag.y);
    }

    context.restore();
}
