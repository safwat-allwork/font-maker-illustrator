/* FV Font Maker - slots and project to font spec. Original code. */
(function (root) {
  'use strict';
  // [code, joins-left (dual joining)]
  var AR = [[0x621, 0, 'i'], [0x622, 0], [0x623, 0], [0x624, 0], [0x625, 0], [0x626, 1], [0x627, 0], [0x628, 1], [0x629, 0], [0x62A, 1], [0x62B, 1], [0x62C, 1],
    [0x62D, 1], [0x62E, 1], [0x62F, 0], [0x630, 0], [0x631, 0], [0x632, 0], [0x633, 1], [0x634, 1], [0x635, 1], [0x636, 1], [0x637, 1], [0x638, 1],
    [0x639, 1], [0x63A, 1], [0x641, 1], [0x642, 1], [0x643, 1], [0x644, 1], [0x645, 1], [0x646, 1], [0x647, 1], [0x648, 0], [0x649, 1], [0x64A, 1], [0x640, 0, 'i']];
  var LAT_PUNCT = '.,:;!?-\'"()/&@+=%*_#$';
  var AR_PUNCT = [0x60C, 0x61B, 0x61F, 0x66A];
  var LIG = [[0x627, 'lam-alef'], [0x623, 'lam-alef-hamza-above'], [0x625, 'lam-alef-hamza-below'], [0x622, 'lam-alef-madda']];
  var FORMS = { iso: 'منفصل', ini: 'أول', med: 'وسط', fin: 'آخر' };

  function hex4(c) { var s = c.toString(16).toUpperCase(); while (s.length < 4) s = '0' + s; return s; }
  function slots() {
    var out = [], c, i;
    function add(id, group, label, uni, name, form) { out.push({ id: id, group: group, label: label, unicode: uni, name: name, form: form || 'iso' }); }
    for (c = 65; c <= 90; c++) add('u' + hex4(c), 'en', String.fromCharCode(c), c, 'uni' + hex4(c));
    for (c = 97; c <= 122; c++) add('u' + hex4(c), 'en', String.fromCharCode(c), c, 'uni' + hex4(c));
    for (c = 48; c <= 57; c++) add('u' + hex4(c), 'num', String.fromCharCode(c), c, 'uni' + hex4(c));
    for (i = 0; i < LAT_PUNCT.length; i++) { c = LAT_PUNCT.charCodeAt(i); add('u' + hex4(c), 'num', LAT_PUNCT.charAt(i), c, 'uni' + hex4(c)); }
    for (c = 0x660; c <= 0x669; c++) add('u' + hex4(c), 'num', String.fromCharCode(c), c, 'uni' + hex4(c));
    AR_PUNCT.forEach(function (p) { add('u' + hex4(p), 'num', String.fromCharCode(p), p, 'uni' + hex4(p)); });
    AR.forEach(function (a) {
      var code = a[0], dual = a[1], ch = String.fromCharCode(code), only = a[2] === 'i';
      add('a' + hex4(code) + 'i', 'ar', ch, code, 'uni' + hex4(code), 'iso');
      if (only) return;
      if (dual) add('a' + hex4(code) + 'n', 'ar', ch, null, 'uni' + hex4(code) + '.init', 'ini');
      if (dual) add('a' + hex4(code) + 'm', 'ar', ch, null, 'uni' + hex4(code) + '.medi', 'med');
      add('a' + hex4(code) + 'f', 'ar', ch, null, 'uni' + hex4(code) + '.fina', 'fin');
    });
    LIG.forEach(function (l) {
      var lbl = String.fromCharCode(0x644, l[0]);
      add('l' + hex4(l[0]) + 'i', 'lig', lbl, null, 'uni0644_uni' + hex4(l[0]), 'iso');
      add('l' + hex4(l[0]) + 'f', 'lig', lbl, null, 'uni0644_uni' + hex4(l[0]) + '.fina', 'fin');
    });
    return out;
  }

  /* ---- geometry helpers ---- */
  function flat(pts) { // anchors + sampled curves -> polyline
    var out = [], n = pts.length, i, k;
    for (i = 0; i < n; i++) {
      var p = pts[i], q = pts[(i + 1) % n];
      out.push([p.x, p.y]);
      if (!(p.rx === p.x && p.ry === p.y && q.lx === q.x && q.ly === q.y)) {
        for (k = 1; k < 8; k++) {
          var t = k / 8, u = 1 - t;
          out.push([u * u * u * p.x + 3 * u * u * t * p.rx + 3 * u * t * t * q.lx + t * t * t * q.x,
            u * u * u * p.y + 3 * u * u * t * p.ry + 3 * u * t * t * q.ly + t * t * t * q.y]);
        }
      }
    }
    return out;
  }
  function area(poly) { var a = 0, i, n = poly.length; for (i = 0; i < n; i++) { var p = poly[i], q = poly[(i + 1) % n]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
  function inside(poly, x, y) {
    var c = false, i, j = poly.length - 1;
    for (i = 0; i < poly.length; i++) { if (((poly[i][1] > y) !== (poly[j][1] > y)) && (x < (poly[j][0] - poly[i][0]) * (y - poly[i][1]) / (poly[j][1] - poly[i][1]) + poly[i][0])) c = !c; j = i; }
    return c;
  }
  function reverse(pts) { return pts.slice().reverse().map(function (p) { return { x: p.x, y: p.y, lx: p.rx, ly: p.ry, rx: p.lx, ry: p.ly }; }); }
  // even-odd depth decides direction: outer clockwise, holes counter-clockwise (y up)
  function normalize(contours) {
    var polys = contours.map(flat);
    return contours.map(function (c, i) {
      var depth = 0, j, pt = polys[i][0];
      for (j = 0; j < contours.length; j++) if (j !== i && inside(polys[j], pt[0], pt[1])) depth++;
      var cw = area(polys[i]) < 0, wantCw = depth % 2 === 0;
      return cw === wantCw ? c : reverse(c);
    });
  }
  function bounds(contours) {
    var b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
    contours.forEach(function (c) { flat(c).forEach(function (q) {
      if (q[0] < b.x0) b.x0 = q[0]; if (q[0] > b.x1) b.x1 = q[0]; if (q[1] < b.y0) b.y0 = q[1]; if (q[1] > b.y1) b.y1 = q[1]; }); });
    return b;
  }
  // slot data: {c:[[{x,y,lx,ly,rx,ry}...]], w:width, lsb?:units, rsb?:units}; coordinates in pt, relative to glyph left edge and baseline
  function slotBox(s, d, P) {
    var scale = P.capUnits / P.capPt, w = d.w * scale;
    var join = P.joinBearing, side = P.bearing;
    var l = side, r = side;
    if (s.form === 'ini') { l = join; }
    if (s.form === 'med') { l = join; r = join; }
    if (s.form === 'fin') { r = join; }
    if (s.group === 'lig') { if (s.form === 'fin') r = join; }
    if (d.lsb != null && d.lsb !== '') l = +d.lsb;
    if (d.rsb != null && d.rsb !== '') r = +d.rsb;
    return { scale: scale, l: l, r: r, w: w, adv: l + w + r };
  }
  function glyphContours(s, d, P) {
    var b = slotBox(s, d, P), out = normalize(d.c).map(function (c) {
      return c.map(function (p) { var m = function (x) { return x * b.scale; }; return { x: m(p.x) + b.l, y: m(p.y), lx: m(p.lx) + b.l, ly: m(p.ly), rx: m(p.rx) + b.l, ry: m(p.ry) }; });
    });
    return { contours: out, advance: b.adv };
  }
  function pathData(contours, sc) { // svg path, y flipped
    var s = '';
    contours.forEach(function (c) {
      var n = c.length, i;
      if (n < 2) return;
      s += 'M' + (c[0].x * sc).toFixed(1) + ' ' + (-c[0].y * sc).toFixed(1);
      for (i = 1; i <= n; i++) {
        var p = c[i - 1], q = c[i % n];
        s += 'C' + (p.rx * sc).toFixed(1) + ' ' + (-p.ry * sc).toFixed(1) + ' ' + (q.lx * sc).toFixed(1) + ' ' + (-q.ly * sc).toFixed(1) + ' ' + (q.x * sc).toFixed(1) + ' ' + (-q.y * sc).toFixed(1);
      }
      s += 'Z';
    });
    return s;
  }

  function compose(P, data) {
    var all = slots(), glyphs = [], gidOf = {}, i;
    var notdef = [[{ x: 50, y: 0, lx: 50, ly: 0, rx: 50, ry: 0 }, { x: 50, y: 700, lx: 50, ly: 700, rx: 50, ry: 700 }, { x: 450, y: 700, lx: 450, ly: 700, rx: 450, ry: 700 }, { x: 450, y: 0, lx: 450, ly: 0, rx: 450, ry: 0 }],
      [{ x: 100, y: 50, lx: 100, ly: 50, rx: 100, ry: 50 }, { x: 400, y: 50, lx: 400, ly: 50, rx: 400, ry: 50 }, { x: 400, y: 650, lx: 400, ly: 650, rx: 400, ry: 650 }, { x: 100, y: 650, lx: 100, ly: 650, rx: 100, ry: 650 }]];
    glyphs.push({ name: '.notdef', unicode: null, contours: notdef, advance: 500 });
    function addEmpty(name, uni) { gidOf[name] = glyphs.length; glyphs.push({ name: name, unicode: uni, contours: [], advance: P.spaceAdv }); }
    addEmpty('space', 32); addEmpty('uni00A0', 0xA0);
    var gsub = { init: [], medi: [], fina: [], rlig: [] }, used = 0;
    var bySlot = {};
    all.forEach(function (s) {
      var d = data[s.id];
      if (!d || !d.c || !d.c.length) return;
      var g = glyphContours(s, d, P);
      gidOf[s.name] = glyphs.length; bySlot[s.id] = s;
      glyphs.push({ name: s.name, unicode: s.unicode, contours: g.contours, advance: g.advance });
      used++;
    });
    all.forEach(function (s) {
      if (!gidOf.hasOwnProperty(s.name)) return;
      if (s.group !== 'ar') return;
      var base = s.name.split('.')[0];
      if (!gidOf.hasOwnProperty(base)) return;
      if (s.form === 'ini') gsub.init.push([gidOf[base], gidOf[s.name]]);
      if (s.form === 'med') gsub.medi.push([gidOf[base], gidOf[s.name]]);
      if (s.form === 'fin') gsub.fina.push([gidOf[base], gidOf[s.name]]);
    });
    LIG.forEach(function (l) {
      var h = hex4(l[0]), lamI = gidOf['uni0644.init'], lamM = gidOf['uni0644.medi'], alF = gidOf['uni' + h + '.fina'];
      var gi = gidOf['uni0644_uni' + h], gf = gidOf['uni0644_uni' + h + '.fina'];
      if (alF == null) return;
      if (gi != null && lamI != null) gsub.rlig.push({ first: lamI, rest: [alF], lig: gi });
      if (gf != null && lamM != null) gsub.rlig.push({ first: lamM, rest: [alF], lig: gf });
    });
    return { used: used, spec: { family: P.name || 'FV Font', upm: 1000, ascender: P.ascender, descender: P.descender, capHeight: P.capUnits, xHeight: Math.round(P.capUnits * 0.72), glyphs: glyphs, gsub: gsub } };
  }

  /* ---- import: map a font read by FVReader onto slots ---- */
  var PFB = null;
  function pfb() { // Arabic Presentation Forms-B: letter code -> {iso, fin, ini, med}
    if (PFB) return PFB; PFB = {};
    var seq = [[0x622, 2], [0x623, 2], [0x624, 2], [0x625, 2], [0x626, 4], [0x627, 2], [0x628, 4], [0x629, 2], [0x62A, 4], [0x62B, 4], [0x62C, 4], [0x62D, 4], [0x62E, 4], [0x62F, 2], [0x630, 2], [0x631, 2], [0x632, 2],
      [0x633, 4], [0x634, 4], [0x635, 4], [0x636, 4], [0x637, 4], [0x638, 4], [0x639, 4], [0x63A, 4], [0x641, 4], [0x642, 4], [0x643, 4], [0x644, 4], [0x645, 4], [0x646, 4], [0x647, 4], [0x648, 2], [0x649, 2], [0x64A, 4]];
    var c = 0xFE81; PFB[0x621] = { iso: 0xFE80 };
    seq.forEach(function (q) { var o = { iso: c, fin: c + 1 }; if (q[1] === 4) { o.ini = c + 2; o.med = c + 3; } PFB[q[0]] = o; c += q[1]; });
    PFB.lig = { 0x622: [0xFEF5, 0xFEF6], 0x623: [0xFEF7, 0xFEF8], 0x625: [0xFEF9, 0xFEFA], 0x627: [0xFEFB, 0xFEFC] };
    return PFB;
  }
  var FKEY = { iso: 'iso', ini: 'init', med: 'medi', fin: 'fina' };
  function importFont(font) {
    var f = 1000 / font.upm, data = {}, found = 0, cm = font.cmap, gs = font.gsub, P = pfb(), cache = {};
    function glyphOf(s) {
      var code = parseInt(s.id.substr(1, 4), 16), g;
      if (s.group === 'en' || s.group === 'num') return cm[s.unicode];
      if (s.group === 'ar') {
        var base = cm[code], pf = P[code];
        if (s.form === 'iso') return base || (pf && cm[pf.iso]);
        var map = gs[FKEY[s.form]];
        if (base != null && map && map[base] != null) return map[base];
        return pf && pf[s.form] ? cm[pf[s.form]] : undefined;
      }
      if (s.group === 'lig') {
        var pl = P.lig[code], idx = s.form === 'iso' ? 0 : 1;
        var lamI = gs.init[cm[0x644]], lamM = gs.medi[cm[0x644]], alF = gs.fina[cm[code]] != null ? gs.fina[cm[code]] : cm[code];
        var first = idx === 0 ? lamI : lamM, i;
        if (first != null) for (i = 0; i < gs.lig.length; i++) if (gs.lig[i].first === first && gs.lig[i].rest.length === 1 && gs.lig[i].rest[0] === alF) return gs.lig[i].lig;
        return pl ? cm[pl[idx]] : undefined;
      }
    }
    slots().forEach(function (s) {
      var g = glyphOf(s); if (g == null) return;
      var cs = cache[g] || (cache[g] = font.glyph(g));
      if (!cs || !cs.length) return;
      var b = bounds(cs), adv = font.advance(g);
      var c = cs.map(function (con) { return con.map(function (p) { return { x: (p.x - b.x0) * f, y: p.y * f, lx: (p.lx - b.x0) * f, ly: p.ly * f, rx: (p.rx - b.x0) * f, ry: p.ry * f }; }); });
      data[s.id] = { c: c, w: (b.x1 - b.x0) * f, lsb: Math.round(b.x0 * f), rsb: Math.round((adv - b.x1) * f) };
      found++;
    });
    return { data: data, found: found, total: font.count, name: font.name, ascender: Math.round(font.ascender * f), descender: Math.round(font.descender * f) };
  }
  var api = { importFont: importFont, slots: slots, compose: compose, bounds: bounds, glyphContours: glyphContours, pathData: pathData, normalize: normalize, FORMS: FORMS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FVModel = api;
})(typeof window !== 'undefined' ? window : this);
