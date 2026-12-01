/*
 * /menu: the package menu and the à la carte menu as two dropdowns. The menu
 * is the one managers save in /package/menu-editor (menu-store.js), else the
 * one built into the website.
 */
(async function(){
const SITE=location.hostname.indexOf("resort.")===0?"resort":"village";
const IS_RESORT=SITE==="resort";
const $=id=>document.getElementById(id);

if($("siteName")) $("siteName").innerHTML=IS_RESORT?"Chamtaburu<br>Eco Resort":"Chamtaburu<br>Eco Village";
if($("siteTag")) $("siteTag").textContent=IS_RESORT
  ? "Home-style food, cooked fresh in our resort kitchen for every order."
  : "Home-style food, cooked fresh in our village kitchen for every order.";
const host=IS_RESORT?"resort.chamtaburu.in":"chamtaburu.in";
if($("siteLink")){$("siteLink").href="https://"+host;$("siteLink").textContent=host;}
if($("backLink")){$("backLink").href="https://"+host;$("backLink").textContent="← "+host;}

const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const inr=n=>Math.round(n).toLocaleString("en-IN");
const LABEL={veg:"Veg",egg:"Contains egg",nonveg:"Non-veg"};
const dot=type=>`<span class="dot" role="img" aria-label="${LABEL[type]||""}"></span>`;

const menu=await window.MENUS.forGuests(SITE);

/* Package menu */
const pkg=menu.pkg, meals=window.MENUS.pkgMeals(menu);
let html="";
if(pkg.prices.length){
  html+=`<div class="prices">`+pkg.prices.map(p=>
    `<div class="${p.type}">${dot(p.type)}<span>${esc(p.name)}</span><span class="amt">${inr(p.price)}</span></div>`).join("")+`</div>`;
  if(pkg.unit) html+=`<p class="unit">Prices are ${esc(pkg.unit)}.</p>`;
  $("pkgSummary").textContent=pkg.prices.map(p=>`${p.name} ₹${inr(p.price)}`).join(" · ")+(pkg.unit?` ${pkg.unit}`:"");
}
html+=meals.meals.map(m=>`<div class="meal"><h3>${esc(m.name)}<small>${esc(m.time||"")}</small></h3>`+
  (m.items.length?"<ul>"+m.items.map(([name,what,type])=>
    `<li class="${type}">${dot(type)}<span class="name">${esc(name)}${what?`<span class="what">${esc(what)}</span>`:""}</span></li>`).join("")+"</ul>":"")+
  `</div>`).join("");
if(meals.note) html+=`<p class="pkgnote">${esc(meals.note)}</p>`;
if(!meals.meals.length) html+=`<p class="pkgnote">Ask our team for today's package menu.</p>`;
$("pkgMenu").innerHTML=html;

/* À la carte */
$("alcTimes").innerHTML=menu.alc.times.map(t=>`<div><b>${esc(t.name)}</b> <span>${esc(t.time)}</span></div>`).join("");
$("alcTimes").parentElement.hidden=!menu.alc.times.length;
const nav=$("nav"), main=$("menu");
window.MENUS.alcSections(menu).forEach(s=>{
  const a=document.createElement("a");a.className="chip";a.href="#"+s.id;a.textContent=s.t;nav.appendChild(a);
  const sec=document.createElement("section");sec.id=s.id;
  let h=`<h2>${esc(s.t)}</h2>`+(s.note?`<p class="note">${esc(s.note)}</p>`:"")+"<ul>";
  s.items.forEach(it=>{
    const type=it[it.length-1], price=it[it.length-2], qty=it.length===4?it[1]:"";
    h+=`<li class="${type}">${dot(type)}<span class="name">${esc(it[0])}</span>${qty?`<span class="qty">${esc(qty)}</span>`:""}<span class="lead"></span><span class="price">${inr(price)}</span></li>`;
  });
  h+="</ul>"+(s.foot?`<p class="note">${esc(s.foot)}</p>`:"");
  sec.innerHTML=h;
  sec.dataset.hasveg=s.items.some(i=>i[i.length-1]==="veg")?"1":"0";
  main.appendChild(sec);
});
document.body.classList.remove("loading");

const tog=$("vegToggle");
tog.addEventListener("change",()=>{
  document.body.classList.toggle("vegonly",tog.checked);
  document.querySelectorAll("main section").forEach(s=>s.classList.toggle("empty",s.dataset.hasveg==="0"));
  nav.querySelectorAll(".chip").forEach(c=>{
    const s=document.getElementById(c.getAttribute("href").slice(1));
    c.hidden=tog.checked&&s.dataset.hasveg==="0";
  });
});

// Open the right dropdown for a link like /menu#package, /menu#alacarte or a
// section link such as /menu#thali, then scroll to it.
let fromHash=false;
function openFromHash(){
  const id=decodeURIComponent(location.hash.slice(1));
  if(!id) return;
  const target=document.getElementById(id);
  if(!target) return;
  const box=target.closest("details.menu");
  if(box&&!box.open){fromHash=true;box.open=true;}
  requestAnimationFrame(()=>target.scrollIntoView());
}
openFromHash();
window.addEventListener("hashchange",openFromHash);

// One menu open at a time (the `name` attribute does this in new browsers;
// this covers the rest), the address shows which, and the opened menu's
// heading scrolls into view if closing the other moved it off screen.
const boxes=[...document.querySelectorAll("details.menu")];
boxes.forEach(d=>d.addEventListener("toggle",()=>{
  if(!d.open){
    if(!boxes.some(b=>b.open)&&location.hash) history.replaceState(null,"",location.pathname+location.search);
    return;
  }
  boxes.forEach(b=>{if(b!==d&&b.open) b.open=false;});
  const inHash=location.hash&&document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if(!inHash||inHash.closest("details.menu")!==d) history.replaceState(null,"","#"+d.id);
  if(fromHash){fromHash=false;return;}
  // After the other menu has closed and the page has re-laid out.
  requestAnimationFrame(()=>{
    const top=d.querySelector("summary").getBoundingClientRect().top;
    if(top<0||top>innerHeight*0.6) d.scrollIntoView({block:"start"});
  });
}));
})();
