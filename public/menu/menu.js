const MENU=window.MENU||[];
const IS_RESORT=location.hostname.indexOf("resort.")===0;

const siteName=document.getElementById("siteName");
if(siteName) siteName.innerHTML=IS_RESORT?"Chamtaburu<br>Eco Resort":"Chamtaburu<br>Eco Village";
const siteTag=document.getElementById("siteTag");
if(siteTag) siteTag.textContent=IS_RESORT
  ? "Home-style food, cooked fresh in our resort kitchen for every order."
  : "Home-style food, cooked fresh in our village kitchen for every order.";
const siteLink=document.getElementById("siteLink");
if(siteLink){
  const host=IS_RESORT?"resort.chamtaburu.in":"chamtaburu.in";
  siteLink.href="https://"+host;
  siteLink.textContent=host;
  const back=document.getElementById("backLink");
  if(back){back.href="https://"+host;back.textContent="← "+host;}
}

const nav=document.getElementById("nav"), main=document.getElementById("menu");
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const LABEL={veg:"Veg",egg:"Contains egg",nonveg:"Non-veg"};
const dot=type=>`<span class="dot" role="img" aria-label="${LABEL[type]||""}"></span>`;

// Package menu: the day's meals from /package/rates.js (the same menu the
// Package Generator sends with packages), with this site's package prices
// from the "package" section of menu-<site>.js.
const pkgPrices=MENU.find(s=>s.id==="package");
const pkgMenu=(window.PACKAGE_CONFIG||{}).menu;
const pkgBox=document.getElementById("pkgMenu");
if(pkgBox){
  let html="";
  if(pkgPrices){
    html+=`<div class="prices">`+pkgPrices.items.map(it=>{
      const type=it[it.length-1], price=it[it.length-2];
      return `<div class="${type}">${dot(type)}<span>${esc(it[0])}</span><span class="amt">${price}</span></div>`;
    }).join("")+`</div>`;
    const sum=document.getElementById("pkgSummary");
    if(sum) sum.textContent=pkgPrices.items.map(it=>`${it[0].replace(/ meal package$/i,"")} ₹${it[it.length-2]}`).join(" · ");
  }
  if(pkgMenu&&pkgMenu.meals){
    html+=pkgMenu.meals.map(m=>`<div class="meal"><h3>${esc(m.name)}<small>${esc(m.time||"")}</small></h3>`+
      (m.items.length?"<ul>"+m.items.map(([name,what,type])=>
        `<li class="${type}">${dot(type)}<span class="name">${esc(name)}<span class="what">${esc(what)}</span></span></li>`).join("")+"</ul>":"")+
      `</div>`).join("");
    if(pkgMenu.note) html+=`<p class="pkgnote">${esc(pkgMenu.note)}</p>`;
  }else{
    html+=`<p class="pkgnote">Ask our team for today's package menu.</p>`;
  }
  pkgBox.innerHTML=html;
}

// À la carte: every section except the package prices (shown above).
MENU.filter(s=>s.id!=="package").forEach(s=>{
  const a=document.createElement("a");a.className="chip";a.href="#"+s.id;a.textContent=s.t;nav.appendChild(a);
  const sec=document.createElement("section");sec.id=s.id;
  let html=`<h2>${esc(s.t)}</h2>`+(s.note?`<p class="note">${esc(s.note)}</p>`:"")+"<ul>";
  s.items.forEach(it=>{
    const type=it[it.length-1], price=it[it.length-2], qty=it.length===4?it[1]:"";
    html+=`<li class="${type}">${dot(type)}<span class="name">${esc(it[0])}</span>${qty?`<span class="qty">${esc(qty)}</span>`:""}<span class="lead"></span><span class="price">${price}</span></li>`;
  });
  html+="</ul>"+(s.foot?`<p class="note">${esc(s.foot)}</p>`:"");
  sec.innerHTML=html;
  sec.dataset.hasveg=s.items.some(i=>i[i.length-1]==="veg")?"1":"0";
  main.appendChild(sec);
});
const tog=document.getElementById("vegToggle");
tog.addEventListener("change",()=>{
  document.body.classList.toggle("vegonly",tog.checked);
  document.querySelectorAll("main section").forEach(s=>s.classList.toggle("empty",s.dataset.hasveg==="0"));
  nav.querySelectorAll(".chip").forEach(c=>{
    const s=document.querySelector(c.getAttribute("href"));
    c.hidden=tog.checked&&s.dataset.hasveg==="0";
  });
});

// Open the right dropdown for a link like /menu#package, /menu#alacarte or an
// old section link such as /menu#thali, then scroll to it.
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
  if(!location.hash||document.getElementById(location.hash.slice(1))?.closest("details.menu")!==d)
    history.replaceState(null,"","#"+d.id);
  if(fromHash){fromHash=false;return;}
  // After the other menu has closed and the page has re-laid out.
  requestAnimationFrame(()=>{
    const top=d.querySelector("summary").getBoundingClientRect().top;
    if(top<0||top>innerHeight*0.6) d.scrollIntoView({block:"start"});
  });
}));
