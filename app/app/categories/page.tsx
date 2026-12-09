import { requireUser } from '@/lib/auth';
import { addCategory, addRule, deleteRule, saveCategory, savePayMethods } from '@/lib/actions';
import { payMethods } from '@/lib/config';
import { q } from '@/lib/db';

export const metadata = { title: 'Categories' };

export default async function Page() {
  const user = await requireUser();
  const cats = await q<{ id: number; name: string; budget_cents: number | null }>('select id, name, budget_cents from categories where user_id=$1 order by name', [user.id]);
  const rules = await q<{ id: number; keyword: string; name: string }>('select r.id, r.keyword, c.name from rules r join categories c on c.id=r.category_id where r.user_id=$1 order by c.name, r.keyword', [user.id]);
  return (<>
    <h1>Categories</h1>
    <div className="two">
      <section className="panel">
        <h2>Monthly budgets</h2>
        <table className="stackrows"><tbody>{cats.map((c) => (
          <tr key={`${c.id}-${c.budget_cents}`}><td>{c.name}</td><td><form action={saveCategory}>
            <input type="hidden" name="id" value={c.id} />
            <input name="budget" inputMode="decimal" placeholder="RM, optional" defaultValue={c.budget_cents ? (c.budget_cents / 100).toFixed(2) : ''} aria-label={`Budget for ${c.name}`} />
            <button className="btn quiet" name="intent" value="save">Save</button>
            <button className="btn quiet danger" name="intent" value="delete">Delete</button>
          </form></td></tr>))}</tbody></table>
        <form action={addCategory} className="row" style={{ marginTop: 16 }}><label>New category<input name="name" required maxLength={40} /></label><button className="btn">Add category</button></form>
      </section>
      <section className="panel">
        <h2>Sorting rules</h2>
        <p className="muted">When a merchant name contains the words on the left, it goes to that category. The longest match wins.</p>
        <form action={addRule} className="row" style={{ marginBottom: 16 }}>
          <label>Merchant contains<input name="keyword" required minLength={2} /></label>
          <label>Goes to<select name="category">{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <button className="btn">Add rule</button>
        </form>
        <table className="stackrows"><tbody>{rules.map((r) => <tr key={r.id}><td>{r.keyword}</td><td>{r.name}</td><td><form action={deleteRule}><input type="hidden" name="id" value={r.id} /><button className="btn quiet danger">Remove</button></form></td></tr>)}</tbody></table>
      </section>
    </div>
    <section className="panel"><h2>Paid with choices</h2>
      <p className="muted">The list shown when you add a transaction by hand. One per line. Clear it to go back to the standard list. Past transactions keep their old label.</p>
      <form action={savePayMethods} className="stack"><textarea name="methods" rows={6} defaultValue={payMethods(user.pay_methods).join('\n')} aria-label="Paid with choices" /><div><button className="btn">Save choices</button></div></form>
    </section>
  </>);
}
