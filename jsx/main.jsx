// FV Font Maker - ExtendScript side. ASCII only. Illustrator CC 2015.2 safe (no JSON, no ES5 array helpers).
function fvR(v) { return Math.round(v * 100) / 100; }

function fvCollect(item, out, errs) {
  var t = item.typename, i;
  try {
    if (t == "PathItem") {
      if (item.guides || item.clipping) { return; }
      var pp = item.pathPoints;
      if (pp.length < 2) { return; }
      var s = [];
      for (i = 0; i < pp.length; i++) {
        var a = pp[i].anchor, l = pp[i].leftDirection, r = pp[i].rightDirection;
        s.push("[" + fvR(a[0]) + "," + fvR(a[1]) + "," + fvR(l[0]) + "," + fvR(l[1]) + "," + fvR(r[0]) + "," + fvR(r[1]) + "]");
      }
      out.push("[" + s.join(",") + "]");
    } else if (t == "CompoundPathItem") {
      for (i = 0; i < item.pathItems.length; i++) { fvCollect(item.pathItems[i], out, errs); }
    } else if (t == "GroupItem") {
      for (i = 0; i < item.pageItems.length; i++) { fvCollect(item.pageItems[i], out, errs); }
    } else if (t == "TextFrame") {
      errs.push("text");
    } else {
      errs.push(t);
    }
  } catch (e) { errs.push("err:" + e.message); }
}

// returns {"items":[ [contour,...], ... ], "skipped":[...]} one entry per top-level selected object
function fvReadSelection() {
  try {
    if (app.documents.length == 0) { return '{"error":"no document"}'; }
    var sel = app.activeDocument.selection;
    if (!sel || sel.length == 0) { return '{"error":"nothing selected"}'; }
    var items = [], errs = [], i;
    for (i = 0; i < sel.length; i++) {
      var c = [];
      fvCollect(sel[i], c, errs);
      if (c.length > 0) { items.push("[" + c.join(",") + "]"); }
    }
    var sk = [];
    for (i = 0; i < errs.length; i++) { sk.push('"' + String(errs[i]).replace(/[^A-Za-z0-9: ]/g, "") + '"'); }
    return '{"items":[' + items.join(",") + '],"skipped":[' + sk.join(",") + '],"guides":' + fvGuides() + '}';
  } catch (e) {
    return '{"error":"' + String(e.message).replace(/[^A-Za-z0-9 :.]/g, "") + ' line ' + e.line + '"}';
  }
}

function fvPing() { return "ok " + app.version; }

function fvSaveDialog(defName, ext) {
  try {
    var f = File(Folder.desktop.fsName + "/" + defName).saveDlg("FV Font Maker", "*." + ext);
    if (f) { return f.fsName; }
    return "";
  } catch (e) { return "ERR " + e.message; }
}
function fvOpenDialog() {
  try {
    var f = File.openDialog("FV Font Maker project", "*.json");
    if (f) { return f.fsName; }
    return "";
  } catch (e) { return "ERR " + e.message; }
}
function fvHexToStr(h) {
  var s = [], i;
  for (i = 0; i < h.length; i += 2) { s.push(String.fromCharCode(parseInt(h.substr(i, 2), 16))); }
  return s.join("");
}
function fvWriteHex(path, hex, append) {
  try {
    var f = new File(path);
    f.encoding = "BINARY";
    if (!f.open(append ? "a" : "w")) { return "ERR open"; }
    f.write(fvHexToStr(hex));
    f.close();
    return "ok";
  } catch (e) { return "ERR " + e.message; }
}
// text is hex of UTF-8 bytes; written raw so the file is UTF-8
function fvWriteHexText(path, hex, append) { return fvWriteHex(path, hex, append); }
function fvReadHex(path) {
  try {
    var f = new File(path);
    f.encoding = "BINARY";
    if (!f.open("r")) { return "ERR open"; }
    var s = f.read(), h = [], i, c;
    f.close();
    for (i = 0; i < s.length; i++) { c = s.charCodeAt(i) & 255; h.push((c < 16 ? "0" : "") + c.toString(16)); }
    return h.join("");
  } catch (e) { return "ERR " + e.message; }
}

// baseline and cap-line guides made by fvDrawGlyph; returns JSON or null
function fvGuides() {
  try {
    var lay = app.activeDocument.layers.getByName("FV-Guides");
    var b = null, c = null, i;
    for (i = 0; i < lay.pathItems.length; i++) {
      var it = lay.pathItems[i];
      if (it.name == "FVBASE") { b = it.pathPoints[0].anchor[1]; }
      if (it.name == "FVCAP") { c = it.pathPoints[0].anchor[1]; }
    }
    if (b === null || c === null) { return "null"; }
    return '{"base":' + fvR(b) + ',"cap":' + fvR(c) + '}';
  } catch (e) { return "null"; }
}

// contours: [[ [x,y,lx,ly,rx,ry], ... ], ...] in font units; k = points per unit; capUnits = cap height in units
// returns "ok ..." or "ERR <stage>: message line N". Every stage is named so a failure can be located.
function fvBlack(doc) {
  var c;
  try {
    if (doc.documentColorSpace == DocumentColorSpace.RGB) { c = new RGBColor(); c.red = 0; c.green = 0; c.blue = 0; }
    else { c = new CMYKColor(); c.cyan = 0; c.magenta = 0; c.yellow = 0; c.black = 100; }
  } catch (e) { c = new GrayColor(); c.gray = 100; }
  return c;
}
function fvBuildPath(layer, pts, x0, by, k, mode) {
  var p = layer.pathItems.add(), j, q, a = [];
  if (mode == "A") {
    for (j = 0; j < pts.length; j++) { a.push([x0 + pts[j][0] * k, by + pts[j][1] * k]); }
    p.setEntirePath(a);
    for (j = 0; j < pts.length && j < p.pathPoints.length; j++) {
      q = pts[j];
      p.pathPoints[j].leftDirection = [x0 + q[2] * k, by + q[3] * k];
      p.pathPoints[j].rightDirection = [x0 + q[4] * k, by + q[5] * k];
    }
  } else {
    for (j = 0; j < pts.length; j++) {
      q = pts[j];
      var pp = p.pathPoints.add();
      pp.anchor = [x0 + q[0] * k, by + q[1] * k];
      pp.leftDirection = [x0 + q[2] * k, by + q[3] * k];
      pp.rightDirection = [x0 + q[4] * k, by + q[5] * k];
    }
  }
  p.closed = true;
  return p;
}
// read the path back and compare with what we asked for; returns {n, err, first}
function fvCheckPath(p, pts, x0, by, k) {
  var n = p.pathPoints.length, err = 0, j, q, pp, d, m = Math.min(n, pts.length), first = "";
  for (j = 0; j < m; j++) {
    q = pts[j]; pp = p.pathPoints[j];
    d = Math.abs(pp.anchor[0] - (x0 + q[0] * k)) + Math.abs(pp.anchor[1] - (by + q[1] * k));
    d += Math.abs(pp.leftDirection[0] - (x0 + q[2] * k)) + Math.abs(pp.leftDirection[1] - (by + q[3] * k));
    d += Math.abs(pp.rightDirection[0] - (x0 + q[4] * k)) + Math.abs(pp.rightDirection[1] - (by + q[5] * k));
    if (d > err) { err = d; }
    if (j == 0) { first = fvR(pp.anchor[0]) + "," + fvR(pp.anchor[1]); }
  }
  return { n: n, err: err, first: first };
}
function fvDrawGlyph(contours, k, capUnits) {
  var stage = "start";
  try {
    stage = "document";
    if (app.documents.length == 0) { return "ERR no open document"; }
    var doc = app.activeDocument, i, j;
    stage = "artboard";
    var ab = doc.artboards[doc.artboards.getActiveArtboardIndex()].artboardRect; // [l,t,r,b]
    var x0 = ab[0] + (ab[2] - ab[0]) * 0.25, by = (ab[1] + ab[3]) / 2 - capUnits * k / 2;
    stage = "work layer";
    var work = doc.activeLayer;
    if (work.name == "FV-Guides") { work = doc.layers[doc.layers.length - 1]; }
    work.locked = false; work.visible = true;
    stage = "draw paths";
    var made = [], pts, p, c, modes = "", bad = "", npts = [];
    var black = fvBlack(doc);
    for (i = 0; i < contours.length; i++) {
      pts = contours[i];
      if (pts.length < 2) { continue; }
      stage = "path " + i + " mode A";
      p = fvBuildPath(work, pts, x0, by, k, "A");
      c = fvCheckPath(p, pts, x0, by, k);
      var mode = "A";
      if (c.n != pts.length || c.err > 1) {
        p.remove();
        stage = "path " + i + " mode B";
        p = fvBuildPath(work, pts, x0, by, k, "B");
        c = fvCheckPath(p, pts, x0, by, k);
        mode = "B";
      }
      modes += mode;
      npts.push(c.n + "/" + pts.length);
      if (c.n != pts.length || c.err > 1) { bad += " contour" + i + " got " + c.n + " of " + pts.length + " pts, err " + fvR(c.err) + ", first " + c.first + ", want " + fvR(x0 + pts[0][0] * k) + "," + fvR(by + pts[0][1] * k) + ";"; }
      stage = "style";
      p.filled = true; p.fillColor = black; p.stroked = false;
      made.push(p);
    }
    if (made.length == 0) { return "ERR stage draw paths: no contours"; }
    stage = "select";
    doc.selection = null;
    for (i = 0; i < made.length; i++) { made[i].selected = true; }
    var note = "";
    if (made.length > 1) {
      stage = "compound";
      try { app.executeMenuCommand("compoundPath"); } catch (e1) { note = " (compound failed: " + e1.message + ")"; }
    }
    stage = "bounds";
    var sel = doc.selection, gb = "n/a";
    try { var b = sel[0].geometricBounds; gb = fvR(b[2] - b[0]) + "x" + fvR(b[1] - b[3]); } catch (e3) { }
    stage = "guides";
    var gl;
    try { gl = doc.layers.getByName("FV-Guides"); gl.locked = false; gl.visible = true; } catch (e0) { gl = doc.layers.add(); gl.name = "FV-Guides"; }
    for (i = gl.pageItems.length - 1; i >= 0; i--) { gl.pageItems[i].remove(); }
    var ys = [by, by + capUnits * k], nm = ["FVBASE", "FVCAP"];
    for (i = 0; i < 2; i++) {
      var g = gl.pathItems.add();
      g.setEntirePath([[ab[0], ys[i]], [ab[2], ys[i]]]);
      g.name = nm[i];
      g.guides = true;
    }
    gl.locked = true;
    stage = "reselect";
    doc.activeLayer = work;
    var vinfo = "";
    try {
      var r0 = sel[0], bb = r0.geometricBounds, v = doc.views[0];
      v.centerPoint = [(bb[0] + bb[2]) / 2, (bb[1] + bb[3]) / 2];
      var wpt = bb[2] - bb[0], zz = (ab[2] - ab[0]) * 0.5 / (wpt > 1 ? wpt : 1);
      vinfo = " fill=" + (r0.typename == "CompoundPathItem" ? r0.pathItems[0].filled : r0.filled) + " layer=" + work.name + (work.locked ? " LOCKED" : "") + (work.visible ? "" : " HIDDEN") + " at=" + fvR(bb[0]) + "," + fvR(bb[1]);
    } catch (e4) { vinfo = " (view/readback failed: " + e4.message + ")"; }
    doc.selection = null;
    if (sel) { for (i = 0; i < sel.length; i++) { try { sel[i].selected = true; } catch (e2) { } } }
    var info = vinfo + " paths=" + made.length + " pts=" + npts.join(",") + " mode=" + modes + " size=" + gb + "pt" + note;
    if (bad != "") { return "ERR geometry mismatch " + info + bad; }
    return "ok " + info;
  } catch (e) { return "ERR stage " + stage + ": " + e.message + " line " + e.line; }
}
