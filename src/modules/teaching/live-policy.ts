/** Minutes of presence from provider intervals, ignoring superseded rows and merging overlaps (plenary + group). */
export function participationMinutes(
  intervals: { joined_at: string; left_at: string | null; superseded_by: string | null }[],
  now = Date.now(),
): number {
  const spans = intervals
    .filter((i) => !i.superseded_by)
    .map((i) => [new Date(i.joined_at).getTime(), i.left_at ? new Date(i.left_at).getTime() : now] as const)
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const [a, b] of spans) {
    if (cur && a <= cur[1]) cur[1] = Math.max(cur[1], b);
    else {
      if (cur) total += cur[1] - cur[0];
      cur = [a, b];
    }
  }
  if (cur) total += cur[1] - cur[0];
  return Math.round(total / 60_000);
}
