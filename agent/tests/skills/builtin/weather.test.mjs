// The weather ability: which place was meant, which day, units, and plain errors. The weather service is a fake.
// Run: npm test -- builtin/weather
import assert from 'node:assert/strict';
import { checkDraw } from '../../../src/screen/draw.mjs';
import { iconOf, otherPlaces, pickDay, skill, unitsFor } from '../../../src/skills/builtin/weather.mjs';

const place = (name, admin1, country, country_code, population) => ({ name, admin1, country, country_code, population, latitude: 10.5, longitude: 20.25 });
const LONDON = [place('London', 'England', 'United Kingdom', 'GB', 8961989), place('London', 'Ontario', 'Canada', 'CA', 422324), place('Londonderry', 'Northern Ireland', 'United Kingdom', 'GB', 83652)];
const SPRINGFIELD = [place('Springfield', 'Missouri', 'United States', 'US', 170188), place('Springfield', 'Illinois', 'United States', 'US', 114394)];
const days = ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28', '2026-12-29']; // a Tuesday first
const row = (v) => days.map((_, i) => v + i);
const forecast = () => ({
  current: { time: '2026-12-22T14:15', temperature_2m: 6.7, apparent_temperature: 3.7, relative_humidity_2m: 81, weather_code: 3, wind_speed_10m: 9.7 },
  daily: { time: days, weather_code: [51, 3, 63, 0, 95, 71, 45, 123], temperature_2m_max: row(12.4), temperature_2m_min: row(5.6), precipitation_sum: row(0.5), precipitation_probability_max: row(10), wind_speed_10m_max: row(18.4), sunrise: days.map((d) => `${d}T08:04`), sunset: days.map((d) => `${d}T15:54`) },
});

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
function fake({ places = LONDON, weather = forecast(), status = 200 } = {}) {
  const urls = [];
  const env = {
    now: () => Date.UTC(2026, 11, 22, 14), userName: 'Sam',
    fetch: async (u) => {
      const url = new URL(u);
      urls.push(url);
      if (url.hostname === 'geocoding-api.open-meteo.com') { const r = typeof places === 'function' ? places(url.searchParams.get('name')) : places; return json(r ? { results: r } : {}); }
      assert.equal(url.hostname, 'api.open-meteo.com');
      return json(weather, status);
    },
  };
  return { env, urls };
}

// Now and today, with the place it matched and where the figures come from.
{
  const { env, urls } = fake();
  const out = await skill.execute({ place: ' London ' }, env);
  assert.match(out, /London, England, United Kingdom/); assert.match(out, /Now: overcast, 7°C, feels like 4°C/);
  assert.match(out, /Tuesday 2026-12-22 \(today\): light drizzle, 6 to 12°C/); assert.match(out, /10% chance of rain or snow, 0.5 mm expected/); assert.match(out, /18 mph/);
  assert.match(out, /Open-Meteo/); assert.doesNotMatch(out, /Ontario/, 'a far smaller namesake is no doubt');
  assert.equal(urls[0].searchParams.get('name'), 'London');
  assert.equal(urls[1].searchParams.get('latitude'), '10.5'); assert.equal(urls[1].searchParams.get('wind_speed_unit'), 'mph'); assert.equal(urls[1].searchParams.get('temperature_unit'), 'celsius');
  assert.ok(!urls.join(' ').includes('Sam'));
}
// Another day: that day only, in the place's own calendar.
{
  const { env } = fake();
  const out = await skill.execute({ place: 'London', day: 'Friday' }, env);
  assert.match(out, /Friday 2026-12-25: clear sky, 9 to 15°C/); assert.doesNotMatch(out, /Now:|2026-12-24/);
  assert.match(await skill.execute({ place: 'London', day: 'tomorrow' }, env), /Wednesday 2026-12-23 \(tomorrow\): overcast/);
  const week = await skill.execute({ place: 'London', day: 'week' }, env);
  for (const d of days) assert.ok(week.includes(d), d);
  assert.match(week, /Tuesday 2026-12-29: 13 to 19°C/, 'an unknown code is left out, not guessed');
}
// More than one place with the name: said, with the others.
{
  const { env, urls } = fake({ places: SPRINGFIELD });
  const out = await skill.execute({ place: 'Springfield' }, env);
  assert.match(out, /Springfield, Missouri, United States/); assert.match(out, /Springfield, Illinois, United States/); assert.match(out, /°F/); assert.match(out, /mph/);
  assert.equal(urls[1].searchParams.get('temperature_unit'), 'fahrenheit'); assert.equal(urls[1].searchParams.get('precipitation_unit'), 'inch');
  assert.match(await skill.execute({ place: 'Springfield', units: 'metric' }, env), /7°C.*km\/h/s);
}
// Not found: helpful, and never another place instead.
await assert.rejects(skill.execute({ place: 'Qwxzzyv' }, fake({ places: null }).env), /couldn't find.*Qwxzzyv.*spelling/s);
{
  const { env, urls } = fake({ places: (n) => (n.includes(',') ? null : SPRINGFIELD) });
  await assert.rejects(skill.execute({ place: 'Springfield, Illinoise' }, env), /Springfield, Missouri, United States; Springfield, Illinois/);
  assert.equal(urls.length, 2, 'looked for the name alone, but asked for no forecast');
}
await assert.rejects(skill.execute({ place: ' x ' }, fake().env), /which place/i);
// The service is down, busy, or answers something else.
await assert.rejects(skill.execute({ place: 'London' }, { ...fake().env, fetch: async () => { throw new TypeError('fetch failed'); } }), /weather service.*internet/i);
await assert.rejects(skill.execute({ place: 'London' }, { ...fake().env, fetch: async () => { throw new Error('Blocked for safety: no'); } }), /Blocked for safety/);
await assert.rejects(skill.execute({ place: 'London' }, fake({ status: 429 }).env), /busy/);
await assert.rejects(skill.execute({ place: 'London' }, fake({ status: 500 }).env), /weather service/);
await assert.rejects(skill.execute({ place: 'London' }, { ...fake().env, fetch: async () => new Response('<html>') }), /weather service/);
await assert.rejects(skill.execute({ place: 'London' }, fake({ weather: { daily: { time: ['x'] } } }).env), /weather service/);
await assert.rejects(skill.execute({ place: 'London' }, fake({ places: [{ name: 'London' }] }).env), /couldn't find/);
{ const w = forecast(); w.daily.temperature_2m_max[0] = null; await assert.rejects(skill.execute({ place: 'London' }, fake({ weather: w }).env), /no forecast/i); }

// Which day.
assert.deepEqual(pickDay(undefined, days), [0]); assert.deepEqual(pickDay('Today', days), [0]); assert.deepEqual(pickDay('tomorrow', days), [1]);
assert.deepEqual(pickDay('tuesday', days), [0]); assert.deepEqual(pickDay('Mon', days), [6]); assert.deepEqual(pickDay('2026-12-29', days), [7]);
assert.throws(() => pickDay('2026-12-21', days), /past/); assert.throws(() => pickDay('2027-01-15', days), /2026-12-29/);
assert.throws(() => pickDay('2026-02-31', days), /isn't a date/); assert.throws(() => pickDay('someday', days), /tomorrow/);

// Units a place uses.
assert.equal(unitsFor('US').temp, 'fahrenheit'); assert.equal(unitsFor('FR').wind, 'kmh'); assert.equal(unitsFor('GB').wind, 'mph');
assert.equal(unitsFor('US', 'metric').temp, 'celsius'); assert.equal(unitsFor('FR', 'imperial').rain, 'inch');
assert.deepEqual(otherPlaces(LONDON), []); assert.equal(otherPlaces(SPRINGFIELD).length, 1);

assert.equal(skill.risk, 'read'); assert.deepEqual(skill.activity({}), ['Checking the weather', 'Checked the weather']);
assert.ok(skill.parameters.safeParse({ place: 'Rome' }).success); assert.ok(!skill.parameters.safeParse({}).success);
// The card: every figure comes from the service, not the model, and the words stay as they were.
{
  const w = forecast(), at = days.flatMap((d) => [...Array(24)].map((_, h) => `${d}T${String(h).padStart(2, '0')}:00`));
  w.hourly = { time: at, temperature_2m: at.map((_, i) => i / 10), weather_code: at.map(() => 61), precipitation_probability: at.map(() => 40), is_day: at.map((_, i) => (i % 24 > 7 && i % 24 < 17 ? 1 : 0)) };
  const ask = async (args, shown = true) => { const cards = [], f = fake({ weather: w }); f.env.show = async (c) => { cards.push(c); return shown; }; return { out: await skill.execute(args, f.env), card: cards[0], n: cards.length }; };
  const week = await ask({ place: 'London', day: 'week' });
  assert.equal(week.n, 1); assert.equal(week.card.kind, 'weather'); assert.match(week.card.title, /London, England/); assert.equal(week.card.source, 'Open-Meteo');
  assert.deepEqual(week.card.days.map((d) => d.name), ['Today', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue']);
  assert.deepEqual(week.card.days.map((d) => d.icon), ['drizzle', 'cloud', 'rain', 'clear', 'storm', 'snow', 'fog', 'cloud']);
  assert.deepEqual([week.card.days[0].lo, week.card.days[0].hi, week.card.days[1].rain], [6, 12, 11]);
  assert.equal(week.card.now.temp, 7); assert.deepEqual(week.card.hours.slice(0, 2).map((h) => h.at), ['Now', '16:00']); assert.equal(week.card.hours[0].temp, 7, 'the first hour says what the big figure says');
  assert.match(week.out, /on their screen now/); assert.match(week.out, /Tuesday 2026-12-22/, 'the words are still there to answer from');
  // One day: its own hours, no week, and nothing about now.
  const fri = await ask({ place: 'London', day: 'Friday' });
  assert.equal(fri.card.when, 'Friday'); assert.equal(fri.card.now.temp, null); assert.equal(fri.card.days.length, 0); assert.equal(fri.card.hours[0].at, '06:00'); assert.equal(fri.card.hours[0].temp, 8);
  // It didn't come up, or there's no screen: the model isn't told it did.
  assert.doesNotMatch((await ask({ place: 'London' }, false)).out, /on their screen/); assert.doesNotMatch(await skill.execute({ place: 'London' }, fake({ weather: w }).env), /on their screen/);
  // No hours from the service: still a card. A code nobody knows: a plain cloud.
  delete w.hourly; assert.deepEqual((await ask({ place: 'London' })).card.hours, []); assert.equal(iconOf(undefined), 'cloud'); assert.equal(iconOf(66), 'sleet');
  // The model can't draw one with figures of its own.
  const beats = (m) => [{ say: 'x', marks: [m] }];
  assert.match(checkDraw({ beats: beats({ kind: 'weather', title: 'Paris' }) }).join(' '), /only drawn by the weather tool/);
  assert.deepEqual(checkDraw({ beats: beats(week.card) }), []);
}
// Through the real tools to the overlay: one card, with the service's figures. Not for a background agent or the phone.
{
  const { createTools } = await import('../../../src/core/tools.mjs'), noop = () => {}, real = globalThis.fetch;
  globalThis.fetch = fake().env.fetch;
  try {
    for (const cards of [true, false]) {
      const drawn = [], made = createTools({
        allowActions: () => true, ask: async () => false, openUrl: noop, onCommitments: noop, showList: noop, fmtWhen: String, commitmentsText: () => '', userName: 'Test', cards: () => cards,
        ui: (m) => { if (m.e?.type === 'draw') { drawn.push(m.e); setImmediate(() => made.ink.started(m.e.id, m.e.seg)); } },
      });
      const r = await made.tools.find((t) => t.name === skill.name).execute({ place: 'London', day: 'week' }, { toolCallId: 'w1' }), said = typeof r === 'string' ? r : JSON.stringify(r);
      assert.equal(drawn.length, cards ? 1 : 0); assert.equal(/on their screen now/.test(said), cards); assert.match(said, /Open-Meteo/);
      if (cards) { const m = drawn[0].beats[0].marks[0]; assert.equal(m.kind, 'weather'); assert.equal(m.days.length, 8); assert.equal(m.now.temp, 7); assert.ok(m.part, 'it can be closed like any card'); }
    }
  } finally { globalThis.fetch = real; }
}
console.log('weather skill ok');
