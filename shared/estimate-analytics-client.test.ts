import test from 'node:test';
import assert from 'node:assert/strict';
import { AnalyticsQueue, ReadingClock, includeCanonicalOpen, projectAnalyticsPoint, selectAnalyticsCountingMode } from '../client/src/lib/estimate-analytics.js';
import type { EstimateAnalyticsEvent } from './estimate-analytics.js';

const event = (id: number): EstimateAnalyticsEvent => ({
  id: `00000000-0000-4000-8000-${String(id).padStart(12, '0')}`,
  type: 'open', offsetMs: 2000, slideKey: 'about', language: 'en', viewportWidth: 390, viewportHeight: 844,
});

test('one proposal mount never switches counters when a descriptor appears or disappears', () => {
  const legacy = selectAnalyticsCountingMode(null, 'first', false);
  assert.equal(selectAnalyticsCountingMode(legacy, 'first', true), legacy);
  const detailed = selectAnalyticsCountingMode(null, 'first', true);
  assert.equal(selectAnalyticsCountingMode(detailed, 'first', false), detailed);
  assert.equal(selectAnalyticsCountingMode(detailed, 'second', false).mode, 'legacy');
});

test('reading closes hidden and idle intervals before a new input, without crediting the gap', () => {
  const clock = new ReadingClock();
  assert.equal(clock.sample(0, true, 60_000), 0);
  assert.equal(clock.sample(10_000, false, 60_000), 10_000);
  assert.equal(clock.sample(40_000, true, 100_000), 0);
  assert.equal(clock.sample(150_000, true, 100_000), 60_000);
  assert.equal(clock.sample(150_000, true, 210_000), 0);
  assert.equal(clock.sample(151_000, true, 210_000), 1000);
});

test('a final beacon and a retried request keep identical IDs while later events stay queued', () => {
  const queue = new AnalyticsQueue();
  queue.push(event(1));
  const batch = queue.begin()!;
  batch.attempts++;
  queue.push(event(2));
  assert.equal(queue.begin(), batch);
  assert.deepEqual(queue.beaconEvents().flat().map(e => e.id), [event(1).id, event(2).id]);
  queue.acknowledge(batch);
  assert.deepEqual(queue.begin()?.events.map(e => e.id), [event(2).id]);
  queue.stop();
  queue.push(event(3));
  assert.equal(queue.size, 0);
  assert.equal(queue.begin(), null);
});

test('an offline visit cannot grow its queue indefinitely or produce over-size event batches', () => {
  const queue = new AnalyticsQueue();
  for (let i = 0; i < 300; i++) queue.push(event(i));
  assert.equal(queue.size, 200);
  assert.equal(queue.beaconEvents().length, 9);
  assert.ok(queue.beaconEvents().every(batch => batch.length <= 25));
  assert.equal(queue.beaconEvents()[0][0].id, event(0).id);
});

test('later independently delivered batches carry the identical canonical open without exceeding the envelope', () => {
  const open = event(1);
  const samples = Array.from({ length: 24 }, (_, index) => ({ ...event(index + 2), type: 'slide_enter' as const }));
  const carried = includeCanonicalOpen(samples, open);
  assert.equal(carried.length, 25);
  assert.equal(carried[0], open);
  assert.equal(includeCanonicalOpen(carried, open), carried);
});

test('click projection keeps document-relative coordinates when a snapshot is scaled', () => {
  assert.deepEqual(projectAnalyticsPoint({ xPct: 25, yPx: 400, contentHeight: 1000 }, 400, 500), { x: 100, y: 200 });
});
