// Smooth playback of the other player's Firedog: shown delayMs in the past, sliding between snapshots.
// The clock gap is learnt from the quickest arrival. Off where it aims, playback runs a little fast
// or slow rather than jumping. waitFor holds it back, so the host's Firedog never shows ahead of its world.

import { frameNow as defaultFrameNow } from './frameClock.js';

export const PLAYBACK_DELAY_MS = 100;
export const CLOCK_WINDOW_MS = 3000;
export const TELEPORT_DISTANCE = 300;
export const STALE_EVENT_MS = 500;
export const MAX_SNAPSHOTS = 120;
export const CATCH_UP_MS = 250; // playback runs at 1 + off / CATCH_UP_MS, within MAX_SLOW and MAX_FAST
export const MAX_FAST = 0.5;
export const MAX_SLOW = 0.25;
export const SNAP_MS = 1000;
export const WAIT_FOR_MS = 150;

const defaultNow = () => globalThis.performance?.now?.() ?? Date.now();

export class SnapshotBuffer {
    constructor({
        lerpIndices = [],
        delayMs = PLAYBACK_DELAY_MS,
        now = defaultNow,
        frameNow = defaultFrameNow,
        waitFor = null,
        keepEvent = null,
    } = {}) {
        this.lerpIndices = lerpIndices;
        this.delayMs = delayMs;
        this.now = now;
        this.frameNow = frameNow;
        this.waitFor = waitFor;
        this.keepEvent = keepEvent;
        this.reset();
    }

    reset() {
        this.snapshots = [];
        this.arrivals = [];
        this.clockGap = null; // local time minus sender time, for the quickest arrival
        this.lastT = -Infinity;
        this.playhead = null; // on the sender's clock
        this.lastFrame = null;
    }

    get size() {
        return this.snapshots.length;
    }

    push(message) {
        const t = message?.t;
        if (typeof t !== 'number' || !Number.isFinite(t) || t <= this.lastT) return false;
        this.lastT = t;

        const at = this.now();
        this.arrivals.push({ at, gap: at - t });
        while (this.arrivals.length > 1 && at - this.arrivals[0].at > CLOCK_WINDOW_MS) this.arrivals.shift();
        this.clockGap = Math.min(...this.arrivals.map((arrival) => arrival.gap));

        const spawn = Number.isInteger(message.i) ? message.i : null;
        this.snapshots.push({ t, values: message.s ?? [], events: message.e ?? [], spawn, played: false });
        if (this.snapshots.length > MAX_SNAPSHOTS) {
            const dropped = this.snapshots.shift();
            // events that must happen go with the next snapshot
            const lasting = !dropped.played && this.keepEvent ? dropped.events.filter(this.keepEvent) : [];
            if (lasting.length) this.snapshots[0].events = [...lasting, ...this.snapshots[0].events];
        }
        return true;
    }

    playbackTime(frame = this.frameNow()) {
        return frame - this.clockGap - this.delayMs;
    }

    sample() {
        const list = this.snapshots;
        if (!list.length) return null;

        const { time, aim } = this._movePlayhead(list[list.length - 1].t);

        let i = 0;
        while (i + 1 < list.length && list[i + 1].t <= time) i++;
        const from = list[i];
        const to = list[i + 1] ?? null;

        let values = from.values;
        if (to && time > from.t && !this._jumps(from.values, to.values)) {
            const alpha = (time - from.t) / (to.t - from.t);
            values = from.values.slice();
            for (const index of this.lerpIndices) {
                const a = from.values[index];
                const b = to.values[index];
                if (typeof a === 'number' && typeof b === 'number') values[index] = a + (b - a) * alpha;
            }
        }

        const events = [];
        for (const snapshot of list) {
            if (snapshot.t > time) break;
            if (snapshot.played) continue;
            snapshot.played = true;
            // how late is measured from where playback aims, not where it waits
            if (aim - snapshot.t <= STALE_EVENT_MS) events.push(...snapshot.events);
            else if (this.keepEvent) events.push(...snapshot.events.filter(this.keepEvent));
        }

        if (i > 0) list.splice(0, i);

        return { values, events, spawn: from.spawn };
    }

    _movePlayhead(newest) {
        const frame = this.frameNow();
        const aim = this.playbackTime(frame);
        let head;
        if (this.playhead === null || Math.abs(aim - this.playhead) > SNAP_MS) {
            head = aim;
        } else {
            const elapsed = Math.max(0, frame - this.lastFrame);
            const behind = aim - (this.playhead + elapsed);
            const rate = 1 + Math.max(-MAX_SLOW, Math.min(MAX_FAST, behind / CATCH_UP_MS));
            head = this.playhead + elapsed * rate;
            if (behind > 0) head = Math.min(head, aim);
        }
        this.playhead = Math.min(head, this._limit(newest));
        this.lastFrame = frame;
        return { time: this.playhead, aim };
    }

    _limit(newest) {
        const other = this.waitFor?.();
        if (typeof other !== 'number' || !Number.isFinite(other)) return newest;
        return Math.min(newest, Math.max(other, newest - WAIT_FOR_MS));
    }

    _jumps(a, b) {
        return this.lerpIndices.some((index) =>
            typeof a[index] === 'number' && typeof b[index] === 'number' &&
            Math.abs(b[index] - a[index]) > TELEPORT_DISTANCE);
    }
}
