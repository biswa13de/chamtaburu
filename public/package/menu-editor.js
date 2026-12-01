/*
 * /package/menu-editor — managers edit the package menu and the à la carte
 * menu without a code change. Saved to Firestore menus/{property} (see
 * /menu/menu-store.js for the shape); /menu, /package/menu, the guest's
 * package page and the chat assistant read it from there.
 *
 * Changes stay on this page until "Review & save", which lists them in words.
 * A save only goes through if nobody else saved since this page loaded it.
 * Sign-in is the Package Generator's (auth.js), as on the rate calendar;
 * firestore.rules lets a manager save only the properties they manage.
 */
(function () {
  const C = window.PACKAGE_CONFIG;
  const P = window.PKG;
  const M = window.MENUS;
  const $ = (id) => document.getElementById(id);
  const esc = P.esc;
  const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // no clean URLs in local dev
  const params = new URLSearchParams(location.search);
  const TYPES = { veg: "🟢 Veg", egg: "🟡 Egg", nonveg: "🔴 Non-veg" };
  const TYPE_WORD = { veg: "veg", egg: "egg", nonveg: "non-veg" };
  const num = (n) => Math.round(Number(n) || 0).toLocaleString("en-IN");

  let A = null; // auth.js
  let manager = null;
  let propKey = "";
  let saved = null; // the menu as saved (or built in, before the first save)
  let draft = null; // the menu being edited
  let live = false; // a saved menu exists
  let updateTime = "";
  let meta = { updatedBy: "", updatedAt: "" };
  let tab = "pkg";
  let saving = false;
  let query = "";
  const openIds = new Set(); // sections / meals shown open

  /* ---------- Paths into the draft ("alc.sections.2.items.0.price") ---------- */
  const getAt = (path) => (path ? path.split(".").reduce((o, k) => (o == null ? o : o[k]), draft) : draft);
  function setAt(path, v) {
    const ks = path.split(".");
    const last = ks.pop();
    getAt(ks.join("."))[last] = v;
  }

  /* ---------- Sign-in (as /package/calendar) ---------- */
  function lock(msg, showLink) {
    $("app").hidden = true;
    $("bar").hidden = true;
    $("lock").hidden = false;
    $("lockMsg").textContent = msg;
    $("lockAct").hidden = !showLink;
    $("lockOutAct").hidden = true;
  }
  function notManager(user) {
    const partner = user.email && !/@managers\.chamtaburu\.in$/i.test(user.email);
    lock(partner
      ? `You're signed in as ${user.email}, a travel partner account. Sign out, then sign in on the Package Generator with your manager number.`
      : "This number isn't on the manager list.", false);
    $("lockOutAct").hidden = false;
  }
  $("lockOutBtn").addEventListener("click", async () => {
    $("lockOutBtn").disabled = true;
    try { await A.logout(); } catch (e) { console.error(e); location.reload(); }
    $("lockOutBtn").disabled = false;
  });
  $("signInLink").href = local ? "/package/index.html" : "/package";
  $("genLink").href = local ? "/package/index.html" : "/package";

  function start(m) {
    manager = m;
    const allowed = (m.props || Object.keys(C.properties)).filter((k) => C.properties[k] && M.SITES.includes(k));
    if (!allowed.length) return lock("Your manager account has no property to manage.", false);
    $("lock").hidden = true;
    $("app").hidden = false;
    $("bar").hidden = false;
    $("who").textContent = m.name;
    $("prop").innerHTML = allowed.map((k) => `<option value="${k}">${esc(C.properties[k].name)}</option>`).join("");
    $("prop").disabled = allowed.length < 2;
    const want = params.get("p") || (location.hostname.indexOf("resort.") === 0 ? "resort" : "village");
    if (params.get("tab") === "alc") tab = "alc";
    setProperty(allowed.includes(want) ? want : allowed[0]);
  }

  $("prop").addEventListener("change", (e) => {
    if (dirty()) {
      e.target.value = propKey;
      toast("Save or undo your changes first.");
      return;
    }
    setProperty(e.target.value);
  });

  async function setProperty(key) {
    propKey = key;
    $("prop").value = key;
    const prop = C.properties[key];
    $("seeLink").href = local ? "/menu/index.html" : `https://${prop.domain}/menu`;
    openIds.clear();
    await load();
  }

  async function load() {
    $("loadErr").hidden = true;
    $("editor").innerHTML = `<p class="hint">Loading the menu…</p>`;
    const key = propKey;
    try {
      const got = demo ? demoStore[key] || { menu: M.seed(key), live: false, updatedBy: "", updatedAt: "", updateTime: "" } : await M.load(key);
      if (key !== propKey) return;
      saved = M.normalize(got.menu);
      draft = M.clone(saved);
      live = got.live;
      updateTime = got.updateTime;
      meta = { updatedBy: got.updatedBy, updatedAt: got.updatedAt };
    } catch (e) {
      console.error(e);
      $("loadErr").hidden = false;
      $("loadErr").textContent = "Couldn't load the menu. Check your connection and reload the page.";
      $("editor").innerHTML = "";
      return;
    }
    render();
  }

  /* ---------- Rendering ---------- */
  const chev = `<svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
  const L = M.LIMITS;
  const typeSel = (path, v) => `<select data-path="${path}" aria-label="Veg, egg or non-veg">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}"${k === v ? " selected" : ""}>${t}</option>`).join("")}</select>`;
  const text = (path, v, label, max, ph = "") => `<input data-path="${path}" value="${esc(v)}" maxlength="${max}" aria-label="${esc(label)}" placeholder="${esc(ph)}">`;
  const priceIn = (path, v, label) => `<span class="pricebox"><input data-path="${path}" data-num type="number" inputmode="numeric" min="1" max="${L.price}" value="${v || ""}" aria-label="${esc(label)}" placeholder="Price"></span>`;
  // Move up / down / remove for item `i` of list `list`.
  const moves = (list, i, n, what) =>
    `<button class="ico" type="button" data-act="up" data-list="${list}" data-i="${i}" aria-label="Move ${esc(what)} up"${i === 0 ? " disabled" : ""}>↑</button>` +
    `<button class="ico" type="button" data-act="down" data-list="${list}" data-i="${i}" aria-label="Move ${esc(what)} down"${i === n - 1 ? " disabled" : ""}>↓</button>`;
  const delBtn = (list, i, what) => `<button class="ico del" type="button" data-act="del" data-list="${list}" data-i="${i}" aria-label="Remove ${esc(what)}">✕</button>`;
  const avail = (path, off) => `<label class="avail"><input type="checkbox" data-path="${path}" data-avail${off ? "" : " checked"}> Available</label>`;

  function render() {
    $("notLive").hidden = live;
    $("updated").textContent = live && meta.updatedAt
      ? `Last saved ${new Date(meta.updatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}${meta.updatedBy ? " by " + meta.updatedBy : ""}.`
      : "";
    document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.tab === tab)));
    $("editor").innerHTML = tab === "pkg" ? pkgHtml() : alcHtml();
    if (tab === "alc") applyFind();
    updateBar();
  }

  function pkgHtml() {
    const p = draft.pkg;
    const prices = p.prices.map((x, i) => `<div class="row2 price">
        ${typeSel(`pkg.prices.${i}.type`, x.type)}
        ${text(`pkg.prices.${i}.name`, x.name, "Price name", L.name, "e.g. Veg")}
        ${priceIn(`pkg.prices.${i}.price`, x.price, `${x.name || "Package"} price`)}
        ${delBtn("pkg.prices", i, x.name || "this price")}
      </div>`).join("");
    const meals = p.meals.map((m, i) => section({
      id: m.id, title: m.name || "New meal", sub: [m.time, `${m.items.length} dish${m.items.length === 1 ? "" : "es"}`].filter(Boolean).join(" · "),
      meta: `<label class="f">Meal${text(`pkg.meals.${i}.name`, m.name, "Meal name", L.title, "e.g. Lunch")}</label>
             <label class="f">Time${text(`pkg.meals.${i}.time`, m.time, "Meal time", L.time, "e.g. 1:00 – 3:00 PM")}</label>`,
      items: m.items.map((it, j) => `<li class="item${it.off ? " off" : ""}">
          ${typeSel(`pkg.meals.${i}.items.${j}.type`, it.type)}
          ${text(`pkg.meals.${i}.items.${j}.name`, it.name, "Dish", L.name, "Dish")}
          <textarea data-path="pkg.meals.${i}.items.${j}.desc" maxlength="${L.desc}" aria-label="What comes with it" placeholder="What comes with it (optional)">${esc(it.desc)}</textarea>
          <div class="line2">${avail(`pkg.meals.${i}.items.${j}.off`, it.off)}${moves(`pkg.meals.${i}.items`, j, m.items.length, it.name || "dish")}${delBtn(`pkg.meals.${i}.items`, j, it.name || "dish")}</div>
        </li>`).join(""),
      add: `<button class="btn small" type="button" data-act="add" data-new="pdish" data-list="pkg.meals.${i}.items">+ Add a dish</button>`,
      acts: `${moves("pkg.meals", i, p.meals.length, m.name || "meal")}<span class="sp"></span><button class="btn small danger" type="button" data-act="delsec" data-list="pkg.meals" data-i="${i}">Delete meal</button>`,
    })).join("");
    return `<div class="card">
        <h2>Package prices</h2>
        <p class="hint" style="margin:0 0 6px">Shown with the package menu on the website.</p>
        ${prices}
        <button class="btn small" type="button" data-act="add" data-new="price" data-list="pkg.prices">+ Add a price</button>
        <label class="f" style="margin-top:12px">Prices are${text("pkg.unit", p.unit, "Prices are", L.time, "per person per day")}</label>
      </div>
      <h2 style="margin:18px 0 0;color:var(--forest)">Meals</h2>
      <p class="hint" style="margin:2px 0 0">Untick "Available" to hide a dish without deleting it.</p>
      ${meals}
      <div class="adds"><button class="btn" type="button" data-act="add" data-new="meal" data-list="pkg.meals">+ Add a meal</button></div>
      <div class="card"><label class="f">Note under the menu${text("pkg.note", p.note, "Note under the menu", L.note, "e.g. The menu changes for stays over two nights.")}</label></div>`;
  }

  function alcHtml() {
    const a = draft.alc;
    const times = a.times.map((t, i) => `<div class="row2 time">
        ${text(`alc.times.${i}.name`, t.name, "Meal", L.title, "e.g. Lunch")}
        ${text(`alc.times.${i}.time`, t.time, "Time", L.time, "e.g. 12:00 – 3:00 pm")}
        ${delBtn("alc.times", i, t.name || "this time")}
      </div>`).join("");
    const secs = a.sections.map((s, i) => {
      const off = s.items.filter((it) => it.off).length;
      return section({
        id: s.id, title: s.title || "New section", sub: `${s.items.length} dish${s.items.length === 1 ? "" : "es"}${off ? ` · ${off} not available` : ""}`,
        meta: `<label class="f full">Section title${text(`alc.sections.${i}.title`, s.title, "Section title", L.title, "e.g. Starters")}</label>
               <label class="f">Line under the title${text(`alc.sections.${i}.note`, s.note, "Line under the title", L.note, "optional")}</label>
               <label class="f">Line at the end${text(`alc.sections.${i}.foot`, s.foot, "Line at the end", L.note, "optional")}</label>`,
        items: s.items.map((it, j) => `<li class="item${it.off ? " off" : ""}" data-name="${esc(it.name.toLowerCase())}">
            ${typeSel(`alc.sections.${i}.items.${j}.type`, it.type)}
            ${text(`alc.sections.${i}.items.${j}.name`, it.name, "Dish", L.name, "Dish")}
            <div class="line2">
              <span class="qty">${text(`alc.sections.${i}.items.${j}.qty`, it.qty, "Portion", L.qty, "Portion, e.g. 2 pcs")}</span>
              ${priceIn(`alc.sections.${i}.items.${j}.price`, it.price, `${it.name || "Dish"} price`)}
            </div>
            <div class="line2">${avail(`alc.sections.${i}.items.${j}.off`, it.off)}${moves(`alc.sections.${i}.items`, j, s.items.length, it.name || "dish")}${delBtn(`alc.sections.${i}.items`, j, it.name || "dish")}</div>
          </li>`).join(""),
        add: `<button class="btn small" type="button" data-act="add" data-new="dish" data-list="alc.sections.${i}.items">+ Add a dish</button>`,
        acts: `${moves("alc.sections", i, a.sections.length, s.title || "section")}<span class="sp"></span><button class="btn small danger" type="button" data-act="delsec" data-list="alc.sections" data-i="${i}">Delete section</button>`,
      });
    }).join("");
    return `<div class="find">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input id="find" type="search" value="${esc(query)}" placeholder="Find a dish, e.g. chicken" aria-label="Find a dish">
      </div>
      <p class="hint" style="margin:0 0 4px">Untick "Available" to hide a dish without deleting it.</p>
      ${secs}
      <div class="adds"><button class="btn" type="button" data-act="add" data-new="section" data-list="alc.sections">+ Add a section</button></div>
      <div class="card">
        <h2>Meal times</h2>
        <p class="hint" style="margin:0 0 6px">The strip at the top of the à la carte menu.</p>
        ${times}
        <button class="btn small" type="button" data-act="add" data-new="time" data-list="alc.times">+ Add a time</button>
      </div>`;
  }

  function section(o) {
    return `<details class="sec" data-id="${o.id}"${openIds.has(o.id) ? " open" : ""}>
      <summary><b>${esc(o.title)}</b><span class="n">${esc(o.sub)}</span>${chev}</summary>
      <div class="body">
        <div class="meta">${o.meta}</div>
        <ul class="items">${o.items}</ul>
        <div class="adds">${o.add}</div>
        <div class="secActs">${o.acts}</div>
      </div>
    </details>`;
  }

  // À la carte "Find a dish": only matching dishes, their sections opened.
  function applyFind() {
    const q = query.trim().toLowerCase();
    document.querySelectorAll("#editor .sec").forEach((sec) => {
      let any = false;
      sec.querySelectorAll(".item").forEach((li) => {
        const hit = !q || (li.dataset.name || "").includes(q);
        li.hidden = !hit;
        li.classList.toggle("match", !!q && hit);
        any = any || hit;
      });
      sec.hidden = !!q && !any;
      if (q && any) sec.open = true;
    });
  }

  /* ---------- Editing ---------- */
  const NEW = {
    price: () => ({ id: M.newId(), name: "", price: 0, type: "veg" }),
    pdish: () => ({ id: M.newId(), name: "", desc: "", type: "veg" }),
    dish: () => ({ id: M.newId(), name: "", qty: "", price: 0, type: "veg" }),
    time: () => ({ id: M.newId(), name: "", time: "" }),
    meal: () => ({ id: M.newId(), name: "", time: "", items: [] }),
    section: () => ({ id: M.newId(), title: "", note: "", foot: "", items: [] }),
  };

  const ed = $("editor");
  ed.addEventListener("input", (e) => {
    const el = e.target;
    if (el.id === "find") { query = el.value; applyFind(); return; }
    const path = el.dataset.path;
    if (!path) return;
    if ("avail" in el.dataset) {
      const item = getAt(path.replace(/\.off$/, ""));
      if (el.checked) delete item.off; else item.off = true;
      el.closest(".item").classList.toggle("off", !el.checked);
    } else if ("num" in el.dataset) {
      const n = parseInt(el.value, 10);
      setAt(path, Number.isFinite(n) ? n : 0);
    } else {
      setAt(path, el.value);
      if (/\.name$/.test(path) && el.closest(".item")) el.closest(".item").dataset.name = el.value.toLowerCase();
    }
    refreshSummary(el.closest(".sec"));
    updateBar();
  });
  // Selects fire "change" (and "input" in most browsers): handle both the same way.
  ed.addEventListener("change", (e) => {
    if (e.target.tagName === "SELECT" && e.target.dataset.path) { setAt(e.target.dataset.path, e.target.value); updateBar(); }
  });
  ed.addEventListener("toggle", (e) => {
    const d = e.target;
    if (!d.classList || !d.classList.contains("sec")) return;
    if (d.open) openIds.add(d.dataset.id); else openIds.delete(d.dataset.id);
  }, true);

  // A section's or meal's heading follows its title, time and dish count as you type.
  function refreshSummary(sec) {
    if (!sec) return;
    const list = tab === "pkg" ? draft.pkg.meals : draft.alc.sections;
    const s = list.find((x) => x.id === sec.dataset.id);
    if (!s) return;
    sec.querySelector("summary b").textContent = (tab === "pkg" ? s.name : s.title) || (tab === "pkg" ? "New meal" : "New section");
    const off = s.items.filter((it) => it.off).length;
    sec.querySelector("summary .n").textContent = tab === "pkg"
      ? [s.time, `${s.items.length} dish${s.items.length === 1 ? "" : "es"}`].filter(Boolean).join(" · ")
      : `${s.items.length} dish${s.items.length === 1 ? "" : "es"}${off ? ` · ${off} not available` : ""}`;
  }

  let armed = null; // the "Delete section" button waiting for a second tap
  ed.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const list = getAt(b.dataset.list);
    const i = Number(b.dataset.i);
    switch (b.dataset.act) {
      case "add": {
        const x = NEW[b.dataset.new]();
        list.push(x);
        if (b.dataset.new === "meal" || b.dataset.new === "section") openIds.add(x.id);
        const sec = b.closest(".sec");
        if (sec) openIds.add(sec.dataset.id);
        render();
        focusNew(b.dataset.list, list.length - 1);
        return;
      }
      case "del":
        list.splice(i, 1);
        break;
      case "delsec": {
        if (armed !== b) {
          if (armed) armed.textContent = armed.dataset.label;
          armed = b;
          b.dataset.label = b.textContent;
          b.textContent = "Tap again to delete";
          setTimeout(() => { if (armed === b) { b.textContent = b.dataset.label; armed = null; } }, 4000);
          return;
        }
        armed = null;
        list.splice(i, 1);
        break;
      }
      case "up":
      case "down": {
        const j = b.dataset.act === "up" ? i - 1 : i + 1;
        if (j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        render();
        // Keep the moved row's button under the finger.
        const again = ed.querySelector(`button[data-act="${b.dataset.act}"][data-list="${b.dataset.list}"][data-i="${j}"]`);
        if (again && !again.disabled) again.focus(); else { const other = ed.querySelector(`button[data-list="${b.dataset.list}"][data-i="${j}"]`); if (other) other.focus(); }
        return;
      }
    }
    render();
  });

  function focusNew(listPath, i) {
    const el = ed.querySelector(`[data-path^="${listPath}.${i}."]:not(select)`);
    if (el) { el.focus(); el.scrollIntoView({ block: "center" }); }
  }

  document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    tab = b.dataset.tab;
    render();
  }));

  /* ---------- Changes, in words ---------- */
  const dirty = () => !!draft && JSON.stringify(draft) !== JSON.stringify(saved);
  const q = (s) => `“${esc(s || "(no name)")}”`;
  const money = (n) => `₹${num(n)}`;

  // What differs between two lists of dishes (or prices), matched by id.
  function itemChanges(where, before, after, kind) {
    const out = [];
    const old = new Map(before.map((x) => [x.id, x]));
    const now = new Map(after.map((x) => [x.id, x]));
    after.forEach((x) => {
      const o = old.get(x.id);
      if (!o) {
        out.push(`${where}: added ${q(x.name)}${kind !== "pdish" ? " " + money(x.price) : ""}${x.off ? " (not available)" : ""}`);
        return;
      }
      const bits = [];
      if (o.name !== x.name) bits.push(`renamed to ${q(x.name)}`);
      if (kind !== "pdish" && o.price !== x.price) bits.push(`<span class="chg"><s>${money(o.price)}</s> → <b>${money(x.price)}</b></span>`);
      if ((o.qty || "") !== (x.qty || "")) bits.push(`portion “${esc(x.qty || "none")}”`);
      if ((o.desc || "") !== (x.desc || "")) bits.push("details changed");
      if (o.type !== x.type) bits.push(`now ${TYPE_WORD[x.type]}`);
      if (!!o.off !== !!x.off) bits.push(x.off ? "<b>not available</b>" : "<b>available again</b>");
      if (bits.length) out.push(`${where}: ${q(o.name)} ${bits.join(", ")}`);
    });
    before.forEach((o) => { if (!now.has(o.id)) out.push(`${where}: removed ${q(o.name)}`); });
    const order = (l) => l.filter((x) => old.has(x.id) && now.has(x.id)).map((x) => x.id).join();
    if (order(before) !== order(after)) out.push(`${where}: order changed`);
    return out;
  }

  function changes() {
    const a = saved, b = draft, out = [];
    if (a.pkg.unit !== b.pkg.unit) out.push(`Package prices are now “${esc(b.pkg.unit)}”`);
    out.push(...itemChanges("Package prices", a.pkg.prices, b.pkg.prices, "price"));
    const oldMeals = new Map(a.pkg.meals.map((m) => [m.id, m]));
    b.pkg.meals.forEach((m) => {
      const o = oldMeals.get(m.id);
      if (!o) return out.push(`Package menu: added meal ${q(m.name)} with ${m.items.length} dish${m.items.length === 1 ? "" : "es"}`);
      if (o.name !== m.name) out.push(`Package menu: meal ${q(o.name)} renamed to ${q(m.name)}`);
      if (o.time !== m.time) out.push(`Package menu: ${q(m.name)} time “${esc(m.time)}”`);
      out.push(...itemChanges(`Package · ${esc(m.name || "meal")}`, o.items, m.items, "pdish"));
    });
    a.pkg.meals.forEach((o) => { if (!b.pkg.meals.some((m) => m.id === o.id)) out.push(`Package menu: removed meal ${q(o.name)}`); });
    const order = (l, other) => l.filter((x) => other.some((y) => y.id === x.id)).map((x) => x.id).join();
    if (order(a.pkg.meals, b.pkg.meals) !== order(b.pkg.meals, a.pkg.meals)) out.push("Package menu: meal order changed");
    if (a.pkg.note !== b.pkg.note) out.push("Package menu: note changed");

    const oldTimes = new Map(a.alc.times.map((t) => [t.id, t]));
    b.alc.times.forEach((t) => {
      const o = oldTimes.get(t.id);
      if (!o) out.push(`À la carte times: added ${q(t.name)} ${esc(t.time)}`);
      else if (o.name !== t.name || o.time !== t.time) out.push(`À la carte times: ${q(t.name)} ${esc(t.time)}`);
    });
    a.alc.times.forEach((o) => { if (!b.alc.times.some((t) => t.id === o.id)) out.push(`À la carte times: removed ${q(o.name)}`); });
    const oldSecs = new Map(a.alc.sections.map((s) => [s.id, s]));
    b.alc.sections.forEach((s) => {
      const o = oldSecs.get(s.id);
      if (!o) return out.push(`À la carte: added section ${q(s.title)} with ${s.items.length} dish${s.items.length === 1 ? "" : "es"}`);
      if (o.title !== s.title) out.push(`À la carte: section ${q(o.title)} renamed to ${q(s.title)}`);
      if (o.note !== s.note || o.foot !== s.foot) out.push(`À la carte · ${esc(s.title)}: notes changed`);
      out.push(...itemChanges(`À la carte · ${esc(s.title || "section")}`, o.items, s.items, "dish"));
    });
    a.alc.sections.forEach((o) => { if (!b.alc.sections.some((s) => s.id === o.id)) out.push(`À la carte: removed section ${q(o.title)} and its ${o.items.length} dish${o.items.length === 1 ? "" : "es"}`); });
    if (order(a.alc.sections, b.alc.sections) !== order(b.alc.sections, a.alc.sections)) out.push("À la carte: section order changed");
    return out;
  }

  function updateBar() {
    const d = dirty();
    const n = d ? changes().length || 1 : 0;
    $("count").innerHTML = d ? `<b>${n} change${n === 1 ? "" : "s"}</b> not saved` : live ? "No changes" : "Built-in menu · not saved yet";
    $("undoAll").disabled = !d;
    $("reviewBtn").disabled = !d && live;
    $("reviewBtn").textContent = d || live ? "Review & save" : "Switch on";
  }

  $("undoAll").addEventListener("click", () => {
    draft = M.clone(saved);
    render();
    toast("Changes undone.");
  });

  /* ---------- Review & save ---------- */
  $("reviewBtn").addEventListener("click", () => {
    const list = changes();
    const probs = M.problems(draft);
    $("reviewFor").textContent = C.properties[propKey].name + (live ? "" : " · the first save switches the editor on");
    $("probs").innerHTML = probs.map((p) => `<li>${esc(p)}</li>`).join("");
    $("changes").innerHTML = list.length ? list.map((c) => `<li>${c}</li>`).join("") : `<li>No changes: saves the built-in menu as it is.</li>`;
    $("saveBtn").disabled = probs.length > 0;
    $("reviewTitle").textContent = probs.length ? "Fix these first" : "Save these changes?";
    $("review").hidden = false;
    $(probs.length ? "backBtn" : "saveBtn").focus();
  });
  const closeReview = () => { $("review").hidden = true; $("reviewBtn").focus(); };
  $("backBtn").addEventListener("click", closeReview);
  $("review").addEventListener("click", (e) => { if (e.target === $("review")) closeReview(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("review").hidden) closeReview(); });

  $("saveBtn").addEventListener("click", async () => {
    if (saving) return;
    saving = true;
    $("saveBtn").disabled = true;
    $("saveBtn").textContent = "Saving…";
    try {
      const clean = M.normalize(draft);
      if (demo) { await new Promise((r) => setTimeout(r, 300)); demoStore[propKey] = { menu: clean, live: true, updatedBy: manager.id, updatedAt: new Date().toISOString(), updateTime: "" }; }
      else updateTime = await M.save(propKey, clean, await A.token(), manager.id, updateTime, !live);
      saved = clean;
      draft = M.clone(clean);
      live = true;
      meta = { updatedBy: manager.id, updatedAt: new Date().toISOString() };
      $("review").hidden = true;
      render();
      toast(demo ? "Demo: not saved." : "Saved. The website menu shows it now.");
    } catch (e) {
      console.error(e);
      if (e.status === 403) toast("You can't change the menu for this property.");
      else if (e.status === 400 || e.status === 409) toast("Someone else saved the menu just now. Reload the page to see their changes, then make yours again.");
      else toast("Couldn't save. Check your connection and try again.");
    } finally {
      saving = false;
      $("saveBtn").disabled = false;
      $("saveBtn").textContent = "Save: guests see it now";
    }
  });

  window.addEventListener("beforeunload", (e) => { if (dirty()) { e.preventDefault(); e.returnValue = ""; } });

  /* ---------- Toast ---------- */
  let toastTimer = 0;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 3600);
  }

  /* ---------- Start ---------- */
  // Local only: ?demo shows the editor without signing in or saving, to try the layout.
  const demo = local && params.has("demo");
  const demoStore = {};
  if (demo) { start({ name: "Demo", id: "+910000000000" }); return; }

  import("/package/auth.js").then((mod) => {
    A = mod;
    A.onUser(async (user) => {
      if (!user) return lock("Managers only. Sign in on the Package Generator first, then come back here.", true);
      const id = A.idOf(user);
      if (manager && manager.id === id) return;
      let m;
      try { m = id && (await P.loadManager(id)); }
      catch (e) { console.error(e); return lock("Couldn't reach the server. Check your connection and reload.", false); }
      // A password account only counts if the manager's document names it.
      if (m && !user.phoneNumber && m.uid !== user.uid) m = null;
      if (!m) return notManager(user);
      m.id = id;
      start(m);
    });
  }).catch((e) => {
    console.error(e);
    lock("Couldn't load sign-in. Check your connection and reload.", false);
  });
})();
