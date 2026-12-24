import test from 'node:test';
import assert from 'node:assert/strict';
import { searchStations, fetchRandomStation, confirmUnavailable, stationPlaying, temporarilyUnavailable } from '../src/services/radioApi.js';

test('excluye fallos explícitos antes de deduplicar y vuelve a incluir recuperadas', async t => {
  const create = (name, lastcheckok) => ({ name, url: 'https://example.invalid/' + name, lastcheckok });
  let rows = [create('offline', 0), create('down', '0'), create('radio', false),
    create('Radio', 1), create('unknown', undefined)];
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(new URL(url).searchParams.get('hidebroken'), 'true');
    return Response.json(rows);
  });
  const found = await searchStations({});
  assert.deepEqual(found.stations.map(s => s.name), ['Radio', 'unknown']);
  assert.equal(found.rawCount, rows.length);
  rows = [create('offline', 1), create('down', 0)];
  assert.equal((await fetchRandomStation({})).name, 'offline');
});

test('solo 404 y 410 tras un fallo ocultan la URL temporalmente', async t => {
  const station = { url: 'https://example.invalid/test' };
  let status;
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(options.method, 'HEAD');
    if (!status) throw new TypeError('CORS');
    return { status };
  });
  for (status of [0, 200, 403, 405, 429, 503]) {
    assert.equal(await confirmUnavailable(station), false);
  }
  t.mock.timers.enable({ apis: ['Date'], now: 10000 });
  status = 404;
  assert.equal(await confirmUnavailable(station), true);
  assert.equal(temporarilyUnavailable(station), true);
  t.mock.timers.tick(900001);
  assert.equal(temporarilyUnavailable(station), false);
  status = 410;
  assert.equal(await confirmUnavailable(station), true);
  stationPlaying(station);
  assert.equal(temporarilyUnavailable(station), false);
});
