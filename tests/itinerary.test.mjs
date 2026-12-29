import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const {days, places, foods, branches} = JSON.parse(await readFile(
  new URL('../public/data/itinerary.json', import.meta.url), 'utf8'
));

test('eight day trip retains the flight anchors, lake and hotel sequence', () => {
  assert.deepEqual(days.map(d => d.date), ['1/28','1/29','1/30','1/31','2/1','2/2','2/3','2/4','2/5']);
  assert.match(days[1].subtitle, /HX692.*09:10.*15:00/);
  assert.match(days[8].subtitle, /HX693.*16:00.*21:20/);
  assert.equal(days[4].defaultBranch, 'lake');
  assert.ok(branches.lake.some(s => s.place === 'lake'));
  assert.equal(days[5].stops.at(-1).place, 'takimoto');
  assert.equal(days[6].stops.at(-1).place, 'hotel');
});

test('mobile inserts keep existing numeric record IDs separate and place references valid', () => {
  for (const day of days) {
    const stops = day.id === 'd4' ? branches.lake : day.stops;
    const extra = Object.values(day.insert || {}).flat();
    const ids = new Set();
    for (const index of Object.keys(day.insert || {})) assert.ok(+index >= 0 && +index <= stops.length);
    for (const step of extra) {
      assert.match(step.key, /^[a-z]+$/);
      assert.ok(!ids.has(step.key));
      ids.add(step.key);
    }
    for (const s of [...stops, ...extra, ...(day.id === 'd4' ? branches.city : [])]) {
      if (s.place) assert.ok(places[s.place]?.query, s.place);
      for (const choice of s.choices || []) assert.ok(foods[choice]?.query, choice);
    }
  }
});
