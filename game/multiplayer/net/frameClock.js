// The time of the frame being drawn. performance.now() moves 0 to 15 ms within a frame, and a Firedog
// moves a fixed step each frame, so the other player's Firedog stutters unless stamped in frame time.
export function frameNow() {
    const time = globalThis.document?.timeline?.currentTime;
    if (typeof time === 'number' && Number.isFinite(time)) return time;
    return globalThis.performance?.now?.() ?? Date.now();
}
