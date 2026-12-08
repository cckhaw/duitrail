import Link from 'next/link';
import { APP_NAME } from '@/lib/config';

const faq = [
  ['What do I need?', 'An iPhone on iOS 27 or later for app notifications. Bank text messages use the Shortcuts message automation.'],
  ['Do you need my bank login?', `No. ${APP_NAME} never signs in to your bank or wallet. It only reads the alerts your own iPhone forwards.`],
  ['Which banks and wallets work today?', "Touch 'n Go eWallet notifications and UOB text alerts. You can add anything else by hand. Maybank, Public Bank, Boost, ShopeePay and GrabPay are next."],
  ['What if I top up my wallet from my bank?', 'Money you send to your own name is marked as a transfer, so it is not counted twice.'],
  ['Can I take my data with me?', 'Yes. Download every transaction as a CSV file at any time.'],
];

export default function Home() {
  return (<>
    <div className="hero">
      <header className="wrap top">
        <Link href="/" className="brand">{APP_NAME}</Link>
        <nav className="nav"><a href="#how">How it works</a><a href="#privacy">Privacy</a><Link href="/login">Log in</Link><Link href="/signup" className="btn">Create account</Link></nav>
      </header>
      <div className="wrap grid">
        <div>
          <h1>You pay. It writes it down.</h1>
          <p>Your iPhone already tells you about every payment. {APP_NAME} turns those alerts into a spending diary, sorted and totalled, with nothing to type.</p>
          <div className="actions"><Link href="/signup" className="btn">Create account</Link><a href="#how" className="btn alt">See how it works</a></div>
          <small className="muted">Made for ringgit, DuitNow and Malaysian eWallets.</small>
        </div>
        <div className="demo" role="img" aria-label="Example: three payment alerts become one daily total of 24 ringgit 50">
          <div className="note"><b>eWallet alert</b>You have paid RM6.50 for Kopi Corner.</div>
          <div className="note"><b>Bank text message</b>DuitNow QR for MYR 14.00 to Nasi Lemak Stall.</div>
          <div className="note"><b>eWallet alert</b>RM4.00 has been deducted for parking.</div>
          <div className="receipt">
            <div><span>Food and drink</span><span className="num">RM20.50</span></div>
            <div><span>Transport and parking</span><span className="num">RM4.00</span></div>
            <div className="total"><span>Today</span><span className="num">RM24.50</span></div>
          </div>
        </div>
      </div>
    </div>

    <section className="band wrap" id="how">
      <h2>Set it up once</h2>
      <ol className="steps">
        <li><h3>Get your key</h3><p>Create an account and copy the personal key that belongs only to your phone.</p></li>
        <li><h3>Add the automation</h3><p>Follow the steps in Shortcuts for each wallet or bank. Your iPhone then forwards payment alerts on its own.</p></li>
        <li><h3>Read your month</h3><p>See totals by day, week, month or year, and where the money went.</p></li>
      </ol>
    </section>

    <section className="band dark">
      <div className="wrap">
        <h2>Small payments add up. Now you can see them.</h2>
        <div className="split">
          <div><h3>Sorted for you</h3><p className="muted">Coffee goes to food, parking to transport. Correct one once and it is remembered.</p></div>
          <div><h3>Budgets that warn you</h3><p className="muted">Set a monthly limit for a category and watch the bar fill up.</p></div>
          <div><h3>Points counted too</h3><p className="muted">Reward points from your eWallet are added up beside your spending.</p></div>
          <div><h3>One place for everyone</h3><p className="muted">Each person has a separate account and key. Nobody sees another person&apos;s spending.</p></div>
        </div>
      </div>
    </section>

    <section className="band wrap" id="privacy">
      <h2>What we keep, and what we don&apos;t</h2>
      <div className="split">
        <div><h3>Kept</h3><p>The payment alert you forward, with account numbers masked, and the amount, merchant, date and category read from it.</p></div>
        <div><h3>Not kept</h3><p>Bank passwords (we never ask), full account numbers, and messages that look like one-time codes.</p></div>
      </div>
    </section>

    <section className="band wrap" style={{ paddingTop: 0 }}>
      <h2>Questions</h2>
      {faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      <div className="actions"><Link href="/signup" className="btn">Start with this month</Link></div>
    </section>

    <footer><div className="wrap">{APP_NAME} is an independent tool. It is not affiliated with or endorsed by any bank, eWallet or payment network.</div></footer>
  </>);
}
