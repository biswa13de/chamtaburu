/*
 * /package — manager-only package generator.
 *
 * Managers sign in with a code sent by SMS (auth.js). Their number picks the
 * manager from Firestore (P.loadManager), and firestore.rules only lets those
 * numbers save quotes (docs/village-resort-package.md, decision 1).
 *
 * A manager signed in on this phone is remembered (MANAGER_KEY), so the form
 * shows at once instead of after the sign-in code and manager check load;
 * those finish in the background, and saving waits for them.
 */
(function () {
  const C = window.PACKAGE_CONFIG;
  const P = window.PKG;
  const $ = (id) => document.getElementById(id);
  const DRAFT_KEY = "pkg-draft";
  const MANAGER_KEY = "pkg-manager";
  const storage = (s) => ({
    get(k) { try { return JSON.parse(s().getItem(k)); } catch { return null; } },
    set(k, v) { try { s().setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { s().removeItem(k); } catch { /* private mode */ } },
  });
  const store = storage(() => sessionStorage); // the draft: this tab only
  const kept = storage(() => localStorage); // the signed-in manager: until Sign out

  let manager = null;
  let prop = null;
  let propKey = "";
  let rooms = [];
  let addons = {};
  let custom = []; // the manager's own items: [{ n: name, q: quantity, p: price each }]
  let edits = {}; // a manager's own price per line, by line key (P.calculate)
  let fromReq = null; // the booking request this package answers, until it's saved

  /* ---------- Sign-in ---------- */
  let A = null; // auth.js, once loaded
  const loginErr = $("loginErr");
  // Resolves once Firebase confirms who is signed in; anything that needs
  // their ID token waits for it.
  let authReady;
  const authed = new Promise((r) => (authReady = r));
  const token = async () => { await authed; return A.token(); };

  // "98765 43210", "098765 43210" or "+91 98765 43210" → "+919876543210".
  function e164(s) {
    const d = s.replace(/\D/g, "");
    if (d.length === 10) return "+91" + d;
    if (d.length === 11 && d[0] === "0") return "+91" + d.slice(1);
    if (d.length === 12 && d.startsWith("91")) return "+" + d;
    return null;
  }

  const AUTH_ERRORS = {
    "auth/invalid-phone-number": "That doesn't look like a mobile number.",
    "auth/too-many-requests": "Too many tries. Wait a while and try again.",
    "auth/invalid-verification-code": "Wrong code. Check the SMS and try again.",
    "auth/code-expired": "That code has expired. Send a new one.",
    "auth/quota-exceeded": "Too many SMS sent today. Try again tomorrow.",
    // Also what Firebase returns when the SMS region policy doesn't allow India.
    "auth/operation-not-allowed": "Phone sign-in or SMS to India isn't switched on in Firebase yet.",
    "auth/configuration-not-found": "Sign-in isn't set up in Firebase yet (Authentication → Get started).",
    "auth/invalid-api-key": "Sign-in isn't set up yet (Firebase key missing in auth.js).",
    "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "Sign-in isn't set up yet (Firebase key missing in auth.js).",
    "auth/network-request-failed": "No connection. Check your internet and try again.",
    // Google's robot check (reCAPTCHA) failed or expired; common in apps' built-in browsers.
    "auth/invalid-app-credential": "Google's robot check failed. Open this page in Chrome or Safari (not inside WhatsApp), reload, and try again.",
    "auth/captcha-check-failed": "Google's robot check failed. Open this page in Chrome or Safari (not inside WhatsApp), reload, and try again.",
    "auth/missing-app-credential": "Google's robot check didn't load. Reload the page and try again.",
    "auth/web-storage-unsupported": "This browser blocks sign-in. Open the page in Chrome or Safari, not a private tab or an app's built-in browser.",
    "auth/unauthorized-domain": "This web address isn't allowed to sign in yet (Firebase → Authentication → Settings → Authorized domains).",
    "auth/timeout": "Google took too long to answer. Try again.",
    // Google holds back SMS it thinks is abuse, for a while.
    "auth/error-code:-39": "Google has paused SMS to this number for now. Try again in a few hours.",
    "auth/missing-verification-code": "Enter the 6-digit code from the SMS.",
    "auth/invalid-verification-id": "That code request has expired. Send a new code.",
    "auth/session-expired": "That code has expired. Send a new one.",
  };

  function showStep(step) {
    $("phoneForm").hidden = step !== "phone";
    $("codeForm").hidden = step !== "code";
    $(step === "phone" ? "loginPhone" : "loginCode").focus();
  }

  // Password sign-in has its own meaning for some codes.
  const PASSWORD_ERRORS = {
    "auth/invalid-credential": "Wrong number or password. No password yet? Use Send SMS code.",
    "auth/wrong-password": "Wrong number or password. No password yet? Use Send SMS code.",
    "auth/user-not-found": "Wrong number or password. No password yet? Use Send SMS code.",
    "auth/invalid-email": "That doesn't look like a mobile number.",
    "auth/user-disabled": "This sign-in has been switched off.",
    "auth/operation-not-allowed": "Password sign-in isn't switched on in Firebase yet (Sign-in method → Email/Password).",
  };

  async function signInStep(btn, label, fn, errors = {}) {
    const text = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    loginErr.textContent = "";
    try { await fn(); }
    catch (e) {
      console.error(e);
      // Unknown errors show their code, so it can be looked up.
      loginErr.textContent = errors[e && e.code] || AUTH_ERRORS[e && e.code] || `Couldn't sign in (${(e && (e.code || e.message)) || "unknown error"}). Try again.`;
    }
    finally { btn.disabled = false; btn.textContent = text; }
  }

  // Sign in (the form's submit) uses the password; Send SMS code the OTP.
  $("phoneForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const phone = e164($("loginPhone").value);
    if (!phone) { loginErr.textContent = "Enter your 10-digit mobile number."; return; }
    const pass = $("loginPass").value;
    if (!pass) { loginErr.textContent = "Enter your password, or use Send SMS code."; $("loginPass").focus(); return; }
    signInStep($("passBtn"), "Signing in…", () => A.signInWithPassword(phone, pass), PASSWORD_ERRORS);
  });

  $("sendBtn").addEventListener("click", () => {
    const phone = e164($("loginPhone").value);
    if (!phone) { loginErr.textContent = "Enter your 10-digit mobile number."; return; }
    signInStep($("sendBtn"), "Sending…", async () => {
      // Checked before sending, so an SMS never goes to a number that can't sign in.
      if (!(await P.loadManager(phone))) { loginErr.textContent = "This number isn't on the manager list."; return; }
      await A.sendCode(phone);
      $("codeSentTo").textContent = `Enter the 6-digit code sent by SMS to ${P.prettyPhone(phone.slice(1)).replace(/ /g, " ")}.`;
      $("loginCode").value = "";
      showStep("code");
    });
  });

  $("codeForm").addEventListener("submit", (e) => {
    e.preventDefault();
    signInStep($("codeBtn"), "Checking…", () => A.confirmCode($("loginCode").value.trim()));
  });

  $("changeNumber").addEventListener("click", () => {
    loginErr.textContent = "";
    showStep("phone");
  });

  $("logout").addEventListener("click", async () => {
    store.del(DRAFT_KEY);
    kept.del(MANAGER_KEY);
    if (A) await A.logout();
    location.reload();
  });

  // Back to the sign-in screen: signed out elsewhere, or removed as a manager.
  function lockOut(msg) {
    manager = null;
    kept.del(MANAGER_KEY);
    $("app").hidden = true;
    $("lock").hidden = false;
    $("loginWait").hidden = true;
    showStep("phone");
    loginErr.textContent = msg || "";
  }

  /* ---------- Setup ---------- */
  function start(m) {
    manager = m;
    m.props = m.props || Object.keys(C.properties);
    $("lock").hidden = true;
    $("app").hidden = false;
    $("who").textContent = m.name;
    $("placeholderBanner").hidden = !C.placeholder;

    const allowed = m.props.filter((k) => C.properties[k]);
    $("prop").innerHTML = allowed.map((k) => `<option value="${k}">${P.esc(C.properties[k].name)}</option>`).join("");
    $("prop").disabled = allowed.length < 2;
    const siteKey = location.hostname.indexOf("resort.") === 0 ? "resort" : "village";

    const draft = store.get(DRAFT_KEY);
    if (draft && allowed.includes(draft.propKey)) {
      restore(draft);
    } else {
      setProperty(allowed.includes(siteKey) ? siteKey : allowed[0]);
    }
    update();
    renderSwitch();
    syncLinks();
    showTab(ui.tab, true);
    loadPackages();
    loadRequests();
  }

  function setProperty(key) {
    propKey = key;
    prop = C.properties[key];
    $("prop").value = key;
    rooms = [newRoom(prop.rooms[0])];
    addons = {};
    custom = [];
    edits = {};
    $("addonsCard").open = false;
    $("meal").innerHTML = Object.entries(P.PLANS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    $("meal").value = "pkg";
    $("gst").value = prop.gst;
    $("advancePct").value = prop.advance;
    $("validUntil").value = P.addDays(P.today(), prop.validDays);
    $("inclusions").value = prop.inclusions.join("\n");
    $("exclusions").value = prop.exclusions.join("\n");
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // no clean URLs in local dev
    // On the live sites, the property's own domain, so the shared link's
    // preview shows that property's photo and name (scripts/generate-seo.mjs).
    const menuHost = /(^|\.)chamtaburu\.in$/.test(location.hostname) ? `https://${prop.domain}` : "";
    $("menuLink").href = `${menuHost}/package/menu${local ? ".html" : ""}?p=${key}`;
    syncLinks();
    syncEvents();
    renderRooms();
    renderAddons();
    renderCustom();
    loadCalendar(key);
  }

  // The rate calendar's rates replace rates.js once it exists (P.loadCalendar).
  // Until it loads, or if it can't, the rates.js rates show.
  const calendars = {};
  function loadCalendar(key) {
    if (!calendars[key]) calendars[key] = P.loadCalendar(key).catch((e) => { console.error(e); delete calendars[key]; return null; });
    calendars[key].then((cal) => {
      C.properties[key].calendar = cal;
      if (key !== propKey) return;
      renderRooms();
      update();
    });
  }

  /* ---------- Rooms & add-ons ---------- */
  // A row is `q` rooms of one type, each with `a` adults and `k` children; `pr`
  // is the manager's package rate per adult and `rr` their Room only rate per
  // room per night (blank = rate card). `nt`: the nights it's booked for, when
  // not all of them (a split stay: one room on 24 Dec, another on 25–26 Dec);
  // see P.rowNights.
  const newRoom = (room) => ({ id: room.id, ac: false, q: 1, a: room.adults, k: 0, pr: "", rr: "" });
  const isPackage = () => $("meal").value !== "room";

  // "Tue 24": a night chip.
  const nightChip = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" });
  // Drops nights outside the stay after a date change; a row with none left, or all, is back to every night.
  function tidyNights() {
    const all = P.stayNights($("ci").value, $("co").value);
    if (!all.length) return; // dates being typed: keep the choice
    rooms.forEach((r) => {
      if (!r.nt) return;
      const keep = all.filter((d) => r.nt.includes(d));
      if (!keep.length || keep.length === all.length) delete r.nt;
      else r.nt = keep;
    });
  }

  function renderRooms() {
    tidyNights();
    const all = P.stayNights($("ci").value, $("co").value);
    $("rooms").innerHTML = rooms.map((r, i) => {
      const room = prop.rooms.find((x) => x.id === r.id) || prop.rooms[0];
      const opts = prop.rooms.map((x) => {
        const cap = "up to " + (x.max || x.adults) + " adults";
        const rate = P.nightlyRate(prop, x, false, $("ci").value || P.today()).rate;
        return `<option value="${x.id}"${x.id === room.id ? " selected" : ""}>${P.esc(x.name)} — ${P.inr(rate)} · ${cap}</option>`;
      }).join("");
      return `<div class="row" data-i="${i}">
        <select data-k="id" aria-label="Room type">${opts}</select>
        <label class="mini">Rooms<input type="number" min="1" max="20" value="${r.q}" data-k="q"></label>
        <label class="mini">Adults / room<input type="number" min="1" max="${room.max || room.adults}" value="${r.a}" data-k="a"></label>
        <label class="mini">Children ${P.esc(prop.childAge)}<input type="number" min="0" max="6" value="${r.k}" data-k="k"></label>
        ${isPackage()
          ? `<label class="mini">₹ per adult<input type="number" min="0" step="50" inputmode="numeric" value="${P.esc(r.pr || "")}" data-k="pr"></label>`
          : `<label class="mini">₹ per night<input type="number" min="0" step="50" inputmode="numeric" value="${P.esc(r.rr || "")}" data-k="rr"></label>
             <label class="ac${room.ac ? "" : " off"}"><input type="checkbox" data-k="ac"${r.ac ? " checked" : ""}> AC</label>`}
        <button class="btn small" type="button" data-k="del" aria-label="Remove room"${rooms.length < 2 ? " disabled" : ""}>✕</button>
        ${all.length > 1 ? nightsChips(r, all) : ""}
      </div>`;
    }).join("");
  }
  // Which nights this room is for. All ticked = the whole stay (the usual case).
  function nightsChips(r, all) {
    const on = new Set(P.rowNights(r, $("ci").value, $("co").value));
    const some = on.size < all.length;
    return `<div class="nts" role="group" aria-label="Nights for this room">
      <span>${some ? "Nights" : "All nights"}</span>
      ${all.map((d) => `<button type="button" class="nt" data-k="nt" data-d="${d}" aria-pressed="${on.has(d)}" aria-label="${P.fmtDate(d)}">${nightChip(d)}</button>`).join("")}
    </div>`;
  }
  $("rooms").addEventListener("input", (e) => {
    const row = e.target.closest(".row");
    if (!row) return;
    const r = rooms[row.dataset.i];
    const k = e.target.dataset.k;
    const n = Math.max(0, parseInt(e.target.value, 10) || 0);
    if (k === "id") { Object.assign(r, newRoom(prop.rooms.find((x) => x.id === e.target.value)), { q: r.q, nt: r.nt }); if (!r.nt) delete r.nt; renderRooms(); }
    if (k === "ac") r.ac = e.target.checked;
    if (k === "q" || k === "a" || k === "k") r[k] = n;
    if (k === "pr") r.pr = e.target.value;
    if (k === "rr") r.rr = e.target.value;
    update();
  });
  $("rooms").addEventListener("click", (e) => {
    const chip = e.target.closest('[data-k="nt"]');
    if (chip) {
      const r = rooms[chip.closest(".row").dataset.i];
      const all = P.stayNights($("ci").value, $("co").value);
      const on = new Set(P.rowNights(r, $("ci").value, $("co").value));
      const d = chip.dataset.d;
      if (on.has(d)) {
        if (on.size === 1) { toast("A room needs at least one night. To drop it, remove the room."); return; }
        on.delete(d);
      } else on.add(d);
      if (on.size === all.length) delete r.nt;
      else r.nt = all.filter((x) => on.has(x));
      renderRooms();
      update();
      const again = $("rooms").querySelector(`.row[data-i="${chip.closest(".row").dataset.i}"] [data-d="${d}"]`);
      if (again) again.focus();
      return;
    }
    if (e.target.dataset.k !== "del") return;
    rooms.splice(e.target.closest(".row").dataset.i, 1);
    renderRooms();
    update();
  });
  $("addRoom").addEventListener("click", () => {
    const used = rooms.map((r) => r.id);
    const next = prop.rooms.find((x) => !used.includes(x.id)) || prop.rooms[0];
    rooms.push(newRoom(next));
    renderRooms();
    update();
  });

  const unitLabel = { stay: "per stay", person: "per person", night: "per night", car: "per car" };
  const qtyLabel = { car: "cars", kg: "kg", person: "people" };
  const CAR_SIZES = ["5", "9"];
  function addonPrice(a) {
    if (a.unit === "kg") return `${P.inr(Object.values(a.price)[0])} for 1 kg`;
    return `${P.inr(a.price)} ${unitLabel[a.unit]}`;
  }
  // Each add-on has its own price box, the same edit as its line in the price
  // table (P.calculate's `edits`), so it can be changed in either place.
  function renderAddons() {
    let group = null;
    const list = P.addonsFor(prop);
    $("addons").innerHTML = (list.length ? `<div class="addon-head"><span></span><span>Qty</span><span>₹ price</span></div>` : "") + list.map((a) => {
      const q = addons[a.id] || 0;
      const head = a.group && a.group !== group ? `<p class="grp">${P.esc((group = a.group))}</p>` : "";
      // Car hire: a number of cars for each size, so a group can mix them.
      if (a.unit === "car") {
        const cars = q ? P.carQty(q) : { 5: 1 };
        const sizes = CAR_SIZES.filter((sz) => a.price[sz] != null);
        return `${head}<label class="addon carHead" data-id="${a.id}">
          <input type="checkbox"${q ? " checked" : ""} data-k="on">
          <span>${P.esc(a.name)}${a.desc ? `<small>${P.esc(a.desc)}</small>` : ""}</span>
        </label>` + sizes.map((sz, i) => `<label class="addon sub${i === sizes.length - 1 ? " last" : ""}" data-id="${a.id}" data-size="${sz}">
          <span></span>
          <span>${sz}-seater<small>${P.inr(a.price[sz])} per car</small></span>
          <input type="number" min="0" max="20" value="${cars[sz] || 0}" data-k="q" aria-label="${P.esc(a.name)}, ${sz}-seater cars"${q ? "" : " disabled"}>
          <input type="number" min="0" step="1" inputmode="numeric" data-k="pr" aria-label="${P.esc(a.name)}, ${sz}-seater price"${q && cars[sz] ? "" : " disabled"}>
        </label>`).join("");
      }
      return `${head}<label class="addon" data-id="${a.id}">
        <input type="checkbox"${q ? " checked" : ""} data-k="on">
        <span>${P.esc(a.name)}<small>${addonPrice(a)}${a.desc ? " · " + P.esc(a.desc) : ""}</small></span>
        <input type="number" min="1" max="60" value="${q || defaultAddonQty(a)}" data-k="q" aria-label="${P.esc(a.name)} ${qtyLabel[a.unit] || "quantity"}"${q ? "" : " disabled"}>
        <input type="number" min="0" step="1" inputmode="numeric" data-k="pr" aria-label="${P.esc(a.name)} price"${q ? "" : " disabled"}>
      </label>`;
    }).join("");
    if (result) syncAddonPrices(result);
  }
  // Rate card price as the placeholder; the box shows a number only once changed.
  function syncAddonPrices(r) {
    $("addons").querySelectorAll(".addon").forEach((row) => {
      const input = row.querySelector("[data-k=pr]");
      if (!input) return;
      const it = r.items.find((x) => x.addon === row.dataset.id && (!row.dataset.size || x.size === row.dataset.size));
      input.placeholder = it ? String(it.rateCard) : "";
      if (document.activeElement !== input) input.value = it && it.edited ? it.amount : "";
    });
  }
  function defaultAddonQty(a) {
    return a.unit === "person" && result ? Math.max(1, result.adults + result.children) : 1;
  }
  $("addons").addEventListener("input", (e) => {
    const row = e.target.closest(".addon");
    if (!row) return;
    if (e.target.dataset.k === "pr") {
      const it = result.items.find((x) => x.addon === row.dataset.id && (!row.dataset.size || x.size === row.dataset.size));
      if (!it) return;
      if (e.target.value === "") delete edits[it.key];
      else edits[it.key] = e.target.value;
      update();
      return;
    }
    const id = row.dataset.id;
    const subs = [...$("addons").querySelectorAll(`.addon.sub[data-id="${id}"]`)];
    if (subs.length) {
      // Car hire: cars by size. Ticking it with no cars yet starts with one of the first size.
      const on = $("addons").querySelector(`.carHead[data-id="${id}"] [data-k=on]`).checked;
      const cars = {};
      subs.forEach((sr) => (cars[sr.dataset.size] = Math.max(0, parseInt(sr.querySelector("[data-k=q]").value, 10) || 0)));
      if (on && e.target.dataset.k === "on" && !Object.values(cars).some(Boolean)) {
        cars[subs[0].dataset.size] = 1;
        subs[0].querySelector("[data-k=q]").value = 1;
      }
      subs.forEach((sr) => {
        sr.querySelector("[data-k=q]").disabled = !on;
        sr.querySelector("[data-k=pr]").disabled = !on || !cars[sr.dataset.size];
      });
      if (on) addons[id] = cars;
      else delete addons[id];
      update();
      return;
    }
    const qty = row.querySelector("[data-k=q]");
    const on = row.querySelector("[data-k=on]").checked;
    qty.disabled = row.querySelector("[data-k=pr]").disabled = !on;
    if (on) addons[row.dataset.id] = Math.max(1, parseInt(qty.value, 10) || 1);
    else delete addons[row.dataset.id];
    update();
  });

  // The manager's own items, under Add-ons. Rows are rebuilt only when one is
  // added or removed, so typing doesn't lose the cursor.
  function renderCustom() {
    $("custom").innerHTML = custom.map((c, i) => `<div class="crow" data-i="${i}">
      <input data-k="n" maxlength="80" placeholder="Item, e.g. Birthday cake" value="${P.esc(c.n || "")}" aria-label="Item">
      <input type="number" min="1" max="99" inputmode="numeric" data-k="q" value="${P.esc(c.q || 1)}" aria-label="Quantity">
      <input type="number" min="0" step="1" inputmode="numeric" data-k="p" placeholder="₹ each" value="${P.esc(c.p || "")}" aria-label="Price each">
      <button class="btn small" type="button" data-k="del" aria-label="Remove item">✕</button>
    </div>`).join("");
  }
  $("custom").addEventListener("input", (e) => {
    const row = e.target.closest(".crow");
    if (!row) return;
    custom[row.dataset.i][e.target.dataset.k] = e.target.value;
    update();
  });
  $("custom").addEventListener("click", (e) => {
    if (e.target.dataset.k !== "del") return;
    custom.splice(e.target.closest(".crow").dataset.i, 1);
    renderCustom();
    update();
  });
  $("addCustom").addEventListener("click", () => {
    custom.push({ n: "", q: 1, p: "" });
    renderCustom();
    update();
    $("custom").querySelector(".crow:last-child [data-k=n]").focus();
  });

  /* ---------- State, calculation, rendering ---------- */
  const num = (id) => Math.max(0, parseInt($(id).value, 10) || 0);
  const lines = (id) => $(id).value.split("\n").map((s) => s.trim()).filter(Boolean);

  function state() {
    return {
      ci: $("ci").value, co: $("co").value,
      rooms, meal: $("meal").value, addons, custom, edits, extraBed: num("extraBed"), gstIncl: $("gstIncl").value === "1",
      discount: $("discount").value, discountType: $("discountType").value,
      override: $("override").value, gst: $("gst").value, advancePct: $("advancePct").value,
    };
  }

  let result = null;
  function update() {
    const st = state();
    result = P.calculate(prop, st);
    const r = result;

    $("nightsHint").textContent = r.nights > 0
      ? `${P.plural(r.nights, "night")} · ${P.fmtDate(st.ci)} ${prop.checkIn} → ${P.fmtDate(st.co)} ${prop.checkOut}`
      : "";

    $("guestsHint").textContent = `Guests: ${P.plural(r.adults, "adult")}` + (r.children ? `, ${P.kids(r.children)} (${prop.childAge})` : "") + ". Younger children stay free.";
    $("mealHint").textContent = r.pkg
      ? `Price per adult per night with breakfast, lunch, evening snacks and dinner; children ${prop.childAge} half. Type a rate in "₹ per adult" to change it.`
      : `Room rate only. Guests above a room's normal capacity are charged as extras. Type a rate in "₹ per night" to change it.`;
    $("extraBedLbl").hidden = r.pkg;
    // Rate card price beside each package rate box, so the manager sees what they're changing.
    document.querySelectorAll('#rooms [data-k="pr"], #rooms [data-k="rr"]').forEach((el, i) => {
      el.placeholder = r.rowRates[i] ? String(r.rowRates[i]) : "rate";
    });

    renderLines(r);
    syncAddonPrices(r);
    const picked = r.items.filter((it) => it.addon || it.custom != null);
    const count = new Set(picked.map((it) => it.addon || "custom-" + it.custom)).size;
    $("addonsSum").textContent = count
      ? `${count} selected · ${P.inr(picked.reduce((s, it) => s + it.amount, 0))}`
      : "Car hire, bonfire & more";
    $("sumRows").innerHTML = sumRows(r);
    $("warnings").innerHTML = r.warnings.map((w) => `<li>${P.esc(w)}</li>`).join("");

    $("barTotal").textContent = P.inr(r.total);
    $("barSub").textContent = r.advance ? `Advance ${P.inr(r.advance)}` : "Total incl. GST";

    store.set(DRAFT_KEY, snapshotForm());
  }

  // The price column is editable. Rows are rebuilt only when the lines change,
  // so typing a price doesn't lose the cursor; otherwise just their text.
  let lineKeys = "";
  function renderLines(r) {
    const keys = r.items.map((it) => it.key).join("\n");
    if (keys !== lineKeys) {
      lineKeys = keys;
      // Drop edits for lines that no longer exist (dates, rooms or guests changed).
      edits = Object.fromEntries(Object.entries(edits).filter(([k]) => r.items.some((it) => it.key === k)));
      $("lineRows").innerHTML = r.items.length
        ? r.items.map((it, i) => `<tr data-i="${i}"><td>${P.esc(it.label)}<span class="d"></span><span class="d was"></span></td>
            <td class="amt"><input type="number" min="0" step="1" inputmode="numeric" aria-label="Price for ${P.esc(it.label)}"></td></tr>`).join("")
        : `<tr><td class="muted">Pick dates and rooms to see the price.</td><td></td></tr>`;
    }
    r.items.forEach((it, i) => {
      const tr = $("lineRows").querySelector(`tr[data-i="${i}"]`);
      tr.querySelector(".d").textContent = it.detail;
      tr.querySelector(".was").textContent = it.edited ? "Rate card " + P.inr(it.rateCard) : "";
      const input = tr.querySelector("input");
      if (document.activeElement !== input) input.value = it.amount;
    });
  }
  $("lineRows").addEventListener("input", (e) => {
    const tr = e.target.closest("tr[data-i]");
    if (!tr) return;
    const it = result.items[tr.dataset.i];
    if (e.target.value === "") delete edits[it.key];
    else edits[it.key] = e.target.value;
    update();
  });
  // Leaving an emptied price shows the rate card figure again.
  $("lineRows").addEventListener("focusout", () => update());

  function sumRows(r) {
    const row = (label, amt, cls = "sum") => `<tr class="${cls}"><td>${label}</td><td class="amt">${amt}</td></tr>`;
    let h = row("Subtotal", P.inr(r.subtotal));
    if (r.discount > 0) h += row(r.override ? "Special price discount" : "Discount", "− " + P.inr(r.discount));
    if (r.discount < 0) h += row("Adjustment", "+ " + P.inr(-r.discount));
    if (r.gstPct) h += row(r.gstIncl ? `Includes GST ${r.gstPct}%` : `GST ${r.gstPct}%`, P.inr(r.gst));
    h += row("Total", P.inr(r.total), "total");
    if (r.advance) h += row(`Advance to confirm (${$("advancePct").value}%)`, P.inr(r.advance), "adv");
    return h;
  }

  // The whole form, so a reload or an accidental back-swipe keeps the work.
  const FIELDS = ["gName", "gPhone", "ci", "co", "meal", "extraBed", "discount", "discountType", "override", "gst", "advancePct", "validUntil", "inclusions", "exclusions", "note"];
  function snapshotForm() {
    const f = {};
    FIELDS.forEach((id) => (f[id] = $(id).value));
    f.gstIncl = $("gstIncl").value === "1";
    return { propKey, rooms, addons, custom, edits, fromReq, f, trip: tripLegs, editing: saved && { code: saved.code, ref: saved.ref, url: saved.url } };
  }
  function restore(d) {
    setProperty(d.propKey);
    // Drafts from before rooms had guests get the room's normal occupancy.
    rooms = d.rooms.map((r) => ("a" in r ? r : { ...newRoom(prop.rooms.find((x) => x.id === r.id) || prop.rooms[0]), ...r }));
    // Car hire from before sizes were per add-on: a number of cars of the form's one size.
    addons = Object.fromEntries(Object.entries(d.addons || {}).map(([id, q]) => {
      const a = P.addonsFor(prop).find((x) => x.id === id);
      return [id, a && a.unit === "car" ? P.carQty(q, d.f.car) : q];
    }));
    custom = d.custom || [];
    edits = d.edits || {};
    fromReq = d.fromReq || null;
    $("addonsCard").open = Object.keys(addons).length > 0 || custom.length > 0;
    FIELDS.forEach((id) => { if (d.f[id] != null) $(id).value = d.f[id]; });
    $("gstIncl").value = d.f.gstIncl ? "1" : "";
    if (!(d.f.meal in P.PLANS)) $("meal").value = "pkg"; // drafts from the old Veg / Non-veg plans
    renderRooms();
    renderAddons();
    renderCustom();
    saved = d.editing ? { ...d.editing, key: null } : null;
    // A trip's other parts; `linked` because they were linked when this was saved.
    tripLegs = Array.isArray(d.trip) ? d.trip.filter((l) => l && /^[2-9A-HJKMNP-Z]{6}$/.test(l.code) && C.properties[l.p]) : [];
    if (saved && tripLegs.length) saved.linked = true;
    showEditing();
  }

  $("form").addEventListener("input", (e) => {
    if (e.target.closest("#rooms, #addons, #custom, #lineRows")) return;
    if (e.target.id === "prop") { saved = null; showEditing(); setProperty(e.target.value); }
    if (e.target.id === "meal") renderRooms();
    $("done").hidden = true;
    if (e.target.id === "ci" && $("ci").value) {
      $("co").min = P.addDays($("ci").value, 1);
      if (!$("co").value || $("co").value <= $("ci").value) $("co").value = P.addDays($("ci").value, 1);
    }
    if (e.target.id === "ci" || e.target.id === "co") syncEvents();
    // The room list shows each room's rate on the check-in date, and a chip per night.
    if (e.target.id === "ci" || e.target.id === "co") renderRooms();
    update();
  });
  $("form").addEventListener("submit", (e) => e.preventDefault());

  function newPackage() {
    ["gName", "gPhone", "ci", "co", "note", "override"].forEach((id) => ($(id).value = ""));
    ["extraBed", "discount"].forEach((id) => ($(id).value = 0));
    $("gstIncl").value = "";
    $("done").hidden = true;
    saved = null;
    fromReq = null;
    tripLegs = [];
    showEditing();
    setProperty(propKey);
    update();
    if (manager) showTab("new");
  }
  $("reset").addEventListener("click", newPackage);
  $("doneNew").addEventListener("click", newPackage);
  $("editNew").addEventListener("click", newPackage);
  $("doneClose").addEventListener("click", () => ($("done").hidden = true));
  $("editTrip").addEventListener("click", continueTrip);
  $("doneTrip").addEventListener("click", continueTrip);
  $("doneList").addEventListener("click", () => { $("done").hidden = true; if (saved) goToPackage(saved.ref); });

  // Adds each rates.js event on the stay's nights to Inclusions, and takes it
  // out again when the dates move off it. The manager can still delete it.
  function syncEvents() {
    const on = P.eventsFor($("ci").value, $("co").value);
    let inc = lines("inclusions");
    (C.events || []).forEach((ev) => {
      const has = inc.includes(ev.inclusion);
      if (on.includes(ev) && !has) inc.push(ev.inclusion);
      if (!on.includes(ev) && has) inc = inc.filter((x) => x !== ev.inclusion);
    });
    $("inclusions").value = inc.join("\n");
  }
  // The events this package includes: on its nights and still in Inclusions.
  const events = () => P.eventsFor($("ci").value, $("co").value).filter((ev) => lines("inclusions").includes(ev.inclusion));

  /* ---------- Output ---------- */
  // Features of the rooms chosen (rates.js `features`), each listed once.
  function features() {
    return [...new Set(rooms.filter((r) => r.q).flatMap((r) => (prop.rooms.find((x) => x.id === r.id) || {}).features || []))];
  }

  // A split stay's rooms by night, for the guest: ["24 Dec: 01 Shal Shanti",
  // "25–26 Dec: 02 Karam Kunja (AC)"]. Empty when every room is for the whole stay.
  function schedule() {
    const ci = $("ci").value, co = $("co").value;
    const all = P.stayNights(ci, co);
    const rows = rooms.filter((r) => r.q).map((r) => ({ r, room: prop.rooms.find((x) => x.id === r.id), d: P.rowNights(r, ci, co) })).filter((x) => x.room && x.d.length);
    if (!rows.some((x) => x.d.length < all.length)) return [];
    return rows
      .sort((a, b) => (a.d[0] < b.d[0] ? -1 : a.d[0] > b.d[0] ? 1 : 0))
      .map((x) => `${P.nightsLabel(x.d)}: ${x.r.q > 1 ? x.r.q + " × " : ""}${x.room.name}${x.r.ac && x.room.ac ? " (AC)" : ""}`);
  }

  // "2 × 01 Shal Shanti, 06 Jharna Neer", or a split stay's schedule.
  function roomsText() {
    const split = schedule();
    return split.length ? split.join(" · ") : rooms.filter((r) => r.q).map((r) => {
      const room = prop.rooms.find((x) => x.id === r.id);
      return (r.q > 1 ? r.q + " × " : "") + room.name + (r.ac && room.ac ? " (AC)" : "");
    }).join(", ");
  }

  /*
   * Trips: a stay at both properties (Eco Resort on 24 Dec, then Eco Village
   * 25–26 Dec) is two packages, one per property, so each keeps its own rooms,
   * rates, GST, calendar and Today sheet. They're linked: each quote's `tr`
   * lists every part's code by check-in, and the guest gets one message and
   * one page for the whole trip, with one advance paid to the Village (the
   * owner's choice). `tripLegs` are the other parts of the package on screen:
   * [{ code, ref, p, ci, co }].
   */
  let tripLegs = [];
  const tripCodes = (own) => [...tripLegs, { code: own, ci: $("ci").value }]
    .sort((a, b) => (a.ci < b.ci ? -1 : a.ci > b.ci ? 1 : 0)).map((l) => l.code);

  // rates.js `inclusions` line that only applies to a meal plan.
  const MEALS_LINE = /^meals as per the selected plan\.?$/i;

  function quoteData() {
    const st = state();
    const r = result;
    return {
      v: 1, p: propKey, cd: P.today(), vu: $("validUntil").value,
      m: { n: manager.name, ph: P.contactFor(manager.phone, propKey) },
      g: $("gName").value.trim(), ci: st.ci, co: st.co, n: r.nights, a: r.adults, k: r.children,
      l: r.lines, sub: r.subtotal, dis: r.discount, ov: r.override ? 1 : 0, gp: r.gstPct, gst: r.gst,
      tot: r.total, ap: Number(st.advancePct) || 0, adv: r.advance, gi: r.gstIncl ? 1 : 0,
      mn: r.pkg ? 1 : 0, // a package plan, so the guest page shows the menu
      ft: features(),
      ...(schedule().length ? { rs: schedule() } : {}), // a split stay: which room on which nights
      rm: roomsText(), // the rooms in a line, for a trip's message and page
      ...(tripLegs.length && saved ? { tr: tripCodes(saved.code) } : {}), // a trip: every part's code
      ev: events().map((ev) => ev.id), // the guest page shows each one's card
      // Room only has no meal plan, so that default line would mislead.
      inc: lines("inclusions").filter((x) => r.pkg || !MEALS_LINE.test(x)), exc: lines("exclusions"), note: $("note").value.trim(),
    };
  }

  // Send, Copy and Preview on the same package share one saved quote and code.
  // Once saved (or opened with Edit), changes update that same quote, so the
  // link the guest already has shows the new version; "Start a new package"
  // or switching property begins a new one.
  let saved = null; // { code, ref, url, key, data }
  async function ensureSaved() {
    const data = quoteData();
    const key = JSON.stringify(data);
    if (saved && saved.key === key) return saved;
    const form = snapshotForm();
    if (saved) {
      await P.updateQuote(saved.code, { ...data, id: saved.ref }, form, await token(), manager.id);
      Object.assign(saved, { key, data });
      // A confirmed package's new dates or rooms move what it holds.
      const x = packages.find((p) => p.code === saved.code);
      if (x && x.status === "confirmed") syncRooms(saved.code, propKey, true, form).then((note) => note && toast(note));
    } else {
      const code = await P.saveQuote(propKey, (c) => ({ ...data, id: `${prop.prefix}-${c}`, ...(tripLegs.length ? { tr: tripCodes(c) } : {}) }), form, await token(), manager.id);
      saved = { code, key, data, ref: `${prop.prefix}-${code}`, url: viewUrl(code) };
      // The saved quote has its own code in `tr`, which quoteData now adds too.
      if (tripLegs.length) Object.assign(saved, { key: JSON.stringify(quoteData()), data: quoteData() });
      if (fromReq) {
        const req = fromReq;
        fromReq = null;
        P.setRequestStatus(req, "quoted", await token(), manager.id, code).then(loadRequests).catch((e) => console.error(e));
      }
    }
    if (tripLegs.length && !saved.linked) saved.linked = await linkTrip();
    showEditing();
    store.set(DRAFT_KEY, snapshotForm());
    loadPackages();
    return saved;
  }

  // Tells the other parts of a trip about this one: their quote's `tr` (so
  // their link shows the whole trip) and their form's `trip` (so Edit keeps it).
  async function linkTrip() {
    const tr = tripCodes(saved.code);
    const me = { code: saved.code, ref: saved.ref, p: propKey, ci: $("ci").value, co: $("co").value };
    try {
      for (const leg of tripLegs) {
        const t = await token();
        const [q, form] = await Promise.all([P.loadQuote(leg.code), P.loadForm(leg.code, t)]);
        if (!q || !form) throw new Error("trip part missing: " + leg.code);
        const trip = [...tripLegs.filter((l) => l.code !== leg.code), me];
        if (JSON.stringify(q.tr) === JSON.stringify(tr) && JSON.stringify(form.trip) === JSON.stringify(trip)) continue;
        await P.updateQuote(leg.code, { ...q, tr }, { ...form, trip }, t, manager.id);
      }
      return true;
    } catch (e) {
      console.error(e);
      toast("Saved, but couldn't link it to the other part of the trip. Send again to retry.", true);
      return false;
    }
  }

  // The banner over the form while it holds a saved package.
  function showEditing() {
    $("editing").hidden = !saved;
    if (saved) $("editingRef").textContent = saved.ref;
    $("tab-new").textContent = saved ? `Editing ${saved.ref}` : "+ New package";
    $("tripNote").hidden = !tripLegs.length;
    $("tripNote").textContent = tripLegs.length
      ? `Trip with ${tripLegs.map((l) => `${l.ref} (${short(l.p)}, ${range(l.ci, l.co)})`).join(", ")}. Send sends the whole trip in one message, one advance paid to the Village.`
      : "";
    const other = otherProp();
    const can = !!saved && !tripLegs.length && !!other;
    ["editTrip", "doneTrip"].forEach((id) => {
      $(id).hidden = !can;
      if (other) $(id).textContent = `+ Continue the trip at ${short(other)}`;
    });
  }
  // The other property, when this manager can make packages there.
  const otherProp = () => Object.keys(C.properties).find((k) => k !== propKey && manager && manager.props.includes(k)) || "";

  // Starts the next part of a trip at the other property: same guest, from this check-out.
  async function continueTrip() {
    if (!saved || busy) return;
    if (!guard(false)) return;
    let s;
    try { s = await ensureSaved(); } catch { return toast("Couldn't save the package. Check the internet and try again."); }
    const prev = { code: s.code, ref: s.ref, p: propKey, ci: $("ci").value, co: $("co").value };
    const guest = { g: $("gName").value, ph: $("gPhone").value, a: result.adults, k: result.children };
    const other = otherProp();
    newPackage();
    setProperty(other);
    tripLegs = [prev];
    $("gName").value = guest.g;
    $("gPhone").value = guest.ph;
    $("ci").value = prev.co;
    $("co").min = P.addDays(prev.co, 1);
    $("co").value = P.addDays(prev.co, 1);
    const room = prop.rooms.find((x) => x.id === rooms[0].id);
    Object.assign(rooms[0], { a: Math.max(1, Math.min(guest.a, room.max || room.adults)), k: guest.k });
    syncEvents();
    renderRooms();
    showEditing();
    update();
    showTab("new");
    toast(`Now the ${short(other)} part of the trip, from ${P.fmtDate(prev.co)}. Check the rooms and dates.`, true);
  }

  function viewUrl(code, key = propKey) {
    // Live sites link to the property's own domain. Firebase previews keep
    // their own host. Local dev has no /p/ rewrite, so it uses the file directly.
    if (/(^|\.)chamtaburu\.in$/.test(location.hostname)) return `https://${C.properties[key].domain}/p/${code}`;
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return `${location.origin}/package/view.html?c=${code}`;
    return `${location.origin}/p/${code}`;
  }

  // The message for Send / Copy: the whole trip when this is part of one.
  async function messageFor(s) {
    if (!tripLegs.length) return message(s);
    const others = await Promise.all(tripLegs.map((l) => P.loadQuote(l.code)));
    if (others.some((q) => !q)) throw new Error("trip part missing");
    return tripMessage(s, others);
  }

  // A trip in one message: each part, then one total and one advance, paid to the Village.
  function tripMessage(s, others) {
    const legs = [...others.map((q) => ({ q, key: q.p })), { q: { ...s.data, id: s.ref }, key: propKey }]
      .sort((a, b) => (a.q.ci < b.q.ci ? -1 : 1));
    const first = legs[0];
    const pay = C.properties[legs.some((l) => l.key === "village") ? "village" : first.key];
    const tot = legs.reduce((n, l) => n + (l.q.tot || 0), 0);
    const adv = legs.reduce((n, l) => n + (l.q.adv || 0), 0);
    const a = Math.max(...legs.map((l) => l.q.a || 0)), k = Math.max(...legs.map((l) => l.q.k || 0));
    const vu = legs.map((l) => l.q.vu).filter(Boolean).sort()[0];
    const out = [`*Chamtaburu · your trip*`, `Hello ${s.data.g}, here is your stay package for both our properties 🌿`, ""];
    legs.forEach((l, i) => {
      const p = C.properties[l.key];
      out.push(`*${i + 1}. ${p.name}*`, `📅 ${range(l.q.ci, l.q.co)} · ${P.plural(l.q.n || P.nightsBetween(l.q.ci, l.q.co), "night")}`, `🕛 Check-in ${p.checkIn} · Check-out ${p.checkOut}`);
      if (l.q.rm) out.push(`🏡 ${l.q.rm}`);
      if (l.q.mn) out.push("🍽 All meals included");
      out.push("");
    });
    out.push(`👥 ${P.plural(a, "adult")}${k ? ", " + P.kids(k) : ""}`);
    out.push(`💰 Total for the trip *${P.inr(tot)}*${legs.some((l) => l.q.gp) ? " (incl. GST where it applies)" : ""}`);
    if (adv) out.push(`✅ Advance to confirm: *${P.inr(adv)}*`);
    if (pay.payLink) out.push(`💳 Pay online: ${pay.payLink}`);
    out.push("", "Full details & confirm here:", viewUrl(tripCodes(s.code)[0], first.key), "");
    out.push(`Ref ${legs.map((l) => l.q.id).join(" + ")}${vu ? " · valid till " + P.fmtDate(vu) : ""}`);
    const calls = P.bookingCalls(pay);
    if (!calls.length) out.push(`${manager.name} · ${P.prettyPhone(P.contactFor(manager.phone, propKey))}`);
    else {
      out.push(manager.name);
      calls.forEach((c) => out.push(`📞 ${c.name} · ${P.prettyPhone(c.phone)}`));
    }
    return out.join("\n");
  }

  // Short on purpose: the guest reads it on a phone, and the link has the full breakdown.
  function message(s) {
    const d = s.data;
    const sameYear = d.ci.slice(0, 4) === d.co.slice(0, 4);
    const from = sameYear ? P.fmtDate(d.ci).replace(/ \d{4}$/, "") : P.fmtDate(d.ci);
    const roomText = roomsText();

    const out = [
      `*${prop.name}*`,
      `Hello ${d.g}, here is your stay package 🌿`,
      "",
      `📅 ${from} – ${P.fmtDate(d.co)} · ${P.plural(d.n, "night")}`,
      `🕛 Check-in ${prop.checkIn} · Check-out ${prop.checkOut}`,
      `👥 ${P.plural(d.a, "adult")}${d.k ? ", " + P.kids(d.k) : ""}`,
      `🏡 ${roomText}`,
    ];
    if (d.ft.length) out.push(`🌳 ${d.ft.join(" · ")}`);
    events().forEach((ev) => out.push(ev.message));
    if (result.pkg) out.push(`🍽 ${P.PLANS[$("meal").value]}: breakfast, lunch, evening snacks & dinner`);
    out.push(`💰 Total *${P.inr(d.tot)}*${d.gp ? " (incl. GST)" : ""}`);
    if (d.adv) out.push(`✅ Advance to confirm: *${P.inr(d.adv)}*`);
    if (prop.payLink) out.push(`💳 Pay online: ${prop.payLink}`);
    out.push("", "Full details & confirm here:", s.url, "");
    out.push(`Ref ${s.ref}${d.vu ? " · valid till " + P.fmtDate(d.vu) : ""}`);
    // Same numbers as the guest page's Call buttons (view.js).
    const calls = P.bookingCalls(prop);
    if (!calls.length) out.push(`${manager.name} · ${P.prettyPhone(P.contactFor(manager.phone, propKey))}`);
    else {
      out.push(manager.name);
      calls.forEach((c) => out.push(`📞 ${c.name} · ${P.prettyPhone(c.phone)}`));
    }
    return out.join("\n");
  }

  function problems(needPhone) {
    if (!$("gName").value.trim()) return ["gName", "Add the guest's name."];
    if (needPhone && !P.waNumber($("gPhone").value)) return ["gPhone", "Check the guest's WhatsApp number."];
    if (!(result.nights > 0)) return ["ci", "Pick check-in and check-out dates."];
    if (!result.lines.length || !rooms.some((r) => r.q)) return ["addRoom", "Add at least one room."];
    if (result.items.some((it) => it.tax && !it.amount)) return ["rooms", "A room has no price yet. Type the rate per adult."];
    if (result.uncovered && result.uncovered.length) return ["rooms", `No room on ${P.fmtDate(result.uncovered[0])}. Tick that night on a room.`];
    return null;
  }
  function guard(needPhone = true) {
    const p = problems(needPhone);
    if (!p) return true;
    toast(p[1]);
    $(p[0]).focus();
    return false;
  }

  let toastTimer;
  // `long`: a message to read, shown for longer.
  function toast(text, long) {
    const t = $("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), long || text.length > 80 ? 7000 : 2600);
  }

  let busy = false;
  async function withSaved(fn) {
    if (busy) return;
    busy = true;
    ["send", "copy", "preview"].forEach((id) => ($(id).disabled = true));
    $("send").textContent = "Saving…";
    try {
      await fn(await ensureSaved());
    } catch {
      toast("Couldn't save the package. Check the internet and try again.");
    } finally {
      busy = false;
      ["send", "copy", "preview"].forEach((id) => ($(id).disabled = false));
      $("send").innerHTML = 'Send<span class="wide"> on WhatsApp</span>';
    }
  }

  // Not window.open(url, "_blank", "noopener"): that always returns null, which
  // would look like a blocked popup and send this tab to the same URL as well.
  function openTab(url) {
    const w = window.open(url, "_blank");
    if (w) w.opener = null;
    else location.href = url;
  }

  // After Send or Copy: the saved Ref, and a way to start the next package.
  function done(s, what) {
    $("doneText").textContent = `${s.ref} ${what}.`;
    $("done").hidden = false;
  }

  $("send").addEventListener("click", () => {
    if (!guard()) return;
    withSaved(async (s) => {
      openTab(`https://wa.me/${P.waNumber($("gPhone").value)}?text=${encodeURIComponent(await messageFor(s))}`);
      done(s, tripLegs.length ? "and the rest of the trip opened in WhatsApp" : "saved and opened in WhatsApp");
    });
  });
  $("preview").addEventListener("click", () => {
    if (!guard(false)) return;
    // #preview shows a "Back to Package Generator" button there; the link sent to guests never has it.
    withSaved((s) => openTab(s.url + "#preview"));
  });
  $("copy").addEventListener("click", () => {
    if (!guard(false)) return;
    withSaved(async (s) => {
      try { await navigator.clipboard.writeText(await messageFor(s)); done(s, tripLegs.length ? "saved, trip message copied" : "saved, message copied"); }
      catch { toast("Couldn't copy. Use Send on WhatsApp instead."); }
    });
  });

  /* ---------- Packages: every manager's quotes, with status ---------- */
  const STATUS = { sent: "Sent", confirmed: "Confirmed", cancelled: "Cancelled" };

  /*
   * Rooms left follow confirmed packages: confirming holds the package's
   * rooms on its nights in the rate calendar, any other status releases
   * them, and editing a confirmed package moves them (P.syncHolds). Returns
   * a note for the manager, or "" when all went quietly.
   */
  async function syncRooms(code, key, confirmed, form) {
    const p = C.properties[key];
    if (!p) return "";
    try {
      if (confirmed && form === undefined) form = await P.loadForm(code, await token());
      if (confirmed && !form) return "Rooms left not changed: this package was made before editing existed. Set it in the rate calendar's Availability.";
      const r = await P.syncHolds(key, code, confirmed ? P.holdsFromForm(p, form) : {}, await token(), manager.id);
      if (r.none || !r.over.length) return "";
      const typeName = (t) => ((p.rateTypes || []).find((x) => x.id === t) || {}).name || t;
      const first = r.over[0];
      return `Overbooked: ${typeName(first.type)} on ${P.fmtDate(first.date)}` + (r.over.length > 1 ? ` and ${P.plural(r.over.length - 1, "more night")}` : "") + ". Check the rate calendar's Availability.";
    } catch (e) {
      console.error(e);
      return e.status === 403
        ? "Rooms left not changed: you can't change this property's rate calendar."
        : "Rooms left weren't updated. Check the internet, then set the status again.";
    }
  }
  const names = {}; // manager phone → name, for "confirmed by"
  async function managerName(phone) {
    if (!(phone in names)) names[phone] = P.loadManager(phone).then((m) => (m ? m.name : phone)).catch(() => phone);
    return names[phone];
  }

  /* ---------- Layout: property switch and tabs ---------- */
  // The tab and property shown last time, on this phone.
  const UI_KEY = "pkg-ui";
  const ui = { tab: "req", prop: "all", ...(kept.get(UI_KEY) || {}) };
  const saveUi = () => kept.set(UI_KEY, { tab: ui.tab, prop: ui.prop });
  const TABS = ["req", "pkg", "new"];
  const allowedProps = () => manager.props.filter((k) => C.properties[k]);
  const short = (k) => C.properties[k].name.replace(/^Chamtaburu\s+/, ""); // "Eco Village"
  // A row's property, when it's one this manager works with; "" otherwise.
  const known = (p) => (C.properties[p] && manager.props.includes(p) ? p : "");
  // Shown under the property switch: its property, or all of the manager's.
  const shown = (p) => (ui.prop === "all" ? !p || manager.props.includes(p) : p === ui.prop);
  // A label for the property, when the manager has more than one.
  const tag = (p) => (allowedProps().length > 1 && C.properties[p] ? `<span class="tag tag-${P.esc(p)}">${P.esc(short(p))}</span>` : "");

  function renderSwitch() {
    const allowed = allowedProps();
    if (ui.prop !== "all" && !allowed.includes(ui.prop)) ui.prop = "all";
    $("propSwitch").hidden = allowed.length < 2;
    $("propSwitch").innerHTML = ["all", ...allowed]
      .map((k) => `<button type="button" data-p="${k}" aria-pressed="${ui.prop === k}">${k === "all" ? "Both" : P.esc(short(k))}</button>`).join("");
  }
  $("propSwitch").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-p]");
    if (!b) return;
    ui.prop = b.dataset.p;
    saveUi();
    renderSwitch();
    syncLinks();
    renderRequests();
    renderPackages();
  });

  // Today, the rate calendar and B2B open for the property picked above, or the form's.
  function syncLinks() {
    const key = ui.prop !== "all" ? ui.prop : propKey;
    const local = /^(localhost|127\.0\.0\.1)$/.test(location.hostname); // no clean URLs in local dev
    const page = (name) => `/package/${name}${local ? ".html" : ""}`;
    $("calLink").href = `${page("calendar")}?p=${key}`;
    $("menuEdLink").href = `${page("menu-editor")}?p=${key}`;
    $("b2bLink").href = `${page("b2b")}?p=${key}`;
    $("partnersLink").href = page("partners");
    $("todayLink").href = `${page("today")}?p=${key}`;
  }

  function showTab(tab, keepScroll) {
    if (!TABS.includes(tab)) tab = "req";
    ui.tab = tab;
    saveUi();
    TABS.forEach((t) => {
      $("panel-" + t).hidden = t !== tab;
      $("tab-" + t).setAttribute("aria-selected", String(t === tab));
    });
    // The total and Send bar belong to the form.
    document.body.classList.toggle("formOpen", tab === "new");
    if (!keepScroll) window.scrollTo(0, 0);
  }
  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tab]");
    if (b) showTab(b.dataset.tab);
  });

  // Chips: one pressed. `items`: [key, label, count, alert?].
  const chips = (items, on) => items.map(([k, label, n, alert]) =>
    `<button type="button" data-v="${k}" aria-pressed="${k === on}"${alert ? ' class="alert"' : ""}>${label}${n != null ? `<span class="n">${n}</span>` : ""}</button>`).join("");

  /* ---------- Dates, shortly ---------- */
  const thisYear = () => P.today().slice(0, 4);
  // "12 Dec", or "12 Dec 2027" outside this year.
  const dm = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", {
    day: "numeric", month: "short", timeZone: "UTC", ...(d.slice(0, 4) !== thisYear() ? { year: "numeric" } : {}),
  });
  // "12–14 Dec", or "30 Dec – 2 Jan".
  function range(a, b) {
    if (!a) return "";
    if (!b) return dm(a);
    return a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))}–${dm(b)}` : `${dm(a)} – ${dm(b)}`;
  }
  const daysAgo = (d) => (d ? P.nightsBetween(d, P.today()) : 0);
  const ago = (d) => { const n = daysAgo(d); return n <= 0 ? "today" : n === 1 ? "yesterday" : `${n} days ago`; };
  // "2h ago", from a Firestore timestamp.
  function agoTime(ts) {
    const mins = Math.round((Date.now() - new Date(ts).getTime()) / 6e4);
    if (!ts || !(mins >= 0)) return "";
    if (mins < 60) return `${Math.max(1, mins)} min ago`;
    if (mins < 48 * 60) return `${Math.round(mins / 60)}h ago`;
    return `${Math.round(mins / 1440)} days ago`;
  }
  // Until check-in: "in 13 days", "tomorrow", "check-in today", or past.
  function until(ci) {
    const n = P.nightsBetween(P.today(), ci);
    if (!ci) return "";
    if (n < 0) return "check-in passed";
    return n === 0 ? "check-in today" : n === 1 ? "check-in tomorrow" : `check-in in ${n} days`;
  }
  const guests = (a, k) => (a ? P.plural(a, "adult") + (k ? ", " + P.kids(k) : "") : "");

  /* ---------- Packages: every manager's quotes, with status ---------- */
  const PKG_PAGE = 60;
  let pkgLimit = PKG_PAGE;
  let packages = [];
  let pkgAll = false; // every package is loaded
  const pkgView = { time: "upcoming", status: "all", q: "" };
  // A package still Sent this many days after it went, or past its "valid
  // until", for a stay still ahead: time to message the guest.
  const FOLLOW_DAYS = 2;
  const expired = (d) => !!d.vu && d.vu < P.today();
  const ahead = (d) => !d.ci || (d.co || d.ci) >= P.today();
  const followUp = (x) => x.status === "sent" && !!x.q.ci && x.q.ci >= P.today() && (daysAgo(x.q.cd) >= FOLLOW_DAYS || expired(x.q));

  async function loadPackages() {
    $("pkgHint").textContent = "Loading…";
    try {
      packages = await P.listQuotes(await token(), pkgLimit);
      pkgAll = packages.length < pkgLimit;
      await Promise.all(packages.map(async (x) => {
        if (x.statusBy) x.statusByName = await managerName(x.statusBy);
        if (x.editedBy) x.editedByName = await managerName(x.editedBy);
      }));
      renderPackages();
    } catch (e) {
      console.error(e);
      $("pkgHint").textContent = "Couldn't load packages. Check the internet and tap Refresh.";
    }
  }

  const TIME = {
    upcoming: ["Upcoming stays", (x) => ahead(x.q)],
    follow: ["Follow up", followUp],
    past: ["Past", (x) => !ahead(x.q)],
    all: ["All", () => true],
  };

  function renderPackages() {
    if (!manager) return;
    const mine = $("pkgFilter").value === "mine";
    const base = packages.filter((x) => shown(known(x.q.p) || (x.q.p ? "-" : "")) && (!mine || x.by === manager.id));
    const follow = base.filter(followUp).length;
    $("pkgBadge").textContent = follow || "";
    const q = pkgView.q.trim().toLowerCase();
    // A search looks through every date.
    const inTime = q ? base : base.filter(TIME[pkgView.time][1]);
    $("pkgTime").innerHTML = chips(Object.entries(TIME).map(([k, [label, fn]]) =>
      [k, label, k === "follow" ? follow : null, k === "follow" && follow > 0]), q ? "" : pkgView.time);
    const count = (st) => inTime.filter((x) => st === "all" || x.status === st).length;
    $("pkgStatus").innerHTML = chips([["all", "Any status", count("all")], ...Object.entries(STATUS).map(([k, v]) => [k, v, count(k)])], pkgView.status);

    const list = inTime
      .filter((x) => pkgView.status === "all" || x.status === pkgView.status)
      .filter((x) => !q || [x.q.id, x.code, x.q.g].some((v) => v && String(v).toLowerCase().includes(q)));
    // Soonest stay first for what's ahead; latest first looking back.
    const asc = !q && (pkgView.time === "upcoming" || pkgView.time === "follow");
    list.sort((a, b) => ((a.q.ci || "") < (b.q.ci || "") ? -1 : (a.q.ci || "") > (b.q.ci || "") ? 1 : 0) * (asc ? 1 : -1));

    const searched = pkgAll ? "all packages" : `the latest ${packages.length}`;
    $("pkgHint").textContent = q
      ? `${list.length} ${list.length === 1 ? "match" : "matches"} in ${searched}.`
      : list.length ? `${P.plural(list.length, "package")}. Tap a Ref to open the guest's page.` : "";
    $("pkgMore").hidden = pkgAll;

    if (!list.length) {
      $("pkgList").innerHTML = `<p class="empty">${q ? `Nothing matches “${P.esc(pkgView.q.trim())}”.${pkgAll ? "" : " Load older packages to search further back."}`
        : pkgView.time === "follow" ? "Nothing to follow up. 🎉" : "No packages here."}</p>`;
      return;
    }
    // Grouped by the month of check-in, with what's confirmed in it.
    const groups = [];
    list.forEach((x) => {
      const m = (x.q.ci || "").slice(0, 7);
      if (!groups.length || groups[groups.length - 1].m !== m) groups.push({ m, items: [] });
      groups[groups.length - 1].items.push(x);
    });
    // Requests answered by a package, to link back to them.
    const reqOf = Object.fromEntries(requests.filter((r) => r.quote).map((r) => [r.quote, r.code]));
    $("pkgList").innerHTML = groups.map(({ m, items }) => {
      const conf = items.filter((x) => x.status === "confirmed");
      const title = m ? new Date(m + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }) : "No dates";
      const sum = [P.plural(items.length, "package"), conf.length ? `${conf.length} confirmed · ${P.inr(conf.reduce((n, x) => n + (x.q.tot || 0), 0))}` : ""].filter(Boolean).join(" · ");
      return `<div class="month"><h3>${P.esc(title)}</h3><span>${P.esc(sum)}</span></div><ul class="cards">${items.map((x) => pkgCard(x, reqOf[x.code])).join("")}</ul>`;
    }).join("");
  }

  function pkgCard(x, reqCode) {
    const d = x.q;
    const ref = d.id || x.code;
    const key = known(d.p) || (C.properties[d.p] ? d.p : propKey);
    const url = viewUrl(x.code, key);
    const opts = Object.entries(STATUS).map(([k, v]) => `<option value="${k}"${k === x.status ? " selected" : ""}>${v}</option>`).join("");
    const nights = d.n || P.nightsBetween(d.ci, d.co);
    const stay = [range(d.ci, d.co), nights ? P.plural(nights, "night") : "", guests(d.a, d.k)].filter(Boolean).join(" · ");
    const state = x.status === "sent"
      ? [d.cd ? `Sent ${ago(d.cd)}` : "Sent", d.vu ? (expired(d) ? `<span class="late">quote expired ${P.esc(dm(d.vu))}</span>` : `valid till ${P.esc(dm(d.vu))}`) : ""].filter(Boolean).join(" · ")
      : `${STATUS[x.status] || P.esc(x.status)}${x.statusByName ? " by " + P.esc(x.statusByName) : ""}`;
    const who = `made by ${P.esc((d.m && d.m.n) || "?")}` + (x.editedByName ? ` · edited by ${P.esc(x.editedByName)}` : "");
    const follow = followUp(x);
    const remind = x.status === "sent" && ahead(d);
    // A trip: the other part(s), by Ref when they're in the list.
    const partners = tripPartners(x).map((c) => { const y = packages.find((p) => p.code === c); return (y && y.q.id) || c; });
    return `<li data-code="${P.esc(x.code)}"${follow ? ' class="follow"' : ""}>
      <div class="r1"><a class="ref" href="${P.esc(url)}" target="_blank" rel="noopener">${P.esc(ref)}</a>${follow ? '<span class="pill">Follow up</span>' : ""}<b class="grow">${P.esc(d.g || "—")}</b><span class="amt">${P.inr(d.tot || 0)}</span></div>
      <div class="what">${tag(d.p)} ${P.esc(stay)}</div>
      ${partners.length ? `<div class="meta"><span class="pill trip">Trip</span> with ${P.esc(partners.join(", "))}</div>` : ""}
      <div class="meta">${state} · ${who}${reqCode ? ` · from request <button type="button" class="link" data-goreq="${P.esc(reqCode)}">${P.esc(reqCode)}</button>` : ""}</div>
      <div class="foot"><select class="st-${P.esc(x.status)}" data-k="status" aria-label="Status of ${P.esc(ref)}">${opts}</select>
        <span class="grow">${ahead(d) && d.ci ? P.esc(until(d.ci)) : ""}</span>
        <button class="btn small" type="button" data-edit="${P.esc(x.code)}">Edit</button>
        <button class="btn small" type="button" data-url="${P.esc(url)}">Copy link</button>
        ${remind ? `<button class="btn small wa" type="button" data-remind="${P.esc(x.code)}">Remind</button>` : ""}</div>
    </li>`;
  }

  // A short WhatsApp nudge with the same link the guest already has.
  function reminderText(x) {
    const d = x.q;
    const key = C.properties[d.p] ? d.p : propKey;
    const p = C.properties[key];
    const out = [
      `*${p.name}*`,
      `Hello ${d.g}, a gentle reminder about your stay package for ${range(d.ci, d.co)}${d.n ? ` (${P.plural(d.n, "night")})` : ""} 🌿`,
    ];
    if (expired(d)) out.push(`The quote was valid till ${P.fmtDate(d.vu)}. Reply here and we'll check the rooms are still free and refresh it for you.`);
    else if (d.vu) out.push(`The quote is valid till ${P.fmtDate(d.vu)}. Rooms are held only once the advance is paid.`);
    out.push("", "Full details & confirm here:", viewUrl(x.code, key), "", `Ref ${d.id || x.code}`, manager.name);
    return out.join("\n");
  }

  async function remind(btn) {
    const x = packages.find((p) => p.code === btn.dataset.remind);
    if (!x) return;
    // Opened now, while the tap still counts, so it isn't blocked as a popup.
    const w = window.open("", "_blank");
    btn.disabled = true;
    try {
      const form = await P.loadForm(x.code, await token());
      const num = form && form.f && P.waNumber(form.f.gPhone);
      if (!num) {
        if (w) w.close();
        return toast("No WhatsApp number is saved with this package. Use Copy link instead.", true);
      }
      const url = `https://wa.me/${num}?text=${encodeURIComponent(reminderText(x))}`;
      if (w) { w.opener = null; w.location.href = url; } else location.href = url;
    } catch (err) {
      console.error(err);
      if (w) w.close();
      toast("Couldn't load the package. Try again.");
    } finally {
      btn.disabled = false;
    }
  }

  $("pkgFilter").addEventListener("change", renderPackages);
  $("pkgSearch").addEventListener("input", (e) => { pkgView.q = e.target.value; renderPackages(); });
  $("pkgTime").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (!b) return;
    pkgView.time = b.dataset.v;
    pkgView.q = $("pkgSearch").value = "";
    renderPackages();
  });
  $("pkgStatus").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) { pkgView.status = b.dataset.v; renderPackages(); }
  });
  $("pkgRefresh").addEventListener("click", loadPackages);
  $("pkgMore").addEventListener("click", () => { pkgLimit += PKG_PAGE; loadPackages(); });
  $("pkgList").addEventListener("click", async (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.edit) return editPackage(t);
    if (t.dataset.remind) return remind(t);
    if (t.dataset.goreq) return goToRequest(t.dataset.goreq);
    const url = t.dataset.url;
    if (!url) return;
    try { await navigator.clipboard.writeText(url); toast("Link copied."); }
    catch { toast("Couldn't copy the link."); }
  });

  // The Packages tab, showing one package (by Ref or code).
  function goToPackage(q) {
    pkgView.q = $("pkgSearch").value = q;
    pkgView.status = "all";
    showTab("pkg");
    renderPackages();
  }

  // Opens a saved package in the form. Saving then updates it in place.
  async function editPackage(btn) {
    const code = btn.dataset.edit;
    const x = packages.find((p) => p.code === code);
    btn.disabled = true;
    try {
      const form = await P.loadForm(code, await token());
      if (!form) return toast("This package was made before editing was added. Make a new one instead.");
      if (!manager.props.includes(form.propKey)) return toast("You can't make packages for this property.");
      restore({ ...form, editing: { code, ref: (x && x.q.id) || code, url: viewUrl(code, form.propKey) } });
      $("done").hidden = true;
      update();
      showTab("new");
      toast(`Editing ${saved.ref}.`);
    } catch (err) {
      console.error(err);
      toast("Couldn't open the package. Try again.");
    } finally {
      btn.disabled = false;
    }
  }

  // The other parts of a trip (`tr` on its quote), by code.
  const tripPartners = (x) => (Array.isArray(x.q.tr) ? x.q.tr.filter((c) => c !== x.code) : []);

  $("pkgList").addEventListener("change", async (e) => {
    if (e.target.dataset.k !== "status") return;
    const code = e.target.closest("li").dataset.code;
    const x = packages.find((p) => p.code === code);
    const status = e.target.value;
    e.target.disabled = true;
    try {
      // A trip is one booking: every part gets the same status, each holding
      // rooms in its own property's calendar.
      const parts = [x, ...tripPartners(x).map((c) => packages.find((p) => p.code === c)).filter(Boolean)];
      const notes = [];
      for (const y of parts) {
        if (y !== x && y.status === status) continue;
        const was = y.status;
        await P.setStatus(y.code, status, await token(), manager.id);
        Object.assign(y, { status, statusBy: manager.id, statusByName: manager.name });
        const note = was === "confirmed" || status === "confirmed" ? await syncRooms(y.code, y.q.p, status === "confirmed") : "";
        if (note) notes.push(parts.length > 1 ? `${y.q.id || y.code}: ${note}` : note);
      }
      const what = parts.length > 1 ? `Trip ${parts.map((y) => y.q.id || y.code).join(" + ")}` : (x.q.id || code);
      toast(`${what} marked ${STATUS[status].toLowerCase()}.` + (notes.length ? " " + notes.join(" ") : ""), !!notes.length);
    } catch (err) {
      console.error(err);
      toast("Couldn't change the status. Try again.");
    }
    renderPackages();
  });

  /* ---------- Booking requests from the website (/book, Contact page) ---------- */
  const REQ_STATUS = { new: "New", quoted: "Package sent", booked: "Booked", declined: "Declined" };
  // The extras a guest ticked (src/content/extras.ts): add-on ids, plus "meals".
  const extraName = (p, id) => id === "meals" ? "All meals"
    : ((P.addonsFor(C.properties[p] || prop).find((a) => a.id === id) || {}).name || id).replace(/^Day \d · /, "");
  // A car big enough for the guests: up to 4 in a 5-seater, up to 8 in a 9-seater.
  const carsFor = (people) => (people <= 4 ? { 5: 1, 9: 0 } : { 5: 0, 9: Math.ceil(people / 8) });
  const REQ_PAGE = 40;
  let reqLimit = REQ_PAGE;
  let requests = [];
  let reqAll = false;
  const reqView = { status: "new" };

  async function loadRequests() {
    $("reqHint").textContent = "Loading…";
    try {
      const all = await P.listRequests(await token(), reqLimit);
      reqAll = all.length < reqLimit;
      requests = all.filter((x) => manager.props.includes(x.p));
      renderRequests();
      renderPackages(); // their "from request" links
    } catch (e) {
      console.error(e);
      $("reqHint").textContent = "Couldn't load requests. Check the internet and tap Refresh.";
    }
  }

  function renderRequests() {
    if (!manager) return;
    const base = requests.filter((x) => shown(x.p));
    const waiting = base.filter((x) => x.status === "new").length;
    $("reqBadge").textContent = waiting || "";
    const count = (st) => base.filter((x) => st === "all" || x.status === st).length;
    $("reqChips").innerHTML = chips([...Object.entries(REQ_STATUS).map(([k, v]) => [k, v, count(k), k === "new" && waiting > 0]), ["all", "All", count("all")]], reqView.status);
    const list = base.filter((x) => reqView.status === "all" || x.status === reqView.status);
    $("reqHint").textContent = reqView.status === "new" && list.length
      ? "Check availability (Booking.com too), then Make package: it fills in the form."
      : "";
    $("reqMore").hidden = reqAll;
    if (!list.length) {
      $("reqList").innerHTML = `<li class="empty" style="background:none;border:0">${reqView.status === "new" ? "No requests waiting. 🎉" : "No requests here."}</li>`;
      return;
    }
    $("reqList").innerHTML = list.map((x) => {
      const opts = Object.entries(REQ_STATUS).map(([k, v]) => `<option value="${k}"${k === x.status ? " selected" : ""}>${v}</option>`).join("");
      const nights = P.nightsBetween(x.ci, x.co);
      const roomsText = reqItems(x).map((it) => (it.q > 1 ? it.q + " × " : "") + it.name + (it.ac ? " (AC)" : "")).join(", ");
      const stay = [range(x.ci, x.co), P.plural(nights, "night"), guests(x.a, x.k), x.est ? "shown " + P.inr(x.est) : ""].filter(Boolean).join(" · ");
      const pkgRef = x.quote ? `${(C.properties[x.p] || {}).prefix || ""}-${x.quote}`.replace(/^-/, "") : "";
      const soon = until(x.ci);
      return `<li data-code="${P.esc(x.code)}">
        <div class="r1">${tag(x.p)}<b class="grow">${P.esc(x.name)} <a href="https://wa.me/${P.esc(x.phone)}" target="_blank" rel="noopener">${P.esc(P.prettyPhone(x.phone))}</a></b><span class="meta">${P.esc(agoTime(x.created))}</span></div>
        <div class="what">${x.src === "contact" ? "Contact form enquiry · " : x.src === "chat" ? "From the chat assistant · " : ""}${P.esc(roomsText)}</div>
        <div class="what">${P.esc(stay)}</div>
        ${x.extras.length ? `<div class="meta">Also: ${P.esc(x.extras.map((id) => extraName(x.p, id)).join(", "))}</div>` : ""}
        ${x.note ? `<div class="note">“${P.esc(x.note)}”</div>` : ""}
        <div class="meta">Request ${P.esc(x.code)}${pkgRef ? ` · package <button type="button" class="link" data-gopkg="${P.esc(x.quote)}">${P.esc(pkgRef)}</button>` : ""}</div>
        <div class="foot"><select class="st-${P.esc(x.status)}" data-k="status" aria-label="Status of request ${P.esc(x.code)}">${opts}</select>
          <span class="grow">${P.esc(soon)}</span>
          <button class="btn small primary" type="button" data-make="${P.esc(x.code)}">${x.quote ? "Make another package" : "Make package"}</button></div>
      </li>`;
    }).join("");
  }

  // The Requests tab, with one request highlighted.
  function goToRequest(code) {
    const x = requests.find((r) => r.code === code);
    if (x && !shown(x.p)) { ui.prop = "all"; saveUi(); renderSwitch(); }
    reqView.status = "all";
    showTab("req");
    renderRequests();
    const li = $("reqList").querySelector(`li[data-code="${CSS.escape(code)}"]`);
    if (li) { li.scrollIntoView({ block: "center" }); li.classList.add("flash"); }
  }

  // The rooms a request asks for; older requests have just one.
  const reqItems = (x) => (x.items && x.items.length ? x.items : [{ room: x.room, name: x.roomName, q: 1, ac: x.ac }]);

  // Starts a new package from a request: property, guest, dates and rooms filled in.
  function makeFromRequest(code) {
    const x = requests.find((r) => r.code === code);
    if (!x) return;
    if (!manager.props.includes(x.p)) return toast("You can't make packages for this property.");
    newPackage();
    if (x.p !== propKey) setProperty(x.p);
    $("gName").value = x.name;
    $("gPhone").value = P.prettyPhone(x.phone);
    $("ci").value = x.ci;
    $("co").value = x.co;
    $("co").min = P.addDays(x.ci, 1);
    // Room only, as the website priced it, unless they asked for all meals.
    $("meal").value = x.extras.includes("meals") ? "pkg" : "room";
    // A row per room type. The guests are for the whole booking: share the
    // adults out over the rooms, as evenly as each room allows, and put the
    // children with the first. The manager checks it against the request.
    const items = reqItems(x).map((it) => ({ it, room: prop.rooms.find((r) => r.id === it.room) })).filter((y) => y.room);
    if (!items.length) items.push({ it: { q: 1, ac: false }, room: prop.rooms[0] });
    let adultsLeft = x.a || 1;
    let roomsLeft = items.reduce((n, y) => n + y.it.q, 0);
    rooms = items.map(({ it, room }, i) => {
      const per = Math.max(1, Math.min(room.max || room.adults, Math.ceil(adultsLeft / roomsLeft)));
      adultsLeft = Math.max(0, adultsLeft - per * it.q);
      roomsLeft -= it.q;
      return { ...newRoom(room), q: it.q, a: per, k: i === 0 ? x.k || 0 : 0, ac: !!(it.ac && room.ac) };
    });
    // The extras they ticked, as add-ons: cars sized for the group.
    const list = P.addonsFor(prop);
    x.extras.forEach((id) => {
      const a = list.find((y) => y.id === id);
      if (a) addons[id] = a.unit === "car" ? carsFor((x.a || 1) + (x.k || 0)) : 1;
    });
    $("addonsCard").open = Object.keys(addons).length > 0;
    fromReq = x.code;
    syncEvents();
    renderRooms();
    renderAddons();
    update();
    showTab("new");
    const cars = x.extras.some((id) => (list.find((y) => y.id === id) || {}).unit === "car");
    const several = rooms.length > 1 || rooms[0].q > 1;
    toast(`Package started for ${x.name}.${several ? " Check the guests per room." : ""}${cars ? " Check the car size." : ""} Sending it marks the request.`);
  }

  $("reqChips").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-v]");
    if (b) { reqView.status = b.dataset.v; renderRequests(); }
  });
  $("reqRefresh").addEventListener("click", loadRequests);
  $("reqMore").addEventListener("click", () => { reqLimit += REQ_PAGE; loadRequests(); });
  $("reqList").addEventListener("click", (e) => {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.make) makeFromRequest(t.dataset.make);
    if (t.dataset.gopkg) goToPackage(t.dataset.gopkg);
  });
  $("reqList").addEventListener("change", async (e) => {
    if (e.target.dataset.k !== "status") return;
    const code = e.target.closest("li").dataset.code;
    const x = requests.find((r) => r.code === code);
    const status = e.target.value;
    e.target.disabled = true;
    try {
      await P.setRequestStatus(code, status, await token(), manager.id);
      Object.assign(x, { status, statusBy: manager.id });
      toast(`Request ${code}: ${REQ_STATUS[status].toLowerCase()}.`);
    } catch (err) {
      console.error(err);
      toast("Couldn't change the status. Try again.");
    }
    renderRequests();
  });

  /* ---------- Start: resume a sign-in, or ask for the number ---------- */
  const remembered = kept.get(MANAGER_KEY);
  if (remembered && remembered.id) start(remembered);

  import("/package/auth.js").then((mod) => {
    A = mod;
    A.onUser(async (user) => {
      if (!user) {
        if (manager) lockOut(); // signed out on this phone since it was remembered
        $("loginWait").hidden = true;
        showStep("phone");
        return;
      }
      const id = A.idOf(user);
      // Someone else signed in on this phone since: start again as them.
      if (manager && manager.id !== id) { kept.del(MANAGER_KEY); location.reload(); return; }
      authReady();
      let m;
      try { m = id && (await P.loadManager(id)); }
      catch (e) {
        console.error(e);
        // Already showing the form from the remembered manager: carry on.
        if (!manager) $("loginWait").textContent = "Couldn't reach the server. Check your connection and reload.";
        return;
      }
      // A password account only counts if the manager's document names it.
      if (m && !user.phoneNumber && m.uid !== user.uid) m = null;
      if (!m) {
        // Signed in on this phone, but since removed from the manager list,
        // or a travel partner's account from /partners (same site sign-in).
        A.logout();
        const partner = user.email && !/@managers\.chamtaburu\.in$/i.test(user.email);
        lockOut(partner
          ? `${user.email} is a travel partner account, so it's been signed out here. Sign in with your manager number.`
          : "This number isn't on the manager list.");
        return;
      }
      m.id = id;
      kept.set(MANAGER_KEY, m);
      $("loginWait").hidden = true;
      if (!manager) start(m);
      else if (m.name !== manager.name) { manager.name = m.name; $("who").textContent = m.name; }
    });
  }).catch((e) => {
    console.error(e);
    $("loginWait").textContent = "Couldn't load sign-in. Check your connection and reload.";
  });
})();
