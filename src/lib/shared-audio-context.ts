/**
 * Ref-counted singleton AudioContext shared across SoundManager and WeaponAudio.
 * Prevents duplicate browser audio graphs and protects against hitting the
 * per-tab AudioContext ceiling (~6 in Safari/Chrome) across repeated matches.
 */

let sharedCtx: AudioContext | null = null;
let refCount = 0;

export function acquireSharedAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!sharedCtx || sharedCtx.state === "closed") {
    const AC = (window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!AC) return null;
    sharedCtx = new AC();
    refCount = 0;
  }
  refCount++;
  return sharedCtx;
}

export function releaseSharedAudioContext(ctx: AudioContext | null): void {
  if (!ctx || ctx !== sharedCtx) return;
  refCount = Math.max(0, refCount - 1);
  if (refCount === 0) {
    const closing = sharedCtx;
    sharedCtx = null;
    if (closing.state !== "closed") {
      void closing.close().catch(() => {});
    }
  }
}

export function sharedAudioContextRefCount(): number {
  return refCount;
}
