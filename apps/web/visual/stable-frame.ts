/** Capture two consecutive byte-identical screenshots; never choose a convenient frame. */
export async function stableFrame(capture: (remainingMs: number) => Promise<Buffer>, options: { timeoutMs?: number; now?: () => number; maxSamples?: number } = {}): Promise<Buffer> {
  const now = options.now ?? (() => performance.now());
  const deadline = now() + (options.timeoutMs ?? 5000);
  const maxSamples = options.maxSamples ?? 20;
  let previous: Buffer | undefined;
  for (let sample = 0; sample < maxSamples; sample++) {
    const remaining = Math.floor(deadline - now());
    if (remaining <= 0) break;
    const frame = await capture(remaining);
    if (now() > deadline) break;
    if (previous?.equals(frame)) return frame;
    previous = frame;
  }
  throw new Error("Visual capture did not reach two consecutive identical frames within the bounded timeout");
}