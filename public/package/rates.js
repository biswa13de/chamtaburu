/*
 * Package generator config: rates, meal plans, add-ons, terms and contact numbers
 * for both properties. Read by /package (generator) and /package/view (guest page).
 *
 * Anything marked PLACEHOLDER is a stand-in until the owner confirms it —
 * see docs/village-resort-package.md, "Data needed". Room rates are per
 * night, before GST. Resort rates are the confirmed ones from
 * src/content/resort.ts; Village rates are not known yet.
 *
 * Managers are not in this file, so their phone numbers stay out of git and
 * out of public files: they live in Firestore. See "Managers" in
 * docs/village-resort-package.md for how to add one.
 */
// What every Village cottage has; listed on the guest's page and in the message.
const COTTAGE_FEATURES = ["Private lawn with garden", "Stunning hill view", "Dedicated swing"];
// Cottages 02–04 (Karam Kunja, Mahua Ghar, Palash Kunja) are air-conditioned.
const AC_COTTAGE_FEATURES = ["Air-conditioned", ...COTTAGE_FEATURES];

window.PACKAGE_CONFIG = {
  // Shows the "placeholder prices" banner in the generator. Set to false once
  // every PLACEHOLDER below has a real value.
  placeholder: true,

  // Contact numbers a package may show the guest, besides each property's own
  // `phone`. A manager's contact `phone` (set in Firestore) must be one of
  // these, or the property's number is shown instead, so a doctored link can't
  // send guests — or their advance — to a stranger. Guests see these numbers,
  // so only list ones meant to be public.
  contacts: [],

  // Programmes on certain dates, at both properties. A stay with a night from
  // `from` to `to` (inclusive) gets `inclusion` added to its Inclusions by
  // default (the manager can delete it), a line in the WhatsApp message, and
  // a card on the guest's page.
  events: [{
    id: "culture-2026", from: "2026-12-20", to: "2026-12-31",
    title: "Special Cultural Programme",
    when: "Every evening, 20 – 31 December 2026",
    text: "This winter, enjoy an evening of live folk performances in the heart of the Ajodhya Hills, surrounded by forest and the rich tribal culture of Purulia. A wonderful experience to share with family and friends.",
    items: ["Chhau — Purulia's traditional masked dance", "Santhali — the folk dance of the Santhal community"],
    inclusion: "Evening cultural programme: Chhau & Santhali dance (20 – 31 Dec)",
    message: "🎭 Included: evening Chhau & Santhali dance programme",
  }],

  // Travel partners (/partners): the B2B terms they accept when they sign up,
  // and see beside their rates. Change `termsVersion` (any short text, e.g.
  // "2027-04") whenever the terms change: each partner's document records the
  // version they accepted.
  partners: {
    termsVersion: "2026-11",
    terms: [
      "Rates shown are net rates for travel partners, per night, before GST. GST is extra at the applicable rate.",
      "You set your own selling price. Don't advertise or publish a price below the rate on our website, and don't share these net rates with guests or publicly.",
      "Every booking is on request: we confirm availability before you take payment from your guest.",
      "50% advance to confirm the booking, and the balance before check-in. No credit.",
      "Our cancellation and stay policies apply, as on the Policies page of our website.",
      "We may pause an account that doesn't follow these terms.",
    ],
  },

  // The package menu, shown on the guest's page for package plans (all meals
  // included) and as its own page to share, /package/menu. Read live, so a
  // change reaches packages already sent. Each item is [dish, details, type],
  // type "veg", "egg" or "nonveg" (the /menu markers).
  menu: {
    meals: [
      { name: "Bed tea & biscuits", time: "7:00 – 8:00 AM only", items: [] },
      { name: "Breakfast", time: "8:30 – 10:30 AM", items: [
        ["Luchi & aalur dum", "with boiled egg (1 pc), jalebi (1 pc) and tea", "egg"],
        ["or Paratha / chole bhature", "aloo, gobi or sattu paratha, or chole bhature, with boiled egg (1 pc), jalebi (1 pc) and tea", "egg"],
      ] },
      { name: "Lunch", time: "1:00 – 3:00 PM", items: [
        ["Veg thali", "rice, dal, vaja, sabji, salad, doi, papad, paneer butter masala / kadai paneer, chutney", "veg"],
        ["Non-veg thali", "rice, dal, vaja, sabji, salad, doi, papad, fish curry, chutney", "nonveg"],
      ] },
      { name: "Evening snacks", time: "5:00 – 7:30 PM", items: [
        ["1st day: Onion pakoda (5 pc)", "with tea / coffee", "veg"],
        ["2nd day: Chicken pakoda (5 pc)", "with tea / coffee", "nonveg"],
      ] },
      { name: "Dinner", time: "9:00 – 11:00 PM", items: [
        ["Veg", "rice / roti, paneer butter masala / kadai paneer, mix veg / dal fry, mishti", "veg"],
        ["Non-veg", "rice / roti, mix veg / dal fry, chicken kosha, mishti", "nonveg"],
      ] },
    ],
    note: "The menu will be modified if you stay more than two nights.",
  },

  // Add-ons offered at both properties, listed before each property's own.
  // No GST on add-ons (only the stay is taxed). unit "car": `price` by car
  // size, and the package's car choice (5- or 9-seater) picks one; quantity =
  // cars. unit "kg": `price` by kg up to the largest listed, then `perKg` more
  // for each kg above it.
  addons: [
    { id: "pickup-purulia", group: "Car hire", name: "Pickup from Purulia", unit: "car", price: { 5: 1700, 9: 2100 } },
    { id: "pickup-barabhum", group: "Car hire", name: "Pickup from Barabhum", unit: "car", price: { 5: 900, 9: 1100 } },
    { id: "day1", group: "Car hire", name: "Day 1 · Purulia local sightseeing", unit: "car", price: { 5: 2000, 9: 2400 },
      desc: "Pakhi Pahar, Matha Forest, Pardi Lake, Gorgaburu, Charida mask village, Khairabera Dam" },
    { id: "day2", group: "Car hire", name: "Day 2 · Ayodhya Hill tour", unit: "car", price: { 5: 2500, 9: 2800 },
      desc: "Ayodhya Hill, Bamni Falls, Upper & Lower Dam, Marble Lake, Turga Dam & Falls, Mayur Pahar, Lahoria Shiv Mandir" },
    { id: "day3", group: "Car hire", name: "Day 3 · Baranti tour", unit: "car", price: { 5: 4500, 9: 5000 },
      desc: "Panchakot Hill, Panchet Dam, Joychandi Pahar, Baranti Dam" },
    { id: "drop-purulia", group: "Car hire", name: "Drop to Purulia", unit: "car", price: { 5: 1700, 9: 2100 } },
    { id: "drop-barabhum", group: "Car hire", name: "Drop to Barabhum", unit: "car", price: { 5: 900, 9: 1100 } },
    { id: "bonfire", group: "Bonfire", name: "Bonfire", unit: "kg", price: { 1: 1000 }, perKg: 1000 }, // ₹1,000 per kg (owner, 2026-12-01)
  ],

  properties: {
    village: {
      name: "Chamtaburu Eco Village",
      domain: "chamtaburu.in",
      phone: "919242748100",
      // For now, Village packages give the guest two numbers to call, as
      // "Booking Manager 1" (the Resort's) and "Booking Manager 2" (the Village's),
      // in place of the manager's own. Remove to show only the manager's.
      // Read live, so it reaches sent packages too.
      bookingManagers: ["resort", "village"],
      address: "Matha, Matha Forest, Baghmundi, Purulia, West Bengal 723152",
      prefix: "CEV",
      // Per room per night. `type` is the room's row in the rate calendar
      // (`rateTypes` below; defaults to the room's `id`), `tier` its package
      // rate table; `adults` / `children` are what the normal rate covers (more
      // are charged as extras); `max` is the most adults a room takes, with
      // extra mattresses. Once a manager saves the rate calendar
      // (/package/calendar), its rates replace `rate` / `ac`, `packages` and
      // `seasons` here: those are only its starting values.
      // PLACEHOLDER — cottage `children`.
      rooms: [
        { id: "shal-shanti", name: "01 Shal Shanti", type: "cottage", tier: "cottage", rate: 5000, adults: 2, children: 1, max: 5, features: COTTAGE_FEATURES },
        { id: "karam-kunja", name: "02 Karam Kunja (AC)", type: "cottage-ac", tier: "cottage", rate: 5500, adults: 2, children: 1, max: 5, features: AC_COTTAGE_FEATURES },
        { id: "mahua-ghar", name: "03 Mahua Ghar (AC)", type: "cottage-ac", tier: "cottage", rate: 5500, adults: 2, children: 1, max: 5, features: AC_COTTAGE_FEATURES },
        { id: "palash-kunja", name: "04 Palash Kunja (AC)", type: "cottage-ac", tier: "cottage", rate: 5500, adults: 2, children: 1, max: 5, features: AC_COTTAGE_FEATURES },
        { id: "pahari-chaya", name: "05 Pahari Chaya", type: "cottage", tier: "cottage", rate: 5000, adults: 2, children: 1, max: 5, features: COTTAGE_FEATURES },
        { id: "jharna-neer", name: "06 Jharna Neer", type: "cottage", tier: "cottage", rate: 5000, adults: 2, children: 1, max: 5, features: COTTAGE_FEATURES },
        { id: "adivasi-aangan", name: "07 Adivasi Aangan", type: "cottage", tier: "cottage", rate: 5000, adults: 2, children: 1, max: 5, features: COTTAGE_FEATURES },
        { id: "floor-t1", name: "First-floor Triple Room (108 / 111)", tier: "room", rate: 2500, adults: 3, children: 1, max: 3 },
        { id: "floor-t2", name: "First-floor Double Room (109 / 110)", tier: "room", rate: 2000, adults: 2, children: 1, max: 2 },
      ],
      // The rate calendar's rows: one rate for the four non-AC cottages, one for
      // the three AC ones. `units`: how many rooms of the type there are, the
      // calendar's starting value for Availability (changed under Normal rates).
      rateTypes: [
        { id: "cottage", name: "Cottage", units: 4, note: "Shal Shanti, Pahari Chaya, Jharna Neer, Adivasi Aangan" },
        { id: "cottage-ac", name: "AC Cottage", units: 3, note: "Karam Kunja, Mahua Ghar, Palash Kunja" },
        { id: "floor-t1", name: "First-floor room T1", units: 2, note: "Rooms 108 / 111 · “First-floor Triple Room” on the website" },
        { id: "floor-t2", name: "First-floor room T2", units: 2, note: "Rooms 109 / 110 · “First-floor Double Room” on the website" },
      ],
      tierNames: { cottage: "Cottages", room: "First-floor rooms" },
      // Package plans: a price per adult per night with all meals included, by
      // how many adults share the room (a table per room `tier`). Fewer adults
      // than the smallest size listed pay as that size; children pay half.
      // `nonac` / `ac` are the two package plans. Not set = the manager types
      // the rate per adult; a missing `ac` falls back to `nonac` with a warning.
      // PLACEHOLDER — normal-season package rates aren't set yet.
      packages: { nonac: null, ac: null },
      // Nights from `from` to `to` (inclusive). `packages` replaces the
      // property's package rates on those nights. A season can also change the
      // Room only rate with `rates[roomId]` or an `uplift` (0.25 = +25%).
      // PLACEHOLDER — no AC package rates for the Celebration Package yet.
      seasons: [{
        name: "Celebration Package", from: "2026-12-20", to: "2027-01-01",
        packages: { nonac: { cottage: { 2: 3900, 3: 2500, 4: 2000, 5: 1700 }, room: { 2: 2000, 3: 1800 } } },
      }],
      // Room only plan, per night: each adult / child above what the room's rate
      // covers, and each extra bed. `bed` (extra mattress) confirmed by the owner
      // 2026-12-01; adult / child PLACEHOLDER.
      extras: { adult: 600, child: 300, bed: 700 },
      // Children this age pay; younger stay free.
      checkIn: "12:00 PM",
      checkOut: "10:00 AM",
      childAge: "5–10 yrs",
      // unit: "stay" = once, "person" = per person, "night" = per night. PLACEHOLDER prices.
      addons: [
        { id: "trail", group: "Extras", name: "Guided nature trail", price: 200, unit: "person" },
        { id: "decor", group: "Extras", name: "Room decoration", price: 1500, unit: "stay" },
        { id: "bbq", group: "Extras", name: "BBQ dinner", price: 400, unit: "person" },
      ],
      gst: 5, // % on the room tariff (owner, 2026-12-01)
      advance: 50, // % to confirm the booking (owner, 2026-12-01)
      validDays: 3, // PLACEHOLDER
      // PLACEHOLDER — deliberately empty rather than a made-up ID, so no guest
      // can ever pay into the wrong account. Fill in e.g.
      // upi: { id: "name@bank", payee: "Chamtaburu Eco Village", qr: "/package/village-upi-qr.png" },
      // (`qr` optional: a scannable image of the property's UPI QR.)
      // bank: { name: "...", account: "...", ifsc: "...", holder: "..." },
      upi: null,
      // Online payment page (Cashfree payment form). The guest's page shows a
      // "Pay online" button to it, and the WhatsApp message the link. Read
      // live, so packages already sent get it too.
      payLink: "https://payments.cashfree.com/forms/chamtaburu",
      bank: { name: "Axis Bank", account: "925020051130088", ifsc: "UTIB0000397", holder: "CHAMTABURU ECO VILLAGE" },
      inclusions: ["Accommodation as listed", "Meals as per the selected plan", "Free parking", "Access to the central garden"],
      exclusions: ["Personal expenses", "Anything not mentioned in inclusions"],
    },

    resort: {
      name: "Chamtaburu Eco Resort",
      domain: "resort.chamtaburu.in",
      phone: "918918550242",
      address: "Sankupi, Matha Forest, Baghmundi, Purulia, West Bengal 723152",
      prefix: "CER",
      // Confirmed rates (src/content/resort.ts), breakfast included.
      // Breakfast comes with every room, room only too: /package/today counts it.
      roomBreakfast: true,
      rooms: [
        { id: "bamboo-cottage", name: "Bamboo Cottage", tier: "bamboo", rate: 2000, adults: 2, children: 1, max: 2 },
        { id: "double-bedded", name: "Double Bedded", tier: "room", rate: 1600, adults: 2, children: 1, max: 2 },
        { id: "triple-bedded", name: "Triple Bedded", tier: "room", rate: 1800, ac: 2200, adults: 3, children: 1, max: 3 },
        { id: "four-bedded", name: "Four Bedded", tier: "room", rate: 2100, ac: 2500, adults: 4, children: 0, max: 4 },
        { id: "six-bedded", name: "Six Bedded", tier: "room", rate: 2700, ac: 3300, adults: 6, children: 1, max: 6 },
      ],
      // No `units`: how many rooms of each type isn't recorded yet. A manager
      // sets it under Normal rates in the rate calendar.
      rateTypes: [
        { id: "bamboo-cottage", name: "Bamboo Cottage" },
        { id: "double-bedded", name: "Double Bedded" },
        { id: "triple-bedded", name: "Triple Bedded" },
        { id: "four-bedded", name: "Four Bedded" },
        { id: "six-bedded", name: "Six Bedded" },
      ],
      tierNames: { bamboo: "Bamboo Cottage", room: "Rooms (double to six bedded)" },
      // Same rules as the Village packages and seasons above.
      packages: { nonac: null, ac: null }, // PLACEHOLDER
      seasons: [{
        name: "Celebration Package", from: "2026-12-20", to: "2027-01-01",
        packages: { nonac: { room: { 2: 1900, 3: 1900, 4: 1700, 5: 1700, 6: 1700 }, bamboo: { 2: 2000 } } },
      }],
      extras: { adult: 500, child: 250, bed: 400 }, // PLACEHOLDER
      checkIn: "11:00 AM",
      checkOut: "9:00 AM",
      childAge: "5–10 yrs",
      addons: [ // PLACEHOLDER prices
        { id: "decor", group: "Extras", name: "Room decoration", price: 1500, unit: "stay" },
        { id: "bbq", group: "Extras", name: "BBQ dinner", price: 400, unit: "person" },
      ],
      gst: 0, // The Resort charges no GST (owner, 2026-12-01)
      advance: 50, // % to confirm the booking (owner, 2026-12-01)
      validDays: 3, // PLACEHOLDER
      // The resort's Paytm QR, cropped to the code (no phone number on it).
      upi: { id: "paytmqr5fsm78@ptys", payee: "Chamtaburu Eco Resort", qr: "/package/resort-upi-qr.png" },
      bank: null,
      inclusions: ["Accommodation as listed", "Daily breakfast", "Meals as per the selected plan", "Free parking"],
      exclusions: ["Personal expenses", "Anything not mentioned in inclusions"],
    },
  },
};
