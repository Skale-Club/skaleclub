/** Convert the board's legacy fit ratio to the per-side percentage XYFlow expects. */
export function viewportPadding(ratio: number): `${number}%` {
  return `${(50 * ratio) / (1 + ratio)}%`;
}
