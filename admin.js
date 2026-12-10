/* رينوفا — لوحة الإدارة. بدون أي مكتبات. */
(function () {
  'use strict';

  var EP = "https://script.google.com/macros/s/AKfycbyXCDFsdnjABUMTVOpXZblpAhrU67H5sSmgfkIEoHRTx6dEmkv4ogqoltDmm94isFn5nQ/exec";
  var TK = "renova.adm.v1";

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) { d.className = cls; } if (txt !== undefined && txt !== null) { d.textContent = String(txt); } return d; }

  var tok = "", cfg = null;
  try { tok = localStorage.getItem(TK) || ""; } catch (e) { }
  function setTok(t) { tok = t || ""; try { if (t) { localStorage.setItem(TK, t); } else { localStorage.removeItem(TK); } } catch (e) { } }

  function call(body, cb) {
    var b = {}, k;
    for (k in body) { if (Object.prototype.hasOwnProperty.call(body, k)) { b[k] = body[k]; } }
    if (tok) { b.token = tok; }
    fetch(EP, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(b),
      cache: "no-store"
    }).then(function (r) { return r.text(); }).then(function (t) {
      var j;
      try { j = JSON.parse(t); } catch (e) { j = { ok: false, error: "رد غير مفهوم من السيرفر. جرب تاني." }; }
      cb(j);
    }).catch(function () {
      cb({ ok: false, net: true, error: "مش قادرين نوصل للسيرفر. اتأكد من النت وجرب تاني." });
    });
  }

  function showGate(msg, note) {
    $("boot").hidden = true; $("main").hidden = true; $("gate").hidden = false;
    $("gm").textContent = msg || "";
    if (note) { $("gnote").hidden = false; $("gnote").textContent = note; }
    stopPoll();
  }
  function showMain() {
    $("boot").hidden = true; $("gate").hidden = true; $("main").hidden = false;
    configNote();
    loadOv();
  }
  function configNote() {
    var n = $("cfgNote");
    if (!cfg) { n.hidden = true; return; }
    var miss = [];
    if (!cfg.feed) { miss.push("FEED_KEY"); }
    if (!cfg.quote) { miss.push("QUOTE_KEY"); }
    if (!cfg.edit) { miss.push("EDIT_KEY"); }
    if (!miss.length) { n.hidden = true; return; }
    n.hidden = false;
    n.textContent = "ناقص في Script Properties: " + miss.join("، ") + ". لحد ما تحطهم، الفيد أو اعتماد العروض أو التعديل مش هيشتغل.";
  }

  /* ===== تسجيل الدخول ===== */
  $("fGate").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var pw = $("ap").value;
    if (!pw) { return; }
    $("gb").disabled = true; $("gm").textContent = "";
    call({ action: "admin.login", password: pw }, function (j) {
      $("gb").disabled = false;
      if (j.ok && j.token) { setTok(j.token); $("ap").value = ""; cfg = j.config || null; showMain(); }
      else if (j.net) { $("gm").textContent = j.error; }
      else if (j.admin === undefined) { $("gm").textContent = "السكربت على Apps Script لسه مش متحدّث. حط كود v14 هناك الأول، وبعدين ادخل من هنا."; }
      else { $("gm").textContent = j.error || "مقدرناش ندخلك."; }
    });
  });

  $("out").addEventListener("click", function () {
    call({ action: "admin.out" }, function () {
      setTok(""); $("main").hidden = true; $("gate").hidden = false; $("gm").textContent = "";
    });
  });

  /* ===== التابات ===== */
  var tab = "ov", loaded = { ov: 0, or: 0, us: 0, ms: 0 };
  Array.prototype.forEach.call($("tabs").querySelectorAll(".ad-t"), function (b) {
    b.addEventListener("click", function () {
      Array.prototype.forEach.call($("tabs").querySelectorAll(".ad-t"), function (x) {
        x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false");
      });
      tab = b.getAttribute("data-t");
      ["ov", "or", "us", "ms"].forEach(function (t) { $("pane" + cap(t)).hidden = (t !== tab); });
      if (tab === "ov") { loadOv(); }
      if (tab === "or") { loadOrders(true); }
      if (tab === "us") { loadUsers(); }
      if (tab === "ms") { loadThreads(); }
      stopPoll();
      if (tab === "ms") { startPoll(); }
    });
  });
  function cap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  /* ===== نظرة عامة ===== */
  function stat(big, label) {
    var d = el("div", "ad-stat");
    d.appendChild(el("b", null, big));
    d.appendChild(el("span", null, label));
    return d;
  }
  function loadOv() {
    call({ action: "admin.stats" }, function (j) {
      if (!j.ok) { return fail(j); }
      var s = j.stats || {}, box = $("stats");
      box.textContent = "";
      box.appendChild(stat(s.orders || 0, "طلب"));
      box.appendChild(stat(s.users || 0, "حساب مسجل"));
      box.appendChild(stat(s.active || 0, "حساب مفعل"));
      box.appendChild(stat(s.unread || 0, "رسالة جديدة"));
      var r = $("recent"); r.textContent = "";
      (j.recent || []).forEach(function (o) { r.appendChild(orderCard(o, true)); });
      if (!(j.recent || []).length) { r.appendChild(el("p", "hint", "مفيش طلبات لسه.")); }
      badge(s.unread || 0);
      var mn = $("mailNote");
      if (j.mail) { mn.hidden = true; }
      else {
        mn.hidden = false;
        mn.textContent = "تنبيه الإيميل مقفول. لو عايز يوصلك إيميل على كل رسالة جديدة، حط ADMIN_EMAIL في Script Properties في Apps Script.";
      }
    });
  }
  function badge(n) {
    var b = $("bdgMs");
    if (n > 0) { b.hidden = false; b.textContent = n > 99 ? "99+" : String(n); }
    else { b.hidden = true; }
  }
  function fail(j) {
    if (j && j.admin === false) { setTok(""); showGate(j.error || "الجلسة انتهت. ادخل الباسورد تاني."); return true; }
    return false;
  }

  /* ===== الطلبات ===== */
  var oSkip = 0, oTimer = null;
  function orderCard(o, small) {
    var d = el("div", "ad-item");
    var h = el("div", "ad-it-hd");
    h.appendChild(el("b", "ad-no", o.no));
    h.appendChild(quoteChip(o.quote));
    d.appendChild(h);
    var meta = el("div", "ad-it-meta");
    meta.appendChild(el("span", null, o.name || "—"));
    if (o.date) { meta.appendChild(el("span", "ad-dot", "·")); meta.appendChild(el("span", "ad-ltr", o.date)); }
    d.appendChild(meta);
    if (o.phone) {
      var acts = el("div", "ad-it-acts");
      var tel = el("a", "ad-tel", o.phone); tel.href = "tel:" + o.phone; tel.setAttribute("dir", "ltr");
      var wa = el("a", "ad-tel ad-wa", "واتساب");
      wa.href = "https://wa.me/20" + String(o.phone).replace(/^0/, "");
      wa.target = "_blank"; wa.rel = "noopener";
      acts.appendChild(tel); acts.appendChild(wa);
      d.appendChild(acts);
    }
    if (o.project) { d.appendChild(el("div", "ad-proj", "المشروع: " + o.project)); }
    if (!small && o.items && o.items.length) {
      var det = el("details", "ad-det");
      det.appendChild(el("summary", null, o.items.length + " بند"));
      var ul = el("ul", "ad-ul");
      o.items.forEach(function (x) {
        var li = el("li", null, x.item + (x.unit ? " — " + x.unit : "") + (x.qty !== "" && x.qty !== undefined && x.qty !== null ? " — كمية " + x.qty : ""));
        ul.appendChild(li);
      });
      det.appendChild(ul);
      if (o.photo) {
        var a = el("a", "ad-photo", "صورة الطلب");
        a.href = o.photo; a.target = "_blank"; a.rel = "noopener";
        det.appendChild(a);
      }
      d.appendChild(det);
    }
    return d;
  }
  function quoteChip(q) {
    if (q === "approved") { return el("span", "ad-chip ok", "عرض معتمد"); }
    if (q === "draft") { return el("span", "ad-chip draft", "عرض مسودة"); }
    return el("span", "ad-chip no", "مفيش عرض");
  }
  function loadOrders(reset) {
    if (reset) { oSkip = 0; }
    var q = $("qo").value.trim();
    call({ action: "admin.orders", q: q, skip: oSkip, limit: 20 }, function (j) {
      if (!j.ok) { return fail(j); }
      var list = $("olist");
      if (reset) { list.textContent = ""; }
      (j.orders || []).forEach(function (o) { list.appendChild(orderCard(o, false)); });
      oSkip += (j.orders || []).length;
      if (!oSkip) { list.appendChild(el("p", "hint", q ? "مفيش نتايج بالبحث ده." : "مفيش طلبات لسه.")); }
      $("moreO").hidden = oSkip >= (j.total || 0);
      if (oSkip && oSkip < (j.total || 0)) { $("moreO").textContent = "هات المزيد (" + oSkip + " من " + j.total + ")"; }
    });
  }
  $("moreO").addEventListener("click", function () { loadOrders(false); });
  $("qo").addEventListener("input", function () {
    clearTimeout(oTimer);
    oTimer = setTimeout(function () { loadOrders(true); }, 400);
  });

  /* ===== العملاء ===== */
  var uTimer = null;
  function loadUsers() {
    var q = $("qu").value.trim();
    call({ action: "admin.users", q: q }, function (j) {
      if (!j.ok) { return fail(j); }
      var list = $("ulist"); list.textContent = "";
      (j.users || []).forEach(function (u) {
        var d = el("div", "ad-item");
        var h = el("div", "ad-it-hd");
        h.appendChild(el("b", null, u.u));
        h.appendChild(el("span", "ad-chip " + (u.s === "active" ? "ok" : "draft"), u.s === "active" ? "مفعل" : (u.s === "pending" ? "مستني تفعيل" : u.s)));
        d.appendChild(h);
        if (u.p || u.e) {
          var cc = el("div", "ad-contacts");
          if (u.p) { var p = el("a", "ad-tel", u.p); p.href = "tel:" + u.p; p.setAttribute("dir", "ltr"); cc.appendChild(p); }
          if (u.e) { var e = el("a", "ad-mail", u.e); e.href = "mailto:" + u.e; e.setAttribute("dir", "ltr"); cc.appendChild(e); }
          d.appendChild(cc);
        }
        var m = el("div", "ad-it-meta");
        if (u.c) { m.appendChild(el("span", null, "سجل")); m.appendChild(el("span", "ad-ltr", u.c)); }
        if (u.l) { m.appendChild(el("span", null, "آخر دخول")); m.appendChild(el("span", "ad-ltr", u.l)); }
        d.appendChild(m);
        list.appendChild(d);
      });
      if (!(j.users || []).length) { list.appendChild(el("p", "hint", q ? "مفيش نتايج بالبحث ده." : "مفيش حسابات مسجلة لسه.")); }
    });
  }
  $("qu").addEventListener("input", function () {
    clearTimeout(uTimer);
    uTimer = setTimeout(loadUsers, 400);
  });

  /* ===== الرسايل ===== */
  var cur = "", pollT = null;
  function startPoll() { stopPoll(); pollT = setInterval(function () { if (!document.hidden) { refreshMs(); } }, 20000); }
  function stopPoll() { if (pollT) { clearInterval(pollT); pollT = null; } }
  function refreshMs() {
    if (tab !== "ms") { return; }
    if (cur) { openThread(cur, true); } else { loadThreads(); }
  }
  function loadThreads() {
    call({ action: "admin.threads" }, function (j) {
      if (!j.ok) { return fail(j); }
      badge(j.unread || 0);
      var list = $("thList"); list.textContent = "";
      (j.threads || []).forEach(function (t) {
        var d = el("button", "ad-item ad-thread");
        d.type = "button";
        var h = el("div", "ad-it-hd");
        h.appendChild(el("b", null, t.name));
        if (t.unread > 0) { h.appendChild(el("span", "ad-chip new", t.unread + " جديد")); }
        d.appendChild(h);
        d.appendChild(el("div", "ad-prev", (t.lastSender === "admin" ? "أنت: " : "") + (t.preview || "")));
        var m = el("div", "ad-it-meta");
        m.appendChild(el("span", null, t.last || ""));
        m.appendChild(el("span", null, t.n + " رسالة"));
        d.appendChild(m);
        d.addEventListener("click", function () { openThread(t.id, false); });
        list.appendChild(d);
      });
      if (!(j.threads || []).length) { list.appendChild(el("p", "hint", "مفيش رسايل لسه. لما عميل يبعت سؤال، هتلاقيه هنا.")); }
    });
  }
  function openThread(id, quiet) {
    call({ action: "admin.thread", id: id }, function (j) {
      if (!j.ok) { if (quiet) { return; } return fail(j); }
      cur = id;
      $("thList").hidden = true; $("thView").hidden = false;
      $("thName").textContent = j.name || "";
      var ph = $("thPhone");
      if (j.phone) { ph.textContent = j.phone; ph.href = "tel:" + j.phone; ph.hidden = false; }
      else { ph.hidden = true; }
      var log = $("thLog");
      var atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
      log.textContent = "";
      (j.msgs || []).forEach(function (m) {
        var b = el("div", "bub" + (m.s === "a" ? " me" : (m.s === "auto" ? " auto" : "")));
        if (m.s === "auto") { b.appendChild(el("b", "atag", "رد آلي")); }
        b.appendChild(el("span", null, m.t));
        b.appendChild(el("i", null, m.at || ""));
        log.appendChild(b);
      });
      if (atBottom || !quiet) { log.scrollTop = log.scrollHeight; }
      if (!quiet) { loadThreads(); }
    });
  }
  $("backTh").addEventListener("click", function () {
    cur = ""; $("thView").hidden = true; $("thList").hidden = false; loadThreads();
  });
  $("fReply").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = $("rp").value.trim();
    if (!v || !cur) { return; }
    $("rpb").disabled = true; $("rm").textContent = "";
    call({ action: "admin.reply", id: cur, body: v }, function (j) {
      $("rpb").disabled = false;
      if (!j.ok) { $("rm").textContent = j.error || "الرد مابعتش. جرب تاني."; return; }
      $("rp").value = "";
      openThread(cur, false);
    });
  });

  /* ===== البدء ===== */
  if (!tok) { showGate(""); }
  else {
    call({ action: "admin.me" }, function (j) {
      if (j.ok) { cfg = j.config || null; showMain(); }
      else if (j.net) { showGate(j.error); }
      else if (j.admin === undefined) { setTok(""); showGate("السكربت على Apps Script لسه مش متحدّث. حط كود v14 هناك الأول."); }
      else { setTok(""); showGate(j.error || "الجلسة انتهت. ادخل الباسورد تاني."); }
    });
  }
})();
