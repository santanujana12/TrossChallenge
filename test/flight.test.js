import assert from 'node:assert/strict';
import test from 'node:test';
import {
  componentNameFromRequestUrl,
  decodeFlightDataUrl,
  findComponentNames,
  parseFlightStream
} from '../src/linkedin/flight.js';

test('decodes a DevTools binary-response data URL', () => {
  const stream = '1:I["module",[],"default"]\n0:["$","div",null,{"componentKey":"com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity"}]';
  const dataUrl = `data:application/octet-stream;base64,${Buffer.from(stream).toString('base64')}`;
  assert.equal(decodeFlightDataUrl(dataUrl), stream);
});

test('parses module and model Flight records', () => {
  const records = parseFlightStream('1:I["module",[],"default"]\n0:["$","div",null,{"componentKey":"com.linkedin.sdui.generated.profile.dsl.impl.profileCardsExperienceOnly"}]');
  assert.equal(records[0].type, 'module');
  assert.equal(records[1].type, 'model');
  assert.deepEqual(findComponentNames(records), ['com.linkedin.sdui.generated.profile.dsl.impl.profileCardsExperienceOnly']);
});

test('reads the requested SDUI component without exposing other query values', () => {
  const url = 'https://www.linkedin.com/flagship-web/rsc-action/actions/component?componentId=com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity&sduiid=volatile';
  assert.equal(componentNameFromRequestUrl(url), 'com.linkedin.sdui.generated.profile.dsl.impl.profileCardsAboveActivity');
});
