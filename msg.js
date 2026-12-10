/* رينوفا — صفحة الرسايل بين العميل والموقع. بدون أي مكتبات. */
(function () {
  'use strict';

  var EP = "https://script.google.com/macros/s/AKfycbyXCDFsdnjABUMTVOpXZblpAhrU67H5sSmgfkIEoHRTx6dEmkv4ogqoltDmm94isFn5nQ/exec";
  var TK = "renova.msg.v1", LKEY = "renova.v2.last.v1", AKEY = "renova.acct.v1";

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) { d.className = cls; } if (txt !== undefined && txt !== null) { d.textContent = String(txt); } return d; }

  var tok = "", acct = "";
  try { tok = localStorage.getItem(TK) || ""; acct = localStorage.getItem(AKEY) || ""; } catch (e) { }
  // رابط المحادثة الخاص بيوصل في الـhash (مش في الـquery) عشان ما يتبعتش للسيرفر ولا يظهر في الـReferer، وبعد قراءته بنشيله من العنوان.
  try {
    var hm = /(?:^|[#&])t=([a-f0-9]{32})/.exec(String(location.hash || ""));
    if (hm) {
      tok = hm[1];
      try { localStorage.setItem(TK, tok); } catch (e2) { }
      try { history.replaceState(null, "", location.pathname + location.search); } catch (e3) { }
    }
  } catch (e) { }
  function setTok(t) { tok = t || ""; try { if (t) { localStorage.setItem(TK, t); } else { localStorage.removeItem(TK); } } catch (e) { } }

  var SOON = "الخدمة لسه بتتظبط. كلمنا على واتساب 01501039999 لحد ما تخلص.";
  function friendly(j) {
    if (j && j.ok === false && (!j.error || !/[\u0600-\u06FF]/.test(j.error))) { j.error = SOON; }
    return j;
  }
  function call(body, cb) {
    fetch(EP, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
      cache: "no-store"
    }).then(function (r) { return r.text(); }).then(function (t) {
      var j;
      try { j = JSON.parse(t); } catch (e) { j = { ok: false, error: "رد غير مفهوم من السيرفر. جرب تاني." }; }
      cb(friendly(j));
    }).catch(function () {
      cb({ ok: false, net: true, error: "مش قادرين نوصل للسيرفر. اتأكد من النت وجرب تاني." });
    });
  }

  var pollT = null;
  function startPoll() {
    stopPoll();
    pollT = setInterval(function () { if (!document.hidden) { loadChat(true); } }, 20000);
  }
  function stopPoll() { if (pollT) { clearInterval(pollT); pollT = null; } }

  function show(which) {
    $("boot").hidden = true;
    $("start").hidden = which !== "start";
    $("chat").hidden = which !== "chat";
    if (which !== "chat") { stopPoll(); }
    if (which === "start") { $("mineBox").hidden = !acct; }
  }

  function prefill() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem(LKEY) || "null"); } catch (e) { }
    if (!s) { return; }
    if (s.name && !$("sn").value) { $("sn").value = s.name; }
    if (s.phone && !$("sp").value) { $("sp").value = s.phone; }
  }

  function paint(msgs) {
    var log = $("log");
    var atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    log.textContent = "";
    if (!msgs.length) {
      log.appendChild(el("p", "hint", "لسه مفيش رسايل. اكتب رسالتك تحت."));
    }
    msgs.forEach(function (m) {
      var b = el("div", "bub" + (m.s === "a" ? "" : (m.s === "auto" ? " auto" : " me")));
      if (m.s === "auto") { b.appendChild(el("b", "atag", "رد آلي من رينوفا")); }
      b.appendChild(el("span", null, m.t));
      b.appendChild(el("i", null, m.at || ""));
      log.appendChild(b);
    });
    if (atBottom) { log.scrollTop = log.scrollHeight; }
  }

  function loadChat(quiet, retried) {
    if (!tok) { show("start"); prefill(); return; }
    call({ action: "msg.list", token: tok }, function (j) {
      if (!j.ok) {
        if (j.net) { show("chat"); $("cm").textContent = j.error; return; }
        var cur = "";
        try { cur = localStorage.getItem(TK) || ""; } catch (e) { }
        /* تاب تاني ممكن يكون غيّر الرابط: مانمسحش توكن أحدث منه، وبناخده بدل الميت */
        if (!retried && cur && cur !== tok) { tok = cur; loadChat(quiet, true); return; }
        if (cur === tok) { setTok(""); }
        tok = "";
        show("start");
        prefill();
        $("sm").textContent = j.error || "";
        return;
      }
      show("chat");
      $("chatSub").textContent = j.name ? ("باسم " + j.name) : "";
      paint(j.msgs || []);
      if (!quiet) { $("cm").textContent = ""; }
      startPoll();
    });
  }

  /* ===== رسالة جديدة ===== */
  $("fStart").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("sn").value.trim(), phone = $("sp").value.trim(), body = $("sb").value.trim();
    if (!name || !phone || !body) { return; }
    $("sbtn").disabled = true; $("sm").textContent = ""; $("mm").textContent = "";
    var req = { action: "msg.start", name: name, phone: phone, body: body };
    if (acct) { req.atoken = acct; }
    call(req, function (j) {
      $("sbtn").disabled = false;
      if (!j.ok) { $("sm").textContent = j.error || "الرسالة مابعتتش. جرب تاني."; return; }
      setTok(j.token);
      $("sb").value = "";
      loadChat(false);
    });
  });

  /* ===== محادثات حساب العميل (بعد تسجيل دخول مؤكد) ===== */
  $("mineBtn").addEventListener("click", function () {
    if (!acct) { $("mm").textContent = "سجل دخول من صفحة حسابي الأول."; return; }
    $("mineBtn").disabled = true; $("mm").textContent = "";
    call({ action: "msg.mine", atoken: acct }, function (j) {
      $("mineBtn").disabled = false;
      if (!j.ok) { $("mm").textContent = j.error || "مفيش محادثة على حسابك لسه."; return; }
      setTok(j.token);
      loadChat(false);
    });
  });

  /* ===== إرسال داخل المحادثة ===== */
  $("fSend").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var v = $("tb").value.trim();
    if (!v) { return; }
    $("tbtn").disabled = true; $("cm").textContent = "";
    call({ action: "msg.send", token: tok, body: v }, function (j) {
      $("tbtn").disabled = false;
      if (!j.ok) { $("cm").textContent = j.error || "الرسالة مابعتتش. جرب تاني."; return; }
      $("tb").value = "";
      loadChat(false);
    });
  });

  $("refBtn").addEventListener("click", function () { loadChat(false); });

  /* ===== رابط المحادثة الخاص ===== */
  function linkFor(t) { return location.origin + location.pathname + "#t=" + t; }
  function newTok() {
    var a = new Uint8Array(16), i;
    if (window.crypto && window.crypto.getRandomValues) { window.crypto.getRandomValues(a); }
    else { for (i = 0; i < 16; i++) { a[i] = Math.floor(Math.random() * 256); } }
    var s = "";
    for (i = 0; i < 16; i++) { s += ("0" + a[i].toString(16)).slice(-2); }
    return s;
  }
  function probe(t, cb) {
    if (!t) { cb(false); return; }
    call({ action: "msg.list", token: t }, function (j) { cb(!!j.ok); });
  }
  function showLink() { $("linkBox").hidden = false; $("linkIn").value = linkFor(tok); }
  $("saveBtn").addEventListener("click", function () {
    if (!tok) { return; }
    showLink();
    $("linkMsg").textContent = "";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText($("linkIn").value).then(function () {
        $("linkMsg").textContent = "اتنسخ الرابط.";
      }).catch(function () { });
    }
  });
  $("copyBtn").addEventListener("click", function () {
    var inp = $("linkIn");
    if (!inp.value) { return; }
    try { inp.focus(); inp.select(); } catch (e) { }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(inp.value).then(function () { $("linkMsg").textContent = "اتنسخ الرابط."; })
        .catch(function () { $("linkMsg").textContent = "اضغط مطولاً على الرابط وانسخه."; });
    } else { $("linkMsg").textContent = "اضغط مطولاً على الرابط وانسخه."; }
  });

  /* ===== تغيير الرابط: القديم بيقف على طول ===== */
  var rotating = false;
  function setRot(t) { var b = $("rotMsg"); b.textContent = t || ""; b.hidden = !t; }
  function rotIdle() {
    rotating = false;
    $("rotYes").disabled = false; $("rotNo").disabled = false;
    $("rotBox").hidden = true; $("rotBtn").hidden = false;
  }
  $("rotBtn").addEventListener("click", function () {
    if (!tok || rotating) { return; }
    $("rotBox").hidden = false; $("rotBtn").hidden = true; setRot("");
  });
  $("rotNo").addEventListener("click", function () { rotIdle(); setRot(""); });
  $("rotYes").addEventListener("click", function () {
    if (!tok || rotating) { return; }
    rotating = true;
    $("rotYes").disabled = true; $("rotNo").disabled = true;
    var prev = tok, next = newTok();
    setTok(next); /* بنحط الجديد قبل الطلب: لو الرد ضاع في الشبكة، الجهاز مش بيضيّع الوصول */
    setRot("لحظة…");
    call({ action: "msg.rotate", token: prev, next: next }, function (j) {
      if (j.ok) { rotDone(); return; }
      probe(next, function (okNew) {
        if (okNew) { rotDone(); return; }
        probe(prev, function (okOld) {
          if (okOld) {
            setTok(prev);
            setRot("مش قادرين نغيّر الرابط دلوقتي. الرابط القديم لسه شغال، جرّب تاني بعد شوية.");
          } else {
            setRot("الرابط ده مش شغال دلوقتي، غالبًا اتغيّر من جهاز تاني. لو انت اللي غيّرته، افتح الرابط الجديد من الجهاز اللي غيّره.");
          }
          rotIdle();
        });
      });
    });
    function rotDone() {
      rotIdle();
      setRot("اتغيّر. الرابط القديم بقى مش شغال، وده الرابط الجديد. احفظه في مكان أمين.");
      showLink();
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText($("linkIn").value).catch(function () { }); }
      loadChat(true);
    }
  });
  /* لو الرابط اتفتح والصفحة مفتوحة أصلًا (تغيير الهاش بس) بنقراه من جديد */
  window.addEventListener("hashchange", function () {
    var m = /(?:^|[#&])t=([a-f0-9]{32})/.exec(String(location.hash || ""));
    if (!m) { return; }
    setTok(m[1]);
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { }
    loadChat(false);
  });
  /* تاب تاني في نفس المتصفح بيتبع التوكن الجديد بعد التغيير */
  window.addEventListener("storage", function (e) {
    if (!e || e.key !== TK) { return; }
    var v = e.newValue || "";
    if (!v) { tok = ""; show("start"); prefill(); return; }
    if (v === tok) { return; }
    tok = v;
    loadChat(true);
    if (!$("linkBox").hidden) { showLink(); }
  });
  $("forget").addEventListener("click", function () {
    setTok(""); stopPoll(); show("start"); prefill();
    $("linkBox").hidden = true; $("linkMsg").textContent = "";
    rotIdle(); setRot("");
    $("sm").textContent = "خروجنا من المحادثة على الجهاز ده. لو عندك حساب، سجل دخول من صفحة حسابي وهتلاقي محادثاتك.";
  });

  loadChat(false);
})();
