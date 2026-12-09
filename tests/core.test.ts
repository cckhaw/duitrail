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
  assert.match(r.ok ?? '', /1 similar message/);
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
  assert.match(r2.ok ?? '', /could not learn/);
});

test('paid with list: defaults, custom lines, and old slugs still get a label', async () => {
  const { payMethods, payLabel, DEFAULT_PAY } = await import('../lib/config.ts');
  assert.deepEqual(payMethods(''), DEFAULT_PAY);
  assert.deepEqual(payMethods('Cash\n\n  Wise  \n'), ['Cash', 'Wise']);
  assert.equal(payLabel(DEFAULT_PAY, 'publicbank'), 'Public Bank');
  assert.equal(payLabel(DEFAULT_PAY, 'tng'), 'tng');
});
