/**
 * Resolves React Server Component (Flight) lazy references ($L<id>, $1, etc.)
 * across parsed Flight stream records with cycle protection and element unwrapping.
 */

const REF_REGEX = /^(?:\$L?|@)([0-9a-f]+)$/i;

/**
 * Builds a record map from parsed Flight stream records.
 * @param {Array<{id: string|null, type: string, value: any}>} records
 * @returns {Map<string, any>}
 */
export function buildRecordMap(records) {
  const map = new Map();
  if (!Array.isArray(records)) return map;

  for (const record of records) {
    if (record && record.id !== null && record.id !== undefined) {
      map.set(String(record.id).toLowerCase(), record.value);
    }
  }
  return map;
}

/**
 * Resolves references within a value graph using the provided record map.
 * @param {any} root
 * @param {Map<string, any>} recordMap
 * @param {Set<string>} [visited]
 * @param {number} [maxDepth=64]
 * @returns {any}
 */
export function resolveReferences(root, recordMap, visited = new Set(), maxDepth = 64) {
  if (maxDepth <= 0) return root;
  if (root === null || root === undefined) return root;

  // Check if root itself is a reference string (e.g. "$L1", "$a", "@2")
  if (typeof root === 'string') {
    const match = REF_REGEX.exec(root.trim());
    if (match) {
      const targetId = match[1].toLowerCase();
      if (recordMap.has(targetId)) {
        if (visited.has(targetId)) {
          // Circular reference detected; return placeholder or null to avoid infinite loop
          return { $ref: targetId, $circular: true };
        }
        const nextVisited = new Set(visited);
        nextVisited.add(targetId);
        const resolvedValue = recordMap.get(targetId);
        return resolveReferences(resolvedValue, recordMap, nextVisited, maxDepth - 1);
      }
    }
    return root;
  }

  if (Array.isArray(root)) {
    return root.map((item) => resolveReferences(item, recordMap, visited, maxDepth - 1));
  }

  if (typeof root === 'object') {
    const result = {};
    for (const [key, val] of Object.entries(root)) {
      result[key] = resolveReferences(val, recordMap, visited, maxDepth - 1);
    }
    return result;
  }

  return root;
}

/**
 * Resolves all records in a parsed Flight stream.
 * @param {Array<{id: string|null, type: string, value: any}>} records
 * @returns {Array<{id: string|null, type: string, value: any}>}
 */
export function resolveFlightStream(records) {
  if (!Array.isArray(records)) return [];
  const recordMap = buildRecordMap(records);

  return records.map((record) => ({
    ...record,
    value: resolveReferences(record.value, recordMap, new Set(record.id ? [String(record.id).toLowerCase()] : []))
  }));
}

/**
 * Traverses a resolved object tree and collects all nodes matching a predicate.
 * @param {any} root
 * @param {(node: any) => boolean} predicate
 * @param {number} [maxDepth=64]
 * @returns {any[]}
 */
export function findNodes(root, predicate, maxDepth = 64) {
  const matches = [];
  const visited = new Set();

  function walk(node, depth) {
    if (depth <= 0 || node === null || node === undefined) return;
    if (typeof node === 'object') {
      if (visited.has(node)) return;
      visited.add(node);
    }

    if (predicate(node)) {
      matches.push(node);
    }

    if (Array.isArray(node)) {
      for (const item of node) {
        walk(item, depth - 1);
      }
    } else if (typeof node === 'object') {
      for (const value of Object.values(node)) {
        walk(value, depth - 1);
      }
    }
  }

  walk(root, maxDepth);
  return matches;
}

/**
 * Finds the first node matching a predicate in a tree.
 * @param {any} root
 * @param {(node: any) => boolean} predicate
 * @returns {any|null}
 */
export function findFirstNode(root, predicate) {
  const nodes = findNodes(root, predicate);
  return nodes.length > 0 ? nodes[0] : null;
}

const IGNORED_PROP_KEYS = new Set([
  'componentKey',
  'componentId',
  'id',
  'type',
  'parentSpanId',
  'sduiid',
  '$type',
  'templateId',
  'viewName',
  'trackingId',
  'urn'
]);

/**
 * Collects all user-visible strings/texts from an SDUI or React component node.
 * @param {any} node
 * @returns {string[]}
 */
export function collectTextStrings(node) {
  const texts = [];
  const visited = new Set();

  function walk(current, parentKey) {
    if (current === null || current === undefined) return;
    if (typeof current === 'object') {
      if (visited.has(current)) return;
      visited.add(current);
    }

    if (typeof current === 'string') {
      const trimmed = current.trim();
      if (
        trimmed.length > 0 &&
        !trimmed.startsWith('$') &&
        !trimmed.startsWith('@') &&
        !trimmed.startsWith('com.linkedin.') &&
        !trimmed.startsWith('urn:li:') &&
        (!parentKey || !IGNORED_PROP_KEYS.has(parentKey))
      ) {
        texts.push(trimmed);
      }
      return;
    }

    if (Array.isArray(current)) {
      for (const item of current) {
        walk(item, parentKey);
      }
      return;
    }

    if (typeof current === 'object') {
      if (typeof current.text === 'string') {
        walk(current.text, 'text');
      } else {
        for (const [key, value] of Object.entries(current)) {
          walk(value, key);
        }
      }
    }
  }

  walk(node, null);
  return texts;
}
