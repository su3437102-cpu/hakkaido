import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const {days, places, foods, branches} = JSON.parse(await readFile(
  new URL('../public/data/itinerary.json', import.meta.url), 'utf8'
));

test('eight day trip retains the flight anchors, lake and hotel sequence', () => {
  assert.deepEqual(days.map(d => d.date), ['1/28','1/29','1/30','1/31','2/1','2/2','2/3','2/4','2/5']);
  assert.match(days[1].subtitle, /HX690.*08:30.*14:20/);
  assert.match(days[8].subtitle, /HX691.*15:20.*20:40/);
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

test('booked local times and three-hour check-in targets agree across the journey', () => {
  const [eve, out] = days;
  const back = days.at(-1);
  const airport = out.insert[0].find(s => s.key === 'hkg');
  assert.match(places[airport.place].query, /二號客運大樓/);
  assert.equal(airport.time, '05:30 香港');
  assert.equal(eve.stops.at(-1).time, '次日 ' + airport.time);
  assert.equal(out.insert[0].at(-1).time, '08:30 香港');
  assert.match(out.insert[0].at(-1).title, /HX690/);
  assert.equal(out.stops[0].time, '14:20–15:30 日本');
  assert.equal(back.stops[4].place, 'ctsintl');
  assert.equal(back.stops[4].time, '12:20 日本');
  assert.match(back.insert[6][0].title, /HX691/);
  assert.deepEqual(back.insert[6].map(s => s.time), ['15:20 日本','20:40 香港']);
  for (const day of [out, back]) {
    for (const step of [...day.stops, ...Object.values(day.insert).flat()]) {
      assert.match(step.time, / (香港|日本)$/);
    }
    assert.equal(day.planMap.length, day.stops.length + Object.values(day.insert).flat().length);
  }
});

test('flight summaries and handbook copies only refer to the booked flights', async () => {
  for (const file of ['public/data/itinerary.json', 'public/guide.html', 'tools/map-data.js',
                      'standalone/index.html', 'archive/original/index.html']) {
    const text = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    assert.deepEqual([...new Set(text.match(/HX\d{3}/g))].sort(), ['HX690', 'HX691'], file);
    assert.match(text, /HX690.{0,55}08:30.{0,55}14:20/, file);
    assert.match(text, /HX691.{0,55}15:20.{0,55}20:40/, file);
    assert.match(text, /05:30.{0,45}T2/, file);
  }
});

test('the online and offline preparation guides share the same checklist and chapter links', async () => {
  const read = file => readFile(new URL('../' + file, import.meta.url), 'utf8');
  const page = await read('public/prepare.html');
  assert.equal(page, await read('standalone/prepare.html'));
  for (const file of ['public/index.html','public/guide.html','standalone/index.html']) {
    assert.match(await read(file), /href="prepare.html"/);
  }
  const keys = [...page.matchAll(/data-key="([^"]+)"/g)].map(m => m[1]);
  assert.equal(keys.length, 60);
  assert.equal(new Set(keys).size, keys.length);
  for (let i = 0; i < 16; i++) assert.ok(keys.includes('hk-must-pack-' + i));
  for (const key of keys) assert.match(key, /^hk-(must-pack-\d+|prep-[a-z]+)$/);
  const chapters = [...page.matchAll(/<section id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(chapters.length, 12);
  for (const id of chapters) assert.ok(page.includes('href="#' + id + '"'));
  assert.match(page, /开始日选 1 月 31 日/);
  assert.match(page, /连续使用至 2 月 3 日/);
  assert.match(page, /HX690 香港 HKG/);
  assert.match(page, /HX691 新千岁 15:20/);
});

test('preparation links keep shopping separate from checkboxes and use direct official destinations', async () => {
  const page = await readFile(new URL('../public/prepare.html', import.meta.url), 'utf8');
  const links = [...page.matchAll(/<a\b([^>]*?)href="([^"]+)"([^>]*)>/g)];
  const targets = new Set([...page.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  const domains = new Set();
  for (const [, before, href, after] of links) {
    if (href.startsWith('#')) assert.ok(targets.has(href.slice(1)), href);
    if (!href.startsWith('https:')) continue;
    const url = new URL(href.replaceAll('&amp;', '&'));
    assert.match(after, /target="_blank" rel="noopener noreferrer"/);
    domains.add(url.hostname);
    if (before.includes('class="shop"')) {
      assert.equal(url.hostname, 'search.jd.com');
      assert.ok(url.searchParams.get('keyword')?.trim());
    }
  }
  for (const domain of ['www.12306.cn','www.eki-net.com','services.digital.go.jp',
                        'www.decathlon.co.uk','yaktrax.com','search.jd.com']) {
    assert.ok(domains.has(domain), domain);
  }
  for (const [label] of page.matchAll(/<label\b[\s\S]*?<\/label>/g)) {
    assert.doesNotMatch(label, /href="https:/);
  }
  for (const food of Object.values(foods)) assert.equal(new URL(food.source).protocol,'https:');
});

test('confirmed Sapporo nights and optional overnight storage agree on mobile and in the guides', async () => {
  assert.match(days[1].stops.find(s => s.place === 'hotel').note, /1 月 29 日 15:00 起入住，2 月 2 日 10:00 前退房，共 4 晚/);
  const drop = days[5].stops.find(s => s.luggage);
  const pickup = days[6].stops.find(s => s.luggage);
  assert.deepEqual([drop.place, drop.time, pickup.place, pickup.time], ['hotel','09:00','sapporo','13:00–14:00左右']);
  assert.match(drop.note, /12:00.*ヤマト運輸.*西通道北口.*1,000 日元.*2,000 日元.*未预约/);
  assert.match(pickup.note, /ヤマト運輸.*2\/3 19:30/);
  for (const file of ['public/prepare.html','public/guide.html','standalone/index.html','archive/original/index.html']) {
    const text = await readFile(new URL('../' + file, import.meta.url), 'utf8');
    for (const expected of ['1 月 29 日 15:00','2 月 2 日 10:00','共 4 晚','ヤマト運輸','09:00–19:30',
                            '2,000 日元','nd7027495c321','2026-2027_winter-only_luggage_storage_and_same-day_delivery_services/']) {
      assert.ok(text.includes(expected), file + ' missing ' + expected);
    }
    assert.ok(!/1月28日.*?から予約|1\/28[–—-]2\/2|首晚(?:需复核|未到)|寄存在札幌原酒店/.test(text), file);
  }
});
