// The flight search ability: the dates are checked, the address is right, and the model is told where fares come from.
// The browser is a fake. Run: npm test -- builtin/flights
import assert from 'node:assert/strict';
import { checkDates, flightQuery, localDay, skill } from '../../../src/skills/builtin/flights.mjs';

const now = new Date(2026, 11, 22, 23, 30).getTime(); // late in the evening, the user's own time
const trip = { from: 'Paris', to: 'Tokyo', date: '2027-03-10' };
function fake() { const opened = []; return { opened, env: { now: () => now, open: async (t) => { opened.push(t); return 'Opened'; } } }; }
const search = async (args) => { const f = fake(); const out = await skill.execute(args, f.env); assert.equal(f.opened.length, 1); const u = new URL(f.opened[0]); assert.equal(u.origin + u.pathname, 'https://www.google.com/travel/flights'); return { out, q: u.searchParams.get('q') }; };

assert.equal(localDay(now), '2026-12-22');
{
  const { out, q } = await search(trip);
  assert.equal(q, 'Flights to Tokyo from Paris on 2027-03-10 one way');
  assert.match(out, /Paris to Tokyo/); assert.match(out, /read_window/); assert.match(out, /take_screenshot/); assert.match(out, /never make up/i); assert.match(out, /act_in_app/);
}
assert.equal((await search({ ...trip, return_date: '2027-03-17', passengers: 2, cabin: 'business' })).q, 'Flights to Tokyo from Paris on 2027-03-10 through 2027-03-17 business class 2 adults');
assert.equal((await search({ ...trip, from: 'São Paulo', to: ' new   york (JFK) & more ', cabin: 'premium economy' })).q, 'Flights to new york (JFK) more from São Paulo on 2027-03-10 one way', 'Google drops the whole search when it says premium economy');
assert.match((await search({ ...trip, cabin: 'premium economy' })).out ?? '', /change it to premium economy/);
assert.equal((await search({ ...trip, cabin: 'economy', passengers: 1 })).q, flightQuery(trip));

// Dates.
const no = async (args, why) => { const f = fake(); await assert.rejects(skill.execute({ ...trip, ...args }, f.env), why); assert.equal(f.opened.length, 0); };
await no({ date: '2026-12-21' }, /past/); await no({ date: '2027-02-30' }, /isn't a date/); await no({ date: 'tomorrow' }, /isn't a date/);
await no({ return_date: '2027-03-09' }, /before/); await no({ return_date: '2027-13-01' }, /isn't a date/);
await no({ from: ' ? ' }, /leaving from/i); await no({ to: '' }, /going to/i); await no({ to: 'PARIS' }, /same place/); await no({ passengers: 12 }, /1 to 9/);
checkDates('2026-12-22', '2026-12-22', '2026-12-22'); // today, and back the same day, is fine

assert.equal(skill.risk, 'change'); assert.match(skill.dryRun(trip), /^opened .*Paris to Tokyo/); assert.ok(skill.dryRun({}).startsWith('opened'));
assert.deepEqual(skill.activity(trip), ['Opening a flight search', 'Opened a flight search']);
assert.ok(skill.parameters.safeParse(trip).success); assert.ok(!skill.parameters.safeParse({ from: 'Paris' }).success);
console.log('flights skill ok');
