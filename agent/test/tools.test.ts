import { test } from 'node:test';
import assert from 'node:assert/strict';
import { minStay, stayRate, todayInIndia } from '../src/rates.ts';
import { checkAvailability } from '../src/tools/availability.ts';
import { createBookingRequest, indianMobile } from '../src/tools/booking.ts';
import { handToTeam } from '../src/tools/handoff.ts';
import { runTool } from '../src/tools/index.ts';
import type { TurnState } from '../src/tools/types.ts';
import { NOW, fakeDeps, villageCalendar } from './fixtures.ts';

const turn = (over: Partial<TurnState> = {}): TurnState => ({
  site: 'village',
  actions: [],
  requestsSaved: 0,
  ...over,
});

test('dates: today is taken in India', () => {
  assert.equal(todayInIndia(NOW), '2026-12-01');
  assert.equal(todayInIndia(new Date('2026-12-01T19:00:00Z')), '2026-12-02'); // 00:30 next day in India
});

test('stay rate: sums nights, sold out, fewest left, minimum stay (as the /book page)', () => {
  const cal = villageCalendar();
  assert.equal(Object.keys(cal.days).includes('not-a-date'), false);
  const s = stayRate(cal, 'cottage', '2026-12-24', '2026-12-26');
  assert.deepEqual(
    [s.total, s.flat, s.fewestLeft, s.soldOutDates.length, s.minStay],
    [13000, true, 1, 0, null],
  );
  const ac = stayRate(cal, 'cottage-ac', '2026-12-24', '2026-12-26');
  assert.deepEqual(ac.soldOutDates, ['2026-12-24']);
  assert.deepEqual(minStay(cal, '2026-12-24', '2026-12-25'), { need: 2, date: '2026-12-24' });
  const plain = stayRate(cal, 'floor-t1', '2026-12-10', '2026-12-13');
  assert.deepEqual([plain.total, plain.fewestLeft], [7500, null]);
});

test('check_availability: free rooms, prices and book buttons', async () => {
  const t = turn();
  const r = (await checkAvailability(
    { check_in: '2026-12-24', check_out: '2026-12-26', adults: 2 },
    fakeDeps(),
    t,
  )) as any;
  assert.equal(r.nights, 2);
  const cottage = r.room_types.find((g: any) => g.kind === 'Cottage');
  assert.equal(cottage.available, true);
  assert.equal(cottage.price_for_stay, 13000);
  assert.equal(cottage.rooms_left, 1);
  assert.equal(cottage.rooms.length, 4);
  assert.equal(cottage.type_id, 'cottage');
  assert.deepEqual(cottage.rooms[0], { room_slug: 'shal-shanti', name: '01 · Shal Shanti' });
  const ac = r.room_types.find((g: any) => g.kind === 'Cottage (AC)');
  assert.equal(ac.available, false);
  assert.deepEqual(ac.sold_out_nights, ['2026-12-24']);
  assert.ok(t.actions.length >= 1 && t.actions.length <= 3);
  assert.equal(t.actions[0]!.url, '/book?room=shal-shanti&in=2026-12-24&out=2026-12-26');
  assert.match(t.actions[0]!.label, /Cottage: 4 to choose from/);
});

test('check_availability: minimum stay blocks a 1-night Christmas Eve stay', async () => {
  const r = (await checkAvailability(
    { check_in: '2026-12-24', check_out: '2026-12-25' },
    fakeDeps(),
    turn(),
  )) as any;
  assert.equal(r.nothing_free, true);
  assert.deepEqual(r.room_types[0].min_stay, { nights_needed: 2, because_of_night: '2026-12-24' });
});

test('check_availability: bad dates are explained, not guessed', async () => {
  const d = fakeDeps();
  assert.match(
    (await checkAvailability({ check_in: '2026-11-20', check_out: '2026-11-22' }, d, turn()))
      .error as string,
    /past/,
  );
  assert.match(
    (await checkAvailability({ check_in: '2026-12-10', check_out: '2026-12-10' }, d, turn()))
      .error as string,
    /after/,
  );
  assert.match(
    (await checkAvailability({ check_in: '10/12/2026', check_out: '12/12/2026' }, d, turn()))
      .error as string,
    /YYYY-MM-DD/,
  );
  const none = fakeDeps({ loadRates: async () => null });
  assert.match(
    (await checkAvailability({ check_in: '2026-12-10', check_out: '2026-12-11' }, none, turn()))
      .error as string,
    /not available/,
  );
});

test('check_availability: the other property links to its own site', async () => {
  const t = turn();
  const r = (await checkAvailability(
    { check_in: '2026-12-10', check_out: '2026-12-11', property: 'resort' },
    fakeDeps({
      loadRates: async () => ({
        base: { 'double-bedded': { rate: 1600 } },
        days: {},
        minNights: {},
      }),
    }),
    t,
  )) as any;
  assert.equal(r.property, 'Chamtaburu Eco Resort');
  assert.ok(t.actions.every((a) => a.url.startsWith('https://resort.chamtaburu.in/book?')));
});

test('phone numbers: Indian mobiles only, as firestore.rules', () => {
  assert.equal(indianMobile('98765 43210'), '919876543210');
  assert.equal(indianMobile('+91 98765-43210'), '919876543210');
  assert.equal(indianMobile('098765 43210'), '919876543210');
  assert.equal(indianMobile('12345 67890'), null);
  assert.equal(indianMobile('9876'), null);
});

const goodRequest = {
  rooms: [{ room_slug: 'shal-shanti', quantity: 1 }],
  check_in: '2026-12-24',
  check_out: '2026-12-26',
  adults: 2,
  children: 1,
  name: '  Ananya   Roy ',
  whatsapp_number: '98765 43210',
  note: 'Arriving late',
  extras: ['meals', 'pickup-purulia', 'not-an-extra'],
  guest_confirmed: true,
};

test('create_booking_request: saves in the website shape and alerts', async () => {
  const d = fakeDeps();
  const t = turn();
  const r = (await createBookingRequest(goodRequest, d, t)) as any;
  assert.equal(r.saved, true);
  assert.equal(r.request_code, 'R6X6K2');
  assert.equal(t.requestsSaved, 1);
  assert.deepEqual(d.alerted, ['R6X6K2']);
  const doc = d.saved[0]!;
  assert.deepEqual(
    {
      p: doc.p,
      room: doc.room,
      ci: doc.ci,
      co: doc.co,
      a: doc.a,
      k: doc.k,
      name: doc.name,
      phone: doc.phone,
      src: doc.src,
      status: doc.status,
      est: doc.est,
    },
    {
      p: 'village',
      room: 'shal-shanti',
      ci: '2026-12-24',
      co: '2026-12-26',
      a: 2,
      k: 1,
      name: 'Ananya Roy',
      phone: '919876543210',
      src: 'chat',
      status: 'new',
      est: 13000,
    },
  );
  assert.deepEqual(doc.extras, ['meals', 'pickup-purulia']);
  assert.deepEqual(doc.items, [{ room: 'shal-shanti', name: '01 · Shal Shanti', q: 1, ac: false }]);
});

test('create_booking_request: refuses without a yes, twice, or with bad details', async () => {
  const d = fakeDeps();
  assert.equal(
    (await createBookingRequest({ ...goodRequest, guest_confirmed: false }, d, turn())).saved,
    false,
  );
  assert.equal(
    (await createBookingRequest(goodRequest, d, turn({ requestsSaved: 1 }))).saved,
    false,
  );
  assert.equal(
    (await createBookingRequest({ ...goodRequest, whatsapp_number: '12345' }, d, turn())).saved,
    false,
  );
  assert.equal(
    (
      await createBookingRequest(
        { ...goodRequest, rooms: [{ room_slug: 'penthouse', quantity: 1 }] },
        d,
        turn(),
      )
    ).saved,
    false,
  );
  assert.equal(
    (
      await createBookingRequest(
        { ...goodRequest, rooms: [{ room_slug: 'shal-shanti', quantity: 2 }] },
        d,
        turn(),
      )
    ).saved,
    false,
  );
  assert.equal(d.saved.length, 0);
});

test('create_booking_request: "any non-AC cottage" books the kind and says so', async () => {
  const d = fakeDeps();
  const r = (await createBookingRequest(
    { ...goodRequest, rooms: [{ room_slug: 'cottage', quantity: 2 }], note: '' },
    d,
    turn(),
  )) as any;
  assert.equal(r.saved, true);
  const doc = d.saved[0]!;
  assert.deepEqual(
    doc.items.map((i) => [i.room, i.q]),
    [
      ['shal-shanti', 1],
      ['pahari-chaya', 1],
    ],
  );
  assert.equal(doc.est, 26000);
  assert.equal(doc.note, 'Guest is happy with any 2 × cottage.');
  const bad = await createBookingRequest(
    { ...goodRequest, rooms: [{ room_slug: '01 · Shal Shanti', quantity: 1 }] },
    d,
    turn(),
  );
  assert.match(bad.error as string, /shal-shanti.*cottage-ac/);
});

test('create_booking_request: a failed alert still saves', async () => {
  const d = fakeDeps({
    notifyRequest: async () => {
      throw new Error('offline');
    },
  });
  assert.equal((await createBookingRequest(goodRequest, d, turn())).saved, true);
});

test('hand_to_team: a WhatsApp button with the summary typed in, and a call button', async () => {
  const t = turn({ site: 'resort' });
  await handToTeam({ summary: "I'd like a cake for an anniversary on 24 Dec." }, fakeDeps(), t);
  await handToTeam({ summary: 'again' }, fakeDeps(), t);
  assert.deepEqual(
    t.actions.map((a) => a.type),
    ['call', 'whatsapp'],
  );
  const call = t.actions[0]!;
  assert.match(call.url, /^tel:\+91\d{10}$/);
  assert.match(call.label, /^Call \+91[\d ]+$/);
  const url = new URL(t.actions[1]!.url);
  assert.equal(url.host, 'wa.me');
  assert.match(url.searchParams.get('text')!, /Chamtaburu Eco Resort.*anniversary/);
});

test('runTool: unknown tools and crashes become readable errors', async () => {
  assert.match((await runTool('drop_tables', {}, fakeDeps(), turn())).error as string, /no tool/);
  const broken = fakeDeps({
    loadRates: async () => {
      throw new Error('boom');
    },
  });
  assert.match(
    (
      await runTool(
        'check_availability',
        { check_in: '2026-12-10', check_out: '2026-12-11' },
        broken,
        turn(),
      )
    ).error as string,
    /did not work/,
  );
});
