/*
 * Menus that managers edit without a code change: one Firestore document per
 * property, menus/{village|resort}, written by /package/menu-editor and read
 * by /menu, /package/menu, the guest's package page and the chat assistant.
 * Like the rate calendar (rates/{property}): anyone can read it, only that
 * property's managers can save it (firestore.rules), and until the first save
 * there is no document and the menu built into the website applies.
 *
 * The document: `data` (JSON, the menu below), `updatedBy` (the manager's
 * number), `updatedAt` (server time).
 *
 *   {
 *     v: 1,
 *     pkg: {                       // the package menu: all meals included
 *       unit: "per person per day",
 *       prices: [{ id, name, price, type }],
 *       meals:  [{ id, name, time, items: [{ id, name, desc, type, off? }] }],
 *       note,
 *     },
 *     alc: {                       // the à la carte menu
 *       times:    [{ id, name, time }],
 *       sections: [{ id, title, note, foot, items: [{ id, name, qty, price, type, off? }] }],
 *     },
 *   }
 *
 * `type` is "veg", "egg" or "nonveg". `off: true` = not available: kept in
 * the editor, hidden from guests.
 *
 * The built-in menu ("seed") comes from rates.js `menu` (the package meals),
 * and menu-village.js / menu-resort.js (prices and à la carte), which must be
 * loaded first.
 */
(function () {
  const DB = "projects/chamtaburu-webapp/databases/(default)/documents";
  const API = "https://firestore.googleapis.com/v1/" + DB;
  const SITES = ["village", "resort"];
  const TYPES = ["veg", "egg", "nonveg"];
  const LIMITS = { name: 80, desc: 300, qty: 30, time: 40, note: 300, title: 50, price: 100000, sections: 40, items: 80, meals: 12, prices: 6, times: 8 };
  // The à la carte meal times on /menu before menus could be edited.
  const SEED_TIMES = [["Breakfast", "7:30 – 10:30 am"], ["Lunch", "12:00 – 3:00 pm"], ["Dinner", "8:30 – 10:00 pm"]];

  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "x";
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ---------- The built-in menu ---------- */
  function seed(site) {
    const C = window.PACKAGE_CONFIG || {};
    const all = (window.MENU_SEED || {})[site] || [];
    const pkgSec = all.find((s) => s.id === "package");
    const used = new Set();
    const uid = (base) => { let id = slug(base), n = 2; while (used.has(id)) id = slug(base) + "-" + n++; used.add(id); return id; };
    const short = (name) => name.replace(/ meal package$/i, "");
    const menu = C.menu || { meals: [], note: "" };
    return {
      v: 1,
      pkg: {
        unit: "per person per day",
        prices: (pkgSec ? pkgSec.items : []).map((it) => ({ id: uid("p-" + it[0]), name: short(it[0]), price: it[it.length - 2], type: it[it.length - 1] })),
        meals: menu.meals.map((m) => ({
          id: uid("m-" + m.name), name: m.name, time: m.time || "",
          items: m.items.map((it) => { const [name, desc, type] = Array.isArray(it) ? it : [it, "", "veg"]; return { id: uid(m.name + "-" + name), name, desc: desc || "", type: type || "veg" }; }),
        })),
        note: menu.note || "",
      },
      alc: {
        times: SEED_TIMES.map(([name, time]) => ({ id: uid("t-" + name), name, time })),
        sections: all.filter((s) => s.id !== "package").map((s) => ({
          id: uid(s.id), title: s.t, note: s.note || "", foot: s.foot || "",
          items: s.items.map((it) => ({ id: uid(s.id + "-" + it[0]), name: it[0], qty: it.length === 4 ? it[1] : "", price: it[it.length - 2], type: it[it.length - 1] })),
        })),
      },
    };
  }

  /* ---------- Checking a menu ---------- */
  // Whatever comes back from the database, coerced to the shape above, so a
  // hand-edited document can't break a page. Strings are escaped where shown.
  function normalize(d) {
    const str = (v, max) => (v == null ? "" : String(v)).trim().slice(0, max);
    const price = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= 0 && n <= LIMITS.price ? n : 0; };
    const type = (v) => (TYPES.includes(v) ? v : "veg");
    const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);
    const id = (v) => (typeof v === "string" && /^[a-z0-9-]{1,48}$/.test(v) ? v : newId());
    const off = (v) => (v === true ? { off: true } : {});
    d = d && typeof d === "object" ? d : {};
    const pkg = d.pkg || {}, alc = d.alc || {};
    return {
      v: 1,
      pkg: {
        unit: str(pkg.unit, LIMITS.time) || "per person per day",
        prices: arr(pkg.prices, LIMITS.prices).map((p) => ({ id: id(p.id), name: str(p.name, LIMITS.name), price: price(p.price), type: type(p.type) })),
        meals: arr(pkg.meals, LIMITS.meals).map((m) => ({
          id: id(m.id), name: str(m.name, LIMITS.title), time: str(m.time, LIMITS.time),
          items: arr(m.items, LIMITS.items).map((it) => ({ id: id(it.id), name: str(it.name, LIMITS.name), desc: str(it.desc, LIMITS.desc), type: type(it.type), ...off(it.off) })),
        })),
        note: str(pkg.note, LIMITS.note),
      },
      alc: {
        times: arr(alc.times, LIMITS.times).map((t) => ({ id: id(t.id), name: str(t.name, LIMITS.title), time: str(t.time, LIMITS.time) })),
        sections: arr(alc.sections, LIMITS.sections).map((s) => ({
          id: id(s.id), title: str(s.title, LIMITS.title), note: str(s.note, LIMITS.note), foot: str(s.foot, LIMITS.note),
          items: arr(s.items, LIMITS.items).map((it) => ({ id: id(it.id), name: str(it.name, LIMITS.name), qty: str(it.qty, LIMITS.qty), price: price(it.price), type: type(it.type), ...off(it.off) })),
        })),
      },
    };
  }

  // What's wrong with a menu before saving it, in words for the manager; "" if nothing.
  function problems(m) {
    const out = [];
    const bad = (v) => !Number.isInteger(v) || v < 1 || v > LIMITS.price;
    m.pkg.prices.forEach((p, i) => {
      if (!p.name.trim()) out.push(`Package price ${i + 1} needs a name.`);
      if (bad(p.price)) out.push(`Package price "${p.name || i + 1}" needs a price from ₹1 to ₹${LIMITS.price.toLocaleString("en-IN")}.`);
    });
    m.pkg.meals.forEach((meal, i) => {
      if (!meal.name.trim()) out.push(`Package meal ${i + 1} needs a name.`);
      meal.items.forEach((it, j) => { if (!it.name.trim()) out.push(`${meal.name || "Meal " + (i + 1)}: dish ${j + 1} needs a name.`); });
    });
    m.alc.times.forEach((t, i) => { if (!t.name.trim() || !t.time.trim()) out.push(`À la carte meal time ${i + 1} needs a name and a time.`); });
    m.alc.sections.forEach((s, i) => {
      if (!s.title.trim()) out.push(`À la carte section ${i + 1} needs a title.`);
      s.items.forEach((it, j) => {
        const where = `${s.title || "Section " + (i + 1)}: ${it.name || "dish " + (j + 1)}`;
        if (!it.name.trim()) out.push(`${where} needs a name.`);
        if (bad(it.price)) out.push(`${where} needs a price from ₹1 to ₹${LIMITS.price.toLocaleString("en-IN")}.`);
      });
    });
    if (JSON.stringify(m).length > 90000) out.push("The menu is too long to save. Remove some dishes.");
    return out;
  }

  /* ---------- Database ---------- */
  // { menu, live, updatedBy, updatedAt, updateTime }. live = a manager has
  // saved it; otherwise the built-in menu. Throws if it can't be reached.
  async function load(site, { timeout = 6000 } = {}) {
    if (!SITES.includes(site)) throw new Error("unknown property " + site);
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), timeout);
    try {
      const res = await fetch(`${API}/menus/${site}`, { cache: "no-store", signal: ctl.signal });
      if (res.status === 404) return { menu: seed(site), live: false, updatedBy: "", updatedAt: "", updateTime: "" };
      if (!res.ok) throw Object.assign(new Error("menu load failed: " + res.status), { status: res.status });
      const doc = await res.json();
      const f = doc.fields || {};
      const s = (k) => (f[k] && f[k].stringValue) || "";
      let data = null;
      try { data = JSON.parse(s("data")); } catch { data = null; }
      if (!data) return { menu: seed(site), live: false, updatedBy: "", updatedAt: "", updateTime: doc.updateTime || "" };
      return { menu: normalize(data), live: true, updatedBy: s("updatedBy"), updatedAt: (f.updatedAt && f.updatedAt.timestampValue) || "", updateTime: doc.updateTime || "" };
    } finally {
      clearTimeout(timer);
    }
  }

  // The menu for a page guests see: the saved one, else the built-in one if
  // the database can't be reached (never an empty page).
  async function forGuests(site) {
    try { return (await load(site, { timeout: 4000 })).menu; }
    catch (e) { console.warn("menu: using the built-in menu", e); return seed(site); }
  }

  // Saves the whole menu. `updateTime` (from load, or this function's last
  // return): only if nobody has saved since, else it fails with 400 / 409.
  // Empty updateTime with `create` = the first save.
  async function save(site, menu, idToken, phone, updateTime, create) {
    const write = {
      update: { name: `${DB}/menus/${site}`, fields: { data: { stringValue: JSON.stringify(normalize(menu)) }, updatedBy: { stringValue: phone } } },
      updateTransforms: [{ fieldPath: "updatedAt", setToServerValue: "REQUEST_TIME" }],
      currentDocument: create ? { exists: false } : updateTime ? { updateTime } : { exists: true },
    };
    const res = await fetch(API + ":commit", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + idToken },
      body: JSON.stringify({ writes: [write] }),
    });
    if (!res.ok) throw Object.assign(new Error("menu save failed: " + res.status), { status: res.status });
    const out = await res.json().catch(() => ({}));
    return (out.writeResults && out.writeResults[0] && out.writeResults[0].updateTime) || out.commitTime || "";
  }

  /* ---------- For the pages ---------- */
  const shown = (items) => items.filter((it) => !it.off);
  // The package meals as rates.js `menu` had them ({ meals: [{ name, time, items: [[name, desc, type]] }], note }).
  const pkgMeals = (m) => ({
    meals: m.pkg.meals.map((meal) => ({ name: meal.name, time: meal.time, items: shown(meal.items).map((it) => [it.name, it.desc, it.type]) })),
    note: m.pkg.note,
  });
  // À la carte sections as menu-<site>.js had them ([{ id, t, note, foot, items: [[name, qty?, price, type]] }]), without empty ones.
  const alcSections = (m) => m.alc.sections
    .map((s) => ({ id: s.id, t: s.title, note: s.note, foot: s.foot, items: shown(s.items).map((it) => (it.qty ? [it.name, it.qty, it.price, it.type] : [it.name, it.price, it.type])) }))
    .filter((s) => s.items.length);

  window.MENUS = { SITES, TYPES, LIMITS, seed, normalize, problems, load, forGuests, save, pkgMeals, alcSections, newId, clone };
})();
