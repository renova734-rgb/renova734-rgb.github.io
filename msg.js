/* رينوفا — صفحة الرسايل بين العميل والموقع. بدون أي مكتبات. */
(function () {
  'use strict';

  var EP = "https://script.google.com/macros/s/AKfycbyXCDFsdnjABUMTVOpXZblpAhrU67H5sSmgfkIEoHRTx6dEmkv4ogqoltDmm94isFn5nQ/exec";
  var TK = "renova.msg.v1", LKEY = "renova.v2.last.v1";

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) { d.className = cls; } if (txt !== undefined && txt !== null) { d.textContent = String(txt); } return d; }

  var tok = "";
  try { tok = localStorage.getItem(TK) || ""; } catch (e) { }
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
    $("resume").hidden = which !== "resume";
    $("chat").hidden = which !== "chat";
    if (which !== "chat") { stopPoll(); }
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
      var b = el("div", "bub" + (m.s === "a" ? "" : " me"));
      b.appendChild(el("span", null, m.t));
      b.appendChild(el("i", null, m.at || ""));
      log.appendChild(b);
    });
    if (atBottom) { log.scrollTop = log.scrollHeight; }
  }

  function loadChat(quiet) {
    if (!tok) { show("start"); prefill(); return; }
    call({ action: "msg.list", token: tok }, function (j) {
      if (!j.ok) {
        if (j.net) { show("chat"); $("cm").textContent = j.error; return; }
        setTok("");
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
    $("sbtn").disabled = true; $("sm").textContent = "";
    call({ action: "msg.start", name: name, phone: phone, body: body }, function (j) {
      $("sbtn").disabled = false;
      if (!j.ok) { $("sm").textContent = j.error || "الرسالة مابعتتش. جرب تاني."; return; }
      setTok(j.token);
      $("sb").value = "";
      loadChat(false);
    });
  });

  /* ===== رجوع لمحادثة قديمة ===== */
  $("toResume").addEventListener("click", function (ev) { ev.preventDefault(); show("resume"); });
  $("toStart").addEventListener("click", function (ev) { ev.preventDefault(); show("start"); });
  $("fResume").addEventListener("submit", function (ev) {
    ev.preventDefault();
    $("rbtn").disabled = true; $("rm").textContent = "";
    call({ action: "msg.resume", name: $("rn").value.trim(), phone: $("rp2").value.trim() }, function (j) {
      $("rbtn").disabled = false;
      if (!j.ok) { $("rm").textContent = j.error || "مفيش محادثة بالبيانات دي."; return; }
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
  $("forget").addEventListener("click", function () {
    setTok(""); stopPoll(); show("start"); prefill();
    $("sm").textContent = "خروجنا من المحادثة على الجهاز ده. تقدر ترجع لها بالاسم والموبايل.";
  });

  loadChat(false);
})();
