/* FV Font Maker - panel logic. Original code. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var ALL = FVModel.slots();
  var S = { editing: null, ver: 2, P: { name: 'My Font', capPt: 0, baselineY: null, capUnits: 700, bearing: 40, joinBearing: 0, spaceAdv: 250, ascender: 900, descender: -400 }, data: {}, sel: null, tab: 'en' };
  var cep = window.__adobe_cep__ || null;
  var fs = null; try { fs = (typeof require === 'function') ? require('fs') : null; } catch (e) { fs = null; }
  var previewN = 0, timer = null, haveCodes = {};

  function say(t, bad) { var s = $('status'); s.textContent = t; s.style.color = bad ? '#ff8a8a' : '#cfe'; }
  function evalJsx(code, cb) {
    if (!cep) { cb('NOCEP'); return; }
    cep.evalScript(code, function (r) { cb(r); });
  }
  function slotById(id) { for (var i = 0; i < ALL.length; i++) if (ALL[i].id === id) return ALL[i]; return null; }

  /* ---- persistence ---- */
  function persist() { try { localStorage.setItem('fvfont.project', JSON.stringify({ ver: 2, P: S.P, data: S.data })); } catch (e) { } }
  function restore(obj) {
    if (!obj || !obj.P) return; for (var k in obj.P) S.P[k] = obj.P[k]; S.data = obj.data || {};
    if (obj.ver !== 2 && S.P.capPt) { var f = S.P.capUnits / S.P.capPt; for (var id in S.data) { var d = S.data[id]; d.w *= f; d.c.forEach(function (c) { c.forEach(function (p) { p.x *= f; p.y *= f; p.lx *= f; p.ly *= f; p.rx *= f; p.ry *= f; }); }); } }
  }
  try { var raw = localStorage.getItem('fvfont.project'); if (raw) restore(JSON.parse(raw)); } catch (e) { }

  /* ---- top fields ---- */
  function fieldsToP() {
    S.P.name = $('fname').value || 'My Font';
    S.P.capPt = parseFloat($('capPt').value) || 0;
    var by = parseFloat($('baseY').value); S.P.baselineY = isNaN(by) ? null : by;
    S.P.bearing = parseFloat($('bear').value) || 0;
    S.P.joinBearing = parseFloat($('joinb').value) || 0;
    S.P.spaceAdv = parseFloat($('spaceAdv').value) || 250;
  }
  function pToFields() {
    $('fname').value = S.P.name; $('capPt').value = S.P.capPt || ''; $('baseY').value = S.P.baselineY == null ? '' : S.P.baselineY;
    $('bear').value = S.P.bearing; $('joinb').value = S.P.joinBearing; $('spaceAdv').value = S.P.spaceAdv;
  }
  ['fname', 'capPt', 'baseY', 'bear', 'joinb', 'spaceAdv'].forEach(function (id) {
    $(id).addEventListener('change', function () { fieldsToP(); persist(); renderGrid(); schedulePreview(); });
  });

  /* ---- reading the selection ---- */
  function readSelection(cb) {
    evalJsx('fvReadSelection()', function (r) {
      if (r === 'NOCEP') { cb('داخل Illustrator بس'); return; }
      var o; try { o = JSON.parse(r); } catch (e) { cb('رد غير مفهوم: ' + String(r).slice(0, 80)); return; }
      if (o.error) { cb('Illustrator: ' + o.error); return; }
      var items = o.items.map(function (it) {
        return it.map(function (c) { return c.map(function (p) { return { x: p[0], y: p[1], lx: p[2], ly: p[3], rx: p[4], ry: p[5] }; }); });
      });
      cb(null, items, o.skipped || [], o.guides || null);
    });
  }
  function allPoints(items) { var a = []; items.forEach(function (it) { it.forEach(function (c) { a.push(c); }); }); return a; }

  $('bRef').onclick = function () {
    readSelection(function (err, items, skipped) {
      if (err) { say(err, true); return; }
      if (!items.length) { say('مفيش مسارات في التحديد. حوّل النص Outline الأول.', true); return; }
      var b = FVModel.bounds(allPoints(items));
      S.P.baselineY = Math.round(b.y0 * 100) / 100; S.P.capPt = Math.round((b.y1 - b.y0) * 100) / 100;
      pToFields(); persist(); renderGrid(); schedulePreview();
      say('تم: خط الأساس ' + S.P.baselineY + ' وارتفاع الحرف ' + S.P.capPt + ' pt بيتحول لـ ' + S.P.capUnits + ' وحدة.');
    });
  };

  function makeData(item, by, capPt) {
    if (by == null) by = S.P.baselineY; if (!capPt) capPt = S.P.capPt;
    var b = FVModel.bounds(item), f = S.P.capUnits / capPt;
    var c = item.map(function (con) { return con.map(function (p) {
      return { x: (p.x - b.x0) * f, y: (p.y - by) * f, lx: (p.lx - b.x0) * f, ly: (p.ly - by) * f, rx: (p.rx - b.x0) * f, ry: (p.ry - by) * f }; }); });
    return { c: c, w: (b.x1 - b.x0) * f };
  }
  function needRef() { if (S.P.baselineY == null || !S.P.capPt) { say('اضبط خط الأساس والارتفاع الأول: حدد الحرف المرجعي واضغط "اضبط من التحديد".', true); return true; } return false; }

  $('bAssign').onclick = function () {
    if (!S.sel) { say('اختار خانة الأول.', true); return; }
    if (needRef()) return;
    readSelection(function (err, items, skipped) {
      if (err) { say(err, true); return; }
      if (!items.length) { say('مفيش مسارات في التحديد.' + (skipped.length ? ' (' + skipped.join(',') + ' اتجاهل)' : ''), true); return; }
      var all = [].concat.apply([], items);
      var keep = S.data[S.sel] || {};
      S.data[S.sel] = { c: makeData(all).c, w: makeData(all).w, lsb: keep.lsb, rsb: keep.rsb };
      persist(); renderGrid(); schedulePreview(); say('اتحط في الخانة ' + slotById(S.sel).label + ' (' + items.length + ' عنصر).');
    });
  };
  $('bBatch').onclick = function () {
    if (!S.sel) { say('اختار خانة البداية الأول.', true); return; }
    if (needRef()) return;
    readSelection(function (err, items, skipped) {
      if (err) { say(err, true); return; }
      var info = items.map(function (it) { var b = FVModel.bounds(it); return { it: it, cx: (b.x0 + b.x1) / 2 }; });
      var rtl = $('rtlOrder').checked;
      info.sort(function (a, b) { return rtl ? b.cx - a.cx : a.cx - b.cx; });
      var list = ALL.filter(function (s) { return s.group === S.tab; });
      var start = -1, i;
      for (i = 0; i < list.length; i++) if (list[i].id === S.sel) start = i;
      if (start < 0) { say('الخانة المختارة مش في التبويب الحالي.', true); return; }
      var n = Math.min(info.length, list.length - start);
      for (i = 0; i < n; i++) { var d = makeData(info[i].it), k = S.data[list[start + i].id] || {}; d.lsb = k.lsb; d.rsb = k.rsb; S.data[list[start + i].id] = d; }
      persist(); renderGrid(); schedulePreview();
      say('اتوزع ' + n + ' حرف من ' + list[start].label + ' إلى ' + list[start + n - 1].label + (info.length > n ? ' (' + (info.length - n) + ' زيادة اتجاهلوا)' : '') + '.');
    });
  };
  /* ---- edit in Illustrator ---- */
  function openEdit(id) {
    var s0 = slotById(id), d = S.data[id];
    if (!d || !d.c.length) { say('الخانة فاضية: ارسم الحرف في Illustrator وحطه، أو استورد خط.', true); return; }
    var K = 0.1, arr = d.c.map(function (c) { return c.map(function (p) { return [p.x, p.y, p.lx, p.ly, p.rx, p.ry].map(function (v) { return Math.round(v * 100) / 100; }); }); });
    evalJsx('fvDrawGlyph(' + JSON.stringify(arr) + ',' + K + ',' + S.P.capUnits + ')', function (r) {
      if (r === 'NOCEP') { say('داخل Illustrator بس.', true); return; }
      if (String(r).indexOf('ok') !== 0) { say('فشل الرسم: ' + r, true); return; }
      if (/selected=0/.test(r)) { say('الرسم تم بس مفيش حاجة متحددة: ' + r, true); }
      S.editing = id; showSel();
      say('(' + r + ') اتفتح الحرف ' + s0.label + ' في Illustrator. عدّل عليه، وبعدين اضغط "احفظ التعديل في الخط". (خطين إرشاديين: الأساس والارتفاع، سيبهم.)');
    });
  }
  $('bEdit').onclick = function () { if (!S.sel) { say('اختار خانة الأول.', true); return; } openEdit(S.sel); };
  $('bSaveBack').onclick = function () {
    var id = S.editing || S.sel;
    if (!id) { say('مفيش حرف مفتوح للتعديل.', true); return; }
    readSelection(function (err, items, skipped, guides) {
      if (err) { say(err, true); return; }
      if (!items.length) { say('حدد الحرف المعدّل الأول.', true); return; }
      var by, cp;
      if (S.editing && guides) { by = guides.base; cp = guides.cap - guides.base; }
      else { if (needRef()) return; by = S.P.baselineY; cp = S.P.capPt; }
      var all = [].concat.apply([], items), keep = S.data[id] || {}, d = makeData(all, by, cp);
      d.lsb = keep.lsb; d.rsb = keep.rsb; S.data[id] = d;
      persist(); renderGrid(); schedulePreview(); say('اتحفظ التعديل في الحرف ' + slotById(id).label + '. شوفه في شاشة التجربة.');
    });
  };

  /* ---- import font ---- */
  $('bImport').onclick = function () { $('fileIn').value = ''; $('fileIn').click(); };
  $('fileIn').onchange = function () {
    var f = this.files && this.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var font = FVReader.readFont(rd.result), r = FVModel.importFont(font);
        if (!r.found) { say('الخط اتقرا بس مفيهوش حروف تطابق الخانات (إنجليزي/عربي/أرقام).', true); return; }
        if ($('impClear').checked) S.data = {};
        for (var k in r.data) S.data[k] = r.data[k];
        S.P.name = (r.name || 'Font') + ' Edit'; S.P.ascender = r.ascender || S.P.ascender; S.P.descender = r.descender || S.P.descender;
        S.P.baselineY = null; S.P.capPt = 0; S.editing = null;
        pToFields(); persist(); renderGrid(); showSel(); schedulePreview();
        say('اتستورد ' + r.found + ' شكل من ' + font.kind + ' (' + (r.name || f.name) + '، ' + r.total + ' glyph في الملف). الحروف خارج الخانات (تشكيل، لغات تانية) مش بتتنقل.');
      } catch (e) { say('فشل الاستيراد: ' + (e.message || e), true); }
    };
    rd.onerror = function () { say('مقدرتش أقرا الملف.', true); };
    rd.readAsArrayBuffer(f);
  };

  $('bClear').onclick = function () { if (S.sel) { delete S.data[S.sel]; persist(); renderGrid(); schedulePreview(); } };
  ['slsb', 'srsb'].forEach(function (id) { $(id).addEventListener('change', function () {
    var d = S.sel && S.data[S.sel]; if (!d) return;
    d.lsb = $('slsb').value === '' ? undefined : parseFloat($('slsb').value); d.rsb = $('srsb').value === '' ? undefined : parseFloat($('srsb').value);
    persist(); renderGrid(); schedulePreview(); }); });

  /* ---- grid ---- */
  function renderGrid() {
    var g = $('grid'), html = '', cnt = 0;
    ALL.forEach(function (s) {
      if (s.group !== S.tab) return;
      var d = S.data[s.id], svg = '';
      if (d && d.c && d.c.length) {
        var gc = FVModel.glyphContours(s, d, { capUnits: S.P.capUnits, capPt: S.P.capUnits, bearing: S.P.bearing, joinBearing: S.P.joinBearing });
        svg = '<svg viewBox="-60 -800 1060 1200" preserveAspectRatio="xMidYMid meet"><path fill="#fff" fill-rule="nonzero" d="' + FVModel.pathData(gc.contours, 1) + '"/><line x1="-60" x2="1000" y1="0" y2="0" stroke="#e55" stroke-width="6"/></svg>';
      }
      var fm = s.group === 'ar' || s.group === 'lig' ? FVModel.FORMS[s.form] : '';
      html += '<div class="cell' + (d ? ' full' : '') + (S.sel === s.id ? ' on' : '') + '" data-id="' + s.id + '">' + svg + '<span class="fm">' + fm + '</span><div class="lb">' + s.label + '</div></div>';
      cnt++;
    });
    g.innerHTML = html; g.style.direction = (S.tab === 'ar' || S.tab === 'lig') ? 'rtl' : 'ltr';
    var cells = g.getElementsByClassName('cell');
    for (var i = 0; i < cells.length; i++) { cells[i].onclick = function () { S.sel = this.getAttribute('data-id'); renderGrid(); showSel(); }; cells[i].ondblclick = function () { S.sel = this.getAttribute('data-id'); renderGrid(); showSel(); openEdit(S.sel); }; }
  }
  function showSel() {
    var s = S.sel && slotById(S.sel);
    $('sinfo').textContent = s ? (S.editing === s.id ? '✎ ' : '') + s.label + (s.group === 'ar' || s.group === 'lig' ? '  (' + FVModel.FORMS[s.form] + ')' : '') : 'اختار خانة';
    var d = s && S.data[s.id];
    $('slsb').value = d && d.lsb != null ? d.lsb : ''; $('srsb').value = d && d.rsb != null ? d.rsb : '';
  }
  var tabs = document.getElementsByClassName('tab');
  for (var ti = 0; ti < tabs.length; ti++) tabs[ti].onclick = function () {
    for (var j = 0; j < tabs.length; j++) tabs[j].className = 'tab';
    this.className = 'tab on';
    var t = this.getAttribute('data-t');
    if (t === 'test') { $('glyphs').style.display = 'none'; $('test').style.display = 'block'; updateSample(); }
    else { S.tab = t; S.sel = null; $('glyphs').style.display = 'flex'; $('test').style.display = 'none'; renderGrid(); showSel(); }
  };

  /* ---- build + preview ---- */
  function buildFont() {
    fieldsToP();
    var PP = {}; for (var kk in S.P) PP[kk] = S.P[kk]; PP.capPt = PP.capUnits;
    var r = FVModel.compose(PP, S.data);
    if (!r.used) throw new Error('مفيش ولا حرف متحط لسه');
    return { bytes: FVFont.build(r.spec), spec: r.spec, used: r.used };
  }
  function b64(bytes) {
    var s = '', i, CH = 4096; for (i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH)); return btoa(s);
  }
  function schedulePreview() { clearTimeout(timer); timer = setTimeout(refreshPreview, 300); }
  function refreshPreview() {
    try {
      var b = buildFont(); previewN++;
      var fam = 'FVPrev' + previewN;
      var st = $('pstyle'); if (!st) { st = document.createElement('style'); st.id = 'pstyle'; document.head.appendChild(st); }
      st.textContent = '@font-face{font-family:' + fam + ';src:url(data:font/otf;base64,' + b64(b.bytes) + ') format("opentype")}';
      $('sample').style.fontFamily = fam + ',sans-serif';
      haveCodes = {}; b.spec.glyphs.forEach(function (g) { if (g.unicode != null && g.contours.length) haveCodes[g.unicode] = 1; });
      updateSample();
    } catch (e) { haveCodes = {}; $('tMissing').textContent = String(e.message || e); }
  }
  function updateSample() {
    var t = $('ta').value; $('sample').textContent = t; $('sample').style.fontSize = $('tSize').value + 'px';
    var miss = {}, i, c, out = '';
    var tt = $('sample').style.textTransform; var tc = tt === 'uppercase' ? t.toUpperCase() : tt === 'lowercase' ? t.toLowerCase() : t;
    for (i = 0; i < tc.length; i++) { c = tc.charCodeAt(i); if (c > 32 && !haveCodes[c]) miss[tc.charAt(i)] = 1; }
    for (var k in miss) out += k + ' ';
    if (out) $('tMissing').textContent = 'حروف مش مرسومة لسه (أو أشكالها): ' + out; else if (!$('tMissing').textContent.match(/اضبط|مفيش/)) $('tMissing').textContent = '';
    if (!out && Object.keys(haveCodes).length) $('tMissing').textContent = '';
  }
  $('ta').oninput = updateSample; $('tSize').oninput = updateSample;
  $('tNormal').onclick = function () { $('sample').style.textTransform = 'none'; updateSample(); };
  $('tLower').onclick = function () { $('sample').style.textTransform = 'lowercase'; updateSample(); };
  $('tUpper').onclick = function () { $('sample').style.textTransform = 'uppercase'; updateSample(); };

  /* ---- file writing ---- */
  function hexOf(bytes) { var h = '', i, v; for (i = 0; i < bytes.length; i++) { v = bytes[i]; h += (v < 16 ? '0' : '') + v.toString(16); } return h; }
  function writeViaJsx(path, bytes, done) {
    var hex = hexOf(bytes), CH = 20000, pos = 0;
    (function next() {
      if (pos >= hex.length && pos > 0) { done(null); return; }
      var part = hex.substr(pos, CH);
      evalJsx('fvWriteHex(' + JSON.stringify(path) + ',"' + part + '",' + (pos > 0 ? 'true' : 'false') + ')', function (r) {
        if (String(r).indexOf('ok') !== 0) { done(String(r)); return; }
        pos += CH; next();
      });
    })();
  }
  function writeFile(path, bytes, done) {
    if (fs) { try { fs.writeFileSync(path, Buffer.from(bytes)); done(null); return; } catch (e) { /* fall through to jsx */ } }
    writeViaJsx(path, bytes, done);
  }
  function utf8Bytes(str) { var e = unescape(encodeURIComponent(str)), a = new Uint8Array(e.length), i; for (i = 0; i < e.length; i++) a[i] = e.charCodeAt(i); return a; }

  $('bExport').onclick = function () {
    var b; try { b = buildFont(); } catch (e) { say(e.message, true); return; }
    var nm = (S.P.name || 'font').replace(/[^A-Za-z0-9_\-]/g, '_') || 'font';
    evalJsx('fvSaveDialog(' + JSON.stringify(nm + '.otf') + ',"otf")', function (p) {
      if (p === 'NOCEP') { say('التصدير جوه Illustrator بس.', true); return; }
      if (!p || String(p).indexOf('ERR') === 0) { say(p ? p : 'اتلغى الحفظ.', !!p); return; }
      if (!/\.otf$/i.test(p)) p += '.otf';
      writeFile(p, b.bytes, function (err) {
        if (err) say('فشل الحفظ: ' + err, true); else say('اتحفظ الخط (' + b.used + ' حرف، ' + b.bytes.length + ' بايت): ' + p + ' . دوس عليه دوبل كليك واضغط Install.');
      });
    });
  };
  $('bSave').onclick = function () {
    var nm = (S.P.name || 'font').replace(/[^A-Za-z0-9_\-]/g, '_') + '.fvfont.json';
    evalJsx('fvSaveDialog(' + JSON.stringify(nm) + ',"json")', function (p) {
      if (!p || p === 'NOCEP' || String(p).indexOf('ERR') === 0) { say(p ? String(p) : 'اتلغى.', !!p); return; }
      fieldsToP();
      writeFile(p, utf8Bytes(JSON.stringify({ ver: 2, P: S.P, data: S.data })), function (err) { say(err ? 'فشل: ' + err : 'اتحفظ المشروع: ' + p, !!err); });
    });
  };
  $('bLoad').onclick = function () {
    evalJsx('fvOpenDialog()', function (p) {
      if (!p || p === 'NOCEP' || String(p).indexOf('ERR') === 0) { say(p ? String(p) : 'اتلغى.', !!p); return; }
      evalJsx('fvReadHex(' + JSON.stringify(p) + ')', function (h) {
        if (!h || String(h).indexOf('ERR') === 0) { say('فشل القراءة: ' + h, true); return; }
        try {
          var s = '', i; for (i = 0; i < h.length; i += 2) s += String.fromCharCode(parseInt(h.substr(i, 2), 16));
          restore(JSON.parse(decodeURIComponent(escape(s)))); persist(); pToFields(); renderGrid(); showSel(); schedulePreview(); say('اتفتح المشروع.');
        } catch (e) { say('ملف مشروع غير صالح: ' + e.message, true); }
      });
    });
  };
  $('bPing').onclick = function () { evalJsx('fvPing()', function (r) { say(r === 'NOCEP' ? 'مش جوه Illustrator (وضع المتصفح)' : 'الاتصال تمام: ' + r + (fs ? ' | Node متاح' : ' | Node مش متاح، الحفظ هيمشي عن طريق Illustrator'), r !== 'NOCEP' && String(r).indexOf('ok') !== 0); }); };

  pToFields(); renderGrid(); showSel(); schedulePreview();
  window.FVApp = { S: S, buildFont: buildFont };
})();
