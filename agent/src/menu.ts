/**
 * The food menus the assistant knows: the one managers save in
 * /package/menu-editor (Firestore menus/<site>, shape in
 * public/menu/menu-store.js), else the one built into the website, which
 * scripts/build-knowledge.mjs puts in the knowledge pack as `menu`.
 *
 * Read when answering (deps.loadMenu, cached a few minutes), so a price a
 * manager changes reaches the assistant without a redeploy.
 */

export type DishType = 'veg' | 'egg' | 'nonveg';

export interface Menu {
  pkg: {
    unit: string;
    prices: { name: string; price: number; type: DishType }[];
    meals: {
      name: string;
      time: string;
      items: { name: string; desc: string; type: DishType; off?: boolean }[];
    }[];
    note: string;
  };
  alc: {
    times: { name: string; time: string }[];
    sections: {
      title: string;
      note: string;
      foot: string;
      items: { name: string; qty: string; price: number; type: DishType; off?: boolean }[];
    }[];
  };
}

const str = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= 100000 ? n : 0;
};
const type = (v: unknown): DishType => (v === 'egg' || v === 'nonveg' ? v : 'veg');
const arr = (v: unknown, max: number): Record<string, unknown>[] =>
  Array.isArray(v) ? (v.slice(0, max) as Record<string, unknown>[]) : [];
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};

/** A stored menu coerced to the shape above (as menu-store.js `normalize`); null if it isn't one. */
export function parseMenu(data: unknown): Menu | null {
  const d = obj(data);
  if (!d.pkg && !d.alc) return null;
  const pkg = obj(d.pkg);
  const alc = obj(d.alc);
  return {
    pkg: {
      unit: str(pkg.unit, 40) || 'per person per day',
      prices: arr(pkg.prices, 6).map((p) => ({
        name: str(p.name, 80),
        price: num(p.price),
        type: type(p.type),
      })),
      meals: arr(pkg.meals, 12).map((m) => ({
        name: str(m.name, 50),
        time: str(m.time, 40),
        items: arr(m.items, 80).map((it) => ({
          name: str(it.name, 80),
          desc: str(it.desc),
          type: type(it.type),
          ...(it.off === true ? { off: true } : {}),
        })),
      })),
      note: str(pkg.note),
    },
    alc: {
      times: arr(alc.times, 8).map((t) => ({ name: str(t.name, 50), time: str(t.time, 40) })),
      sections: arr(alc.sections, 40).map((s) => ({
        title: str(s.title, 50),
        note: str(s.note),
        foot: str(s.foot),
        items: arr(s.items, 80).map((it) => ({
          name: str(it.name, 80),
          qty: str(it.qty, 30),
          price: num(it.price),
          type: type(it.type),
          ...(it.off === true ? { off: true } : {}),
        })),
      })),
    },
  };
}

const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const MARK: Record<DishType, string> = { veg: 'veg', egg: 'egg', nonveg: 'non-veg' };

/** The "Food" part of the assistant's knowledge. Dishes marked not available are left out. */
export function foodText(m: Menu): string {
  const out: string[] = ['## Food'];
  const prices = m.pkg.prices.filter((p) => p.name && p.price);
  out.push(
    'Two ways to eat here (food prices, in Indian rupees; quote them as listed):',
    prices.length
      ? `- Daily meal package: all the day's meals in the package menu below, ${prices.map((p) => `${p.name} ${inr(p.price)}`).join(', ')} ${m.pkg.unit}.`
      : "- Daily meal package: all the day's meals in the package menu below; the team gives the price.",
    '- À la carte: dishes from the à la carte menu below, cooked to order. Please order at least 3 hours ahead.',
    'Stay packages (the room with all meals included) are quoted by the team.',
    '',
    '### Package menu',
  );
  m.pkg.meals.forEach((meal) => {
    const items = meal.items.filter((it) => !it.off && it.name);
    out.push(`- ${meal.name}${meal.time ? ` (${meal.time})` : ''}${items.length ? ':' : ''}`);
    items.forEach((it) =>
      out.push(`  - ${it.name}${it.desc ? `: ${it.desc}` : ''} [${MARK[it.type]}]`),
    );
  });
  if (m.pkg.note) out.push(m.pkg.note);
  out.push('', '### À la carte menu (price per plate or portion)');
  if (m.alc.times.length)
    out.push(`Served: ${m.alc.times.map((t) => `${t.name} ${t.time}`).join('; ')}.`);
  m.alc.sections.forEach((s) => {
    const items = s.items.filter((it) => !it.off && it.name && it.price);
    if (!items.length) return;
    out.push(`${s.title}${s.note ? ` (${s.note})` : ''}:`);
    items.forEach((it) =>
      out.push(`- ${it.name}${it.qty ? `, ${it.qty}` : ''}: ${inr(it.price)} [${MARK[it.type]}]`),
    );
    if (s.foot) out.push(s.foot);
  });
  out.push('The full menu is also on the website at /menu.');
  return out.join('\n');
}
