/* État (localStorage "cak") : {lang, cart:[{id,f,q}], city, other, note}
   Routes : #product-<id> ouvre la page produit (#product/<id> est accepté aussi). */
(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)");
const drawer = $("#drawer");
let S = {lang:"fr", cart:[], city:"", other:"", note:""};
try { Object.assign(S, JSON.parse(localStorage.getItem("cak") || "{}")); } catch (e) {}
if (!TEXT[S.lang]) S.lang = "fr";
S.cart = (Array.isArray(S.cart) ? S.cart : []).filter(l => PRICES[l.id]);
/* un format qui n'existe plus (ex. pollen « 1 pot ») passe au premier format proposé */
S.cart.forEach(l => { if (!PRICES[l.id][l.f]) l.f = Object.keys(PRICES[l.id])[0]; });
const save = () => { try { localStorage.setItem("cak", JSON.stringify(S)); } catch (e) {} };

let filter = "all", current = null, fmt = "", qty = 1, homeY = 0, fromCard = null, internal = false;
const t = k => TEXT[S.lang][k];
const other = () => S.lang === "fr" ? "ar" : "fr";
const byId = id => PRODUCTS.find(p => p.id === id);
/* la Gelée Royale reste sur fond sombre : l'ivoire sert d'accent */
const vars = p => p.light ? `--hue:#2B2618;--lum:${p.hue};--on:${p.hue}` : `--hue:${p.hue};--lum:${p.lum};--on:${p.on}`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const fmtName = f => f === "unit" ? t("unit") : f;
const fmtHTML = f => `<bdi dir="${f === "unit" ? "auto" : "ltr"}">${fmtName(f)}</bdi>`;
/* isolats Unicode : gardent « 1kg × 2 » dans le bon ordre à l'intérieur d'une ligne arabe */
const iso = x => "\u2066" + x + "\u2069";
const img = (p, src, alt, extra = "") => `<img src="${src}" alt="${esc(alt)}" width="1152" height="864" ${extra}>`;
const photo = p => `<div class="ph" data-fail="${t("fail")}">${img(p, p.image, p[S.lang].n, 'loading="lazy" decoding="async"')}</div>`;
/* page produit : coffret en image principale, pot seul au choix */
const VIEWS = [["box", "imagePackaging", "viewBox"], ["pot", "image", "viewPot"]];
let view = "box";
const altOf = (p, k) => `${p[S.lang].n} — ${t(k)}`;
const gallery = p => `<div class="ph stack" data-fail="${t("fail")}">${VIEWS.map(([v, key, k]) => img(p, p[key], altOf(p, k), `data-v="${v}" class="${v === view ? "on" : ""}" aria-hidden="${v !== view}"`)).join("")}</div>
  <div class="thumbs" role="group" aria-label="${t("views")}">${[...VIEWS].reverse().map(([v, key, k]) => `<button class="thumb" data-view="${v}" aria-pressed="${v === view}"><img src="${p[key]}" alt="" width="1152" height="864"><span>${t(k)}</span></button>`).join("")}</div>
  <p class="boxnote"${view === "box" ? "" : ' style="visibility:hidden"'}>${t("boxNote")}</p>`;
document.addEventListener("error", e => { if (e.target.tagName === "IMG") e.target.parentNode.classList.add("fail"); }, true);

/* ---------- prix ---------- */
const defFmt = id => PRICES[id]["500g"] ? "500g" : Object.keys(PRICES[id])[0];
const priceOf = l => { const x = PRICES[l.id][l.f]; return x == null ? null : x * l.q; };
const label = n => n == null ? t("onReq") : `${n} ${S.lang === "ar" ? "درهم" : "DH"}`;
const priceHTML = n => `<bdi class="num" dir="${S.lang === "ar" ? "rtl" : "ltr"}">${label(n)}</bdi>`;
const isoPrice = x => (S.lang === "ar" ? "\u2067" : "\u2066") + x + "\u2069";
function totals(lines) {
  const r = {sum:0, priced:0, req:0};
  lines.forEach(l => { const n = priceOf(l); if (n == null) r.req++; else { r.sum += n; r.priced++; } });
  return r;
}

/* ---------- message WhatsApp ---------- */
function message(lines) {
  const c = CITIES.find(c => c[0] === S.city);
  const city = S.city === "other" ? S.other.trim() : c ? c[S.lang === "ar" ? 1 : 0] : "";
  let m = t("hello") + "\n" + lines.map(l => {
    const qty = l.f === "unit" ? `${t("unit")} × ${iso(l.q)}` : iso(`${l.f} × ${l.q}`);
    return `• ${byId(l.id)[S.lang].n} — ${qty} : ${isoPrice(label(priceOf(l)))}`;
  }).join("\n");
  const r = totals(lines);
  m += `\n${t("total")} : ${isoPrice(label(r.priced ? r.sum : null))}`;
  if (r.priced && r.req) m += `\n${t("plusReq")}`;
  if (city) m += `\n${t("cityL")} : ${city}`;
  if (S.note.trim()) m += `\n${t("noteL")} : ${S.note.trim()}`;
  return m + "\n" + t(r.req ? "endReq" : "end");
}
const waURL = m => `https://wa.me/${CONFIG.phone}?text=${encodeURIComponent(m)}`;
const say = m => { $("#live").textContent = ""; setTimeout(() => $("#live").textContent = m, 50); };
async function copy(text, button, fallback) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = t("copied"); say(t("copied"));
    setTimeout(() => button.textContent = t("copy"), 2500);
  } catch (e) {
    say(t("copyFail"));
    if (fallback) { fallback.hidden = false; fallback.textContent = t("copyFail") + "\n\n" + text; }
  }
}

/* ---------- accueil ---------- */
let quiet = false, swapTimer;
const reveal = new IntersectionObserver(es => es.forEach(e => {
  if (e.isIntersecting) { e.target.classList.remove("reveal"); reveal.unobserve(e.target);
    e.target.addEventListener("transitionend", () => e.target.style.transitionDelay = "", {once:true}); }
}), {threshold:.08});
const watch = (els, step = 90, cols = 4) => els.forEach((el, i) => {
  if (still.matches || quiet) return;
  el.classList.add("rv", "reveal"); el.style.transitionDelay = (i % cols) * step + "ms"; reveal.observe(el);
});
const glow = id => $$(".glow").forEach(g => g.classList.toggle("on", g.dataset.id === id));
const MARK = '<img class="mk" src="img/logo-s.png" alt="" width="48" height="48">';

function cardPrice(p) {
  const f = defFmt(p.id), n = priceOf({id:p.id, f, q:1});
  return n == null ? t("onReq") : `${priceHTML(n)} <small>· ${fmtHTML(f)}</small>`;
}
function grid() {
  $("#tabs").innerHTML = ["all","honey","hive"].map(k => `<button data-filter="${k}" aria-pressed="${filter === k}">${t(k)}</button>`).join("");
  $("#grid").innerHTML = PRODUCTS.filter(p => filter === "all" || p.kind === filter).map(p => `
    <a class="card" href="#product-${p.id}" data-id="${p.id}" style="${vars(p)}">${MARK}
      ${photo(p)}<h3>${p[S.lang].n}</h3><span class="two" lang="${other()}">${p[other()].n}</span><span class="cost">${cardPrice(p)}</span><span class="go">${t("discover")}</span></a>`).join("");
  watch($$("#grid .card"));
}
function preview(id) {
  const p = byId(id);
  $$(".aura").forEach(a => a.classList.toggle("on", a.dataset.id === id));
  $$(".arc-wrap").forEach(a => a.classList.toggle("on", a.dataset.id === id));
  $("#preview").innerHTML = `<strong>${p[S.lang].n}</strong><span>${p[S.lang].tag}</span>`;
}
let spot = "eucalyptus";
function home() {
  $$("[data-t]").forEach(e => e.textContent = t(e.dataset.t === "specSub" && matchMedia("(hover: none)").matches ? "specSubTouch" : e.dataset.t));
  const alt = $("#alt"); alt.textContent = TEXT[other()].h1; alt.lang = other();
  $("#arcs").innerHTML = PRODUCTS.map(p => `<a class="arc-wrap" href="#product-${p.id}" data-id="${p.id}" aria-label="${esc(p[S.lang].n)}" style="--hue:${p.hue};--lum:${p.lum}"><span class="arc"><i></i></span></a>`).join("");
  $("#auras").innerHTML = PRODUCTS.map(p => `<div class="aura" data-id="${p.id}" style="--lum:${p.lum}"></div>`).join("");
  preview(spot);
  $("#rits").innerHTML = RITUALS[S.lang].map(r => `<li><h3>${r[0]}</h3><p>${r[1]}</p></li>`).join("");
  $("#steps").innerHTML = STEPS[S.lang].map((r, i) => `<li><span class="num">${i + 1}</span><h3>${r[0]}</h3><p>${r[1]}</p></li>`).join("");
  $("#seals").innerHTML = SEALS[S.lang].map(x => `<b>${x}</b>`).join("");
  $("#qa").innerHTML = FAQ[S.lang].map(x => `<details><summary>${x[0]}</summary><p>${x[1]}</p></details>`).join("");
  $$("a.wa").forEach(a => a.href = waURL(t("helloShort")));
  grid();
  watch($$("#home .head, .trio li, .seals"), 110, 3);
  watch($$("#story > *"), 160, 4);
}

/* ---------- page produit ---------- */
function product() {
  const p = byId(current), d = p[S.lang], care = CARE[p.kind === "honey" ? "honey" : p.id][S.lang];
  const i = PRODUCTS.indexOf(p), prev = PRODUCTS[(i + 7) % 8], next = PRODUCTS[(i + 1) % 8];
  const formats = Object.keys(PRICES[p.id]);
  const block = (k, html) => `<section class="block"><h2>${t(k)}</h2><div>${html}</div></section>`;
  $("#product").setAttribute("style", `${vars(p)};--deep:${p.light ? "#2B2618" : p.hue};--on:#F4ECD8;--lum:${p.lum};--tone:${p.light ? "#F7F3EB" : `color-mix(in srgb, ${p.hue} 68%, ${p.lum})`};--k:${p.light ? .45 : 1}`);
  $("#product").innerHTML = `
  <div class="phead"><a class="back" href="#collection">${t("back")}</a>
   <div class="pgrid">
    <div><p class="tag">${d.tag}</p><h1 tabindex="-1">${d.n}</h1><p class="two" lang="${other()}">${p[other()].n}</p>
     <div class="order">
      <div class="row" role="group" aria-label="${t("format")}">${formats.map(f => `<button class="opt" data-fmt="${f}" aria-pressed="${fmt === f}">${fmtHTML(f)}</button>`).join("")}
       <span class="qty" role="group" aria-label="${t("qty")}"><button data-q="-1" aria-label="${t("less")}">−</button><output id="q">${qty}</output><button data-q="1" aria-label="${t("more")}">+</button></span></div>
      <div class="pprice" id="pprice" aria-live="polite"></div>
      <div class="actions"><button class="btn solid" data-add>${t("add")}</button><a class="btn" id="one" target="_blank" rel="noopener">${t("waThis")}</a><button class="btn" data-copy-one>${t("copy")}</button></div>
      <p class="status" id="pstatus"></p><pre id="pfallback" hidden></pre>
      <p class="small">${t("price")} · <span class="ltr">${PHONE_DISPLAY}</span></p>
     </div></div>
    <div class="frame" style="${vars(p)}">${MARK}${gallery(p)}</div>
   </div></div>
  <div class="dossier">
   ${block("origin", `<p>${d.origin}</p>`)}
   ${block("taste", `<p>${d.taste}</p>`)}
   ${block("benefits", `<ul class="chips">${d.benefits.map(b => `<li>${b}</li>`).join("")}</ul>`)}
   ${block("use", `<p>${d.use}</p><h3 class="label">${t("pair")}</h3><ul class="pairs">${d.pair.map(x => `<li><small>${x[0]}</small>${x[1]}</li>`).join("")}</ul>`)}
   ${block("keep", `<p>${care[0]}</p>`)}
   ${block("safe", `<p class="caution">${care[1]}</p>`)}
   <div class="pager"><a href="#product-${prev.id}"><small>${t("prev")}</small>${prev[S.lang].n}</a><a href="#product-${next.id}" style="text-align:end"><small>${t("next")}</small>${next[S.lang].n}</a></div>
  </div>`;
  if (quiet) $("#product .frame").style.animation = "none";
  watch($$("#product .block"), 60, 2); oneLink();
}
const line = () => ({id:current, f:fmt, q:qty});
function showPrice() { $("#pprice").innerHTML = `<strong>${priceHTML(priceOf(line()))}</strong>`; }
function oneLink() { showPrice(); $("#one").href = $("#float").href = waURL(message([line()])); $("#pfallback").hidden = true; }

/* ---------- sélection ---------- */
function renderDrawer() {
  const y = drawer.scrollTop;
  const head = `<div class="top"><h2 id="dTitle">${t("mine")}</h2><button class="x" data-close aria-label="${t("close")}">×</button></div>`;
  if (!S.cart.length) {
    drawer.innerHTML = head + `<div class="body"><p>${t("empty")}</p><p class="label empty"><button class="btn solid" data-browse>${t("explore")}</button></p></div>`;
    return;
  }
  drawer.innerHTML = head + `<div class="body">${S.cart.map((l, i) => {
    const p = byId(l.id);
    return `<div class="line" style="${vars(p)}">${photo(p)}<div><h3>${p[S.lang].n}</h3><span>${fmtHTML(l.f)}</span><span class="sub">${priceHTML(priceOf(l))}</span><button class="rm" data-rm="${i}">${t("remove")}</button></div>
    <span class="qty"><button data-lq="${i}" data-d="-1" aria-label="${t("less")}">−</button><output>${l.q}</output><button data-lq="${i}" data-d="1" aria-label="${t("more")}">+</button></span></div>`;
  }).join("")}
  <div class="total" aria-live="polite">${(r => `<span>${t("total")}</span><strong>${priceHTML(r.priced ? r.sum : null)}</strong>${r.priced && r.req ? `<small>${t("plusReq")}</small>` : ""}`)(totals(S.cart))}</div>
  <p class="small">${t("noDelivery")}</p>
  <label for="city">${t("city")}</label><select id="city"><option value="">${t("choose")}</option>${CITIES.map(c => `<option value="${c[0]}" ${S.city === c[0] ? "selected" : ""}>${c[S.lang === "ar" ? 1 : 0]}</option>`).join("")}<option value="other" ${S.city === "other" ? "selected" : ""}>${t("other")}</option></select>
  <div id="otherBox" ${S.city === "other" ? "" : "hidden"}><label for="other">${t("otherName")}</label><input id="other" value="${esc(S.other)}"></div>
  <label for="note">${t("note")}</label><textarea id="note" rows="3">${esc(S.note)}</textarea>
  <p class="label">${t("msg")}</p><pre id="msg"></pre>
  <div class="actions"><a class="btn solid" id="send" target="_blank" rel="noopener">${t("send")}</a><button class="btn" data-copy-all>${t("copy")}</button></div>
  <p class="status" id="dstatus" aria-live="polite"></p><p class="small center"><span class="ltr">${PHONE_DISPLAY}</span></p></div>`;
  update(); drawer.scrollTop = y;
}
function update() { if (!$("#msg")) return; const m = message(S.cart); $("#msg").textContent = m; $("#send").href = waURL(m); }
const count = () => $("#count").textContent = S.cart.reduce((n, l) => n + l.q, 0);

function closeDrawer(after) {
  if (still.matches) { drawer.close(); after && after(); return; }
  if (drawer.classList.contains("closing")) return;
  drawer.classList.add("closing");
  setTimeout(() => { drawer.classList.remove("closing"); drawer.close(); after && after(); }, 380);
}
drawer.addEventListener("cancel", e => { e.preventDefault(); closeDrawer(); });

/* ---------- routage ---------- */
let timer;
const enter = el => { el.classList.remove("leaving", "enter"); void el.offsetWidth; el.classList.add("enter"); el.addEventListener("animationend", e => { if (e.target === el) el.classList.remove("enter"); }); };
function navigate() {
  clearTimeout(timer);
  const out = current ? $("#product") : $("#home");
  const toProduct = /^#product[-\/]/.test(location.hash);
  if (still.matches || (!current && !toProduct)) { route(); internal = false; return; }
  out.classList.add("leaving");
  timer = setTimeout(() => { out.classList.remove("leaving"); route(); internal = false; }, 280);
}
function route() {
  disarm();
  const hash = location.hash.slice(1), m = hash.match(/^product[-\/](\w+)$/), p = m && byId(m[1]);
  if (drawer.open) drawer.close();
  if (p) {
    if (!current) homeY = scrollY;
    current = p.id; fmt = defFmt(p.id); qty = 1; view = "box";
    $("#home").hidden = true; $("#product").hidden = false;
    product(); enter($("#product")); glow(p.id); document.title = `${p[S.lang].n} · Chahd Al Khir`;
    window.scrollTo({top:0, behavior:"instant"});
    if (internal) $("#product h1").focus({preventScroll:true});
  } else {
    const was = current; current = null;
    $("#float").href = waURL(t("helloShort"));
    $("#home").hidden = false; $("#product").hidden = true;
    document.title = "Chahd Al Khir";
    if (was) {
      glow(null); enter($("#home"));
      const target = fromCard && $(fromCard);
      if (hash && hash !== "collection" && $("#" + CSS.escape(hash))) $("#" + CSS.escape(hash)).scrollIntoView({behavior:"instant"});
      else window.scrollTo({top: homeY, behavior:"instant"});
      if (target) target.focus({preventScroll:true});
    }
  }
}
addEventListener("hashchange", navigate);

function apply() {
  const d = document.documentElement; d.lang = S.lang; d.dir = S.lang === "ar" ? "rtl" : "ltr";
  home(); count();
  $$("[data-lang]").forEach(b => b.setAttribute("aria-pressed", b.dataset.lang === S.lang));
  if (current) product();
}

function switchLang(lang) {
  clearTimeout(swapTimer);
  const root = document.documentElement, zones = [$(".bar"), $("#main"), $("footer")];
  const done = () => { zones.forEach(z => z.classList.remove("swap-out")); root.style.scrollBehavior = ""; };
  if (lang === S.lang) return done();
  const change = () => {
    root.style.scrollBehavior = "auto";
    /* on garde à l'écran la section que l'on lisait */
    const mark = $$(current ? "#product .phead, #product .block" : "#home > section").find(el => el.getBoundingClientRect().bottom > 100);
    const index = () => $$(current ? "#product .phead, #product .block" : "#home > section");
    const i = index().indexOf(mark), top = mark ? mark.getBoundingClientRect().top : 0, atTop = scrollY < 10;
    S.lang = lang; save();
    quiet = true; apply(); quiet = false;
    const next = index()[i];
    if (next && !atTop) window.scrollBy({top: next.getBoundingClientRect().top - top, behavior: "instant"});
  };
  if (still.matches) { change(); return done(); }
  zones.forEach(z => z.classList.add("swap", "swap-out"));
  swapTimer = setTimeout(() => { change(); requestAnimationFrame(done); }, 140);
}

/* ---------- écrans tactiles : 1er toucher = aperçu, 2e = ouverture ---------- */
let lastPointer = "";
addEventListener("pointerdown", e => lastPointer = e.pointerType, true);
const isTouch = () => lastPointer ? lastPointer !== "mouse" : matchMedia("(hover: none)").matches;
function disarm() {
  $$(".armed").forEach(el => {
    el.classList.remove("armed");
    const go = el.querySelector(".go"); if (go) go.textContent = t("discover");
  });
  $("#preview .hint")?.remove();
}
function arm(el) {
  disarm(); el.classList.add("armed");
  const id = el.dataset.id; glow(id);
  if (el.classList.contains("card")) el.querySelector(".go").textContent = t("open");
  else {
    spot = id; preview(id);
    $("#preview").insertAdjacentHTML("beforeend", `<span class="hint">${t("tapAgain")}</span>`);
  }
  say(`${byId(id)[S.lang].n}. ${t("tapAgain")}`);
}

/* ---------- événements ---------- */
document.addEventListener("click", e => {
  const el = e.target.closest("button,a");
  if (!el) { if (e.target === drawer) closeDrawer(); else if (!e.target.closest("dialog") && $(".armed")) { disarm(); glow(null); } return; }
  /* e.detail === 0 : activation au clavier, on ouvre directement */
  if (el.matches(".card, .arc-wrap") && e.detail !== 0 && isTouch() && !el.classList.contains("armed")) {
    e.preventDefault(); arm(el); return;
  }
  const d = el.dataset, href = el.getAttribute("href") || "";
  if (href.startsWith("#product-")) {
    internal = true;
    if (!current) fromCard = `${el.classList.contains("card") ? "#grid .card" : "#arcs .arc-wrap"}[data-id="${d.id}"]`;
  }
  if (href === "#main") { e.preventDefault(); $("#main").focus(); return; }
  if (d.lang) switchLang(d.lang);
  else if (d.filter) { filter = d.filter; grid(); $(`[data-filter="${filter}"]`).focus({preventScroll:true}); }
  else if (d.fmt) { fmt = d.fmt; $$("[data-fmt]").forEach(b => b.setAttribute("aria-pressed", b === el)); $("#pstatus").textContent = ""; oneLink(); }
  else if (d.view) {
    view = d.view;
    $$(".stack img").forEach(i => { i.classList.toggle("on", i.dataset.v === view); i.setAttribute("aria-hidden", i.dataset.v !== view); });
    $$("[data-view]").forEach(b => b.setAttribute("aria-pressed", b === el));
    $(".boxnote").style.visibility = view === "box" ? "" : "hidden";
  }
  else if (d.q) { qty = Math.min(20, Math.max(1, qty + +d.q)); $("#q").textContent = qty; $("#pstatus").textContent = ""; oneLink(); }
  else if ("add" in d) {
    const l = S.cart.find(l => l.id === current && l.f === fmt);
    l ? l.q = Math.min(99, l.q + qty) : S.cart.push(line());
    save(); count(); $("#pstatus").textContent = "✓ " + t("added"); say(t("added"));
  }
  else if ("copyOne" in d) copy(message([line()]), el, $("#pfallback"));
  else if ("copyAll" in d) copy(message(S.cart), el, $("#dstatus"));
  else if (el.id === "openBag") { renderDrawer(); drawer.showModal(); }
  else if ("close" in d) closeDrawer();
  else if ("browse" in d) closeDrawer(() => { location.hash = "collection"; setTimeout(() => $("#collection").scrollIntoView(), current ? 320 : 0); });
  else if (d.rm) { S.cart.splice(+d.rm, 1); save(); count(); renderDrawer(); drawer.querySelector("[data-close]").focus(); }
  else if (d.lq) { const l = S.cart[+d.lq]; l.q = Math.min(99, Math.max(1, l.q + +d.d)); save(); count(); renderDrawer(); $(`[data-lq="${d.lq}"][data-d="${d.d}"]`).focus(); }
  else if (el.id === "send" && !(S.city === "other" ? S.other.trim() : S.city)) {
    e.preventDefault(); $("#dstatus").textContent = t("needCity"); $("#city").focus();
  }
});
drawer.addEventListener("close", () => $("#openBag").focus({preventScroll:true}));
drawer.addEventListener("input", e => {
  const k = e.target.id;
  if (["city","other","note"].includes(k)) { S[k] = e.target.value; $("#otherBox").hidden = S.city !== "other"; save(); update(); }
});
addEventListener("keydown", e => {
  if (e.key === "Escape" && current && !drawer.open) { internal = true; location.hash = "collection"; }
});
["pointerover","focusin"].forEach(type => $("#arcs").addEventListener(type, e => {
  if (isTouch()) return;
  const a = e.target.closest(".arc-wrap"); if (a) { spot = a.dataset.id; preview(spot); glow(spot); }
}));
$("#arcs").addEventListener("pointerleave", () => { if (!isTouch()) glow(null); });
$("#ambient").innerHTML = PRODUCTS.map(p => `<div class="glow" data-id="${p.id}" style="--lum:${p.lum};--hue:${p.light ? "#2B2618" : p.hue}"></div>`).join("");

/* en-tête : transparent en haut de page, noir mat flouté au défilement */
const onScroll = () => $("header").classList.toggle("scrolled", scrollY > 12);
addEventListener("scroll", onScroll, {passive:true});
apply(); route(); onScroll();
})();
