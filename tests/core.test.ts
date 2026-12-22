import { test } from 'node:test';
import assert from 'node:assert/strict';
process.env.PGLITE_DIR = 'memory://';
delete process.env.DATABASE_URL;
const { parseMessage } = await import('../lib/parsers.ts');
const { createUser, ingest, userForKey, createApiKey, updateTransaction } = await import('../lib/core.ts');
const { q } = await import('../lib/db.ts');
const { report } = await import('../lib/reports.ts');

const uob = (body: string) => parseMessage({ body }) as any;
const tng = (title: string, body: string) => parseMessage({ source: 'tng', title, body }) as any;

test('UOB: ignores the RM0 prefix and reads MYR amount, payee and time', () => {
  const r = uob('RM0 UOB: DuitNow QR was made fr yr A/C ***2045 for MYR 6.00 to RABIN MIAH on 05 DEC 2026 01:54PM.');
  assert.equal(r.amountCents, 600);
  assert.equal(r.merchant, 'RABIN MIAH');
  assert.equal(r.method, 'DuitNow QR');
  assert.equal(r.occurredAt.toISOString(), '2026-12-05T05:54:00.000Z');
});
test('UOB: FPX wording and payee with bank suffix', () => {
  const a = uob('RM0 UOB: FPX Payment for MYR 20.00 was made fr yr A/C ***2045 to PTPTN APPS PRIME on 01 Dec 2026 08:47AM.');
  assert.deepEqual([a.amountCents, a.merchant, a.method], [2000, 'PTPTN APPS PRIME', 'FPX']);
  const b = uob('RM0 UOB: DuitNow Pay-to-Account-Number was made fr yr A/C ***2045 for MYR 366.30 to PP RESIDENSI LAVEND, PBB A/C ***8129 on 03 Dec 2026 03:18PM.');
  assert.deepEqual([b.amountCents, b.merchant], [36630, 'PP RESIDENSI LAVEND']);
});
test('TnG: every notification shape in the screenshot', () => {
  const cases: [string, string, number, string][] = [
    ['Payment', 'You have paid RM0.90 for ZUSPRESSO (M) SDN BHD.', 90, 'ZUSPRESSO (M) SDN BHD'],
    ['DuitNow Payment', 'You have paid RM11.50 to HO POH YIN.', 1150, 'HO POH YIN'],
    ['Payment To: Sven Management Sdn...', 'Sven Management Sdn Bhd: RM4.00 has been deducted from your TNG eWallet. Merchant Reference No. T021191276226', 400, 'Sven Management Sdn Bhd'],
    ['Payment To: KLCCPM-CO...', 'KLCCPM-CONVEX KUALA LUMPUR: RM18.00 has been deducted from your TNG eWallet. Transaction Reference No. 356341390365733', 1800, 'KLCCPM-CONVEX KUALA LUMPUR'],
    ['Payment', 'You have paid RM32.97 at PINDUODUO', 3297, 'PINDUODUO'],
  ];
  for (const [t, b, cents, merchant] of cases) {
    const r = tng(t, b);
    assert.deepEqual([r.type, r.kind, r.amountCents, r.merchant], ['txn', 'spend', cents, merchant], b);
  }
  assert.deepEqual(tng("You've just earned 11 points!", "You've received 11 points from your transaction! Use them now to redeem great rewards."), { type: 'points', source: 'tng', points: 11 });
});
test('TnG: plain text with no source or title is still recognised', () => {
  const r: any = parseMessage({ body: 'You have paid RM6.50 to Kopi Corner.' });
  assert.equal(r.type, 'txn');
  assert.equal(r.source, 'tng');
  assert.equal(r.amountCents, 650);
});

test('TnG: title and body sent as one text do not repeat the merchant', () => {
  const t = 'Payment To: KLCCPM-CONVEX KUALA LUMPUR';
  const b = 'KLCCPM-CONVEX KUALA LUMPUR: RM18.00 has been deducted from your TNG eWallet.';
  for (const body of [`${t}\n${b}`, `${t} ${b}`, b]) {
    const r: any = parseMessage({ source: 'tng', body });
    assert.equal(r.merchant, 'KLCCPM-CONVEX KUALA LUMPUR');
    assert.equal(r.amountCents, 1800);
  }
});

test('promotions and one-time codes are not counted', () => {
  assert.equal(tng('Promo', 'Get RM5 off when you pay with TNG eWallet!').type, 'unrecognised');
  assert.equal(uob('RM0 UOB: Your TAC is 123456 for MYR 50.00. Do not share.').type, 'sensitive');
});

test('ingest: own-account transfer, dedupe, categories, isolation, report', async () => {
  const me = (await createUser('Khaw Cheng Chuan', 'a@example.com', 'password-one'))!;
  const other = (await createUser('Someone Else', 'b@example.com', 'password-two'))!;
  const topup = 'RM0 UOB: DuitNow Pay-to-Account-Number was made fr yr A/C ***2045 for MYR 1000.00 to KHAW CHENG CHUAN, TNGD A/C ***3511 on 02 Dec 2026 08:43AM.';
  const zus = { source: 'tng', title: 'Payment', body: 'You have paid RM0.90 for ZUSPRESSO (M) SDN BHD.' };
  const at = new Date('2026-12-08T13:00:00+08:00');
  await ingest(me, { body: topup }, at);
  assert.equal((await ingest(me, { body: topup }, new Date('2026-12-09T09:00:00+08:00'))).status, 'duplicate');
  assert.equal((await ingest(me, zus, at)).status, 'saved');
  assert.equal((await ingest(me, zus, new Date(at.getTime() + 30_000))).status, 'duplicate');
  assert.equal((await ingest(me, zus, new Date(at.getTime() + 3_600_000))).status, 'saved');
  const stored = await q<{ body: string }>('select body from messages');
  assert.ok(stored.every((m) => !/2045|3511/.test(m.body)), 'account numbers are masked');

  const month = await report(me, 'month', '2026-12-01');
  assert.equal(month.total, 180);
  assert.equal(month.transfers, 100000);
  assert.equal(month.categories[0].name, 'Food and drink');
  assert.equal((await report(other, 'month', '2026-12-01')).total, 0);

  const key = await createApiKey(me, 'phone');
  assert.equal(await userForKey(key), me);
  assert.equal(await userForKey('dt_wrong'), null);

  const [mine] = await q<{ id: number }>("select id from transactions where user_id=$1 and kind='spend' limit 1", [me]);
  const [theirs] = await q<{ id: number }>('select id from categories where user_id=$1 limit 1', [other]);
  await updateTransaction(other, mine.id, { categoryId: theirs.id, kind: 'income', remember: true });
  await updateTransaction(me, mine.id, { categoryId: theirs.id, kind: 'income', remember: true });
  assert.equal((await report(me, 'month', '2026-12-01')).total, 180, 'cross-user edits do nothing');
});

test('inbox: convert a message, learn its format, and catch the next one automatically', async () => {
  const { convertMessage } = await import('../lib/core.ts');
  const me = (await createUser('Learner', 'learn@example.com', 'password-learn'))!;
  const a = 'Acme Pay: You spent RM12.50 at KEDAI KOPI ALI on 08/12/2026 ref 99182.';
  assert.equal((await ingest(me, { source: 'acme', body: a })).status, 'unrecognised');
  assert.equal((await ingest(me, { source: 'acme', body: 'Acme Pay: You spent RM7.00 at WARUNG BUDI on 09/12/2026 ref 12.' })).status, 'unrecognised');
  const [{ id }] = await q('select id from messages where user_id=$1 and body=$2', [me, a]);
  const r = await convertMessage(me, id, { amount: '12.50', merchant: 'KEDAI KOPI ALI', kind: 'spend', categoryId: null, learn: true });
  assert.equal(r.ok, 'learned');
  assert.equal(r.more, 1);
  // the other waiting message was converted too, and a brand new one is recorded straight away
  const next = await ingest(me, { source: 'acme', body: 'Acme Pay: You spent RM3.20 at TOKO MAJU on 10/12/2026 ref 5.' });
  assert.equal(next.status, 'saved');
  const rows = await q('select merchant, amount_cents from transactions where user_id=$1 order by amount_cents', [me]);
  assert.deepEqual(rows.map((x: any) => [x.merchant, x.amount_cents]), [['TOKO MAJU', 320], ['WARUNG BUDI', 700], ['KEDAI KOPI ALI', 1250]]);
  // wording that differs is not guessed at
  assert.equal((await ingest(me, { source: 'acme', body: 'Acme Pay: Promo! Spend RM50 and win.' })).status, 'unrecognised');
  // another user's patterns do not apply
  const other = (await createUser('Other', 'other@example.com', 'password-other'))!;
  assert.equal((await ingest(other, { source: 'acme', body: 'Acme Pay: You spent RM3.20 at TOKO MAJU on 10/12/2026 ref 5.' })).status, 'unrecognised');
  // amount or name not found in the text: saved, but nothing learned
  const [{ id: id2 }] = await q('select id from messages where user_id=$1 and status=$2', [other, 'unrecognised']);
  const r2 = await convertMessage(other, id2, { amount: '3.20', merchant: 'Lunch', kind: 'spend', categoryId: null, learn: true });
  assert.equal(r2.ok, 'nolearn');
});

test('paid with list: defaults, custom lines, and old slugs still get a label', async () => {
  const { payMethods, payLabel, DEFAULT_PAY } = await import('../lib/config.ts');
  assert.deepEqual(payMethods(''), DEFAULT_PAY);
  assert.deepEqual(payMethods('Cash\n\n  Wise  \n'), ['Cash', 'Wise']);
  assert.equal(payLabel(DEFAULT_PAY, 'publicbank'), 'Public Bank');
  assert.equal(payLabel(DEFAULT_PAY, 'tng'), "Touch 'n Go");
  assert.equal(payLabel(DEFAULT_PAY, 'wise'), 'wise');
});

test('inbox: a double tap makes one transaction, and a loose format is not learned', async () => {
  const { convertMessage } = await import('../lib/core.ts');
  const me = (await createUser('Tapper', 'tap@example.com', 'password-tap'))!;
  await ingest(me, { source: 'acme', body: 'Acme Pay: You spent RM4.40 at KEDAI MAJU on 08/12/2026.' });
  const [{ id }] = await q('select id from messages where user_id=$1', [me]);
  const go = () => convertMessage(me, id, { amount: '4.40', merchant: 'KEDAI MAJU', kind: 'spend', categoryId: null, learn: false });
  const out = await Promise.all([go(), go()]);
  assert.deepEqual(out.map((x) => x.ok ?? x.error).sort(), ['added', 'gone']);
  assert.equal((await q('select 1 from transactions where user_id=$1', [me])).length, 1);
  await ingest(me, { source: 'x', body: 'RM5.00 Kopi' });
  const [{ id: id2 }] = await q("select id from messages where user_id=$1 and status='unrecognised'", [me]);
  const r = await convertMessage(me, id2, { amount: '5.00', merchant: 'Kopi', kind: 'spend', categoryId: null, learn: true });
  assert.equal(r.ok, 'nolearn');
  assert.equal((await ingest(me, { source: 'x', body: 'RM5 off your first ride today' })).status, 'unrecognised');
});

test('deleting a transaction lets the same message be recorded again', async () => {
  const { removeTransaction } = await import('../lib/core.ts');
  const me = (await createUser('Deleter', 'del@example.com', 'password-del'))!;
  const uobMsg = { body: 'RM0 UOB: DuitNow Payment was made fr yr A/C ***1111 for MYR 20.00 to KEDAI ABC on 02 Dec 2026 08:43AM.' };
  assert.equal((await ingest(me, uobMsg)).status, 'saved');
  assert.equal((await ingest(me, uobMsg)).status, 'duplicate');
  const [{ id }] = await q('select id from transactions where user_id=$1', [me]);
  await removeTransaction(me, id);
  assert.equal((await ingest(me, uobMsg)).status, 'saved');
});

test('login: locks per address after 8 tries, and another address is unaffected', async () => {
  const { checkLogin, throttled } = await import('../lib/core.ts');
  await createUser('Locker', 'lock@example.com', 'right-password-1');
  for (let i = 0; i < 8; i++) assert.equal(await checkLogin('lock@example.com', 'wrong', '1.1.1.1'), null);
  assert.equal(await checkLogin('lock@example.com', 'right-password-1', '1.1.1.1'), 'locked');
  assert.equal(typeof (await checkLogin('lock@example.com', 'right-password-1', '2.2.2.2')), 'number');
  // parallel tries cannot all slip under the limit
  const burst = await Promise.all(Array.from({ length: 20 }, () => throttled('burst', '3.3.3.3', 5)));
  assert.ok(burst.filter((x) => !x).length <= 5);
});

test('reward points: convert, learn by programme, track a balance, and resend after delete', async () => {
  const { convertPoints, removePoints } = await import('../lib/core.ts');
  const me = (await createUser('Points', 'pts@example.com', 'password-points'))!;
  const m1 = 'GOrewards: Congrats! You collected 250 bonus pts from your purchase on 08/12/2026.';
  await ingest(me, { source: 'acme', body: m1 });
  await ingest(me, { source: 'acme', body: 'GOrewards: Congrats! You collected 1,200 bonus pts from your purchase on 09/12/2026.' });
  const [{ id }] = await q('select id from messages where user_id=$1 and body=$2', [me, m1]);
  assert.deepEqual(await convertPoints(me, id, { points: '250', source: 'GO Rewards', used: false, learn: true }), { ok: 'ptslearned', more: 1 });
  // a new message in the learned wording is recorded straight away, under the same programme
  assert.equal((await ingest(me, { source: 'acme', body: 'GOrewards: Congrats! You collected 80 bonus pts from your purchase on 10/12/2026.' })).status, 'points');
  // spending wording used by "used" points learns a negative entry
  const used = 'GOrewards: You redeemed 500 pts for a voucher on 11/12/2026.';
  await ingest(me, { source: 'acme', body: used });
  const [{ id: uid }] = await q('select id from messages where user_id=$1 and body=$2', [me, used]);
  await convertPoints(me, uid, { points: '500', source: 'GO Rewards', used: true, learn: true });
  const [{ sum }] = await q('select sum(points)::int sum from points where user_id=$1 and source=$2', [me, 'GO Rewards']);
  assert.equal(sum, 250 + 1200 + 80 - 500);
  // not guessed: a number in the wrong place, or a double tap
  assert.equal((await convertPoints(me, id, { points: '250', source: 'GO Rewards', used: false, learn: false })).error, 'gone');
  assert.equal((await convertPoints(me, id, { points: '0', source: 'GO Rewards', used: false, learn: false })).error, 'ptsinvalid');
  // deleting an entry lets the same message be recorded again
  const [{ id: pid }] = await q('select id from points where user_id=$1 and points=80', [me]);
  await removePoints(me, pid);
  assert.equal((await ingest(me, { source: 'acme', body: 'GOrewards: Congrats! You collected 80 bonus pts from your purchase on 10/12/2026.' })).status, 'points');
});

test('transactions: filter, sort and paginate', async () => {
  const { listTransactions, parseFilters } = await import('../lib/transactions.ts');
  const me = (await createUser('Filter', 'filter@example.com', 'password-filter'))!;
  const other = (await createUser('Filter Two', 'filter2@example.com', 'password-filter2'))!;
  const { addManual } = await import('../lib/core.ts');
  for (let i = 1; i <= 30; i++) await addManual(me, { amountCents: i * 100, merchant: i % 2 ? `Kopi ${i}` : `Roti ${i}`, source: i % 3 ? 'cash' : 'boost', occurredAt: new Date(`2026-11-${String(i).padStart(2, '0')}T12:00:00+08:00`) });
  await addManual(other, { amountCents: 99999, merchant: 'Kopi Secret', source: 'cash' });
  const get = (sp: Record<string, string>) => listTransactions(me, parseFilters(sp));
  assert.equal((await get({})).total, 30);                                   // never another user's rows
  const p1 = await get({ size: '25' }); const p2 = await get({ size: '25', page: '2' });
  assert.deepEqual([p1.rows.length, p2.rows.length, p1.pages], [25, 5, 2]);
  assert.equal((await get({ size: '25', page: '99' })).page, 2);              // a page past the end is pulled back
  assert.equal((await get({ q: 'kopi' })).total, 15);                         // search ignores case
  assert.equal((await get({ source: 'boost' })).total, 10);
  const range = await get({ from: '2026-11-10', to: '2026-11-12' });
  assert.deepEqual(range.rows.map((r: any) => r.amount_cents).sort((a: number, b: number) => a - b), [1000, 1100, 1200]);
  assert.equal(range.cents, 3300);
  assert.equal((await get({ sort: 'big' })).rows[0].amount_cents, 3000);
  assert.equal((await get({ sort: 'az' })).rows[0].merchant, 'Kopi 1');
  assert.equal((await get({ kind: 'income' })).total, 0);
  // junk in the address falls back to safe defaults
  const junk = parseFilters({ sort: 'x; drop table', size: '9999', page: '-4', from: 'tomorrow', kind: 'nope' });
  assert.deepEqual([junk.sort, junk.size, junk.page, junk.from, junk.kind], ['new', 50, 1, '', '']);
});

test('reward points: add by hand, filter, sort and paginate', async () => {
  const { listPoints, parsePointFilters } = await import('../lib/transactions.ts');
  const { addPointsManual } = await import('../lib/core.ts');
  const me = (await createUser('Pts', 'ptsl@example.com', 'password-pts1'))!;
  const other = (await createUser('Pts Two', 'ptsl2@example.com', 'password-pts2'))!;
  assert.equal(await addPointsManual(me, { source: ' ', points: 5, used: false }), false);
  assert.equal(await addPointsManual(me, { source: 'Shopee', points: 1.5, used: false }), false);
  for (let i = 1; i <= 30; i++) await addPointsManual(me, { source: i % 2 ? 'Shopee' : 'Grab', points: i * 10, used: i % 5 === 0, occurredAt: new Date(`2026-11-${String(i).padStart(2, '0')}T12:00:00+08:00`) });
  await addPointsManual(other, { source: 'Shopee', points: 999999, used: false });
  const all = await listPoints(me, parsePointFilters({ size: '25' }));
  assert.equal(all.total, 30); assert.equal(all.pages, 2); assert.equal(all.rows.length, 25);
  assert.equal(all.rows[0].points, -300); // newest first, day 30 was "used"
  const grab = await listPoints(me, parsePointFilters({ source: 'Grab', dir: 'out' }));
  assert.ok(grab.rows.every((r) => r.points < 0 && r.source === 'Grab'));
  const most = await listPoints(me, parsePointFilters({ sort: 'most', size: '25', page: '9' }));
  assert.equal(most.page, 2); // page is clamped to the last one
  const top = await listPoints(me, parsePointFilters({ sort: 'most' }));
  assert.equal(Math.abs(top.rows[0].points), 300);
  const range = await listPoints(me, parsePointFilters({ from: '2026-11-10', to: '2026-11-12' }));
  assert.equal(range.total, 3);
});

test('learned patterns can be corrected or removed', async () => {
  const { updatePattern, removePattern, ingest } = await import('../lib/core.ts');
  const { q } = await import('../lib/db.ts');
  const me = (await createUser('Fix', 'fixpat@example.com', 'password-fixpat'))!;
  const other = (await createUser('Fix Two', 'fixpat2@example.com', 'password-fixpat2'))!;
  await q("insert into patterns (user_id, template, kind) values ($1,'Zorblax bonus: you earned {points} points today','points'), ($2,'x {points} y','points')", [me, other]);
  const [p] = await q<{ id: number }>('select id from patterns where user_id=$1', [me]);
  const [o] = await q<{ id: number }>('select id from patterns where user_id=$1', [other]);
  assert.equal(await updatePattern(me, p.id, { kind: 'points', label: ' ' }), false); // points need a programme
  assert.equal(await updatePattern(me, p.id, { kind: 'bogus', label: 'A' }), false);
  assert.equal(await updatePattern(me, o.id, { kind: 'pointsout', label: 'A' }), false); // not mine
  assert.equal(await updatePattern(me, p.id, { kind: 'pointsout', label: 'Zorblax' }), true);
  await ingest(me, { source: 'sms', body: 'Zorblax bonus: you earned 50 points today' } as any);
  const [r] = await q<{ source: string; points: number }>('select source, points from points where user_id=$1', [me]);
  assert.deepEqual([r.source, r.points], ['Zorblax', -50]);
  await removePattern(other, p.id); // someone else's id does nothing
  assert.equal((await q('select 1 from patterns where id=$1', [p.id])).length, 1);
  await removePattern(me, p.id);
  assert.equal((await q('select 1 from patterns where id=$1', [p.id])).length, 0);
});

test('"always for this merchant" can be switched off again', async () => {
  const { addManual, updateTransaction } = await import('../lib/core.ts');
  const { q } = await import('../lib/db.ts');
  const me = (await createUser('Rem', 'rem@example.com', 'password-rem1'))!;
  const [cat] = await q<{ id: number }>('select id from categories where user_id=$1 limit 1', [me]);
  await addManual(me, { amountCents: 500, merchant: 'Yu Geng Fang', source: 'tng' });
  const [t] = await q<{ id: number }>('select id from transactions where user_id=$1', [me]);
  const rule = () => q('select 1 from rules where user_id=$1 and keyword=$2', [me, 'yu geng fang']);
  await updateTransaction(me, t.id, { categoryId: cat.id, kind: 'spend', remember: true });
  assert.equal((await rule()).length, 1);
  await updateTransaction(me, t.id, { categoryId: cat.id, kind: 'spend', remember: false, had: true });
  assert.equal((await rule()).length, 0);
});
