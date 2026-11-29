import type { Sensitivity } from '@gogoharmoniyo/hgp';
import { expectedIoi, RingDetector, type MotionSample, type RingContext, type RingDetectorParams, type StrikeEvent } from '@gogoharmoniyo/sensing/ring-detector';

export type Variant = 'before' | Sensitivity;

export function detectWithContext(samples: readonly MotionSample[], params: Partial<RingDetectorParams>, ctxAt: ((t: number) => RingContext) | null): StrikeEvent[] {
  const d = new RingDetector(params);
  const out: StrikeEvent[] = [];
  let lastCtx = -Infinity;
  for (const s of samples) {
    // The controller refreshes context about every 50 ms.
    if (ctxAt && s.t - lastCtx >= 50) {
      d.setContext(ctxAt(s.t));
      lastCtx = s.t;
    }
    const e = d.push(s);
    if (e) out.push(e);
  }
  return out;
}

export function cueContext(v: Variant, notes: readonly number[]): ((t: number) => RingContext) | null {
  if (v === 'before') return null;
  return (t) => ({ sensitivity: v, ioiMs: expectedIoi(notes, t) });
}
