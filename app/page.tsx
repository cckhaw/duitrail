import Link from 'next/link';
import { APP_NAME } from '@/lib/config';
import FoldDemo from '@/components/FoldDemo';

const faq = [
  ['Does it work on Android?', `No. ${APP_NAME} is built for iPhone only. It relies on the iOS Shortcuts app and its Automation feature to forward your payment alerts. There is no Android version.`],
  ['What do I need?', 'An iPhone with the Shortcuts app. Reading Touch ’n Go app notifications needs iOS 27 or later. Bank text messages use the Shortcuts message automation.'],
  ['Do you need my bank login?', `No. ${APP_NAME} never signs in to your bank or wallet. It only reads the alerts your own iPhone forwards.`],
  ['Which banks and wallets work today?', "Touch 'n Go eWallet notifications and UOB text alerts. You can add anything else by hand. Maybank, Public Bank, Boost, ShopeePay and GrabPay are next."],
  ['What if I top up my wallet from my bank?', 'Money you send to your own name is marked as a transfer, so it is not counted twice.'],
  ['Can I take my data with me?', 'Yes. Download every transaction as a CSV file at any time.'],
];

const Svg = ({ d, size = 22 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const PHONE = 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zm4 17h.01';
const LAYERS = 'M12 2l9 5-9 5-9-5 9-5zM3 12l9 5 9-5M3 17l9 5 9-5';
const BELL = 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0';
const MSG = 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z';
const NO = 'M18 6 6 18M6 6l12 12';

export default function Home() {
  return (<>
    <a className="skip" href="#main">Skip to content</a>
    <div className="hero">
      <header className="bar">
        <div className="wrap top">
          <Link href="/" className="brand">{APP_NAME}</Link>
          <nav className="nav" aria-label="Main">
            <a href="#need" className="hide-s">Requirements</a><a href="#how" className="hide-s">How it works</a><a href="#privacy" className="hide-s">Privacy</a>
            <Link href="/login" className="hide-xs">Log in</Link><Link href="/signup" className="btn">Create account</Link>
          </nav>
        </div>
      </header>
      <div className="wrap grid" id="main">
        <div>
          <p className="pill"><b>iPhone only</b> Works with iOS Shortcuts and Automation</p>
          <h1>You pay. It writes it down.</h1>
          <p className="lead">Your iPhone already tells you about every payment. {APP_NAME} turns those alerts into a spending diary, sorted and totalled, with nothing to type.</p>
          <div className="actions"><Link href="/signup" className="btn">Create account</Link><a href="#need" className="btn ghost">What you need</a></div>
          <p className="muted" style={{ margin: '0 0 14px', fontSize: '.92rem' }}>Already have an account? <Link href="/login">Log in</Link></p>
          <div className="only" role="note">
            <span className="ico"><Svg d={PHONE} /></span>
            <p><strong>Made for iPhone. Not available on Android.</strong>{APP_NAME} reads your payment alerts through the <em>Shortcuts</em> app&rsquo;s <em>Automation</em> feature, which only exists on iOS.</p>
          </div>
          <p className="muted" style={{ marginTop: 14, fontSize: '.9rem' }}>Made for ringgit, DuitNow and Malaysian eWallets.</p>
        </div>
        <div className="stage">
          <figure className="dev" style={{ margin: 0 }}>
            <img src="/screens/iphone-overview.jpg" width="786" height="1704" alt="Duitrail overview on an iPhone: December spending total, monthly chart and category bars" />
          </figure>
          <figure className="dev" style={{ margin: 0 }}>
            <img src="/screens/iphone-transactions.jpg" width="786" height="1704" alt="Duitrail transactions list on an iPhone" loading="lazy" />
          </figure>
        </div>
      </div>
    </div>

    <section className="band wrap" id="need">
      <p className="eyebrow">Requirements</p>
      <h2>Built on iPhone Shortcuts.</h2>
      <p className="muted">Setup takes a few minutes. After that, your iPhone sends each payment alert to {APP_NAME} on its own.</p>
      <div className="need">
        <div className="card"><span className="ico"><Svg d={PHONE} /></span><h3>An iPhone</h3><p>Any iPhone that can run the Shortcuts app.</p></div>
        <div className="card"><span className="ico"><Svg d={LAYERS} /></span><h3>Shortcuts &amp; Automation</h3><p>Apple&rsquo;s own Shortcuts app, using a personal Automation for each wallet or bank.</p></div>
        <div className="card"><span className="ico"><Svg d={BELL} /></span><h3>iOS 27 for app alerts</h3><p>Touch &rsquo;n Go notifications need iOS 27 or later. Bank text messages work with the message automation.</p></div>
        <div className="card no"><span className="ico"><Svg d={NO} /></span><h3>Android: not supported</h3><p>Android has no Shortcuts or Automation app from Apple, so {APP_NAME} cannot read alerts there.</p></div>
      </div>
    </section>

    <section className="band soft" id="how"><div className="wrap">
      <p className="eyebrow">How it works</p>
      <h2>Set it up once.</h2>
      <ol className="steps">
        <li><h3>Get your key</h3><p>Create an account and copy the personal key that belongs only to your iPhone.</p></li>
        <li><h3>Add the automation</h3><p>In Shortcuts, create an Automation for Touch &rsquo;n Go notifications and for bank texts. It forwards each alert to {APP_NAME}.</p></li>
        <li><h3>Read your month</h3><p>See totals by day, week, month or year, and where the money went.</p></li>
      </ol>
      <div className="need" style={{ marginTop: 24 }}>
        <div className="card"><span className="ico"><Svg d={MSG} /></span><h3>A payment alert arrives</h3><p>&ldquo;You have paid RM6.50 for Kopi Corner.&rdquo;</p></div>
        <div className="card"><span className="ico"><Svg d={LAYERS} /></span><h3>Shortcuts forwards it</h3><p>The Automation sends the text to your private address, nothing else.</p></div>
        <div className="card"><span className="ico"><Svg d="M4 20V10m6 10V4m6 16v-7m4 7H2" /></span><h3>It lands, sorted</h3><p>Food and drink, RM6.50, today. Totals update straight away.</p></div>
      </div>
    </div></section>

    <section className="band wrap">
      <p className="eyebrow">On every screen</p>
      <h2>Made for your iPhone, folded or unfolded.</h2>
      <p className="muted">The site adapts from a folded cover screen to a wide desktop. On iPhone it has a tab bar at the bottom, like the apps you already use. The devices below are drawn to the same scale.</p>
      <div className="scale" role="group" aria-label="Duitrail on an iPhone and a foldable iPhone, drawn to scale">
        <figure className="dev"><img src="/screens/iphone-categories.jpg" width="786" height="1704" alt="Duitrail categories and budgets on an iPhone" loading="lazy" /><figcaption>iPhone</figcaption></figure>
        <figure className="dev cover"><img src="/screens/cover-overview.jpg" width="858" height="1394" alt="Duitrail overview on the folded cover screen of a foldable iPhone" loading="lazy" /><figcaption>Foldable iPhone, folded</figcaption></figure>
        <figure className="dev open"><img src="/screens/open-overview.jpg" width="1858" height="1394" alt="Duitrail overview on the unfolded inner screen of a foldable iPhone" loading="lazy" /><figcaption>Foldable iPhone, unfolded</figcaption></figure>
      </div>
      <p className="hint">Swipe to see all three</p>
      <h3 style={{ textAlign: 'center', marginTop: 24 }}>Fold it, unfold it</h3>
      <FoldDemo />
    </section>

    <section className="band dark">
      <div className="wrap">
        <p className="eyebrow">Why it helps</p>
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
      <p className="eyebrow">Privacy</p>
      <h2>What we keep, and what we don&apos;t.</h2>
      <div className="split">
        <div><h3>Kept</h3><p>The payment alert you forward, with account numbers masked, and the amount, merchant, date and category read from it.</p></div>
        <div><h3>Not kept</h3><p>Bank passwords (we never ask), full account numbers, and messages that look like one-time codes.</p></div>
      </div>
    </section>

    <section className="band wrap" style={{ paddingTop: 0 }}>
      <h2>Questions</h2>
      {faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
      <div className="actions"><Link href="/signup" className="btn">Start with this month</Link><span className="muted" style={{ alignSelf: 'center', fontSize: '.9rem' }}>iPhone only</span></div>
    </section>

    <footer><div className="wrap">{APP_NAME} is an independent tool for iPhone. It is not affiliated with or endorsed by Apple, any bank, eWallet or payment network. Screenshots show sample data.</div></footer>
  </>);
}
