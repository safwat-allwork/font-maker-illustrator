/* FV Font Maker - font reader: TTF/OTF/TTC/WOFF -> glyph outlines. Original code. */
(function (root) {
  'use strict';
  /* ---- inflate (RFC 1951) ---- */
  function inflate(src, outLen) {
    var out = new Uint8Array(outLen), op = 0, ip = 0, bitbuf = 0, bitcnt = 0;
    function bits(n) { while (bitcnt < n) { bitbuf |= src[ip++] << bitcnt; bitcnt += 8; } var v = bitbuf & ((1 << n) - 1); bitbuf >>>= n; bitcnt -= n; return v; }
    function build(lens) {
      var count = new Array(16), offs = new Array(16), sym = new Array(lens.length), i;
      for (i = 0; i < 16; i++) count[i] = 0;
      for (i = 0; i < lens.length; i++) count[lens[i]]++;
      count[0] = 0; offs[1] = 0;
      for (i = 1; i < 15; i++) offs[i + 1] = offs[i] + count[i];
      for (i = 0; i < lens.length; i++) if (lens[i]) sym[offs[lens[i]]++] = i;
      return { count: count, sym: sym };
    }
    function decode(h) {
      var code = 0, first = 0, index = 0, len;
      for (len = 1; len < 16; len++) {
        code |= bits(1); var c = h.count[len];
        if (code - c < first) return h.sym[index + (code - first)];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw new Error('bad huffman');
    }
    var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    var LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    var DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    var fixedL = null, fixedD = null;
    function codes(hl, hd) {
      for (;;) {
        var s = decode(hl);
        if (s < 256) out[op++] = s;
        else if (s === 256) return;
        else {
          s -= 257; var len = LB[s] + bits(LE[s]); var ds = decode(hd); var dist = DB[ds] + bits(DE[ds]);
          while (len--) { out[op] = out[op - dist]; op++; }
        }
      }
    }
    var last;
    do {
      last = bits(1); var type = bits(2), i;
      if (type === 0) {
        bitbuf = 0; bitcnt = 0; var len = src[ip] | (src[ip + 1] << 8); ip += 4;
        for (i = 0; i < len; i++) out[op++] = src[ip++];
      } else if (type === 1) {
        if (!fixedL) { var l = []; for (i = 0; i < 144; i++) l.push(8); for (; i < 256; i++) l.push(9); for (; i < 280; i++) l.push(7); for (; i < 288; i++) l.push(8); fixedL = build(l); var d = []; for (i = 0; i < 30; i++) d.push(5); fixedD = build(d); }
        codes(fixedL, fixedD);
      } else if (type === 2) {
        var nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4, order = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15], lens = [];
        for (i = 0; i < 19; i++) lens[i] = 0;
        for (i = 0; i < ncode; i++) lens[order[i]] = bits(3);
        var hc = build(lens), idx = 0, all = [];
        while (idx < nlen + ndist) {
          var sy = decode(hc);
          if (sy < 16) { all[idx++] = sy; }
          else { var prev = 0, rep; if (sy === 16) { prev = all[idx - 1]; rep = 3 + bits(2); } else if (sy === 17) rep = 3 + bits(3); else rep = 11 + bits(7); while (rep--) all[idx++] = prev; }
        }
        codes(build(all.slice(0, nlen)), build(all.slice(nlen, nlen + ndist)));
      } else throw new Error('bad block');
    } while (!last);
    return out;
  }

  function DV(buf) { return new DataView(buf.buffer || buf, buf.byteOffset || 0, buf.byteLength); }
  function tagAt(dv, o) { return String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3)); }

  /* load sfnt tables from ArrayBuffer (any container) */
  function loadTables(ab) {
    var u8 = new Uint8Array(ab), dv = DV(u8), sig = tagAt(dv, 0), tables = {}, i, n, base = 0;
    if (sig === 'wOF2') throw new Error('WOFF2 مش مدعوم (محتاج Brotli). حوّله لـ TTF أو OTF أو WOFF الأول.');
    if (sig === 'ttcf') { base = dv.getUint32(12); sig = tagAt(dv, base); }
    if (sig === 'wOFF') {
      n = dv.getUint16(12);
      for (i = 0; i < n; i++) {
        var o = 44 + 20 * i, t = tagAt(dv, o), off = dv.getUint32(o + 4), cl = dv.getUint32(o + 8), ol = dv.getUint32(o + 12);
        var raw = u8.subarray(off, off + cl);
        tables[t] = cl === ol ? raw : inflate(raw.subarray(2), ol);
      }
      return tables;
    }
    if (sig !== '\u0000\u0001\u0000\u0000' && sig !== 'OTTO' && sig !== 'true') throw new Error('صيغة غير مدعومة (' + sig.replace(/[^\x20-\x7e]/g, '?') + '). المدعوم: TTF, OTF, TTC, WOFF.');
    n = dv.getUint16(base + 4);
    for (i = 0; i < n; i++) { var r = base + 12 + 16 * i; tables[tagAt(dv, r)] = u8.subarray(dv.getUint32(r + 8), dv.getUint32(r + 8) + dv.getUint32(r + 12)); }
    return tables;
  }

  /* ---- outline builder ---- */
  function Builder() { this.contours = []; this.cur = null; }
  Builder.prototype.move = function (x, y) { this.close(); this.cur = [{ x: x, y: y, lx: x, ly: y, rx: x, ry: y }]; };
  Builder.prototype.line = function (x, y) { if (!this.cur) this.move(x, y); else this.cur.push({ x: x, y: y, lx: x, ly: y, rx: x, ry: y }); };
  Builder.prototype.curve = function (x1, y1, x2, y2, x, y) { if (!this.cur) this.move(x1, y1); var l = this.cur[this.cur.length - 1]; l.rx = x1; l.ry = y1; this.cur.push({ x: x, y: y, lx: x2, ly: y2, rx: x, ry: y }); };
  Builder.prototype.close = function () {
    var c = this.cur; this.cur = null; if (!c || c.length < 2) return;
    var f = c[0], l = c[c.length - 1];
    if (c.length > 2 && Math.abs(f.x - l.x) < 0.5 && Math.abs(f.y - l.y) < 0.5) { f.lx = l.lx; f.ly = l.ly; c.pop(); }
    if (c.length >= 2) this.contours.push(c);
  };
  Builder.prototype.done = function () { this.close(); return this.contours; };

  /* ---- glyf ---- */
  function glyfReader(T) {
    var head = DV(T.head), loca = DV(T.loca), glyf = T.glyf, gdv = DV(glyf), longLoca = head.getInt16(50) === 1;
    var n = DV(T.maxp).getUint16(4);
    function off(g) { return longLoca ? loca.getUint32(g * 4) : loca.getUint16(g * 2) * 2; }
    function simple(g, depth) {
      var o = off(g), e = off(g + 1);
      if (e <= o) return [];
      var nc = gdv.getInt16(o), p = o + 10, i;
      if (nc < 0) return composite(g, depth);
      var ends = []; for (i = 0; i < nc; i++) { ends.push(gdv.getUint16(p)); p += 2; }
      var np = nc ? ends[nc - 1] + 1 : 0, il = gdv.getUint16(p); p += 2 + il;
      var flags = [];
      while (flags.length < np) { var f = glyf[p++]; flags.push(f); if (f & 8) { var r = glyf[p++]; while (r--) flags.push(f); } }
      var xs = [], ys = [], v = 0;
      for (i = 0; i < np; i++) { var f2 = flags[i]; if (f2 & 2) { var d = glyf[p++]; v += (f2 & 16) ? d : -d; } else if (!(f2 & 16)) { v += gdv.getInt16(p); p += 2; } xs.push(v); }
      v = 0;
      for (i = 0; i < np; i++) { var f3 = flags[i]; if (f3 & 4) { var d2 = glyf[p++]; v += (f3 & 32) ? d2 : -d2; } else if (!(f3 & 32)) { v += gdv.getInt16(p); p += 2; } ys.push(v); }
      var out = [], s = 0, c;
      for (c = 0; c < nc; c++) {
        var pts = []; for (i = s; i <= ends[c]; i++) pts.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) });
        s = ends[c] + 1; var k = quadContour(pts); if (k) out.push(k);
      }
      return out;
    }
    function quadContour(pts) {
      var m = pts.length; if (m < 2) return null;
      var st = -1, i; for (i = 0; i < m; i++) if (pts[i].on) { st = i; break; }
      var seq = [];
      if (st < 0) { var a = pts[0], b = pts[1]; seq.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, on: true }); for (i = 1; i < m; i++) seq.push(pts[i]); seq.push(pts[0]); }
      else { for (i = 0; i <= m; i++) seq.push(pts[(st + i) % m]); }
      var b2 = new Builder(); b2.move(seq[0].x, seq[0].y);
      var cx = seq[0].x, cy = seq[0].y;
      function q(qx, qy, ex, ey) { b2.curve(cx + 2 / 3 * (qx - cx), cy + 2 / 3 * (qy - cy), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey); cx = ex; cy = ey; }
      i = 1;
      while (i < seq.length) {
        var pnt = seq[i];
        if (pnt.on) { b2.line(pnt.x, pnt.y); cx = pnt.x; cy = pnt.y; i++; }
        else {
          var nx = seq[i + 1];
          if (!nx) break;
          if (nx.on) { q(pnt.x, pnt.y, nx.x, nx.y); i += 2; }
          else { q(pnt.x, pnt.y, (pnt.x + nx.x) / 2, (pnt.y + nx.y) / 2); i++; }
        }
      }
      var r = b2.done(); return r[0] || null;
    }
    function composite(g, depth) {
      if (depth > 6) return [];
      var p = off(g) + 10, out = [], more = true;
      while (more) {
        var fl = gdv.getUint16(p), gi = gdv.getUint16(p + 2), dx, dy; p += 4;
        if (fl & 1) { dx = gdv.getInt16(p); dy = gdv.getInt16(p + 2); p += 4; } else { dx = gdv.getInt8(p); dy = gdv.getInt8(p + 1); p += 2; }
        if (!(fl & 2)) { dx = 0; dy = 0; }
        var a = 1, b = 0, c = 0, d = 1;
        if (fl & 8) { a = d = gdv.getInt16(p) / 16384; p += 2; }
        else if (fl & 0x40) { a = gdv.getInt16(p) / 16384; d = gdv.getInt16(p + 2) / 16384; p += 4; }
        else if (fl & 0x80) { a = gdv.getInt16(p) / 16384; b = gdv.getInt16(p + 2) / 16384; c = gdv.getInt16(p + 4) / 16384; d = gdv.getInt16(p + 6) / 16384; p += 8; }
        var sub = simple(gi, depth + 1);
        sub.forEach(function (con) { out.push(con.map(function (pt) {
          function tx(x, y) { return [a * x + c * y + dx, b * x + d * y + dy]; }
          var A = tx(pt.x, pt.y), L = tx(pt.lx, pt.ly), R = tx(pt.rx, pt.ry);
          return { x: A[0], y: A[1], lx: L[0], ly: L[1], rx: R[0], ry: R[1] }; })); });
        more = !!(fl & 0x20);
      }
      return out;
    }
    return { count: n, get: function (g) { return simple(g, 0); } };
  }

  /* ---- CFF ---- */
  function cffReader(T) {
    var d = T['CFF '], dv = DV(d);
    function index(o) {
      var cnt = dv.getUint16(o); if (!cnt) return { items: [], end: o + 2 };
      var os = d[o + 2], offs = [], i, p = o + 3;
      for (i = 0; i <= cnt; i++) { var v = 0, k; for (k = 0; k < os; k++) v = v * 256 + d[p++]; offs.push(v); }
      var base = p - 1, items = [];
      for (i = 0; i < cnt; i++) items.push(d.subarray(base + offs[i], base + offs[i + 1]));
      return { items: items, end: base + offs[cnt] };
    }
    function parseDict(a) {
      var res = {}, st = [], i = 0;
      while (i < a.length) {
        var b = a[i];
        if (b <= 21) { var op = b; i++; if (b === 12) { op = 1200 + a[i]; i++; } res[op] = st; st = []; }
        else if (b === 28) { st.push((a[i + 1] << 8 | a[i + 2]) << 16 >> 16); i += 3; }
        else if (b === 29) { st.push((a[i + 1] << 24) | (a[i + 2] << 16) | (a[i + 3] << 8) | a[i + 4]); i += 5; }
        else if (b === 30) { i++; var done = false; while (!done) { var x = a[i++]; if ((x & 15) === 15 || (x >> 4) === 15) done = true; } st.push(0); }
        else if (b >= 32 && b <= 246) { st.push(b - 139); i++; }
        else if (b >= 247 && b <= 250) { st.push((b - 247) * 256 + a[i + 1] + 108); i += 2; }
        else if (b >= 251 && b <= 254) { st.push(-(b - 251) * 256 - a[i + 1] - 108); i += 2; }
        else i++;
      }
      return res;
    }
    var hdr = d[2], nameI = index(hdr), topI = index(nameI.end), strI = index(topI.end), gsI = index(strI.end);
    var top = parseDict(topI.items[0]), cs = index(top[17][0]).items, gsubrs = gsI.items;
    function privOf(dict) {
      var pr = dict[18]; if (!pr) return { subrs: [] };
      var pd = parseDict(d.subarray(pr[1], pr[1] + pr[0])), subrs = pd[19] ? index(pr[1] + pd[19][0]).items : [];
      return { subrs: subrs };
    }
    var fds = [], fdSelect = null, n = cs.length, i;
    if (top[1236]) {
      var fda = index(top[1236][0]).items; fda.forEach(function (it) { fds.push(privOf(parseDict(it))); });
      var fo = top[1237][0], fmt = d[fo]; fdSelect = new Array(n);
      if (fmt === 0) for (i = 0; i < n; i++) fdSelect[i] = d[fo + 1 + i];
      else { var nr = dv.getUint16(fo + 1), p = fo + 3; for (i = 0; i < nr; i++) { var f0 = dv.getUint16(p), fd = d[p + 2], nx = dv.getUint16(p + 3); for (var g = f0; g < nx; g++) fdSelect[g] = fd; p += 3; } }
    } else fds.push(privOf(top));
    function bias(a) { return a.length < 1240 ? 107 : a.length < 33900 ? 1131 : 32768; }
    function run(gid) {
      var B = new Builder(), local = fds[fdSelect ? fdSelect[gid] : 0].subrs, st = [], x = 0, y = 0, nst = 0, haveW = false, open = false, ended = false, steps = 0;
      function chkW(expect) { if (!haveW) { haveW = true; if (expect === 'even' ? st.length % 2 === 1 : st.length > expect) st.shift(); } }
      function mv(dx, dy) { x += dx; y += dy; B.move(x, y); }
      function rl(dx, dy) { x += dx; y += dy; B.line(x, y); }
      function rc(a, b, c, dd, e, f) { var x1 = x + a, y1 = y + b, x2 = x1 + c, y2 = y1 + dd; x = x2 + e; y = y2 + f; B.curve(x1, y1, x2, y2, x, y); }
      function exec(code, depth) {
        var i = 0;
        while (i < code.length && !ended) {
          if (++steps > 200000) throw new Error('charstring loop');
          var b = code[i++], k;
          if (b >= 32 || b === 28) {
            if (b === 28) { st.push((code[i] << 8 | code[i + 1]) << 16 >> 16); i += 2; }
            else if (b <= 246) st.push(b - 139);
            else if (b <= 250) { st.push((b - 247) * 256 + code[i++] + 108); }
            else if (b <= 254) { st.push(-(b - 251) * 256 - code[i++] - 108); }
            else { st.push(((code[i] << 24) | (code[i + 1] << 16) | (code[i + 2] << 8) | code[i + 3]) / 65536); i += 4; }
            continue;
          }
          switch (b) {
            case 1: case 3: case 18: case 23: chkW('even'); nst += st.length >> 1; st = []; break;
            case 19: case 20: chkW('even'); nst += st.length >> 1; st = []; i += (nst + 7) >> 3; break;
            case 21: chkW(2); mv(st[0], st[1]); st = []; break;
            case 22: chkW(1); mv(st[0], 0); st = []; break;
            case 4: chkW(1); mv(0, st[0]); st = []; break;
            case 5: for (k = 0; k + 1 < st.length; k += 2) rl(st[k], st[k + 1]); st = []; break;
            case 6: case 7: { var h = (b === 6); for (k = 0; k < st.length; k++) { if (h) rl(st[k], 0); else rl(0, st[k]); h = !h; } st = []; break; }
            case 8: for (k = 0; k + 5 < st.length; k += 6) rc(st[k], st[k + 1], st[k + 2], st[k + 3], st[k + 4], st[k + 5]); st = []; break;
            case 24: for (k = 0; k + 5 < st.length - 2; k += 6) rc(st[k], st[k + 1], st[k + 2], st[k + 3], st[k + 4], st[k + 5]); rl(st[k], st[k + 1]); st = []; break;
            case 25: for (k = 0; k + 1 < st.length - 6; k += 2) rl(st[k], st[k + 1]); rc(st[k], st[k + 1], st[k + 2], st[k + 3], st[k + 4], st[k + 5]); st = []; break;
            case 26: { k = 0; var dx1 = 0; if (st.length % 4) dx1 = st[k++]; for (; k + 3 < st.length; k += 4) { rc(dx1, st[k], st[k + 1], st[k + 2], 0, st[k + 3]); dx1 = 0; } st = []; break; }
            case 27: { k = 0; var dy1 = 0; if (st.length % 4) dy1 = st[k++]; for (; k + 3 < st.length; k += 4) { rc(st[k], dy1, st[k + 1], st[k + 2], st[k + 3], 0); dy1 = 0; } st = []; break; }
            case 30: case 31: {
              var hor = (b === 31); k = 0;
              while (k + 3 < st.length) {
                var last = (st.length - k === 5) ? st[k + 4] : 0;
                if (hor) rc(st[k], 0, st[k + 1], st[k + 2], last, st[k + 3]); else rc(0, st[k], st[k + 1], st[k + 2], st[k + 3], last);
                hor = !hor; k += 4;
              }
              st = []; break;
            }
            case 10: { var li = st.pop() + bias(local); if (local[li] && depth < 12) exec(local[li], depth + 1); break; }
            case 29: { var gi = st.pop() + bias(gsubrs); if (gsubrs[gi] && depth < 12) exec(gsubrs[gi], depth + 1); break; }
            case 11: return;
            case 14: chkW(0); ended = true; return;
            case 12: {
              var b2 = code[i++];
              if (b2 === 35) { rc(st[0], st[1], st[2], st[3], st[4], st[5]); rc(st[6], st[7], st[8], st[9], st[10], st[11]); }
              else if (b2 === 34) { rc(st[0], 0, st[1], st[2], st[3], 0); rc(st[4], 0, st[5], -st[2], st[6], 0); }
              else if (b2 === 36) { rc(st[0], st[1], st[2], st[3], st[4], 0); rc(st[5], 0, st[6], st[7], st[8], -(st[1] + st[3] + st[7])); }
              else if (b2 === 37) {
                var dxs = st[0] + st[2] + st[4] + st[6] + st[8], dys = st[1] + st[3] + st[5] + st[7] + st[9];
                rc(st[0], st[1], st[2], st[3], st[4], st[5]);
                if (Math.abs(dxs) > Math.abs(dys)) rc(st[6], st[7], st[8], st[9], st[10], -dys); else rc(st[6], st[7], st[8], st[9], -dxs, st[10]);
              }
              st = []; break;
            }
            default: st = [];
          }
        }
      }
      exec(cs[gid], 0);
      return B.done();
    }
    // charset -> names
    var names = null;
    return { count: n, get: run };
  }

  /* ---- GSUB ---- */
  function gsubReader(T) {
    var res = { init: {}, medi: {}, fina: {}, isol: {}, lig: [] };
    if (!T.GSUB) return res;
    var dv = DV(T.GSUB), sl = dv.getUint16(4), fl = dv.getUint16(6), ll = dv.getUint16(8), i, j;
    var nf = dv.getUint16(fl), feats = [];
    for (i = 0; i < nf; i++) {
      var tg = tagAt(dv, fl + 2 + 6 * i), fo = fl + dv.getUint16(fl + 6 + 6 * i), lc = dv.getUint16(fo + 2), lk = [];
      for (j = 0; j < lc; j++) lk.push(dv.getUint16(fo + 4 + 2 * j));
      feats.push({ tag: tg, lookups: lk });
    }
    function cov(o) {
      var f = dv.getUint16(o), out = [], k;
      if (f === 1) { var n = dv.getUint16(o + 2); for (k = 0; k < n; k++) out.push(dv.getUint16(o + 4 + 2 * k)); }
      else { var nr = dv.getUint16(o + 2); for (k = 0; k < nr; k++) { var s = dv.getUint16(o + 4 + 6 * k), e = dv.getUint16(o + 6 + 6 * k); for (var g = s; g <= e; g++) out.push(g); } }
      return out;
    }
    function lookupSubs(li) {
      var lo = ll + dv.getUint16(ll + 2 + 2 * li), type = dv.getUint16(lo), nsub = dv.getUint16(lo + 4), out = [], k;
      for (k = 0; k < nsub; k++) {
        var so = lo + dv.getUint16(lo + 6 + 2 * k), t = type;
        if (t === 7) { t = dv.getUint16(so + 2); so = so + dv.getUint32(so + 4); }
        out.push({ t: t, o: so });
      }
      return out;
    }
    function single(so, map) {
      var f = dv.getUint16(so), c = cov(so + dv.getUint16(so + 2)), k;
      if (f === 1) { var dl = dv.getInt16(so + 4); c.forEach(function (g) { map[g] = (g + dl) & 0xFFFF; }); }
      else for (k = 0; k < c.length; k++) map[c[k]] = dv.getUint16(so + 6 + 2 * k);
    }
    function ligs(so, out) {
      var c = cov(so + dv.getUint16(so + 2)), ns = dv.getUint16(so + 4), a;
      for (a = 0; a < ns; a++) {
        var sso = so + dv.getUint16(so + 6 + 2 * a), nl = dv.getUint16(sso), b;
        for (b = 0; b < nl; b++) {
          var lo2 = sso + dv.getUint16(sso + 2 + 2 * b), lg = dv.getUint16(lo2), cc = dv.getUint16(lo2 + 2), rest = [], q;
          for (q = 0; q < cc - 1; q++) rest.push(dv.getUint16(lo2 + 4 + 2 * q));
          out.push({ first: c[a], rest: rest, lig: lg });
        }
      }
    }
    feats.forEach(function (f) {
      var tgt = res[f.tag];
      f.lookups.forEach(function (li) {
        lookupSubs(li).forEach(function (s) {
          try {
            if (s.t === 1 && tgt && !Array.isArray(tgt)) single(s.o, tgt);
            if (s.t === 4 && (f.tag === 'rlig' || f.tag === 'liga' || f.tag === 'calt' || f.tag === 'ccmp')) ligs(s.o, res.lig);
          } catch (e) { }
        });
      });
    });
    return res;
  }

  /* ---- cmap ---- */
  function cmapReader(T) {
    var map = {}; if (!T.cmap) return map;
    var dv = DV(T.cmap), n = dv.getUint16(2), best = null, i;
    for (i = 0; i < n; i++) {
      var pl = dv.getUint16(4 + 8 * i), en = dv.getUint16(6 + 8 * i), off = dv.getUint32(8 + 8 * i), fm = dv.getUint16(off);
      var sc = (pl === 3 && en === 10) ? 5 : (pl === 3 && en === 1) ? 4 : (pl === 0) ? 3 : (pl === 3 && en === 0) ? 1 : 0;
      if ((fm === 4 || fm === 12 || fm === 0 || fm === 6) && (!best || sc > best.sc)) best = { sc: sc, off: off, fm: fm };
    }
    if (!best) return map;
    var o = best.off, k;
    if (best.fm === 4) {
      var sx = dv.getUint16(o + 6) / 2, ends = o + 14, starts = ends + 2 * sx + 2, deltas = starts + 2 * sx, ros = deltas + 2 * sx;
      for (k = 0; k < sx; k++) {
        var e = dv.getUint16(ends + 2 * k), s = dv.getUint16(starts + 2 * k), dl = dv.getInt16(deltas + 2 * k), ro = dv.getUint16(ros + 2 * k);
        for (var c = s; c <= e && c < 0xFFFF; c++) {
          var g; if (ro === 0) g = (c + dl) & 0xFFFF; else { var ga = ros + 2 * k + ro + 2 * (c - s); g = dv.getUint16(ga); if (g) g = (g + dl) & 0xFFFF; }
          if (g) map[c] = g;
        }
      }
    } else if (best.fm === 12) {
      var ng = dv.getUint32(o + 12);
      for (k = 0; k < ng; k++) { var s2 = dv.getUint32(o + 16 + 12 * k), e2 = dv.getUint32(o + 20 + 12 * k), g0 = dv.getUint32(o + 24 + 12 * k); for (var c2 = s2; c2 <= e2 && c2 - s2 < 70000; c2++) map[c2] = g0 + (c2 - s2); }
    } else if (best.fm === 0) { for (k = 0; k < 256; k++) { var g1 = dv.getUint8(o + 6 + k); if (g1) map[k] = g1; } }
    else { var f1 = dv.getUint16(o + 6), cnt = dv.getUint16(o + 8); for (k = 0; k < cnt; k++) map[f1 + k] = dv.getUint16(o + 10 + 2 * k); }
    return map;
  }

  function nameOf(T) {
    try {
      var dv = DV(T.name), n = dv.getUint16(2), so = dv.getUint16(4), i, best = '';
      for (i = 0; i < n; i++) {
        var r = 6 + 12 * i, pl = dv.getUint16(r), id = dv.getUint16(r + 6), len = dv.getUint16(r + 8), off = dv.getUint16(r + 10);
        if (id === 1 && (pl === 3 || pl === 0)) { var s = ''; for (var k = 0; k < len; k += 2) s += String.fromCharCode(dv.getUint16(so + off + k)); return s; }
        if (id === 1 && pl === 1) { var s2 = ''; for (var q = 0; q < len; q++) s2 += String.fromCharCode(T.name[so + off + q]); best = s2; }
      }
      return best;
    } catch (e) { return ''; }
  }

  function readFont(ab) {
    var T = loadTables(ab), head = DV(T.head), upm = head.getUint16(18) || 1000, hh = DV(T.hhea), nh = hh.getUint16(34), hm = DV(T.hmtx);
    var rd = T['CFF '] ? cffReader(T) : T.glyf ? glyfReader(T) : null;
    if (!rd) throw new Error('الخط مفيهوش مخطط glyf ولا CFF (مش مدعوم).');
    function adv(g) { var k = Math.min(g, nh - 1); return hm.getUint16(k * 4); }
    return { upm: upm, ascender: hh.getInt16(4), descender: hh.getInt16(6), count: rd.count, name: nameOf(T), cmap: cmapReader(T), gsub: gsubReader(T),
      kind: T['CFF '] ? 'CFF' : 'TrueType', advance: adv, glyph: function (g) { return rd.get(g); } };
  }
  var api = { readFont: readFont, inflate: inflate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FVReader = api;
})(typeof window !== 'undefined' ? window : this);
