/** A curve through the points that never overshoots them. */
export function smooth(points: ReadonlyArray<readonly [number, number]>): string {
  if (points.length < 2) return points.map(([x, y]) => `M${x - 3} ${y}h6`).join('');
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / Math.max(1, x - points[i][0]));
  const at = points.map((_, i) => (i === 0 ? slope[0] : i === points.length - 1 ? slope[i - 1] : slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return points.slice(1).reduce((path, [x, y], i) => { const [px, py] = points[i], third = (x - px) / 3; return `${path}C${px + third} ${py + at[i] * third} ${x - third} ${y - at[i + 1] * third} ${x} ${y}`; }, `M${points[0][0]} ${points[0][1]}`);
}
