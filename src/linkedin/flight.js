const DATA_URL_PREFIX = 'data:application/octet-stream;base64,';

/**
 * Decodes the Base64 data URL produced by DevTools when copying a binary
 * LinkedIn SDUI response. This module deliberately does not persist payloads.
 */
export function decodeFlightDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(DATA_URL_PREFIX)) {
    throw new TypeError('Expected an application/octet-stream Base64 data URL.');
  }

  const encoded = dataUrl.slice(DATA_URL_PREFIX.length).trim();
  if (!encoded) {
    throw new TypeError('The response payload is empty.');
  }

  return Buffer.from(encoded, 'base64').toString('utf8');
}

/**
 * Parses React Flight's line-framed records. Module records (`I`) are retained
 * as metadata; JSON model records are parsed and can later be resolved by the
 * section mapper. Unknown record types are kept verbatim for forward
 * compatibility instead of being silently discarded.
 */
export function parseFlightStream(stream) {
  if (typeof stream !== 'string') {
    throw new TypeError('Flight stream must be a UTF-8 string.');
  }

  const records = [];
  for (const line of stream.split('\n')) {
    if (!line) continue;

    const match = /^([0-9a-f]+):(.*)$/i.exec(line);
    if (!match) {
      records.push({ id: null, type: 'unknown', raw: line });
      continue;
    }

    const [, id, payload] = match;
    if (payload.startsWith('I')) {
      records.push({ id, type: 'module', value: parseJson(payload.slice(1)), raw: payload });
      continue;
    }

    records.push({ id, type: 'model', value: parseJson(payload), raw: payload });
  }

  return records;
}

function parseJson(payload) {
  try {
    return JSON.parse(payload);
  } catch {
    return payload;
  }
}

export function componentNameFromRequestUrl(requestUrl) {
  const url = new URL(requestUrl);
  return url.searchParams.get('componentId');
}

/**
 * Finds all component identifiers present in Flight model records. It is a
 * structural diagnostic used to select the correct mapper without logging the
 * person's profile content.
 */
export function findComponentNames(records) {
  const names = new Set();
  const visit = (value) => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(/com\.linkedin\.[A-Za-z0-9_.-]+/g)) names.add(match[0]);
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value && typeof value === 'object') {
      Object.values(value).forEach(visit);
    }
  };

  records.forEach((record) => visit(record.value));
  return [...names].sort();
}
