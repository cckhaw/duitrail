import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;
const { parseFund, fundLedger, fundLine, updateFundEntry, removeFundEntry, addFundEntry, fundGroup } = await import('../lib/fund.ts');
const { createUser, ingest } = await import('../lib/core.ts');

// Made-up figures in the same shapes as real household fund messages, older lines repeated each time.
const m1 = `Balance as at 31 Oct 2026= RM1000 - RM100 tuition = RM900

Balance as at 1 Nov 2026 = RM900 - RM300 = RM600

Balance as at 1 Nov = RM600 - RM20 petrol ativa - RM10 breakfast = RM570

Balance as at 6 Nov 2026 + RM500 rental = RM1070

Balance as at 13 Nov 2026 = RM1070 - RM70 water leakage =
RM1000`;
const m2 = `Balance as at 13 Nov 2026 = RM1070 - RM70 water leakage = RM1000

Balance as at 5 Dec 2026 = RM1000 - RM40 petrol - RM60 add maths and acc tuition = RM900`;
const m3 = `Balance as at 13 Nov 2026 = RM1070 - RM70 water leakage = RM1000

Balance as at 6 Dec 2026 = RM1000 - RM40 petrol - RM60 add maths and acc tuition = RM900

Balance as at 22 Dec 2026 = RM900 - RM50 breakkie = RM550`;

test('fund: reads every line shape', () => {
  const l = parseFund(m1, new Date('2026-12-22T01:00:00Z'));
  assert.equal(l.length, 5);
  assert.deepEqual(l[0], { date: '2026-10-31', priorCents: 100000, items: [{ c: -10000, l: 'tuition' }], balanceCents: 90000, line: l[0].line });
  assert.deepEqual(l[1].items, [{ c: -30000, l: '' }]);
  assert.equal(l[2].date, '2026-11-01'); // no year: taken from the line before
  assert.deepEqual(l[2].items.map((i) => i.l), ['petrol ativa', 'breakfast']);
  assert.deepEqual([l[3].priorCents, l[3].items, l[3].balanceCents], [null, [{ c: 50000, l: 'rental' }], 107000]);
  assert.equal(l[4].balanceCents, 100000); // balance wrapped onto the next line
});

test('fund: missing years across new year and from today', () => {
  const l = parseFund('Balance as at 30 Dec 2026 = RM10 - RM1 a = RM9\nBalance as at 2 Jan = RM9 - RM1 b-c = RM8');
  assert.deepEqual(l.map((x) => x.date), ['2026-12-30', '2027-01-02']);
  assert.equal(l[1].items[0].l, 'b-c');
  assert.equal(parseFund('Balance as at 15 Dec = RM9 - RM1 a = RM8', new Date('2027-01-05T00:00:00Z'))[0].date, '2026-12-15');
});

test('fund: repeats count once, corrected dates move, wrong sums are flagged', async () => {
  const u = (await createUser('Fund', 'fund@example.com', 'a long password'))!;
  const now = new Date('2026-12-22T01:00:00Z');
  assert.match((await ingest(u, { body: m1 }, now)).message, /read 5 lines, 5 new\./);
  assert.match((await ingest(u, { body: m2 }, now)).message, /read 2 lines, 1 new, 1 already recorded\./);
  const r = await ingest(u, { body: m3 }, now);
  assert.equal(r.status, 'saved');
  assert.match(r.message, /read 3 lines, 1 new, 2 already recorded\. Balance RM550\.00, but the sums give RM850\.00\. Check 2026-12-22: RM900\.00 − RM50\.00 is RM850\.00, not RM550\.00\./);
  assert.equal((await ingest(u, { body: m3 }, now)).status, 'duplicate');

  const { rows, balanceCents, sumsCents } = await fundLedger(u);
  assert.equal(rows.length, 7);
  assert.deepEqual(rows.map((x) => x.date).slice(-2), ['2026-12-06', '2026-12-22']);
  assert.deepEqual([balanceCents, sumsCents], [55000, 85000]);
  assert.deepEqual(rows[1].problems, ['One amount has no label.']);
  assert.deepEqual(rows.filter((x) => x.problems.length).map((x) => x.date), ['2026-11-01', '2026-12-22']);

  // She fixes the wrong balance: the entry is corrected, not added again.
  await ingest(u, { body: m3.replace('= RM550', '= RM850') }, now);
  const after = await fundLedger(u);
  assert.deepEqual([after.rows.length, after.balanceCents, after.sumsCents], [7, 85000, 85000]);
  // A second rental line with no starting figure is a new entry.
  assert.match((await ingest(u, { body: 'Balance as at 1 Jan 2027 + RM500 rental = RM1350' }, now)).message, /read 1 line, 1 new\./);
});

test('fund: other dash characters count as minus, and unreadable lines are reported', async () => {
  const skipped: string[] = [];
  const l = parseFund('Balance as at 2 Dec 2026 = RM100 \u2013 RM30 petrol \u2212 RM20 food = RM50\nBalance as at 3 Dec 2026 = RM50 minus 10 = RM40', new Date(), skipped);
  assert.deepEqual(l[0].items, [{ c: -3000, l: 'petrol' }, { c: -2000, l: 'food' }]);
  assert.deepEqual(skipped, ['Balance as at 3 Dec 2026 = RM50 minus 10 = RM40']);
  const u = (await createUser('Fund2', 'fund2@example.com', 'a long password'))!;
  const r = await ingest(u, { body: 'Balance as at 3 Dec 2026 = RM50 minus 10 = RM40' });
  assert.equal(r.status, 'unrecognised');
  assert.match(r.message, /no "Balance as at" line could be read\. 1 could not be read/);
});

test('fund: your edits and removals stand when the line is shared again', async () => {
  const u = (await createUser('Fund3', 'fund3@example.com', 'a long password'))!;
  const msg = 'Balance as at 7 Dec 2026 = RM822 + RM700 rental = RM1522\n\nBalance as at 22 Dec 2026 = RM1522 - RM40 breakkie = RM1122';
  await ingest(u, { body: msg });
  let { rows } = await fundLedger(u);
  assert.equal(fundLine(rows[1]), 'Balance as at 22 Dec 2026 = RM1522 - RM40 breakkie = RM1122');
  assert.equal(fundLine({ date: '2026-11-06', priorCents: null, items: [{ c: 80050, l: '' }], balanceCents: 188050 }), 'Balance as at 6 Nov 2026 + RM800.50 = RM1880.50');

  assert.equal(await updateFundEntry(u, rows[1].id, 'not a fund line'), false);
  assert.equal(await updateFundEntry(u, rows[1].id, 'Balance as at 21 Dec 2026 = RM1522 - RM40 breakfast = RM1482'), true);
  await removeFundEntry(u, rows[0].id);
  const r = await ingest(u, { body: msg });
  assert.match(r.message, /read 2 lines, 0 new, 2 already recorded/);
  ({ rows } = await fundLedger(u));
  assert.deepEqual(rows.map((x) => [x.date, x.items[0].l, x.balanceCents, x.edited, x.problems]), [['2026-12-21', 'breakfast', 148200, true, []]]);
});

test('fund: an entry added by hand starts from the balance before it and is not doubled by a later share', async () => {
  const u = (await createUser('Fund4', 'fund4@example.com', 'a long password'))!;
  assert.equal(await addFundEntry(u, { date: '2026-12-01', cents: 50000, label: 'top up' }), 'added'); // empty fund: starts at zero
  await ingest(u, { body: 'Balance as at 2 Dec 2026 = RM500 - RM40 petrol = RM460' });
  assert.equal(await addFundEntry(u, { date: '2026-12-23', cents: -5000, label: 'groceries' }), 'added');
  assert.equal(await addFundEntry(u, { date: 'soon', cents: -5000, label: 'x' }), 'invalid');
  assert.equal(await addFundEntry(u, { date: '2026-12-24', cents: 0, label: 'x' }), 'invalid');

  // Her later message has the same step, with other wording: already recorded, and your entry stays.
  const r = await ingest(u, { body: 'Balance as at 23 Dec 2026 = RM460 - RM50 groceries at Lotus = RM410' });
  assert.match(r.message, /read 1 line, 0 new, 1 already recorded/);
  const { rows, balanceCents, sumsCents } = await fundLedger(u);
  assert.deepEqual(rows.map((x) => [x.date, x.items[0].l, x.priorCents, x.balanceCents, x.problems]), [
    ['2026-12-01', 'top up', null, 50000, []],
    ['2026-12-02', 'petrol', 50000, 46000, []],
    ['2026-12-23', 'groceries', 46000, 41000, []],
  ]);
  assert.deepEqual([balanceCents, sumsCents], [41000, 41000]);
});

test('fund: groups by day, week from Monday, and month', () => {
  assert.deepEqual(fundGroup('2026-12-22', 'day'), { key: '2026-12-22', label: '22 Dec 2026' });
  assert.deepEqual(fundGroup('2026-12-22', 'month'), { key: '2026-12', label: 'Dec 2026' });
  assert.deepEqual(fundGroup('2026-12-22', 'week'), { key: '2026-12-21', label: 'Week of 21 Dec 2026' }); // a Tuesday
  assert.deepEqual(fundGroup('2026-12-20', 'week'), { key: '2026-12-14', label: 'Week of 14 Dec 2026' }); // a Sunday
  assert.equal(fundGroup('2027-01-01', 'week').key, '2026-12-28');
});
