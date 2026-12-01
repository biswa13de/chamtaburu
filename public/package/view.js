/*
 * /p/<code> (and /package/view) — the guest's package page. The quote is
 * loaded from Firestore by its short code; links sent before short codes
 * existed carry it in #q= instead, and still work. Only the property's
 * address, check-in/out times and payment details are read from rates.js, so a corrected UPI ID
 * reaches quotes that were already sent.
 */
(async function () {
  const C = window.PACKAGE_CONFIG;
  const P = window.PKG;
  const $ = (id) => document.getElementById(id);
  const main = $("main");

  // /p/R6X6K2 on the live sites; /package/view.html?c=R6X6K2 in local dev.
  const code = ((location.pathname.match(/^\/p\/([^/]+)\/?$/) || [])[1] || new URLSearchParams(location.search).get("c") || "").toUpperCase();
  const legacy = new URLSearchParams(location.hash.slice(1)).get("q");

  let q = null;
  let failed = false;
  try {
    if (code) q = clean(await P.loadQuote(code));
    else if (legacy) q = clean(P.decode(legacy));
  } catch (err) {
    failed = /load failed/.test(err.message);
    q = null;
  }
  const prop = q && C.properties[q.p];
  // The package menu as managers last saved it (/package/menu-editor), like the
  // payment details: read live, so a corrected menu reaches packages already sent.
  const pkgMenu = q && q.mn && window.MENUS.SITES.includes(q.p) ? window.MENUS.pkgMeals(await window.MENUS.forGuests(q.p)) : null;

  // Anyone can create a quote document or hand-edit an old link, so coerce every
  // field to the type it should be before it gets near the page. Numbers and
  // dates are inserted unescaped below. The contact number must be an approved
  // one from rates.js (P.contactFor), so a doctored quote can't send guests
  // (or their advance) to a stranger.
  function clean(d) {
    if (!d || typeof d !== "object") return null;
    const n =(v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
    const s = (v) => (v == null ? "" : String(v).slice(0, 2000));
    const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
    const arr = (v) => (Array.isArray(v) ? v.slice(0, 60) : []);
    const p = C.properties[d.p] ? d.p : "";
    if (!p || !date(d.ci) || !date(d.co)) return null;
    const ph = P.contactFor(d.m && d.m.ph, p);
    return {
      id: s(d.id).replace(/[^A-Z0-9-]/gi, ""), p, cd: date(d.cd), vu: date(d.vu),
      m: { n: s(d.m && d.m.n) || "our team", ph },
      g: s(d.g), ci: d.ci, co: d.co, n: n(d.n), a: n(d.a), k: n(d.k),
      l: arr(d.l).map((l) => [s(l[0]), s(l[1]), n(l[2])]),
      sub: n(d.sub), dis: n(d.dis), ov: d.ov ? 1 : 0, gp: Number(d.gp) || 0, gst: n(d.gst),
      tot: n(d.tot), ap: n(d.ap), adv: n(d.adv),
      // Room only (no meal plan): the default "Meals as per the selected plan" line would mislead.
      inc: arr(d.inc).map(s).filter((x) => d.mn || !/^meals as per the selected plan\.?$/i.test(x)), exc: arr(d.exc).map(s), note: s(d.note), mn: d.mn ? 1 : 0, gi: d.gi ? 1 : 0, ft: arr(d.ft).map(s),
      rs: arr(d.rs).map((x) => s(x).slice(0, 200)), // a split stay's rooms by night
      rm: s(d.rm).slice(0, 300),
      tr: arr(d.tr).filter((c) => /^[2-9A-HJKMNP-Z]{6}$/.test(c)).slice(0, 4), // a trip: every part's code
      ev: (C.events || []).filter((e) => arr(d.ev).includes(e.id)), // text from rates.js, never the quote
    };
  }

  if (!q || !prop) {
    main.innerHTML = failed
      ? `<div class="empty"><h2>Couldn't load your package</h2>
          <p class="muted">Please check your internet connection and open the link again.</p></div>`
      : `<div class="empty"><h2>We couldn't find this package</h2>
          <p class="muted">Please open the full link from your WhatsApp message, or ask us to send it again.</p></div>`;
    return;
  }

  document.title = `Your Package · ${prop.name}`;
  $("propName").textContent = prop.name;
  $("guestLine").textContent = q.g ? `Prepared for ${q.g}` : "";

  // Numbers to call: the property's booking managers if it lists them, else the manager.
  const calls = P.bookingCalls(prop);
  if (!calls.length) calls.push({ name: q.m.n, phone: q.m.ph });
  const expired = q.vu && q.vu < P.today();
  const guests = P.plural(q.a, "adult") + (q.k ? ", " + P.kids(q.k) : "");
  const row = (label, amt, cls = "sum") => `<tr class="${cls}"><td>${label}</td><td class="amt">${amt}</td></tr>`;
  const list = (items) => `<ul class="list">${items.map((i) => `<li>${P.esc(i)}</li>`).join("")}</ul>`;

  let totals = row("Subtotal", P.inr(q.sub));
  if (q.dis > 0) totals += row(q.ov ? "Special price discount" : "Discount", "− " + P.inr(q.dis));
  if (q.dis < 0) totals += row("Adjustment", "+ " + P.inr(-q.dis));
  if (q.gp) totals += row(q.gi ? `Includes GST ${q.gp}%` : `GST ${q.gp}%`, P.inr(q.gst));
  totals += row("Total", P.inr(q.tot), "total");
  if (q.adv) totals += row(`Advance to confirm (${q.ap}%)`, P.inr(q.adv), "adv");

  // The same day of meals as /package/menu, with a link there to share it.
  function menuCard(m, p = q.p) {
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // no clean URLs in local dev
    const href = `/package/menu${local ? ".html" : ""}?p=${p}`;
    return `<div class="card"><h2>Your meals</h2>${P.legendHtml()}${P.mealsHtml(m)}
      ${m.note ? `<p class="muted" style="margin:12px 0 0">${P.esc(m.note)}</p>` : ""}
      <p class="actions" style="margin:14px 0 0;justify-content:flex-start"><a class="btn small" href="${href}">Open the menu to share</a></p></div>`;
  }

  function eventCard(e) {
    return `<div class="card"><h2>${P.esc(e.title)}</h2>
      <p class="muted" style="margin:0 0 8px">${P.esc(e.when)} · included in your package</p>
      <p style="margin:0 0 8px">${P.esc(e.text)}</p>${list(e.items)}</div>`;
  }

  const confirmText = encodeURIComponent(`Hi ${q.m.n}, I'd like to confirm my package ${q.id} at ${prop.name} (${P.fmtDate(q.ci)} → ${P.fmtDate(q.co)}).`);
  const askText = encodeURIComponent(`Hi ${q.m.n}, I have a question about package ${q.id}.`);

  // Opened with the generator's Preview button (#preview): a way back to it.
  // Links sent to guests never carry #preview.
  const preview = location.hash === "#preview";

  main.innerHTML = `
    ${preview ? `<p class="actions" style="margin:12px 0 0"><button class="btn" type="button" id="back">← Back to Package Generator</button></p>` : ""}
    <p class="ref">Ref ${P.esc(q.id)}${q.cd ? " · " + P.fmtDate(q.cd) : ""}
      ${q.vu ? `· <span class="status${expired ? " expired" : ""}">${expired ? "Expired" : "Valid until"} ${P.fmtDate(q.vu)}</span>` : ""}</p>

    <div class="card meta">
      <div><b>${P.fmtDate(q.ci)}</b><span>Check-in${prop.checkIn ? " from " + P.esc(prop.checkIn) : ""}</span></div>
      <div><b>${P.fmtDate(q.co)}</b><span>Check-out${prop.checkOut ? " by " + P.esc(prop.checkOut) : ""} · ${P.plural(q.n, "night")}</span></div>
      <div><b>${guests}</b><span>Guests</span></div>
    </div>

    ${q.rs.length ? `<div class="card"><h2>Your rooms</h2><p class="muted" style="margin:0 0 6px">You move rooms during your stay. By night:</p>${list(q.rs)}</div>` : ""}

    <div class="card">
      <h2>Your package</h2>
      <table class="lines">
        ${q.l.map((l) => `<tr><td>${P.esc(l[0])}${l[1] ? `<span class="d">${P.esc(l[1])}</span>` : ""}</td><td class="amt">${P.inr(l[2])}</td></tr>`).join("")}
        ${totals}
      </table>
    </div>

    ${q.note ? `<div class="card"><h2>A note for you</h2><p style="margin:0;white-space:pre-line">${P.esc(q.note)}</p></div>` : ""}
    ${q.ev.map(eventCard).join("")}
    ${q.ft.length ? `<div class="card"><h2>Your cottage</h2>${list(q.ft)}</div>` : ""}
    ${q.inc.length ? `<div class="card"><h2>Included</h2>${list(q.inc)}</div>` : ""}
    ${q.mn && pkgMenu && pkgMenu.meals.length ? menuCard(pkgMenu) : ""}
    ${q.exc.length ? `<div class="card"><h2>Not included</h2>${list(q.exc)}</div>` : ""}

    <div class="card">
      <h2>Confirm your booking</h2>
      ${payment()}
    </div>

    <div class="actions">
      <a class="btn wa" href="https://wa.me/${q.m.ph}?text=${confirmText}" target="_blank" rel="noopener">Confirm on WhatsApp</a>
      <a class="btn" href="https://wa.me/${q.m.ph}?text=${askText}" target="_blank" rel="noopener">Ask a question</a>
      ${calls.map((c) => `<a class="btn" href="tel:+${c.phone}">Call ${P.esc(c.name)}</a>`).join("")}
      <button class="btn" type="button" id="print">Save as PDF</button>
    </div>`;
  // A trip (stays at both properties, made as linked packages): every part on
  // one page, one total, one advance paid to the Village.
  let payProp = prop;
  const legs = q.tr.length > 1 ? await loadTrip() : [];
  if (legs.length > 1) {
    const menus = {};
    for (const l of legs) if (l.mn && !menus[l.p]) menus[l.p] = window.MENUS.pkgMeals(await window.MENUS.forGuests(l.p));
    document.title = "Your Trip · Chamtaburu";
    $("propName").textContent = "Chamtaburu · your trip";
    main.innerHTML = tripHtml(legs, menus);
  }

  async function loadTrip() {
    const own = (q.id || "").slice(-6);
    const others = await Promise.all(q.tr.filter((c) => c !== own && c !== code).map((c) => P.loadQuote(c).then(clean).catch(() => null)));
    return [q, ...others.filter((o) => o && C.properties[o.p])].sort((a, b) => (a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0));
  }

  function tripHtml(legs, menus) {
    payProp = C.properties[legs.some((l) => l.p === "village") ? "village" : legs[0].p];
    const name = (l) => C.properties[l.p].name;
    const tot = legs.reduce((n, l) => n + l.tot, 0);
    const adv = legs.reduce((n, l) => n + l.adv, 0);
    const refs = legs.map((l) => l.id).join(" + ");
    const a = Math.max(...legs.map((l) => l.a)), k = Math.max(...legs.map((l) => l.k));
    const vu = legs.map((l) => l.vu).filter(Boolean).sort()[0];
    const exp = vu && vu < P.today();
    // Moving on the same day: check-out of one, check-in at the other.
    const moves = legs.slice(1).map((l, i) => {
      const from = C.properties[legs[i].p], to = C.properties[l.p];
      return legs[i].co === l.ci ? `On ${P.fmtDate(l.ci)}, check out of ${from.name} by ${from.checkOut}, then check in at ${to.name} from ${to.checkIn}. Ask us if you'd like a car between the two.` : "";
    }).filter(Boolean);
    // Car hire and tours belong to the whole trip, whichever part carries their price:
    // listed once, with the pickup on arrival and the drop on departure.
    const CARS = new Set((C.addons || []).filter((x) => x.group === "Car hire").map((x) => x.name));
    const isCar = (line) => CARS.has(line[0]);
    const day = (d) => P.fmtDate(d).replace(/ \d{4}$/, "");
    const cars = legs.flatMap((l) => l.l.filter(isCar)).map((x) => {
      const when = /^Pickup/i.test(x[0]) ? day(legs[0].ci) : /^Drop/i.test(x[0]) ? day(legs[legs.length - 1].co) : "";
      return [x[0], [x[1], when].filter(Boolean).join(" · "), x[2]];
    });
    // Included / Not included once for the trip; a line only one property has says which.
    const merged = (key) => {
      const out = [];
      legs.forEach((l) => l[key].forEach((x) => { if (!out.some((y) => y.x === x)) out.push({ x, at: legs.filter((m) => m[key].includes(x)) }); }));
      return out.map(({ x, at }) => (at.length === legs.length ? x : `${x} (${at.map((m) => name(m).replace(/^Chamtaburu\s+/, "")).join(", ")})`));
    };
    const inc = merged("inc"), exc = merged("exc");
    const legTotals = (l) => {
      let t = row("Subtotal", P.inr(l.sub));
      if (l.dis > 0) t += row(l.ov ? "Special price discount" : "Discount", "− " + P.inr(l.dis));
      if (l.dis < 0) t += row("Adjustment", "+ " + P.inr(-l.dis));
      if (l.gp) t += row(l.gi ? `Includes GST ${l.gp}%` : `GST ${l.gp}%`, P.inr(l.gst));
      return t + row("Total", P.inr(l.tot), "total");
    };
    const part = (l, i) => {
      const p = C.properties[l.p];
      return `<h2 class="part">Part ${i + 1} · ${P.esc(p.name)}</h2>
      <div class="card meta">
        <div><b>${P.fmtDate(l.ci)}</b><span>Check-in${p.checkIn ? " from " + P.esc(p.checkIn) : ""}</span></div>
        <div><b>${P.fmtDate(l.co)}</b><span>Check-out${p.checkOut ? " by " + P.esc(p.checkOut) : ""} · ${P.plural(l.n, "night")}</span></div>
        <div><b>${P.esc(l.id)}</b><span>Ref</span></div>
      </div>
      ${l.rs.length ? `<div class="card"><h2>Your rooms</h2><p class="muted" style="margin:0 0 6px">You move rooms during this part. By night:</p>${list(l.rs)}</div>` : ""}
      <div class="card"><h2>Your package</h2><table class="lines">
        ${l.l.filter((x) => !isCar(x)).map((x) => `<tr><td>${P.esc(x[0])}${x[1] ? `<span class="d">${P.esc(x[1])}</span>` : ""}</td><td class="amt">${P.inr(x[2])}</td></tr>`).join("")}
        ${l.l.some(isCar) ? `<tr><td>Car hire &amp; tours<span class="d">For the whole trip: see below</span></td><td class="amt">${P.inr(l.l.filter(isCar).reduce((n, x) => n + x[2], 0))}</td></tr>` : ""}
        ${legTotals(l)}
      </table></div>
      ${l.note ? `<div class="card"><h2>A note for you</h2><p style="margin:0;white-space:pre-line">${P.esc(l.note)}</p></div>` : ""}
      ${l.ev.map(eventCard).join("")}
      ${l.ft.length ? `<div class="card"><h2>Your cottage</h2>${list(l.ft)}</div>` : ""}
      ${l.mn && menus[l.p] && menus[l.p].meals.length ? menuCard(menus[l.p], l.p) : ""}`;
    };
    const confirm = encodeURIComponent(`Hi ${q.m.n}, I'd like to confirm my trip ${refs} (${legs.map((l) => `${name(l)} ${P.fmtDate(l.ci)} → ${P.fmtDate(l.co)}`).join(", ")}).`);
    const ask = encodeURIComponent(`Hi ${q.m.n}, I have a question about my trip ${refs}.`);
    const tcalls = P.bookingCalls(payProp);
    if (!tcalls.length) tcalls.push({ name: q.m.n, phone: q.m.ph });
    return `
      ${preview ? `<p class="actions" style="margin:12px 0 0"><button class="btn" type="button" id="back">← Back to Package Generator</button></p>` : ""}
      <p class="ref">Trip · Ref ${P.esc(refs)}${vu ? ` · <span class="status${exp ? " expired" : ""}">${exp ? "Expired" : "Valid until"} ${P.fmtDate(vu)}</span>` : ""}</p>
      <div class="card"><h2>Your trip</h2>
        <ol class="trip">${legs.map((l) => `<li><b>${P.esc(name(l))}</b><span>${P.fmtDate(l.ci)} → ${P.fmtDate(l.co)} · ${P.plural(l.n, "night")}</span></li>`).join("")}</ol>
        <p class="muted" style="margin:8px 0 0">Guests: ${P.plural(a, "adult")}${k ? ", " + P.kids(k) : ""}</p>
        ${moves.map((m) => `<p class="move">${P.esc(m)}</p>`).join("")}
      </div>
      ${legs.map(part).join("")}
      ${cars.length ? `<h2 class="part">For your whole trip</h2>
      <div class="card"><h2>Car hire &amp; tours</h2><table class="lines">
        ${cars.map((x) => `<tr><td>${P.esc(x[0])}${x[1] ? `<span class="d">${P.esc(x[1])}</span>` : ""}</td><td class="amt">${P.inr(x[2])}</td></tr>`).join("")}
      </table><p class="muted" style="margin:8px 0 0;font-size:.85rem">Already in the part totals above.</p></div>` : `<h2 class="part">For your whole trip</h2>`}
      ${inc.length ? `<div class="card"><h2>Included</h2>${list(inc)}</div>` : ""}
      ${exc.length ? `<div class="card"><h2>Not included</h2>${list(exc)}</div>` : ""}
      <div class="card"><h2>Trip total</h2><table class="lines">
        ${legs.map((l) => row(P.esc(name(l)), P.inr(l.tot))).join("")}
        ${row("Total for the trip", P.inr(tot), "total")}
        ${adv ? row("Advance to confirm", P.inr(adv), "adv") : ""}
      </table></div>
      <div class="card"><h2>Confirm your trip</h2>
        <p class="muted" style="margin:0 0 10px">One advance for the whole trip, paid to ${P.esc(payProp.name)}.</p>
        ${payment(payProp, adv, tot, refs)}
      </div>
      <div class="actions">
        <a class="btn wa" href="https://wa.me/${q.m.ph}?text=${confirm}" target="_blank" rel="noopener">Confirm on WhatsApp</a>
        <a class="btn" href="https://wa.me/${q.m.ph}?text=${ask}" target="_blank" rel="noopener">Ask a question</a>
        ${tcalls.map((c) => `<a class="btn" href="tel:+${c.phone}">Call ${P.esc(c.name)}</a>`).join("")}
        <button class="btn" type="button" id="print">Save as PDF</button>
      </div>`;
  }

  if (preview) {
    // Preview opens in its own tab, so closing it returns to the generator.
    // If the browser won't close it (or it opened in the same tab), go back.
    $("back").addEventListener("click", () => {
      window.close();
      setTimeout(() => (history.length > 1 ? history.back() : location.assign("/package")), 300);
    });
  }

  // The property's cancellation and refund terms (its website's /legal page).
  function terms(pp = prop) {
    return `<p class="muted" style="margin:8px 0 0;font-size:.85rem">Free cancellation within 24 hours of booking. <a href="https://${P.esc(pp.domain)}/legal#cancellation" target="_blank" rel="noopener">Cancellation &amp; refund policy</a></p>`;
  }

  // How to pay: `pp` is the property paid (a trip pays the Village), `adv` /
  // `tot` the amounts, `ref` the payment note.
  function payment(pp = prop, adv = q.adv, tot = q.tot, ref = q.id) {
    const steps = adv
      ? `<p style="margin:0">Pay the advance of <strong>${P.inr(adv)}</strong> to confirm, then send us the payment screenshot on WhatsApp.</p>`
      : `<p style="margin:0">Reply on WhatsApp to confirm your booking.</p>`;
    if (!pp.upi && !pp.bank && !pp.payLink) {
      return steps + `<p class="muted" style="margin:8px 0 0">${P.esc(q.m.n)} will share payment details with you on WhatsApp.</p>` + terms(pp);
    }
    let h = `<div class="pay">${steps}`;
    if (pp.payLink) {
      h += `<div class="online"><a class="btn primary" href="${P.esc(pp.payLink)}" target="_blank" rel="noopener">Pay ${P.inr(adv || tot)} online ↗</a>
        <span class="muted" style="font-size:.85rem">Opens our Cashfree payment page.${pp.upi || pp.bank ? ` Or pay by ${[pp.upi && "UPI", pp.bank && "bank transfer"].filter(Boolean).join(" or ")} below.` : ""}</span></div>`;
    }
    if (pp.upi) {
      const upiLink = `upi://pay?pa=${encodeURIComponent(pp.upi.id)}&pn=${encodeURIComponent(pp.upi.payee)}&am=${adv || tot}&cu=INR&tn=${encodeURIComponent(ref)}`;
      h += `<div class="upi"><div><span class="muted" style="font-size:.85rem">UPI ID</span><br><strong id="upiId">${P.esc(pp.upi.id)}</strong></div>
        <span style="display:flex;gap:8px"><button class="btn small" type="button" id="copyUpi">Copy</button><a class="btn small primary" href="${upiLink}">Pay with UPI app</a></span></div>`;
      if (pp.upi.qr) {
        h += `<figure class="qr"><img src="${P.esc(pp.upi.qr)}" width="232" height="232" alt="UPI QR code for ${P.esc(pp.upi.payee)}">
          <figcaption class="muted">Scan with any UPI app · ${P.esc(pp.upi.id)}</figcaption></figure>`;
      }
    }
    if (pp.bank) {
      const b = pp.bank;
      h += `<dl><dt>Account name</dt><dd>${P.esc(b.holder)}</dd><dt>Bank</dt><dd>${P.esc(b.name)}</dd><dt>Account no.</dt><dd>${P.esc(b.account)}</dd><dt>IFSC</dt><dd>${P.esc(b.ifsc)}</dd></dl>`;
    }
    return h + `<p class="muted" style="margin:0;font-size:.85rem">Please add <strong>${P.esc(ref)}</strong> as the payment note.</p>${terms(pp)}</div>`;
  }

  $("print").addEventListener("click", () => window.print());
  const copyUpi = $("copyUpi");
  if (copyUpi) copyUpi.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(payProp.upi.id); copyUpi.textContent = "Copied"; }
    catch { copyUpi.textContent = "Copy failed"; }
  });

  $("foot").hidden = false;
  $("footName").textContent = prop.name;
  $("footAddr").textContent = prop.address;
  $("footSite").href = "https://" + prop.domain;
  $("footSite").textContent = prop.domain;
  $("footLegal").textContent = `Prepared by ${q.m.n} · Prices in Indian Rupees${q.gp ? " · GST as shown" : ""}`;
  // A trip's page is for both properties.
  if (legs.length > 1) {
    const ps = [...new Set(legs.map((l) => l.p))].map((k) => C.properties[k]);
    $("footName").textContent = ps.map((p) => p.name).join(" & ");
    $("footAddr").innerHTML = ps.map((p) => `<b>${P.esc(p.name.replace(/^Chamtaburu\s+/, ""))}</b>: ${P.esc(p.address)}`).join("<br>");
    $("footSite").parentElement.innerHTML = ps.map((p) => `<a href="https://${P.esc(p.domain)}">${P.esc(p.domain)}</a>`).join(" · ");
    if (legs.some((l) => l.gp)) $("footLegal").textContent = `Prepared by ${q.m.n} · Prices in Indian Rupees · GST as shown`;
  }
})();
