// The shared world's sounds on both machines. A SoundTap notes what the enemy, collision and item
// sound handlers are told here; the notes go with the world message or the report, and the other
// machine's SoundTap does the same. Sounds played that way are not noted again, so nothing echoes.

export const WORLD_SOUND_HANDLERS = Object.freeze(['enemySFX', 'collisionSFX', 'powerUpAndDownSFX']);
const ACTIONS = Object.freeze(['playSound', 'stopSound', 'fadeOutAndStop', 'stopAllSounds']);

export const MAX_SOUNDS_PER_MESSAGE = 48;
const MAX_HEARD = 512;
const MAX_FADE_MS = 10000;

const isOwn = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

const silentHandler = new Proxy({}, {
    get: (_target, key) => (key === 'sounds' || key === 'soundsMapping' ? {} : () => null),
});
export const SILENT_AUDIO = new Proxy({}, { get: () => silentHandler });

export class SoundTap {
    constructor(audioHandler) {
        this.audio = audioHandler ?? null;
        this.heard = [];
        this._replaying = false;
        this._depth = 0;
        this._stopped = false;
        this._restore = [];

        WORLD_SOUND_HANDLERS.forEach((name, h) => {
            const handler = this.audio?.[name];
            if (!handler || typeof handler !== 'object') return;
            ACTIONS.forEach((action, a) => {
                const original = handler[action];
                if (typeof original !== 'function') return;
                const hadOwn = isOwn(handler, action);
                const tap = this;
                const tapped = function (...args) {
                    // enemies without a sound ask for one by no name every frame
                    const named = action === 'stopAllSounds' || typeof args[0] === 'string';
                    if (named && !tap._stopped && !tap._replaying && tap._depth === 0) tap._note(h, a, args);
                    tap._depth++;
                    try {
                        return original.apply(this, args);
                    } finally {
                        tap._depth--;
                    }
                };
                handler[action] = tapped;
                this._restore.push(() => {
                    if (handler[action] !== tapped) return;
                    if (hadOwn) handler[action] = original;
                    else delete handler[action];
                });
            });
        });
    }

    // Each distinct note once, at its last place: a sound asked for every frame goes once a message,
    // and play-then-stop keeps its order.
    take() {
        if (!this.heard.length) return null;
        const heard = this.heard;
        this.heard = [];
        const last = new Map();
        heard.forEach((note, i) => last.set(JSON.stringify(note), i));
        const notes = heard.filter((note, i) => last.get(JSON.stringify(note)) === i);
        return notes.slice(-MAX_SOUNDS_PER_MESSAGE);
    }

    play(notes) {
        if (!Array.isArray(notes)) return;
        this._replaying = true;
        try {
            for (const note of notes.slice(-MAX_SOUNDS_PER_MESSAGE)) {
                if (!Array.isArray(note)) continue;
                const [h, a, ...args] = note;
                const handler = Number.isInteger(h) ? this.audio?.[WORLD_SOUND_HANDLERS[h]] : null;
                const action = Number.isInteger(a) ? ACTIONS[a] : null;
                if (!handler || !action || typeof handler[action] !== 'function') continue;
                const call = checkedArguments(action, args, handler);
                if (!call) continue;
                try {
                    handler[action](...call);
                } catch (error) {
                    console.error(error);
                }
            }
        } finally {
            this._replaying = false;
        }
    }

    stop() {
        this._stopped = true;
        for (const restore of this._restore.splice(0)) restore();
        this.heard.length = 0;
    }

    _note(h, a, args) {
        const note = [h, a];
        for (const value of args) note.push(sendable(value));
        while (note.length > 2 && note[note.length - 1] === null) note.pop();
        this.heard.push(note);
        if (this.heard.length > MAX_HEARD) this.heard.splice(0, this.heard.length - MAX_HEARD);
    }
}

function sendable(value) {
    if (value === undefined || value === null) return null;
    if (typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    if (typeof value === 'object' && Number.isFinite(value.playbackRate)) return { playbackRate: value.playbackRate };
    return null;
}

function checkedArguments(action, args, handler) {
    if (action === 'stopAllSounds') return [];
    const [name] = args;
    if (typeof name !== 'string' || !isOwn(handler.soundsMapping ?? {}, name)) return null;
    if (action === 'stopSound') return [name];
    if (action === 'fadeOutAndStop') {
        const duration = Number.isFinite(args[1]) ? Math.min(Math.max(args[1], 0), MAX_FADE_MS) : undefined;
        return duration === undefined ? [name] : [name, duration];
    }
    const rate = args[3]?.playbackRate;
    const options = Number.isFinite(rate) ? { playbackRate: Math.min(Math.max(rate, 0.25), 4) } : {};
    return [name, args[1] === true, args[2] === true, options];
}
