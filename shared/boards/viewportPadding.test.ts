import assert from 'node:assert/strict';
import test from 'node:test';
import { getViewportForBounds } from '@xyflow/react';
import { viewportPadding } from '../../client/src/features/boards/engine/viewportPadding.js';

test('board framing preserves the legacy proportional margins on each axis', () => {
  const bounds = { x: 30, y: -20, width: 500, height: 300 };

  for (const [width, height] of [[640, 360], [390, 844], [1440, 900]]) {
    for (const ratio of [0, 0.06, 0.12, 0.14, 0.2]) {
      const previousPadding = (size: number) => Math.floor((size - size / (1 + ratio)) / 2);
      const viewport = getViewportForBounds(bounds, width, height, 0.05, 4, viewportPadding(ratio));
      const expected = getViewportForBounds(bounds, width, height, 0.05, 4, {
        x: previousPadding(width),
        y: previousPadding(height),
      });

      assert.deepEqual(viewport, expected, `${width}×${height} at fit ratio ${ratio}`);
    }
  }
});
