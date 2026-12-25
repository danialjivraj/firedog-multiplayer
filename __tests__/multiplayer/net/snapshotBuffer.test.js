import {
    MAX_FAST,
    MAX_SLOW,
    MAX_SNAPSHOTS,
    PLAYBACK_DELAY_MS,
    SNAP_MS,
    STALE_EVENT_MS,
    SnapshotBuffer,
    TELEPORT_DISTANCE,
    WAIT_FOR_MS,
} from '../../../game/multiplayer/net/snapshotBuffer.js';

function makeBuffer(options = {}) {
    const clock = { now: 0 };
    const buffer = new SnapshotBuffer({ lerpIndices: [1, 2], now: () => clock.now, frameNow: () => clock.now, ...options });
    return { buffer, clock };
}

const snap = (t, x, y = 500, events) => (events ? { t, s: [1, x, y], e: events } : { t, s: [1, x, y] });

describe('SnapshotBuffer: playback', () => {
    it('has nothing to show before the first snapshot', () => {
        const { buffer } = makeBuffer();
        expect(buffer.sample()).toBeNull();
    });

    it('shows the other game a fixed delay behind, sliding between snapshots', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 30; buffer.push(snap(5000, 0));
        clock.now = 80; buffer.push(snap(5050, 100));
        clock.now = 130; buffer.push(snap(5100, 200));

        expect(buffer.sample().values).toEqual([1, 0, 500]);
        clock.now = 155;
        expect(buffer.sample().values[1]).toBeCloseTo(50);
        clock.now = 205;
        expect(buffer.sample().values[1]).toBeCloseTo(150);
    });

    it('waits at the last snapshot when they stop coming', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push(snap(0, 0));
        clock.now = 50; buffer.push(snap(50, 100));
        clock.now = 5000;
        expect(buffer.sample().values[1]).toBe(100);
    });

    it('holds the first snapshot until playback reaches it', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push(snap(0, 40));
        expect(buffer.sample().values[1]).toBe(40);
    });

    it('jumps instead of sliding when the Firedog was moved far (a restart, a boss fight)', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push(snap(0, 1500));
        clock.now = 50; buffer.push(snap(50, 1500 - TELEPORT_DISTANCE - 1));
        clock.now = 125;
        expect(buffer.sample().values[1]).toBe(1500);
        clock.now = 150;
        expect(buffer.sample().values[1]).toBe(1500 - TELEPORT_DISTANCE - 1);
    });

    it('only slides the values it is told to; the others switch over', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push({ t: 0, s: [1, 0, 500, 3] });
        clock.now = 50; buffer.push({ t: 50, s: [4, 100, 500, 7] });
        clock.now = 125;
        expect(buffer.sample().values).toEqual([1, 50, 500, 3]);
    });

    it('ignores repeats and snapshots older than the newest', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0;
        expect(buffer.push(snap(100, 1))).toBe(true);
        expect(buffer.push(snap(100, 2))).toBe(false);
        expect(buffer.push(snap(50, 3))).toBe(false);
        expect(buffer.push({ t: NaN, s: [] })).toBe(false);
        expect(buffer.push(null)).toBe(false);
        expect(buffer.size).toBe(1);
    });

    it('forgets snapshots it has played past', () => {
        const { buffer, clock } = makeBuffer();
        for (let i = 0; i < 20; i++) { clock.now = i * 50; buffer.push(snap(i * 50, i)); }
        buffer.sample();
        expect(buffer.size).toBeLessThanOrEqual(4);
    });
});

describe('SnapshotBuffer: events', () => {
    it('come out when playback reaches their snapshot, once', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push(snap(0, 0));
        clock.now = 50; buffer.push(snap(50, 10, 500, [['bark']]));

        clock.now = 100;
        expect(buffer.sample().events).toEqual([]);
        clock.now = 150;
        expect(buffer.sample().events).toEqual([['bark']]);
        clock.now = 160;
        expect(buffer.sample().events).toEqual([]);
    });

    it('come out in order when several are due at once', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push(snap(0, 0, 500, [['fb', 1, 2, 1, 0]]));
        clock.now = 50; buffer.push(snap(50, 1, 500, [['bark'], ['fb', 3, 4, 0, 1]]));
        clock.now = 200;
        expect(buffer.sample().events).toEqual([['fb', 1, 2, 1, 0], ['bark'], ['fb', 3, 4, 0, 1]]);
    });

    it('are dropped rather than played long after (this game was paused, say)', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push(snap(0, 0, 500, [['bark']]));
        clock.now = PLAYBACK_DELAY_MS + STALE_EVENT_MS + 50;
        expect(buffer.sample().events).toEqual([]);
    });
});

describe('SnapshotBuffer: events that must happen however late (keepEvent)', () => {
    const lasting = (event) => event[0] === 'fbx';

    it('come out late rather than be dropped; the others are dropped as before', () => {
        const { buffer, clock } = makeBuffer({ keepEvent: lasting });
        clock.now = 0; buffer.push(snap(0, 0, 500, [['fb', 1, 2, 1, 0, 7], ['bark'], ['fbx', 7, 1]]));
        clock.now = PLAYBACK_DELAY_MS + STALE_EVENT_MS + 50;
        expect(buffer.sample().events).toEqual([['fbx', 7, 1]]);
        expect(buffer.sample().events).toEqual([]);
    });

    it('are not held back when on time: all come out, in order', () => {
        const { buffer, clock } = makeBuffer({ keepEvent: lasting });
        clock.now = 0; buffer.push(snap(0, 0, 500, [['fb', 1, 2, 1, 0, 7], ['fbx', 7, 1], ['bark']]));
        clock.now = PLAYBACK_DELAY_MS;
        expect(buffer.sample().events).toEqual([['fb', 1, 2, 1, 0, 7], ['fbx', 7, 1], ['bark']]);
    });

    it(`outlive a snapshot dropped unplayed when more than ${MAX_SNAPSHOTS} pile up (this game had stopped playing back)`, () => {
        const { buffer, clock } = makeBuffer({ keepEvent: lasting });
        buffer.push(snap(0, 0, 500, [['fb', 1, 2, 1, 0, 7], ['fbx', 7, 1]]));
        buffer.push(snap(50, 1, 500, [['fbx', 8, 3]]));
        for (let i = 2; i <= MAX_SNAPSHOTS + 1; i++) {
            clock.now = i * 50;
            buffer.push(snap(i * 50, i));
        }
        expect(buffer.size).toBe(MAX_SNAPSHOTS);
        expect(buffer.sample().events).toEqual([['fbx', 7, 1], ['fbx', 8, 3]]);
    });

    it('a buffer not told what lasts drops them all alike', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push(snap(0, 0, 500, [['fbx', 7, 1]]));
        clock.now = PLAYBACK_DELAY_MS + STALE_EVENT_MS + 50;
        expect(buffer.sample().events).toEqual([]);
    });
});

describe('SnapshotBuffer: which Firedog of the other game it shows (spawn)', () => {
    it("gives the number of the shown snapshot's Firedog; null when its message has none", () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push({ ...snap(0, 0), i: 3 });
        clock.now = 50; buffer.push({ ...snap(50, 10), i: 4 });
        clock.now = 60; buffer.push(snap(60, 20));
        clock.now = 100;
        expect(buffer.sample().spawn).toBe(3);
        clock.now = 150;
        expect(buffer.sample().spawn).toBe(4);
        clock.now = 160;
        expect(buffer.sample().spawn).toBeNull();
    });

    it('takes only whole numbers', () => {
        const { buffer, clock } = makeBuffer();
        clock.now = 0; buffer.push({ ...snap(0, 0), i: 'x' });
        clock.now = 100;
        expect(buffer.sample().spawn).toBeNull();
    });
});

function playOverNetwork({ delayMs, jitterMs = 0, spikeChance = 0, spikeMs = 0, seconds = 20, seed = 7 }) {
    let state = seed;
    const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };

    const clock = { now: 0 };
    const buffer = new SnapshotBuffer({ lerpIndices: [1, 2], now: () => clock.now, frameNow: () => clock.now });
    const senderStart = 123456;
    const speed = 0.3;

    const arrivals = [];
    let lastArrival = 0;
    for (let sent = 0; sent <= seconds * 1000; sent += 50) {
        let trip = delayMs + random() * jitterMs;
        if (random() < spikeChance) trip += spikeMs;
        const at = Math.max(sent + trip, lastArrival);
        lastArrival = at;
        arrivals.push({ at, message: snap(senderStart + sent, sent * speed) });
    }

    const frames = [];
    let next = 0;
    for (let now = 0; now <= seconds * 1000; now += 1000 / 60) {
        while (next < arrivals.length && arrivals[next].at <= now) {
            clock.now = arrivals[next].at;
            buffer.push(arrivals[next++].message);
        }
        clock.now = now;
        const sample = buffer.sample();
        if (sample) frames.push({ now, x: sample.values[1] });
    }
    return { frames, speed };
}

describe('SnapshotBuffer over a bad network', () => {
    it('150 ms each way with 40 ms of jitter: the Firedog moves smoothly, about 0.2 s behind', () => {
        const { frames, speed } = playOverNetwork({ delayMs: 150, jitterMs: 40 });
        const settled = frames.filter((f) => f.now > 4000);

        const steps = settled.slice(1).map((f, i) => f.x - settled[i].x);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps)).toBeLessThan(speed * (1000 / 60) * 2);

        const lag = settled.map((f) => f.now - f.x / speed);
        expect(Math.min(...lag)).toBeGreaterThan(150);
        expect(Math.max(...lag)).toBeLessThan(150 + 40 + PLAYBACK_DELAY_MS + 10);
    });

    it('with 2% of messages held back 200 ms (a resend), it waits briefly, then catches up without jumping', () => {
        const { frames, speed } = playOverNetwork({ delayMs: 150, jitterMs: 20, spikeChance: 0.02, spikeMs: 200, seconds: 30 });
        const settled = frames.filter((f) => f.now > 4000);
        const frameStep = speed * (1000 / 60);

        const steps = settled.slice(1).map((f, i) => f.x - settled[i].x);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
        expect(Math.max(...steps)).toBeLessThanOrEqual(frameStep * (1 + MAX_FAST) + 1e-6);

        const lag = settled.map((f) => f.now - f.x / speed);
        const usual = [...lag].sort((a, b) => a - b)[Math.floor(lag.length / 2)];
        const waitsEnd = [];
        for (let i = 1; i < steps.length; i++) if (steps[i - 1] === 0 && steps[i] > 0) waitsEnd.push(i);
        expect(waitsEnd.length).toBeGreaterThan(3);
        for (const end of waitsEnd) {
            if (settled[end].now + 1500 > settled.at(-1).now) continue;
            const back = lag.findIndex((l, k) => k > end && l <= usual + 10);
            expect(settled[back].now - settled[end].now).toBeLessThan(1500);
        }
    });

    it('on a quiet network it is only the playback delay behind', () => {
        const { frames, speed } = playOverNetwork({ delayMs: 5 });
        const settled = frames.filter((f) => f.now > 1000);
        const lag = settled.map((f) => f.now - f.x / speed);
        expect(Math.max(...lag)).toBeLessThan(5 + PLAYBACK_DELAY_MS + 1);
    });
});

function playFrames({ frameTimeStamps, seconds = 6, seed = 3 }) {
    let state = seed;
    const random = () => { state = (state * 1103515245 + 12345) % 2147483648; return state / 2147483648; };
    const FRAME = 1000 / 60;
    const STEP = 20;

    const clock = { now: 0, frame: 0 };
    const buffer = new SnapshotBuffer({
        lerpIndices: [1, 2],
        now: () => clock.now,
        frameNow: () => (frameTimeStamps ? clock.frame : clock.now),
    });

    const messages = [];
    const senderStart = 50000;
    let x = 0;
    for (let i = 1; i < seconds * 60; i++) {
        const frame = senderStart + i * FRAME;
        const runsAt = frame + random() * 15;
        if (i % 3 === 0) {
            const t = frameTimeStamps ? frame - FRAME : runsAt;
            messages.push({ at: runsAt - senderStart + 30, message: snap(t, x) });
        }
        x += STEP;
    }

    const steps = [];
    let last = null;
    let next = 0;
    for (let i = 1; i < seconds * 60; i++) {
        const frame = i * FRAME;
        const runsAt = frame + random() * 15;
        while (next < messages.length && messages[next].at <= runsAt) {
            clock.now = messages[next].at;
            buffer.push(messages[next++].message);
        }
        clock.now = runsAt;
        clock.frame = frame;
        const sample = buffer.sample();
        if (sample && frame > 1000) {
            if (last !== null) steps.push(sample.values[1] - last);
            last = sample.values[1];
        }
    }
    return { steps, STEP };
}

describe('SnapshotBuffer: stamped and played in frame time', () => {
    it('moves the Firedog the same step every frame, as its own game did', () => {
        const { steps, STEP } = playFrames({ frameTimeStamps: true });
        expect(steps.length).toBeGreaterThan(200);
        for (const step of steps) expect(Math.abs(step - STEP)).toBeLessThan(STEP * 0.02);
    });

    it('(the same run timed by when the code happens to run stutters: what frame time is for)', () => {
        const { steps, STEP } = playFrames({ frameTimeStamps: false });
        const worst = Math.max(...steps.map((step) => Math.abs(step - STEP)));
        expect(worst).toBeGreaterThan(STEP * 0.3);
    });

    it('times arrivals on its precise clock and samples on the frame clock', () => {
        const clock = { now: 0, frame: 0 };
        const buffer = new SnapshotBuffer({ lerpIndices: [1, 2], now: () => clock.now, frameNow: () => clock.frame });
        clock.now = 30; buffer.push(snap(5000, 0));
        clock.now = 80; buffer.push(snap(5050, 100));
        clock.now = 136;
        clock.frame = 130;
        expect(buffer.sample().values[1]).toBeCloseTo(0);
        clock.frame = 155;
        expect(buffer.sample().values[1]).toBeCloseTo(50);
    });
});

describe('SnapshotBuffer: easing instead of jumping', () => {
    const FRAME = 1000 / 60;
    const SPEED = 0.3;

    function play(buffer, clock, sent, { from, ms, trip }) {
        const shown = [];
        for (let now = from; now < from + ms; now += FRAME) {
            while (sent.next + trip(sent.next) <= now) {
                clock.now = sent.next + trip(sent.next);
                buffer.push(snap(sent.next, sent.next * SPEED));
                sent.next += 50;
            }
            clock.now = now;
            const sample = buffer.sample();
            if (sample) shown.push({ now, x: sample.values[1] });
        }
        return shown;
    }
    const stepsOf = (shown) => shown.slice(1).map((f, i) => f.x - shown[i].x);
    const behind = (f) => f.now - f.x / SPEED;

    it('when the clock gap is re-learnt (a quicker trip), it speeds up a little until it is there', () => {
        const { buffer, clock } = makeBuffer();
        const sent = { next: 0 };
        play(buffer, clock, sent, { from: 0, ms: 3000, trip: () => 80 });
        const shown = play(buffer, clock, sent, { from: 3000, ms: 2000, trip: () => 20 });

        const steps = stepsOf(shown);
        expect(Math.min(...steps)).toBeGreaterThan(0);
        expect(Math.max(...steps)).toBeLessThanOrEqual(SPEED * FRAME * (1 + MAX_FAST) + 1e-6);
        expect(Math.max(...steps)).toBeGreaterThan(SPEED * FRAME * 1.05);
        expect(behind(shown.at(-1))).toBeCloseTo(20 + PLAYBACK_DELAY_MS, 0);
    });

    it('when it finds itself ahead (its quickest trip left the window), it slows a little instead of stepping back', () => {
        const { buffer, clock } = makeBuffer();
        const sent = { next: 0 };
        const trip = (t) => (t === 1000 ? 10 : 60);
        play(buffer, clock, sent, { from: 0, ms: 3900, trip });
        const shown = play(buffer, clock, sent, { from: 3900, ms: 2000, trip });

        const steps = stepsOf(shown);
        expect(Math.min(...steps)).toBeGreaterThanOrEqual(SPEED * FRAME * (1 - MAX_SLOW) - 1e-6);
        expect(Math.min(...steps)).toBeLessThan(SPEED * FRAME * 0.95);
        expect(behind(shown.at(-1))).toBeCloseTo(60 + PLAYBACK_DELAY_MS, 0);
    });

    it('a long frame while catching up does not carry it past where it aims', () => {
        const { buffer, clock } = makeBuffer();
        const sent = { next: 0 };
        const trip = (t) => (t === 2000 ? 230 : 30);
        const shown = play(buffer, clock, sent, { from: 0, ms: 2240, trip });
        expect(behind(shown.at(-1))).toBeGreaterThan(30 + PLAYBACK_DELAY_MS + 100);

        const now = shown.at(-1).now + 400;
        while (sent.next + trip(sent.next) <= now) {
            clock.now = sent.next + trip(sent.next);
            buffer.push(snap(sent.next, sent.next * SPEED));
            sent.next += 50;
        }
        clock.now = now;
        const x = buffer.sample().values[1];
        expect(behind({ now, x })).toBeCloseTo(30 + PLAYBACK_DELAY_MS, 0);
    });

    it('when the other game sent nothing for a while (it was paused), it goes straight on, not fast through the gap', () => {
        const { buffer, clock } = makeBuffer();
        const sent = { next: 0 };
        play(buffer, clock, sent, { from: 0, ms: 1000, trip: () => 30 });
        sent.next += SNAP_MS * 3;
        const shown = play(buffer, clock, sent, { from: 1000, ms: SNAP_MS * 3 + 800, trip: () => 30 });

        expect(behind(shown.at(-1))).toBeCloseTo(30 + PLAYBACK_DELAY_MS, 0);
    });

    it('when this game drew nothing for a while (it was paused), it carries on from where it aims', () => {
        const { buffer, clock } = makeBuffer();
        const sent = { next: 0 };
        play(buffer, clock, sent, { from: 0, ms: 1000, trip: () => 30 });
        const resume = 1000 + SNAP_MS * 3;
        for (; sent.next + 30 <= resume; sent.next += 50) {
            clock.now = sent.next + 30;
            buffer.push(snap(sent.next, sent.next * SPEED));
        }
        clock.now = resume;
        expect(buffer.sample().values[1]).toBeCloseTo((resume - 30 - PLAYBACK_DELAY_MS) * SPEED);
    });
});

describe('SnapshotBuffer: waiting for something shown with it (the host world)', () => {
    function sending(upTo, options) {
        const made = makeBuffer(options);
        for (let t = 0; t <= upTo; t += 50) {
            made.clock.now = t + 30;
            made.buffer.push(snap(t, t));
        }
        return made;
    }

    it('goes no further than what it waits for, then catches up without jumping', () => {
        let world = 100;
        const { buffer, clock } = sending(150, { waitFor: () => world });
        clock.now = 280;
        expect(buffer.sample().values[1]).toBe(100);
        world = 150;
        clock.now = 296;
        expect(buffer.sample().values[1]).toBeCloseTo(100 + 16 * 1.2);
    });

    it(`waits at most ${WAIT_FOR_MS} ms behind the newest snapshot (the world stopped coming)`, () => {
        const { buffer, clock } = sending(500, { waitFor: () => 0 });
        clock.now = 630;
        expect(buffer.sample().values[1]).toBe(500 - WAIT_FOR_MS);
    });

    it('is not held back by nothing yet, or by something ahead of it', () => {
        for (const world of [null, undefined, NaN, 10000]) {
            const { buffer, clock } = sending(150, { waitFor: () => world });
            clock.now = 280;
            expect(buffer.sample().values[1]).toBe(150);
        }
    });
});
