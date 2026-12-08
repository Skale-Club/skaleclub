import test from 'node:test';
import assert from 'node:assert/strict';
import { canonicalLegacyContent } from '../lock.js';

const service = { title: 'Sample scope', description: 'Three pages', price: '$500', order: 0, features: ['Contact form'], reference: { url: 'https://example.test' } };

test('read-time service identity does not make a metadata-only save a locked content edit', () => {
  assert.equal(canonicalLegacyContent('estimate', [service]), canonicalLegacyContent('estimate', [{ ...service, trackingId: '00000000-0000-4000-8000-000000000001' }]));
});

test('the deck lock still detects visible fields, ordering and nested changes', () => {
  const original = canonicalLegacyContent('estimate', [service]);
  for (const changed of [{ ...service, price: '$600' }, { ...service, description: 'Six pages' }, { ...service, order: 1 }, { ...service, reference: { url: 'https://example.test/another' } }]) {
    assert.notEqual(canonicalLegacyContent('estimate', [changed]), original);
  }
  assert.notEqual(canonicalLegacyContent('estimate', [{ ...service, reference: { ...service.reference, trackingId: 'nested-data' } }]), original);
  assert.notEqual(canonicalLegacyContent('presentation', [service]), canonicalLegacyContent('presentation', [{ ...service, trackingId: 'presentation-data' }]));
});
