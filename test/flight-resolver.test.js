import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRecordMap,
  collectTextStrings,
  findFirstNode,
  findNodes,
  resolveFlightStream,
  resolveReferences
} from '../src/linkedin/flight-resolver.js';

test('builds a record map by id', () => {
  const records = [
    { id: '1', type: 'model', value: { title: 'Engineer' } },
    { id: '2', type: 'model', value: { company: 'Tech Inc' } }
  ];
  const map = buildRecordMap(records);
  assert.equal(map.size, 2);
  assert.deepEqual(map.get('1'), { title: 'Engineer' });
  assert.deepEqual(map.get('2'), { company: 'Tech Inc' });
});

test('resolves single and nested $L<id> references', () => {
  const recordMap = new Map([
    ['1', { name: 'Alice', role: '$L2' }],
    ['2', { title: 'Principal Architect', company: '$L3' }],
    ['3', { name: 'Acme Corp', location: 'San Francisco, CA' }]
  ]);

  const resolved = resolveReferences('$L1', recordMap);
  assert.deepEqual(resolved, {
    name: 'Alice',
    role: {
      title: 'Principal Architect',
      company: {
        name: 'Acme Corp',
        location: 'San Francisco, CA'
      }
    }
  });
});

test('handles cyclic references gracefully without infinite recursion', () => {
  const recordMap = new Map([
    ['1', { name: 'Node 1', child: '$L2' }],
    ['2', { name: 'Node 2', child: '$L1' }]
  ]);

  const resolved = resolveReferences('$L1', recordMap);
  assert.equal(resolved.name, 'Node 1');
  assert.equal(resolved.child.name, 'Node 2');
  assert.equal(resolved.child.child.$circular, true);
});

test('resolves complete flight stream records', () => {
  const records = [
    { id: '0', type: 'model', value: { profile: '$L1' } },
    { id: '1', type: 'model', value: { firstName: 'Satya', lastName: 'Nadella' } }
  ];

  const resolved = resolveFlightStream(records);
  assert.deepEqual(resolved[0].value, {
    profile: {
      firstName: 'Satya',
      lastName: 'Nadella'
    }
  });
});

test('findNodes and collectTextStrings correctly extract nested texts', () => {
  const tree = {
    header: {
      title: { text: 'Satya Nadella' },
      headline: 'Chairman and CEO at Microsoft'
    },
    items: [
      { text: 'Redmond, WA' },
      { details: ['About this profile', 'Contact info'] }
    ]
  };

  const texts = collectTextStrings(tree);
  assert.ok(texts.includes('Satya Nadella'));
  assert.ok(texts.includes('Chairman and CEO at Microsoft'));
  assert.ok(texts.includes('Redmond, WA'));
  assert.ok(texts.includes('About this profile'));
});
