// The weather ability: which place was meant, which day, units, and plain errors. The weather service is a fake.
// Run: npm test -- builtin/weather
import assert from 'node:assert/strict';
import { otherPlaces, pickDay, skill, unitsFor } from '../../../src/skills/builtin/weather.mjs';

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
console.log('weather skill ok');
