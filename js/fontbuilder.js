/* FV Font Maker - OpenType (CFF) writer. Original code. No dependencies. */
(function (root) {
  'use strict';
  function u16(v) { return [(v >> 8) & 255, v & 255]; }
  function i16(v) { return u16(v < 0 ? v + 65536 : v); }
  function u32(v) { return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
  function tag(s) { return [s.charCodeAt(0), s.charCodeAt(1), s.charCodeAt(2), s.charCodeAt(3)]; }
  function cat(list) { var o = []; for (var i = 0; i < list.length; i++) { var a = list[i]; for (var j = 0; j < a.length; j++) o.push(a[j]); } return o; }
  function pad4(a) { while (a.length % 4) a.push(0); return a; }
  function sum32(a) {
    var s = 0, b = a.slice(); pad4(b);
    for (var i = 0; i < b.length; i += 4) s = (s + (((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0)) >>> 0;
    return s;
  }
  function utf16(s) { var o = []; for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); o.push((c >> 8) & 255, c & 255); } return o; }
  function ascii(s) { var o = []; for (var i = 0; i < s.length; i++) o.push(s.charCodeAt(i) & 127); return o; }

  /* ---- CFF ---- */
  function csNum(v) {
    v = Math.round(v);
    if (v >= -107 && v <= 107) return [v + 139];
    if (v >= 108 && v <= 1131) { v -= 108; return [(v >> 8) + 247, v & 255]; }
    if (v >= -1131 && v <= -108) { v = -v - 108; return [(v >> 8) + 251, v & 255]; }
    v = Math.max(-32768, Math.min(32767, v));
    return [28, (v >> 8) & 255, v & 255];
  }
  function dictInt(v) { return [29, (v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
  function dictIntS(v) { v = v < 0 ? v + 4294967296 : v; return dictInt(v); }
  function charstring(contours, adv) {
    var out = [], first = true, cx = 0, cy = 0;
    function emit(args, op) { for (var i = 0; i < args.length; i++) out.push.apply(out, csNum(args[i])); out.push(op); }
    function R(v) { return Math.round(v); }
    for (var c = 0; c < contours.length; c++) {
      var pts = contours[c];
      if (!pts || pts.length < 2) continue;
      var sx = R(pts[0].x), sy = R(pts[0].y);
      var a = first ? [adv] : [];
      a.push(sx - cx, sy - cy); first = false;
      emit(a, 21); cx = sx; cy = sy;
      var n = pts.length;
      for (var i = 1; i <= n; i++) {
        var p = pts[i - 1], q = pts[i % n];
        var line = (p.rx === p.x && p.ry === p.y && q.lx === q.x && q.ly === q.y);
        var ex = R(q.x), ey = R(q.y);
        if (line) {
          if (ex === cx && ey === cy) continue;
          emit([ex - cx, ey - cy], 5); cx = ex; cy = ey;
        } else {
          var x1 = R(p.rx), y1 = R(p.ry), x2 = R(q.lx), y2 = R(q.ly);
          emit([x1 - cx, y1 - cy, x2 - x1, y2 - y1, ex - x2, ey - y2], 8);
          cx = ex; cy = ey;
        }
      }
    }
    if (first) { emit([adv], 14); } else out.push(14);
    return out;
  }
  function cffIndex(items) {
    if (!items.length) return [0, 0];
    var total = 1, offs = [1], i;
    for (i = 0; i < items.length; i++) { total += items[i].length; offs.push(total); }
    var os = total < 256 ? 1 : total < 65536 ? 2 : total < 16777216 ? 3 : 4;
    var out = [].concat(u16(items.length), [os]);
    for (i = 0; i < offs.length; i++) {
      var v = offs[i];
      if (os === 1) out.push(v); else if (os === 2) out.push.apply(out, u16(v)); else if (os === 3) out.push((v >> 16) & 255, (v >> 8) & 255, v & 255); else out.push.apply(out, u32(v));
    }
    return out.concat(cat(items));
  }
  function buildCFF(glyphs, psName, family, bbox) {
    var strings = [family]; // SID 391
    var charset = [];
    var gi;
    for (gi = 1; gi < glyphs.length; gi++) { strings.push(glyphs[gi].name); charset.push.apply(charset, u16(391 + strings.length - 1)); }
    var css = [];
    for (gi = 0; gi < glyphs.length; gi++) css.push(charstring(glyphs[gi].contours || [], glyphs[gi].advance));
    var header = [1, 0, 4, 4];
    var nameIdx = cffIndex([ascii(psName)]);
    var strIdx = cffIndex(strings.map(ascii));
    var gsubr = [0, 0];
    function top(csOff, chOff, prSize, prOff) {
      return cat([dictInt(391), [3], dictIntS(bbox[0]), dictIntS(bbox[1]), dictIntS(bbox[2]), dictIntS(bbox[3]), [5],
        dictInt(chOff), [15], dictInt(csOff), [17], dictInt(prSize), dictInt(prOff), [18]]);
    }
    var topLen = cffIndex([top(0, 0, 0, 0)]).length;
    var base = header.length + nameIdx.length + topLen + strIdx.length + gsubr.length;
    var chOff = base, csIdx = cffIndex(css);
    var csOff = chOff + charset.length + 1;
    var priv = [139, 20, 139, 21];
    var prOff = csOff + csIdx.length;
    var topIdx = cffIndex([top(csOff, chOff, priv.length, prOff)]);
    return cat([header, nameIdx, topIdx, strIdx, gsubr, [0], charset, csIdx, priv]);
  }

  /* ---- GSUB ---- */
  function coverage(gids) { return cat([u16(1), u16(gids.length), cat(gids.map(u16))]); }
  function singleSubst(pairs) {
    pairs = pairs.slice().sort(function (a, b) { return a[0] - b[0]; });
    var n = pairs.length, cov = coverage(pairs.map(function (p) { return p[0]; }));
    return cat([u16(2), u16(6 + 2 * n), u16(n), cat(pairs.map(function (p) { return u16(p[1]); })), cov]);
  }
  function ligSubst(entries) { // entries: {first, rest:[gids], lig}
    var byFirst = {}, firsts = [];
    entries.forEach(function (e) { if (!byFirst[e.first]) { byFirst[e.first] = []; firsts.push(e.first); } byFirst[e.first].push(e); });
    firsts.sort(function (a, b) { return a - b; });
    var sets = firsts.map(function (f) {
      var ligs = byFirst[f].map(function (e) { return cat([u16(e.lig), u16(e.rest.length + 1), cat(e.rest.map(u16))]); });
      var hdr = 2 + 2 * ligs.length, off = hdr, offs = [];
      ligs.forEach(function (l) { offs.push(off); off += l.length; });
      return cat([u16(ligs.length), cat(offs.map(u16)), cat(ligs)]);
    });
    var hdr = 6 + 2 * sets.length, cov = coverage(firsts), off = hdr + cov.length, offs = [];
    sets.forEach(function (s) { offs.push(off); off += s.length; });
    return cat([u16(1), u16(hdr), u16(sets.length), cat(offs.map(u16)), cov, cat(sets)]);
  }
  function buildGSUB(gs) {
    var feats = [], lookups = [];
    ['fina', 'init', 'medi'].forEach(function (t) {
      if (gs[t] && gs[t].length) { lookups.push({ type: 1, data: singleSubst(gs[t]) }); feats.push({ tag: t, idx: lookups.length - 1 }); }
    });
    if (gs.rlig && gs.rlig.length) { lookups.push({ type: 4, data: ligSubst(gs.rlig) }); feats.push({ tag: 'rlig', idx: lookups.length - 1 }); }
    if (!feats.length) return null;
    feats.sort(function (a, b) { return a.tag < b.tag ? -1 : 1; });
    var i;
    // LangSys & Script
    var langSys = cat([u16(0), u16(0xFFFF), u16(feats.length), cat(feats.map(function (f, k) { return u16(k); }))]);
    var script = cat([u16(4), u16(0), langSys]);
    var scriptList = cat([u16(2), tag('DFLT'), u16(14), tag('arab'), u16(14), script]);
    // FeatureList
    var ftabs = feats.map(function (f) { return cat([u16(0), u16(1), u16(f.idx)]); });
    var fhdr = 2 + 6 * feats.length, off = fhdr, fl = [u16(feats.length)];
    feats.forEach(function (f, k) { fl.push(tag(f.tag), u16(off)); off += ftabs[k].length; });
    var featureList = cat(fl.concat(ftabs));
    // LookupList
    var lts = lookups.map(function (l) { return cat([u16(l.type), u16(0), u16(1), u16(8), l.data]); });
    var lhdr = 2 + 2 * lookups.length; off = lhdr; var lo = [];
    lts.forEach(function (l) { lo.push(off); off += l.length; });
    var lookupList = cat([u16(lookups.length), cat(lo.map(u16)), cat(lts)]);
    var h = 10, sOff = h, fOff = sOff + scriptList.length, lOff = fOff + featureList.length;
    return cat([u32(0x00010000), u16(sOff), u16(fOff), u16(lOff), scriptList, featureList, lookupList]);
  }

  /* ---- other tables ---- */
  function buildCmap(map) { // map: array of [code,gid]
    map = map.filter(function (m) { return m[0] < 0xFFFF; }).sort(function (a, b) { return a[0] - b[0]; });
    var segs = map.map(function (m) { return [m[0], m[0], (m[1] - m[0]) & 0xFFFF]; });
    segs.push([0xFFFF, 0xFFFF, 1]);
    var n = segs.length, p2 = 1, es = 0; while (p2 * 2 <= n) { p2 *= 2; es++; }
    var sr = 2 * p2, len = 16 + 8 * n;
    var sub = cat([u16(4), u16(len), u16(0), u16(2 * n), u16(sr), u16(es), u16(2 * n - sr),
      cat(segs.map(function (s) { return u16(s[1]); })), u16(0),
      cat(segs.map(function (s) { return u16(s[0]); })),
      cat(segs.map(function (s) { return u16(s[2]); })),
      cat(segs.map(function () { return u16(0); }))]);
    return cat([u16(0), u16(2), u16(0), u16(3), u32(20), u16(3), u16(1), u32(20), sub]);
  }
  function buildName(family, ps) {
    var recs = [[1, family], [2, 'Regular'], [3, ps + ';FVFT'], [4, family], [5, 'Version 1.000'], [6, ps]];
    var strs = recs.map(function (r) { return utf16(r[1]); });
    var off = 0, body = [], head = [u16(0), u16(recs.length), u16(6 + 12 * recs.length)];
    recs.forEach(function (r, i) { head.push(u16(3), u16(1), u16(0x409), u16(r[0]), u16(strs[i].length), u16(off)); off += strs[i].length; body.push(strs[i]); });
    return cat(head.concat(body));
  }

  /* spec: {family, upm, ascender, descender, capHeight, xHeight, glyphs:[{name,unicode,contours,advance}], gsub} glyph 0 = .notdef */
  function build(spec) {
    var upm = spec.upm || 1000, glyphs = spec.glyphs, n = glyphs.length, i, j;
    var family = spec.family || 'FV Font';
    var ps = family.replace(/[^A-Za-z0-9]/g, '') || 'FVFont';
    var xMin = 1e9, yMin = 1e9, xMax = -1e9, yMax = -1e9, advMax = 0, minLsb = 1e9, minRsb = 1e9, xExt = -1e9;
    glyphs.forEach(function (g) {
      var gx0 = 1e9, gx1 = -1e9;
      (g.contours || []).forEach(function (c) { c.forEach(function (p) {
        [[p.x, p.y], [p.lx, p.ly], [p.rx, p.ry]].forEach(function (q) {
          if (q[0] < gx0) gx0 = q[0]; if (q[0] > gx1) gx1 = q[0];
          if (q[1] < yMin) yMin = q[1]; if (q[1] > yMax) yMax = q[1];
        });
      }); });
      if (gx0 > gx1) { g.lsb = 0; g.xmax = 0; } else { g.lsb = Math.round(gx0); g.xmax = Math.round(gx1); if (g.lsb < xMin) xMin = g.lsb; if (g.xmax > xMax) xMax = g.xmax; if (g.lsb < minLsb) minLsb = g.lsb; var rsb = g.advance - g.xmax; if (rsb < minRsb) minRsb = rsb; if (g.xmax > xExt) xExt = g.xmax; }
      g.advance = Math.round(g.advance);
      if (g.advance > advMax) advMax = g.advance;
    });
    if (xMin > xMax) { xMin = 0; xMax = 0; } if (yMin > yMax) { yMin = 0; yMax = 0; }
    xMin = Math.floor(xMin); yMin = Math.floor(yMin); xMax = Math.ceil(xMax); yMax = Math.ceil(yMax);
    if (minLsb > 1e8) minLsb = 0; if (minRsb > 1e8) minRsb = 0; if (xExt < -1e8) xExt = 0;
    var asc = spec.ascender, desc = spec.descender;
    var cff = buildCFF(glyphs, ps, family, [xMin, yMin, xMax, yMax]);
    var gsub = buildGSUB(spec.gsub || {});
    var now = Math.floor(Date.now() / 1000) + 2082844800;
    var head = cat([u32(0x00010000), u32(0x00010000), u32(0), u32(0x5F0F3CF5), u16(3), u16(upm), u32(0), u32(now), u32(0), u32(now),
      i16(xMin), i16(yMin), i16(xMax), i16(yMax), u16(0), u16(8), i16(2), i16(0), i16(0)]);
    var hhea = cat([u32(0x00010000), i16(asc), i16(desc), i16(0), u16(advMax), i16(minLsb), i16(minRsb), i16(xExt), i16(1), i16(0), i16(0),
      i16(0), i16(0), i16(0), i16(0), i16(0), u16(n)]);
    var maxp = cat([u32(0x00005000), u16(n)]);
    var hmtx = cat(glyphs.map(function (g) { return cat([u16(g.advance), i16(g.lsb)]); }));
    var cmapList = [];
    glyphs.forEach(function (g, gid) { if (g.unicode != null) cmapList.push([g.unicode, gid]); });
    var codes = cmapList.map(function (m) { return m[0]; });
    var firstC = codes.length ? Math.min.apply(null, codes) : 32, lastC = codes.length ? Math.min(0xFFFF, Math.max.apply(null, codes)) : 32;
    var hasAr = codes.some(function (c) { return c >= 0x600 && c <= 0x6FF; });
    var avg = 0, cnt = 0; glyphs.forEach(function (g) { if (g.contours && g.contours.length) { avg += g.advance; cnt++; } }); avg = cnt ? Math.round(avg / cnt) : 500;
    var os2 = cat([u16(4), i16(avg), u16(400), u16(5), u16(0),
      i16(650), i16(600), i16(0), i16(75), i16(650), i16(600), i16(0), i16(350), i16(50), i16(300), i16(0),
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      u32(0x00000001 | (hasAr ? 0x2000 : 0)), u32(0), u32(0), u32(0), ascii('FVFT'), u16(0x40), u16(firstC), u16(lastC),
      i16(asc), i16(desc), i16(0), u16(Math.max(asc, yMax)), u16(Math.abs(Math.min(desc, yMin))),
      u32(0x00000001 | (hasAr ? 0x40 : 0)), u32(0), i16(spec.xHeight || 500), i16(spec.capHeight || 700), u16(0), u16(32), u16(2)]);
    var post = cat([u32(0x00030000), u32(0), i16(-100), i16(50), u32(0), u32(0), u32(0), u32(0), u32(0)]);
    var tables = [['CFF ', cff], ['OS/2', os2], ['cmap', buildCmap(cmapList)], ['head', head], ['hhea', hhea], ['hmtx', hmtx], ['maxp', maxp], ['name', buildName(family, ps)], ['post', post]];
    if (gsub) tables.splice(1, 0, ['GSUB', gsub]);
    var nt = tables.length, p2 = 1, es = 0; while (p2 * 2 <= nt) { p2 *= 2; es++; }
    var dirLen = 12 + 16 * nt, off = dirLen, dir = [tag('OTTO'), u16(nt), u16(p2 * 16), u16(es), u16(nt * 16 - p2 * 16)], body = [], headOff = 0;
    tables.forEach(function (t) {
      var d = t[1];
      if (t[0] === 'head') headOff = off;
      dir.push(tag(t[0]), u32(sum32(d)), u32(off), u32(d.length));
      var padded = pad4(d.slice()); body.push(padded); off += padded.length;
    });
    var file = cat(dir.concat(body));
    var adj = (0xB1B0AFBA - sum32(file)) >>> 0;
    var a = u32(adj); for (i = 0; i < 4; i++) file[headOff + 8 + i] = a[i];
    return new Uint8Array(file);
  }
  var api = { build: build, charstring: charstring };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FVFont = api;
})(typeof window !== 'undefined' ? window : this);
