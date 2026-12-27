/* رينوفا — سكربت مشترك لكل الصفحات. بدون أي مكتبات. */
(function () {
  'use strict';

  var OWNER = "201501039999";
  var EP = "https://script.google.com/macros/s/AKfycbyXCDFsdnjABUMTVOpXZblpAhrU67H5sSmgfkIEoHRTx6dEmkv4ogqoltDmm94isFn5nQ/exec";
  var KEY = "renova.v2.order.v1", LKEY = "renova.v2.last.v1";

  var SOON = [
    { id: "network", n: "تركيب شبكات", d: "مستلزمات وتركيب الشبكات." },
    { id: "safety", n: "سلامة صناعية وإطفاء", d: "معدات السلامة والإطفاء." },
    { id: "sheet", n: "صاج وعلب وزوايا", d: "صاج وعلب وزوايا للتشغيل والتركيب." },
    { id: "tools", n: "عدد وأدوات يدوية وكهربائية", d: "أدوات للتشغيل اليومي في المواقع." },
    { id: "gypsum", n: "جيبس بورد", d: "ألواح وملحقات الجيبس بورد." },
    { id: "acc", n: "إكسسوارات مباني", d: "ملحقات ومستلزمات التشطيب والمباني." }
  ];

  function $(id) { return document.getElementById(id); }
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] }); }
  function LR(s) { return s && !/[\u0600-\u06FF]/.test(s) ? '\u2066' + s + '\u2069' : s; }

  /* ===== حالة الطلب (بتفضل محفوظة بين الصفحات) ===== */
  var DEF = { v: 1, items: [], extra: [], cust: { name: "", phone: "", project: "", email: "" } };
  var S = load();

  function load() {
    try {
      var r = JSON.parse(localStorage.getItem(KEY) || "null");
      if (r && r.v === 1) {
        r.items = r.items || []; r.extra = r.extra || [];
        r.cust = r.cust || { name: "", phone: "", project: "" };
        return r;
      }
    } catch (e) { }
    return JSON.parse(JSON.stringify(DEF));
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } updateBar(); }
  function clearOrder() { S = JSON.parse(JSON.stringify(DEF)); try { localStorage.removeItem(KEY); } catch (e) { } updateBar(); }

  function nLines() {
    var n = S.items.length;
    S.extra.forEach(function (x) { if (String(x.a || "").trim()) n++; });
    return n;
  }
  function nLabel(n) { return n === 1 ? "بند واحد" : (n === 2 ? "بندان" : (n <= 10 ? n + " بنود" : n + " بند")); }

  function updateBar() {
    var bar = $("obar");
    if (!bar) return;
    var n = nLines();
    if (n > 0) { document.body.classList.add("has-bar"); $("obn").textContent = nLabel(n) + " في الطلب"; }
    else document.body.classList.remove("has-bar");
  }

  /* ===== المرفقات: بتتحفظ في المتصفح (IndexedDB) عشان تفضل موجودة لو المشتري غيّر الصفحة ===== */
  var FILES = [], MXN = 8, MXF = 5 * 1024 * 1024, MXT = 15 * 1024 * 1024, fdb = null;

  function dbOpen() {
    return new Promise(function (res, rej) {
      try {
        if (!window.indexedDB) { rej("no-idb"); return; }
        if (fdb) { res(fdb); return; }
        var r = indexedDB.open("renova-v2", 1);
        r.onupgradeneeded = function () { try { r.result.createObjectStore("kv"); } catch (e) { } };
        r.onsuccess = function () { fdb = r.result; res(fdb); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
  }
  function dbSet(k, v) {
    return dbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var t = db.transaction("kv", "readwrite");
          t.objectStore("kv").put(v, k);
          t.oncomplete = function () { res(); };
          t.onerror = function () { rej(t.error); };
        } catch (e) { rej(e); }
      });
    }).catch(function () { });
  }
  function dbGet(k) {
    return dbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        try {
          var q = db.transaction("kv", "readonly").objectStore("kv").get(k);
          q.onsuccess = function () { res(q.result); };
          q.onerror = function () { rej(q.error); };
        } catch (e) { rej(e); }
      });
    }).catch(function () { return null; });
  }
  function filesSave() {
    return dbSet("files", FILES.map(function (x) {
      return { name: x.name, size: x.size, mime: x.mime, dataUrl: x.dataUrl, thumb: x.thumb };
    }));
  }
  function filesLoad() {
    return dbGet("files").then(function (list) {
      if (!list || !list.length) return;
      FILES = list.map(function (x) {
        return { name: x.name, size: x.size, mime: x.mime, dataUrl: x.dataUrl || "", thumb: x.thumb || "", b64: (x.dataUrl || "").split(",")[1] || "", busy: 0 };
      });
      drawFiles();
    });
  }
  function fsz(b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + " ميجا" : Math.max(1, Math.round(b / 1024)) + " كيلو"; }
  function isPdf(f) { return f.type === "application/pdf" || (!f.type && /\.pdf$/i.test(f.name || "")); }
  function isImg(f) { return /^image\//.test(f.type || ""); }
  function syncBtn() { var b = $("sbtn"); if (b) b.disabled = FILES.some(function (x) { return x.busy; }); }

  function drawFiles() {
    var box = $("fl"); if (!box) return;
    if (!FILES.length) { box.innerHTML = ""; box.style.display = "none"; return; }
    var h = "";
    FILES.forEach(function (x, i) {
      var th = x.thumb ? '<img src="' + x.thumb + '" alt="" style="width:38px;height:38px;object-fit:cover;border-radius:6px;display:block">'
        : '<span style="width:38px;height:38px;display:flex;align-items:center;justify-content:center;background:#eee;border-radius:6px;font-size:11px;font-weight:700">PDF</span>';
      h += '<div style="display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid var(--l);border-radius:8px;margin-bottom:6px">' + th +
        '<div style="flex:1;min-width:0"><div style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.name) + '</div>' +
        '<div style="font-size:12px;color:#777">' + fsz(x.size) + (x.busy ? " · جاري التجهيز…" : "") + '</div></div>' +
        '<button type="button" class="lk" data-rm="' + i + '">شيل</button></div>';
    });
    box.innerHTML = h; box.style.display = "block";
  }

  function prepFile(x) {
    x.busy = 1; drawFiles(); syncBtn();
    if (isPdf(x.f)) {
      var r = new FileReader();
      r.onload = function () {
        var d = String(r.result || "");
        x.dataUrl = d; x.b64 = d.split(",")[1] || ""; x.mime = "application/pdf"; x.busy = 0;
        drawFiles(); syncBtn(); filesSave();
      };
      r.onerror = function () { dropFile(x, "مقدرناش نقرا " + x.name + "، جرب ملف تاني."); };
      r.readAsDataURL(x.f); return;
    }
    var im = new Image(), u = URL.createObjectURL(x.f);
    im.onload = function () {
      try {
        var k = 1400 / Math.max(im.width, im.height); if (k > 1) k = 1;
        var w = Math.max(1, Math.round(im.width * k)), h = Math.max(1, Math.round(im.height * k)), rr = 1, q = 0.72, d = "";
        for (var i = 0; i < 6; i++) {
          var c = document.createElement("canvas");
          c.width = Math.max(1, Math.round(w * rr)); c.height = Math.max(1, Math.round(h * rr));
          var g = c.getContext("2d");
          g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
          g.drawImage(im, 0, 0, c.width, c.height);
          d = c.toDataURL("image/jpeg", q);
          if (d.length <= 1500000) break;
          rr *= 0.8;
        }
        URL.revokeObjectURL(u);
        if (d.length > 1500000 || d.indexOf("data:image/jpeg") !== 0) throw 0;
        x.dataUrl = d; x.b64 = d.split(",")[1]; x.mime = "image/jpeg"; x.thumb = d; x.busy = 0;
        drawFiles(); syncBtn(); filesSave();
      } catch (e) { URL.revokeObjectURL(u); dropFile(x, "مقدرناش نجهز " + x.name + "، جرب صورة تانية."); }
    };
    im.onerror = function () { URL.revokeObjectURL(u); dropFile(x, "الصورة " + x.name + " ماتفتحتش، جرب صورة تانية."); };
    im.src = u;
  }
  function dropFile(x, msg) {
    FILES = FILES.filter(function (y) { return y !== x; });
    drawFiles(); var m = $("m"); if (m) m.textContent = msg;
    syncBtn(); filesSave();
  }

  function initFiles() {
    var inp = $("qph"); if (!inp) return;
    filesLoad();
    $("fl").addEventListener("click", function (e) {
      var b = e.target.closest("[data-rm]"); if (!b) return;
      FILES.splice(+b.dataset.rm, 1); drawFiles(); filesSave();
      var m = $("m"); if (m) m.textContent = "";
      syncBtn();
    });
    inp.addEventListener("change", function () {
      var fs = this.files ? Array.prototype.slice.call(this.files) : [], msg = [];
      var tot = FILES.reduce(function (s, x) { return s + x.size; }, 0);
      fs.forEach(function (f) {
        var nm = f.name || "ملف";
        if (!isImg(f) && !isPdf(f)) { msg.push(nm + ": نوع الملف مش مدعوم. صور أو PDF بس."); return; }
        if (f.size > MXF) { msg.push(nm + ": أكبر من ٥ ميجا."); return; }
        if (FILES.length >= MXN) { msg.push("أقصى عدد ملفات ٨."); return; }
        if (tot + f.size > MXT) { msg.push(nm + ": الإجمالي هيعدي ١٥ ميجا."); return; }
        tot += f.size;
        FILES.push({ f: f, name: nm, size: f.size, mime: f.type || (isPdf(f) ? "application/pdf" : "image/jpeg"), busy: 0, dataUrl: "", b64: "", thumb: "" });
      });
      this.value = "";
      drawFiles();
      var m = $("m"); if (m) m.textContent = msg.join(" ");
      FILES.filter(function (x) { return !x.dataUrl && !x.busy; }).forEach(prepFile);
      syncBtn();
    });
  }

  /* ===== الإكسل (زي الموقع الحالي بالظبط) ===== */
  var CRC = (function () {
    var t = [], c, n, k;
    for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function u8(s) { return new TextEncoder().encode(s); }
  function zip(files) {
    var P = [], C = [], off = 0;
    files.forEach(function (f) {
      var nm = u8(f[0]), d = u8(f[1]), cr = crc32(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, cr, true); h.setUint32(18, d.length, true);
      h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true); h.setUint16(28, 0, true);
      P.push(new Uint8Array(h.buffer), nm, d);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, cr, true);
      c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      C.push(new Uint8Array(c.buffer), nm); off += 30 + nm.length + d.length;
    });
    var cs = 0; C.forEach(function (x) { cs += x.length; });
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob(P.concat(C, [new Uint8Array(e.buffer)]), { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }
  function xesc(t) { return String(t).replace(/[&<>"\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] || "" }); }
  function xlsx(rows, H0) {
    var cn = "ABCDE", x = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="18" customWidth="1"/><col min="2" max="2" width="22" customWidth="1"/><col min="3" max="3" width="44" customWidth="1"/><col min="4" max="4" width="12" customWidth="1"/><col min="5" max="5" width="12" customWidth="1"/></cols><sheetData>';
    rows.forEach(function (r, i) {
      x += '<row r="' + (i + 1) + '">';
      r.forEach(function (v, k) {
        var a = cn[k] + (i + 1);
        if (i > H0 && k == 4 && v !== "" && !isNaN(parseFloat(v)) && isFinite(v)) x += '<c r="' + a + '"><v>' + parseFloat(v) + '</v></c>';
        else x += '<c r="' + a + '" t="inlineStr"' + ((i == H0 || (i < H0 && k == 0)) ? ' s="1"' : '') + '><is><t xml:space="preserve">' + xesc(v) + '</t></is></c>';
      });
      x += '</row>';
    });
    x += '</sheetData></worksheet>';
    var H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
    return zip([["[Content_Types].xml", H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ["_rels/.rels", H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
    ["xl/workbook.xml", H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="طلب عرض سعر" sheetId="1" r:id="rId1"/></sheets></workbook>'],
    ["xl/_rels/workbook.xml.rels", H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ["xl/styles.xml", H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ["xl/worksheets/sheet1.xml", x]]);
  }

  function ph() {
    var el = $("qt");
    var v = (el ? el.value : "").replace(/[\u0660-\u0669]/g, function (d) { return "\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669".indexOf(d); }).replace(/[\s\-().]/g, "");
    v = v.replace(/^(\+|00)?20/, "0");
    return /^01[0125]\d{8}$/.test(v) ? v : "";
  }

  function rowsNow() {
    var R = [], nm = String(S.cust.name || "").trim(), pj = String(S.cust.project || "").trim();
    R.push(["اسم العميل", nm]);
    R.push(["رقم الموبايل", ph()]);
    if (pj) R.push(["المشروع", pj]);
    R.push([]);
    var H0 = R.length;
    R.push(["الماركة", "القائمة", "البند", "الوحدة", "الكمية"]);
    S.items.forEach(function (x) { R.push([x.br || "", x.ls || "", x.n + (x.s ? " " + x.s : ""), x.u || "", x.q]); });
    S.extra.forEach(function (x) {
      var a = String(x.a || "").trim(), o = String(x.o || "").trim();
      if (a) R.push(["", "", a + (o ? " (" + o + ")" : ""), "", x.q]);
    });
    return { R: R, H: H0 };
  }

  function itemsNow() {
    var out = [];
    S.items.forEach(function (x) { out.push({ brand: x.br || "", list: x.ls || "", item: x.n + (x.s ? " " + x.s : ""), unit: x.u || "", qty: String(x.q) }); });
    S.extra.forEach(function (x) {
      var a = String(x.a || "").trim(), o = String(x.o || "").trim();
      if (a) out.push({ brand: "", list: "", item: a + (o ? " (" + o + ")" : ""), unit: "", qty: String(x.q) });
    });
    return out;
  }

  function saveXlsx() {
    var c = rowsNow();
    try {
      var b = xlsx(c.R, c.H), a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = "renova-quote.xlsx";
      document.body.appendChild(a); a.click();
      setTimeout(function () { a.remove(); }, 1500);
    } catch (e) { var m = $("m"); if (m) m.textContent = "مقدرناش نجهز ملف الإكسل."; }
  }

  function waText() {
    var L = [];
    S.items.forEach(function (x) {
      L.push({ a: x.n + (x.s ? " (" + LR(x.s) + ")" : "") + " - " + x.m + " [كود " + x.id + "]", q: x.q, u: x.u });
    });
    S.extra.forEach(function (x) {
      var a = String(x.a || "").trim(), o = String(x.o || "").trim();
      if (a) L.push({ a: a, q: x.q, u: "", o: o });
    });
    return L;
  }

  function ferr(id, t, input) {
    var e = $(id); if (e) e.textContent = t || "";
    var i = input ? $(input) : null;
    if (i) { if (t) i.classList.add("bad"); else i.classList.remove("bad"); }
  }

  function chk() {
    var m = $("m");
    ferr("en", "", "qn"); ferr("ep", "", "qt");
    if (!String(S.cust.name || "").trim()) {
      m.textContent = "";
      ferr("en", "اكتب اسمك", "qn");
      if ($("qn")) $("qn").focus();
      return 0;
    }
    if (!ph()) {
      m.textContent = "";
      ferr("ep", "اكتب رقم موبايل مصري صحيح، زي 01012345678", "qt");
      if ($("qt")) $("qt").focus();
      return 0;
    }
    if (!S.items.length && !nLines()) {
      if (FILES.length) return 1;
      m.textContent = "أضف بند واحد على الأقل أو ارفق صورة أو PDF";
      return 0;
    }
    var em = String(S.cust.email || "").trim();
    if (em && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { m.textContent = "الإيميل مش مكتوب صح، اتركه فاضي أو صححه"; if ($("qe")) $("qe").focus(); return 0; }
    var bad = false;
    S.items.forEach(function (x) { if (!String(x.q).trim()) bad = true; });
    S.extra.forEach(function (x) { if (String(x.a || "").trim() && !String(x.q || "").trim()) bad = true; });
    if (bad) { m.textContent = "اكتب الكمية لكل بند"; return 0; }
    m.textContent = "";
    return 1;
  }

  function sendText() {
    if (!chk()) return;
    var nm = String(S.cust.name || "").trim(), p = String(S.cust.project || "").trim();
    var t = "طلب عرض سعر من موقع رينوفا\n\n" + (p ? "المشروع: " + p + "\n\n" : "");
    waText().forEach(function (x, i) {
      t += (i + 1) + ". " + x.a + " - الكمية: " + x.q + (x.u ? " " + x.u : "") + (x.o ? " - ملاحظات: " + x.o : "") + "\n";
    });
    if (nm) t += "\nمن: " + nm;
    t += "\nالموبايل: " + ph();
    window.open("https://wa.me/" + OWNER + "?text=" + encodeURIComponent(t), "_blank");
  }

  function snapshot() {
    var c = rowsNow();
    var snap = {
      name: String(S.cust.name || "").trim(), phone: ph(), project: String(S.cust.project || "").trim(),
      lines: itemsNow(), rows: c.R, H: c.H, files: FILES.length, at: new Date().toISOString()
    };
    try { localStorage.setItem(LKEY, JSON.stringify(snap)); } catch (e) { }
    return snap;
  }

  var ACK_WORD = /^\s*(ok|okay|success|done|saved|true|تم)\s*[.!]?\s*$/i;
  function ackOk(status, text) {
    if (!(status >= 200 && status < 300)) return false;
    var t = String(text == null ? "" : text).trim();
    if (!t) return false;
    if (ACK_WORD.test(t)) return true;
    var j = null;
    try { j = JSON.parse(t); } catch (e) { }
    if (j && typeof j === "object") {
      // الـendpoint بيرجع {"ok":true,"rows":n,"files":n} — لازم ok:true وعدد صفوف أكبر من صفر
      if (j.ok === true) {
        if (j.rows === undefined || j.rows === null) return true;
        return Number(j.rows) >= 1;
      }
      if (j.success === true || j.saved === true || j.stored === true) return true;
      var r = String(j.result || j.status || "").toLowerCase();
      if (r === "ok" || r === "success" || r === "saved" || r === "true") return true;
      if (typeof j.row === "number" && j.row > 0) return true;
    }
    return false;
  }

  // رقم الطلب اللي بيرجع من السيرفر (زي RNV-261205-0001)
  function ackOrder(text) {
    try {
      var j = JSON.parse(String(text == null ? "" : text));
      if (j && typeof j === "object") return String(j.order || j.orderNo || j.no || "");
    } catch (e) { }
    return "";
  }

  function submit() {
    var m = $("m"), btn = $("sbtn"), fail = $("fail");
    if (!chk()) return;
    var items = itemsNow();
    if (!items.length && FILES.length) items = [{ brand: "", list: "", item: "صورة طلب", unit: "", qty: "" }];
    if (FILES.some(function (x) { return x.busy; })) { m.textContent = "استنى لحد ما الملفات تتجهز."; return; }
    var data = { name: String(S.cust.name || "").trim(), phone: ph(), project: String(S.cust.project || "").trim(), email: String(S.cust.email || "").trim(), items: items };
    if (FILES.length) {
      data.files = FILES.map(function (x) { return { name: x.name, mime: x.mime || "application/octet-stream", data: x.b64 }; });
      var ph0 = FILES.filter(function (x) { return /^image\//.test(x.mime || ""); })[0] || FILES[0];
      data.photo = ph0.dataUrl;
    }
    if (fail) fail.style.display = "none";
    btn.disabled = true;
    var old = btn.textContent;
    btn.textContent = "جاري الإرسال...";
    m.textContent = "";
    var settled = false;
    // Only a readable, positive acknowledgment from the endpoint counts as a receipt.
    // Anything else keeps the order on the phone and shows the honest state.
    var notConfirmed = function () {
      if (settled) return;
      settled = true;
      btn.disabled = false; btn.textContent = old;
      if (fail) { fail.style.display = "block"; fail.scrollIntoView({ block: "nearest" }); }
    };
    var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 30000);
    var opts = { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(data), cache: "no-store" };
    if (ctl) opts.signal = ctl.signal;
    fetch(EP, opts)
      .then(function (r) {
        return r.text().then(function (t) { return { s: r.status, t: t }; }, function () { return { s: r.status, t: "" }; });
      })
      .then(function (res) {
        clearTimeout(timer);
        if (settled) return;
        if (!ackOk(res.s, res.t)) { notConfirmed(); return; }
        settled = true;
        var snap = snapshot();
        var ord = ackOrder(res.t);
        if (ord) {
          snap.no = ord;
          try { localStorage.setItem(LKEY, JSON.stringify(snap)); } catch (e) { }
        }
        clearOrder();
        var gone = false;
        var go = function () { if (gone) return; gone = true; location.href = "done.html"; };
        dbSet("files", []).then(go, go);
        setTimeout(go, 500);
      })
      .catch(function () {
        clearTimeout(timer);
        notConfirmed();
      });
  }

  /* ===== صفحة قسم (كتالوج) ===== */
  var ST = { c: 0, b: 0, l: -1, g: "", q: "" };

  function U(it, g) { if (it.u) return it.u; return g === "مواسير" ? (/^\s*ماسور/.test(it.n) ? "ماسورة" : "متر") : "عدد"; }
  function curL(i) { var b = CATS[ST.c].b[ST.b]; return b.l[i == null ? (ST.l < 0 ? 0 : ST.l) : i]; }
  function catUrl(id) {
    if (id === "plumbing") return "plumbing.html";
    if (id === "electric") return "electric.html";
    if (id === "insulation") return "insulation.html";
    if (id === "adhesive") return "adhesive.html";
    return "soon.html?c=" + id;
  }

  var REAL = [{ id: "plumbing", n: "سباكة" }, { id: "electric", n: "كهرباء" }, { id: "insulation", n: "مواد العزل" }, { id: "adhesive", n: "الواصق والفواصل" }];
  function realCats() {
    if (typeof CATS !== "undefined" && CATS && CATS.length) return CATS.map(function (c) { return { id: c.id, n: c.n }; });
    return REAL;
  }
  function chipRow(activeId) {
    var h = "";
    realCats().forEach(function (c) {
      h += '<a class="chip' + (c.id === activeId ? " on" : "") + '" href="' + catUrl(c.id) + '">' + esc(c.n) + '</a>';
    });
    SOON.forEach(function (s) {
      h += '<a class="chip soon' + (s.id === activeId ? " on" : "") + '" href="soon.html?c=' + s.id + '">' + esc(s.n) + ' (قريبًا)</a>';
    });
    return h;
  }
  function drawCats() {
    var id = (typeof CATS !== "undefined" && CATS[ST.c]) ? CATS[ST.c].id : "";
    $("cc").innerHTML = chipRow(id);
  }
  function drawSel() {
    var c = CATS[ST.c], h = "";
    c.b.forEach(function (b, i) { h += '<option value="' + i + '"' + (i === ST.b ? " selected" : "") + '>' + esc(b.n) + '</option>'; });
    $("sb").innerHTML = h;
    var bl = c.b[ST.b].l;
    h = bl.length > 1 ? '<option value="-1"' + (ST.l < 0 ? " selected" : "") + '>كل قوائم الماركة</option>' : "";
    bl.forEach(function (l, i) { h += '<option value="' + i + '"' + (i === ST.l ? " selected" : "") + '>' + esc(l.t) + '</option>'; });
    ST.l = -1;
    $("sl").innerHTML = h;
    $("sl").hidden = bl.length < 2;
  }
  function drawList() {
    var c = CATS[ST.c], b = c.b[ST.b], ls = ST.l < 0 ? b.l : [b.l[ST.l]], l0 = ls[0], im = "";
    ls.forEach(function (l) { if (!im && l.img) im = IMG[l.img]; });
    $("lh").innerHTML = '<div class="lh">' + (im ? '<img src="' + im + '" alt="">' : '') + '<div><b>' + esc(b.n) + '</b><span>' + (ST.l < 0 ? ls.length + " قوائم" : esc(l0.t)) + '</span></div></div>';
    var gs = [];
    ls.forEach(function (l) { l.g.forEach(function (x) { if (gs.indexOf(x.g) < 0) gs.push(x.g); }) });
    var g = '<button type="button" class="chip' + (ST.g == "" ? " on" : "") + '" data-g="">الكل</button>';
    gs.forEach(function (x) { g += '<button type="button" class="chip' + (ST.g === x ? " on" : "") + '" data-g="' + esc(x) + '">' + esc(x) + '</button>'; });
    $("gc").innerHTML = g;
    var q = ST.q.trim(), h = "", k = 0;
    var ids = S.items.map(function (z) { return z.id; });
    gs.forEach(function (gn) {
      if (ST.g && ST.g !== gn) return;
      var r = "";
      ls.forEach(function (l) {
        var li = b.l.indexOf(l);
        l.g.forEach(function (x, gi) {
          if (x.g !== gn) return;
          x.i.forEach(function (it, ii) {
            if (q && it.n.indexOf(q) < 0) return;
            k++;
            var tg = ST.l < 0 && b.l.length > 1 ? ' <small>' + esc(l.t.replace("لستة ", "")) + '</small>' : "", un = U(it, gn);
            if (it.s.length) {
              it.s.forEach(function (sz, si) {
                var id = it.i + "." + (si + 1);
                r += '<div class="ir' + (ids.indexOf(id) >= 0 ? " on" : "") + '" role="button" tabindex="0" data-l="' + li + '" data-g="' + gi + '" data-i="' + ii + '" data-s="' + si + '"><span class="pl">+</span><span class="nm">' + esc(it.n) + tg + '</span><span class="sz"><bdi>' + esc(sz || "") + '</bdi></span><span class="un">' + un + '</span></div>';
              });
            } else {
              var id0 = it.i;
              r += '<div class="ir' + (ids.indexOf(id0) >= 0 ? " on" : "") + '" role="button" tabindex="0" data-l="' + li + '" data-g="' + gi + '" data-i="' + ii + '" data-s="-1"><span class="pl">+</span><span class="nm">' + esc(it.n) + tg + '</span><span class="sz"></span><span class="un">' + un + '</span></div>';
            }
          });
        });
      });
      if (r) h += '<div class="gh">' + esc(gn) + '</div>' + r;
    });
    $("il").innerHTML = h || '<div class="em" style="padding:14px">مفيش بنود مطابقة.</div>';
  }
  function drawAll() { drawCats(); drawSel(); drawList(); drawBk(); }

  function addBk(r) {
    var l = curL(+r.dataset.l), b = CATS[ST.c].b[ST.b], gn = l.g[+r.dataset.g].g, it = l.g[+r.dataset.g].i[+r.dataset.i], si = +r.dataset.s, un = U(it, gn);
    var s = si >= 0 ? it.s[si] : "", id = it.i + (si >= 0 ? "." + (si + 1) : ""), f = null;
    for (var k = 0; k < S.items.length; k++) { if (S.items[k].id === id) { f = S.items[k]; break; } }
    if (f) f.q = String((parseFloat(f.q) || 0) + 1);
    else S.items.push({ id: id, n: it.n, s: s, q: "1", u: un, m: b.n + " - " + l.t, br: b.n, ls: (b.l.length > 1 ? l.t : "") });
    r.classList.add("on");
    drawBk(); save();
  }

  function drawBk() {
    var box = $("bk"); if (!box) return;
    if (!S.items.length) { box.innerHTML = '<div class="em">لسه ماضفتش بنود. اضغط + على أي بند.</div>'; return; }
    var h = "";
    S.items.forEach(function (x, i) {
      h += '<div class="bi"><div>' + esc(x.n) + (x.s ? ' <small>(<bdi>' + esc(x.s) + '</bdi>)</small>' : '') +
        '<br><small>' + esc(x.m) + '</small></div>' +
        '<button type="button" class="x" data-act="rm" data-i="' + i + '" aria-label="حذف">×</button>' +
        '<div class="q"><button type="button" data-act="dec" data-i="' + i + '">-</button>' +
        '<input class="qin" data-i="' + i + '" value="' + esc(x.q) + '" inputmode="decimal" aria-label="الكمية">' +
        '<button type="button" data-act="inc" data-i="' + i + '">+</button><small>' + esc(x.u || "") + '</small></div></div>';
    });
    box.innerHTML = h;
  }

  function qtyStep(list, i, d) {
    var v = (parseFloat(list[i].q) || 0) + d;
    if (v < 1) v = 1;
    list[i].q = String(v);
  }

  function initCat() {
    var cid = document.body.getAttribute("data-cat");
    CATS.forEach(function (c, i) { if (c.id === cid) ST.c = i; });
    $("sb").addEventListener("change", function () { ST.b = +this.value; ST.l = -1; ST.g = ""; drawSel(); drawList(); });
    $("sl").addEventListener("change", function () { ST.l = +this.value; ST.g = ""; drawList(); });
    $("sq").addEventListener("input", function () { ST.q = this.value; drawList(); });
    $("gc").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-g]"); if (!b) return;
      ST.g = b.dataset.g; drawList();
    });
    $("il").addEventListener("click", function (e) {
      var r = e.target.closest(".ir"); if (!r) return;
      addBk(r);
    });
    $("il").addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      var r = e.target.closest(".ir"); if (!r) return;
      e.preventDefault(); addBk(r);
    });
    $("bk").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-act]"); if (!b) return;
      var i = +b.dataset.i;
      if (b.dataset.act === "rm") S.items.splice(i, 1);
      else qtyStep(S.items, i, b.dataset.act === "inc" ? 1 : -1);
      drawBk(); drawList(); save();
    });
    $("bk").addEventListener("input", function (e) {
      if (!e.target.classList.contains("qin")) return;
      S.items[+e.target.dataset.i].q = e.target.value;
      save();
    });
    drawAll();
  }

  /* ===== صفحة الطلب ===== */
  function drawQuoteItems() {
    var box = $("ql"); if (!box) return;
    if (!S.items.length) { box.innerHTML = '<div class="empt">لسه مفيش بنود مختارة. <a href="index.html#cats" style="color:var(--b);font-weight:700">اختار من الأقسام</a> أو اكتب بند تحت.</div>'; return; }
    var h = "";
    S.items.forEach(function (x, i) {
      h += '<div class="qi"><div class="nm">' + esc(x.n) + (x.s ? ' <bdi>(' + esc(x.s) + ')</bdi>' : '') +
        '<small>' + esc(x.m) + '</small></div>' +
        '<div class="q"><button type="button" data-act="dec" data-i="' + i + '">-</button>' +
        '<input class="qin" data-i="' + i + '" value="' + esc(x.q) + '" inputmode="decimal" aria-label="الكمية">' +
        '<button type="button" data-act="inc" data-i="' + i + '">+</button><span class="u">' + esc(x.u || "") + '</span></div>' +
        '<button type="button" class="x" data-act="rm" data-i="' + i + '" aria-label="حذف">×</button></div>';
    });
    box.innerHTML = h;
  }

  function addExtra() {
    S.extra.push({ a: "", q: "", o: "" });
    var box = $("items"), d = document.createElement("div");
    d.className = "it";
    d.innerHTML = '<div class="r"><div><label>اسم البند</label><input class="a"></div><div><label>الكمية</label><input class="q" inputmode="decimal"></div></div><label>ملاحظات</label><input class="o">';
    box.appendChild(d);
    var a = d.querySelector(".a"); if (a) a.focus();
    save();
  }

  function initQuote() {
    var qn = $("qn"), qt = $("qt"), qp = $("qp"), qe = $("qe");
    if (qe) { qe.value = S.cust.email || ""; qe.addEventListener("input", function () { S.cust.email = this.value; save(); }); }
    qn.value = S.cust.name || ""; qt.value = S.cust.phone || ""; qp.value = S.cust.project || "";
    qn.addEventListener("input", function () { S.cust.name = this.value; if (String(this.value).trim()) ferr("en", "", "qn"); save(); });
    qt.addEventListener("input", function () { S.cust.phone = this.value; if (ph()) ferr("ep", "", "qt"); save(); });
    qp.addEventListener("input", function () { S.cust.project = this.value; save(); });

    drawQuoteItems();
    var ql = $("ql");
    ql.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-act]"); if (!b) return;
      var i = +b.dataset.i;
      if (b.dataset.act === "rm") S.items.splice(i, 1);
      else qtyStep(S.items, i, b.dataset.act === "inc" ? 1 : -1);
      drawQuoteItems(); save();
    });
    ql.addEventListener("input", function (e) {
      if (!e.target.classList.contains("qin")) return;
      S.items[+e.target.dataset.i].q = e.target.value;
      save();
    });

    // البنود الحرة
    var box = $("items");
    S.extra.forEach(function (x) {
      var d = document.createElement("div");
      d.className = "it";
      d.innerHTML = '<div class="r"><div><label>اسم البند</label><input class="a"></div><div><label>الكمية</label><input class="q" inputmode="decimal"></div></div><label>ملاحظات</label><input class="o">';
      d.querySelector(".a").value = x.a || "";
      d.querySelector(".q").value = x.q || "";
      d.querySelector(".o").value = x.o || "";
      box.appendChild(d);
    });
    box.addEventListener("input", function (e) {
      var row = e.target.closest(".it"); if (!row) return;
      var i = Array.prototype.indexOf.call(box.children, row);
      if (!S.extra[i]) return;
      if (e.target.classList.contains("a")) S.extra[i].a = e.target.value;
      else if (e.target.classList.contains("q")) S.extra[i].q = e.target.value;
      else if (e.target.classList.contains("o")) S.extra[i].o = e.target.value;
      save();
    });
    var add = $("addRow"); if (add) add.addEventListener("click", function (e) { e.preventDefault(); addExtra(); });

    initFiles();
    var sb = $("sbtn"); if (sb) sb.addEventListener("click", function (e) { e.preventDefault(); submit(); });
    var wx = $("waBtn"); if (wx) wx.addEventListener("click", function (e) { e.preventDefault(); sendText(); });
    var xl = $("xBtn"); if (xl) xl.addEventListener("click", function (e) { e.preventDefault(); saveXlsx(); });
    var fr = $("failWa"); if (fr) fr.addEventListener("click", function (e) { e.preventDefault(); sendText(); });
  }

  /* ===== صفحة التأكيد ===== */
  function initDone() {
    var snap = null;
    try { snap = JSON.parse(localStorage.getItem(LKEY) || "null"); } catch (e) { }
    var box = $("summ");
    if (box && snap) {
      var n = (snap.lines || []).length;
      var h = '';
      if (snap.no) h += '<div><span>رقم الطلب</span><b dir="ltr" style="font-size:16px;letter-spacing:.6px">' + esc(snap.no) + '</b></div>';
      h += '<div><span>الاسم</span><b>' + esc(snap.name || "—") + '</b></div>' +
        '<div><span>الموبايل</span><b dir="ltr">' + esc(snap.phone || "—") + '</b></div>';
      if (snap.project) h += '<div><span>المشروع</span><b>' + esc(snap.project) + '</b></div>';
      h += '<div><span>عدد البنود</span><b>' + n + '</b></div>';
      if (snap.files) h += '<div><span>المرفقات</span><b>' + snap.files + ' ملف</b></div>';
      box.innerHTML = h;
    } else if (box) { box.style.display = "none"; }
    var xb = $("xBtn");
    if (xb) {
      if (snap && snap.rows) xb.addEventListener("click", function (e) {
        e.preventDefault();
        try {
          var b = xlsx(snap.rows, snap.H), a = document.createElement("a");
          a.href = URL.createObjectURL(b); a.download = (snap.no ? "renova-order-" + snap.no : "renova-quote") + ".xlsx";
          document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 1500);
        } catch (err) { }
      });
      else xb.style.display = "none";
    }
    var lk = $("lkBtn");
    if (lk && snap && snap.no) lk.setAttribute("href", "q.html?o=" + encodeURIComponent(snap.no));
    var nb = $("newBtn");
    if (nb) nb.addEventListener("click", function (e) { e.preventDefault(); clearOrder(); location.href = "index.html"; });
  }


  /* ===== صفحة شوف عرض سعرك: الفحص كله على السيرفر ===== */
  function money(n) { var x = Number(n); return isFinite(x) ? x.toLocaleString("en-US", { maximumFractionDigits: 2 }) : esc(String(n == null ? "" : n)); }
  /* ===== صلاحية عرض السعر: المكان الوحيد اللي بيتغير منه ===== */
  var QUOTE_VALID_DAYS = 1;         // عدد أيام الصلاحية من تاريخ الإصدار (ميلاد: يوم واحد)
  var QUOTE_EXPIRED_MODE = "soft";  // "soft" = العرض يظهر مع تنبيه انتهاء | "hide" = ميتعرضش خالص
  function dnum(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(s || "")); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : null; }
  function dstr(n) { var d = new Date(n); return d.getUTCFullYear() + "-" + ("0" + (d.getUTCMonth() + 1)).slice(-2) + "-" + ("0" + d.getUTCDate()).slice(-2); }
  function ltrd(s) { return '<span dir="ltr">' + esc(s) + '</span>'; }
  function daysText(n) {
    if (n === 1) return "يوم واحد";
    if (n === 2) return "يومين";
    if (n >= 3 && n <= 10) return n + " أيام";
    return n + " يوم";
  }
  function todayNum() { var d = new Date(); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); }
  function drawQuote(q, order, skipOrder) {
    var issue = dnum(q.date), days = QUOTE_VALID_DAYS;
    var end = issue === null ? null : issue + days * 86400000;
    var expired = end !== null && todayNum() > end;
    if (expired && QUOTE_EXPIRED_MODE === "hide") {
      return '<div class="note warn">العرض ده انتهت صلاحيته في ' + ltrd(dstr(end)) + '. محتاج عرض سعر جديد من الشركة. <a href="https://wa.me/201501039999" rel="noopener">كلمنا على واتساب</a></div>';
    }
    var h = '';
    if (expired) h += '<div class="note warn">العرض ده انتهت صلاحيته في ' + ltrd(dstr(end)) + '. الأسعار تحت للمراجعة بس، ومحتاج عرض سعر جديد من الشركة. <a href="https://wa.me/201501039999" rel="noopener">كلمنا على واتساب</a></div>';
    h += '<div class="summ">' + (skipOrder ? '' : '<div><span>رقم الطلب</span><b dir="ltr">' + esc(order) + '</b></div>');
    if (q.title) h += '<div><span>العرض</span><b>' + esc(q.title) + '</b></div>';
    h += '<div><span>تاريخ الإصدار</span><b dir="ltr">' + (issue === null ? "غير محدد" : esc(dstr(issue))) + '</b></div>';
    h += '<div><span>تاريخ اليوم</span><b dir="ltr">' + esc(dstr(todayNum())) + '</b></div>';
    if (q.validUntil) h += '<div><span>ساري لحد</span><b dir="ltr">' + esc(q.validUntil) + '</b></div>';
    h += '</div>';
    if (issue !== null) h += '<p class="qval">العرض صالح لمدة ' + daysText(days) + ' من تاريخ الإصدار.</p>';
    h += '<div class="qtw"><table class="qt2"><thead><tr><th>البند</th><th>الوحدة</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>';
    (q.lines || []).forEach(function (l) {
      h += '<tr><td>' + esc(l.item || "") + '</td><td>' + esc(l.unit || "") + '</td><td>' + esc(l.qty == null ? "" : l.qty) + '</td><td>' + (l.price == null ? "" : money(l.price)) + '</td><td>' + (l.total == null ? "" : money(l.total)) + '</td></tr>';
    });
    h += '</tbody></table></div><div class="summ">';
    if (q.subtotal != null) h += '<div><span>الإجمالي قبل الضريبة</span><b>' + money(q.subtotal) + '</b></div>';
    if (q.vat != null) h += '<div><span>الضريبة</span><b>' + money(q.vat) + '</b></div>';
    if (q.total != null) h += '<div><span>الإجمالي</span><b>' + money(q.total) + '</b></div>';
    h += '</div>';
    if (q.notes) h += '<p class="hint">' + esc(q.notes) + '</p>';
    return h;
  }
  function initLook() {
    var f = $("lf"), out = $("lres"), m = $("lm"), btn = $("lbtn");
    if (!f) return;
    var sp = new URLSearchParams(location.search);
    var pre = sp.get("to") || sp.get("o") || "";
    if ($("lo")) { $("lo").value = pre.replace(/[^A-Za-z0-9-]/g, "").slice(0, 40).toUpperCase(); }

    function look() {
      var order = ($("lo") && $("lo").value ? $("lo").value : "").replace(/[^A-Za-z0-9-]/g, "").trim().toUpperCase();
      m.textContent = ""; out.innerHTML = "";
      if ($("lnote")) { $("lnote").hidden = true; $("lnote").textContent = ""; }
      if (!order) { m.textContent = "اكتب رقم الطلب."; return; }
      btn.disabled = true; var old = btn.textContent; btn.textContent = "لحظة...";
      var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
      var t = setTimeout(function () { if (ctl) ctl.abort(); }, 30000);
      var opts = { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ action: "lookup", order: order }), cache: "no-store" };
      if (ctl) opts.signal = ctl.signal;
      fetch(EP, opts).then(function (r) { return r.json(); }).then(function (j) {
        clearTimeout(t);
        var nt = $("lnote");
        if (j && j.ok === true && j.quote) { out.innerHTML = drawQuote(j.quote, j.order || order); $("lf").style.display = "none"; window.scrollTo(0, 0); }
        else if (j && j.pending === true) { if (nt) { nt.textContent = j.error || "جاري عمل عرض السعر لسيادتكم"; nt.hidden = false; } else { m.textContent = String(j.error || ""); } }
        else { if (nt) nt.hidden = true; m.textContent = (j && j.error) ? String(j.error) : "حصلت مشكلة، جرب تاني."; }
      }).catch(function () { clearTimeout(t); m.textContent = "مقدرناش نوصل للسيرفر، جرب تاني بعد شوية."; })
        .then(function () { btn.disabled = false; btn.textContent = old; });
    }

    f.addEventListener("submit", function (e) { e.preventDefault(); look(); });
    if (pre) { look(); }
  }


  /* ===== حسابات العملاء ===== */
  var AKEY = "renova.acct.v1";
  function accTok() { try { return localStorage.getItem(AKEY) || ""; } catch (e) { return ""; } }
  function accSetTok(t) { try { if (t) localStorage.setItem(AKEY, t); else localStorage.removeItem(AKEY); } catch (e) { } }
  function api(body, cb) {
    fetch(EP, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body), cache: "no-store" })
      .then(function (r) { return r.json(); }).then(cb)
      .catch(function () { cb({ ok: false, error: "مقدرناش نوصل للسيرفر، جرب تاني بعد شوية." }); });
  }
  function note(id, txt) { var n = $(id); if (!n) return; if (txt) { n.textContent = txt; n.hidden = false; } else { n.textContent = ""; n.hidden = true; } }
  function initAcc() {
    var tabs = document.querySelectorAll("#atabs .tb");
    var panes = { login: $("fLogin"), reg: $("fReg"), forgot: $("fForgot"), act: $("fAct"), reset: $("fReset") };
    function show(k) {
      Object.keys(panes).forEach(function (x) { if (panes[x]) panes[x].hidden = (x !== k); });
      Array.prototype.forEach.call(tabs, function (t) { t.classList.toggle("on", t.getAttribute("data-t") === k); });
      note("anote", "");
    }
    Array.prototype.forEach.call(tabs, function (t) { t.addEventListener("click", function () { show(this.getAttribute("data-t")); }); });
    if (accTok()) location.replace("my.html");
    var busy = false;
    function go(btn, body, cb) {
      if (busy) return; busy = true; var old = btn.textContent; btn.disabled = true; btn.textContent = "لحظة...";
      api(body, function (j) { busy = false; btn.disabled = false; btn.textContent = old; cb(j); });
    }
    if ($("fLogin")) $("fLogin").addEventListener("submit", function (e) {
      e.preventDefault(); $("m1").textContent = "";
      go(this.querySelector("button"), { action: "login", username: $("lu").value.trim(), password: $("lpw").value }, function (j) {
        if (j.ok && j.token) { accSetTok(j.token); location.href = "my.html"; return; }
        $("m1").textContent = j.error || "حصلت مشكلة، جرب تاني.";
        if (j.pending) { show("act"); note("anote", "حسابك مش مفعل. اكتب الكود اللي وصلك على إيميلك، أو دوس «ابعت الكود تاني»."); }
      });
    });
    if ($("fReg")) $("fReg").addEventListener("submit", function (e) {
      e.preventDefault(); $("m2").textContent = "";
      go(this.querySelector("button"), { action: "register", username: $("ru").value.trim(), email: $("re").value.trim(), phone: $("rp").value.trim(), password: $("rq").value }, function (j) {
        if (j.ok) { show("act"); note("anote", "بعتنالك كود تفعيل على إيميلك. لو مش لاقيه شوف الـSpam."); return; }
        $("m2").textContent = j.error || "حصلت مشكلة، جرب تاني.";
      });
    });
    if ($("fAct")) $("fAct").addEventListener("submit", function (e) {
      e.preventDefault(); $("m3").textContent = "";
      go(this.querySelector("button"), { action: "activate", username: ($("ru") && $("ru").value.trim()) || "", email: ($("re") && $("re").value.trim()) || "", code: $("ac").value.trim() }, function (j) {
        if (j.ok) { note("anote", "تم تفعيل حسابك. ادخل باليوزر والباسورد."); show("login"); return; }
        $("m3").textContent = j.error || "الكود غلط أو انتهى.";
      });
    });
    if ($("resend")) $("resend").addEventListener("click", function () {
      note("anote", "");
      go(this, { action: "resend", username: ($("ru") && $("ru").value.trim()) || "", email: ($("re") && $("re").value.trim()) || "" }, function (j) {
        note("anote", j.ok ? "بعتنا كود جديد على إيميلك." : (j.error || "مقدرناش نبعت الكود دلوقتي."));
      });
    });
    if ($("fForgot")) $("fForgot").addEventListener("submit", function (e) {
      e.preventDefault(); $("m4").textContent = "";
      go(this.querySelector("button"), { action: "forgot", email: $("fe").value.trim() }, function (j) {
        show("reset"); note("anote", "لو الإيميل ده مسجل عندنا، بعتنالك كود. شوف الـSpam كمان.");
      });
    });
    if ($("fReset")) $("fReset").addEventListener("submit", function (e) {
      e.preventDefault(); $("m5").textContent = "";
      go(this.querySelector("button"), { action: "reset", email: $("fe").value.trim(), code: $("rc").value.trim(), password: $("rnp").value }, function (j) {
        if (j.ok) { note("anote", "اتغير الباسورد. ادخل بالباسورد الجديد."); show("login"); return; }
        $("m5").textContent = j.error || "الكود غلط أو انتهى.";
      });
    });
  }
  function initMy() {
    if (!accTok()) { location.replace("account.html"); return; }
    var box = $("olist"), ui = $("uinfo");
    function renderOrders(list) {
      if (!list.length) return '<p class="hint">مفيش طلبات مربوطة بحسابك لسه. دوس «ضيف طلب لحسابي» واكتب رقم الطلب.</p>';
      var h = "";
      list.forEach(function (o) {
        h += '<div class="ocard"><div class="summ">' +
          '<div><span>رقم الطلب</span><b dir="ltr">' + esc(o.no) + '</b></div>' +
          (o.date ? '<div><span>التاريخ</span><b dir="ltr">' + esc(o.date) + '</b></div>' : '') +
          (o.project ? '<div><span>المشروع</span><b>' + esc(o.project) + '</b></div>' : '') +
          '<div><span>عدد البنود</span><b>' + (o.items || []).length + '</b></div></div>' +
          '<div class="qtw"><table class="qt2"><thead><tr><th>البند</th><th>الوحدة</th><th>الكمية</th></tr></thead><tbody>';
        (o.items || []).forEach(function (it) {
          h += '<tr><td>' + esc(it.item || "") + '</td><td>' + esc(it.unit || "") + '</td><td>' + esc(it.qty == null ? "" : it.qty) + '</td></tr>';
        });
        h += '</tbody></table></div>';
        if (o.quote) { h += '<div class="qhead">عرض السعر المعتمد</div>' + drawQuote(o.quote, o.no, true); }
        else { h += '<p class="hint">جاري عمل عرض السعر لسيادتكم.</p>'; }
        h += '</div>';
      });
      return h;
    }
    function load() {
      api({ action: "me", token: accTok() }, function (j) {
        if (!j.ok) {
          if (/الجلسة/.test(j.error || "")) { accSetTok(""); location.replace("account.html"); return; }
          note("mynote", j.error || "حصلت مشكلة، جرب تاني."); return;
        }
        ui.innerHTML = '<div><span>اليوزر</span><b dir="ltr">' + esc(j.user.username) + '</b></div>' +
          '<div><span>الإيميل</span><b dir="ltr">' + esc(j.user.email) + '</b></div>' +
          '<div><span>الموبايل</span><b dir="ltr">' + esc(j.user.phone) + '</b></div>';
        box.innerHTML = renderOrders(j.orders || []);
      });
    }
    load();
    if ($("loBtn")) $("loBtn").addEventListener("click", function () {
      api({ action: "logout", token: accTok() }, function () { accSetTok(""); location.href = "index.html"; });
    });
    if ($("addBtn")) $("addBtn").addEventListener("click", function () { $("fClaim").hidden = false; this.hidden = true; });
    if ($("fClaim")) $("fClaim").addEventListener("submit", function (e) {
      e.preventDefault(); $("m6").textContent = "";
      var btn = this.querySelector("button"); btn.disabled = true;
      api({ action: "claim", token: accTok(), order: $("co").value.trim(), name: $("cn").value.trim(), phone: $("cp").value.trim() }, function (j) {
        btn.disabled = false;
        if (j.ok) { $("fClaim").hidden = true; $("addBtn").hidden = false; $("fClaim").reset(); load(); return; }
        $("m6").textContent = j.error || "حصلت مشكلة، جرب تاني.";
      });
    });
  }

  /* ===== صفحة قريبًا ===== */
  function initSoon() {
    var id = (new URLSearchParams(location.search)).get("c") || "";
    var s = null;
    SOON.forEach(function (x) { if (x.id === id) s = x; });
    var t = $("soonName"), d = $("soonDesc"), bc = $("soonCrumb");
    if (s) {
      if (t) t.textContent = s.n;
      if (d) d.textContent = s.d;
      if (bc) bc.textContent = s.n;
      document.title = s.n + " | رينوفا للتوريدات العمومية";
    } else {
      if (t) t.textContent = "قسم جديد";
      if (bc) bc.textContent = "قسم جديد";
    }
    var chips = $("cc");
    if (chips) chips.innerHTML = chipRow(id);
  }

  /* ===== مشترك ===== */
  function initChrome(page) {
    var m = $("menuBtn"), nav = $("nav");
    if (m && nav) m.addEventListener("click", function () {
      var on = nav.classList.toggle("on");
      m.setAttribute("aria-expanded", on ? "true" : "false");
    });
    document.querySelectorAll("nav a").forEach(function (a) {
      a.addEventListener("click", function () { if (nav) nav.classList.remove("on"); });
      var href = a.getAttribute("href") || "";
      if (page === "home" && (href === "index.html")) a.classList.add("on");
      if (page === "quote" && href === "quote.html") a.classList.add("on");
      if (page === "cat" && href === "index.html#cats") a.classList.add("on");
    });
    var bar = $("obar");
    if (bar) {
      var ob = $("obBtn");
      if (ob) ob.setAttribute("href", "quote.html");
    }
    updateBar();
  }

  document.addEventListener("DOMContentLoaded", function () {
    var page = document.body.getAttribute("data-page") || "home";
    initChrome(page);
    if (page === "cat") initCat();
    else if (page === "quote") initQuote();
    else if (page === "done") initDone();
    else if (page === "soon") initSoon();
    else if (page === "look") initLook();
    else if (page === "acc") initAcc();
    else if (page === "my") initMy();
  });
})();
