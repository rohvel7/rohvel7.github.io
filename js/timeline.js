/* ============================================================
   Project timeline (double click the date graph on all projects).
   ------------------------------------------------------------
   The small graph grows into a big one while the handles fade
   away. Inside its outline, stacked bands show what each year was
   made of, by field (architecture, graphic design...) or by context
   (commissioned, competition...). Hover a year for its projects.
   Everything is built from the project folders; nothing to edit
   here unless you want different groupings (FIELDS / CONTEXTS).
   ============================================================ */
(function () {
  "use strict";

  /* Which tags make up each band. A project in two groups counts half in each.
     Each band is one flat, sharp, see-through color, like your 3D club
     graph. Hues are picked from your slides, leaning on the darker blues,
     purples, reds and teals. "op" is the band's opacity (darker hues need
     more to show up on black). */
  var RED = { hue: "#f67b7b", op: 0.55 };
  var BLUE = { hue: "#495eb2", op: 0.75 };
  var PURPLE = { hue: "#5f58a3", op: 0.75 };
  var TEAL = { hue: "#68e8e4", op: 0.5 };
  var LAVENDER = { hue: "#df9bff", op: 0.5 };
  var PEACH = { hue: "#ffbd9c", op: 0.55 };
  var SAGE = { hue: "#a4c393", op: 0.5 };
  var GREY = { hue: "#9a9a9a", op: 0.45 };

  var FIELDS = [
    { name: "architecture", tags: ["architecture"], paint: TEAL },
    { name: "graphic design", tags: ["graphic design"], paint: RED },
    { name: "writing", tags: ["fiction writing", "nonfiction writing"], paint: BLUE },
    { name: "visual art", tags: ["visual art", "lasers", "sketching"], paint: LAVENDER },
    { name: "science", tags: ["materials science", "physics", "computation"], paint: PEACH }
  ];
  var FIELD_OTHER = { name: "other", paint: GREY };
  // anything that isn't one of these (single-day projects, class projects,
  // design club work...) counts as personal
  var CONTEXTS = [
    { name: "commissioned", tags: ["commissioned"], paint: RED },
    { name: "collaborative", tags: ["collaborative"], paint: TEAL },
    { name: "competition", tags: ["competition"], paint: BLUE }
  ];
  var CONTEXT_OTHER = { name: "personal", paint: PURPLE };

  // a band's label color: its hue, softened toward grey like your slide labels
  function muted(hex) {
    var n = parseInt(hex.slice(1), 16);
    var mix = function (c) { return Math.round(c * 0.45 + 150 * 0.55); };
    return "rgb(" + mix(n >> 16) + "," + mix((n >> 8) & 255) + "," + mix(n & 255) + ")";
  }

  // Where the big graph sits (design units): the small one, 3.04x bigger
  var BIG_LEFT = 52.93, BIG_RIGHT = 328.07, BIG_BASE = 149.35;

  var SVGNS = "http://www.w3.org/2000/svg";
  var body = document.body;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var phone = window.matchMedia("(max-width: 720px), (max-aspect-ratio: 1/1)");
  var G = null;            // what all-projects.js shares (window.ProjectsGraph)
  var parts = {};
  var mode = "field";
  var isOpen = false;
  var busy = false;
  var k = 1;               // how much bigger the big graph is

  function el(name, attrs, parent) {
    var node = document.createElementNS(SVGNS, name);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, reduce ? 0 : ms); }); }

  /* ------------------------------------------------------------
     Data: how much of each group, per year
     ------------------------------------------------------------ */
  function series(which) {
    var groups = which === "field" ? FIELDS : CONTEXTS;
    var other = which === "field" ? FIELD_OTHER : CONTEXT_OTHER;
    var all = groups.concat([other]);
    var years = G.lastYear - G.firstYear + 1;
    var values = all.map(function () { var a = []; for (var i = 0; i < years; i++) a.push(0); return a; });
    var perYear = [];
    for (var i = 0; i < years; i++) perYear.push([]);
    var counts = all.map(function () { return 0; });   // projects in each group (whole numbers)

    G.projects.forEach(function (p) {
      if (isNaN(p.start)) return;
      var hits = [];
      groups.forEach(function (g, gi) {
        if (g.tags.some(function (t) { return p.tags.indexOf(t) > -1; })) hits.push(gi);
      });
      if (!hits.length) hits = [all.length - 1];
      hits.forEach(function (gi) { counts[gi]++; });
      for (var y = p.start; y <= p.end; y++) {
        var yi = y - G.firstYear;
        if (yi < 0 || yi >= years) continue;
        hits.forEach(function (gi) { values[gi][yi] += 1 / hits.length; });
        perYear[yi].push({ title: p.data.title, href: p.data.href, color: muted(all[hits[0]].paint.hue) });
      }
    });

    var totals = [];
    for (var y2 = 0; y2 < years; y2++) totals.push(perYear[y2].length);
    var most = Math.max.apply(null, totals.concat(1));
    // drop groups with nothing in them, then stack
    var bands = [];
    var below = values[0].map(function () { return 0; });
    all.forEach(function (g, gi) {
      var sum = values[gi].reduce(function (a, b) { return a + b; }, 0);
      if (!sum) return;
      var top = below.map(function (b, i) { return b + values[gi][i]; });
      bands.push({
        name: g.name, paint: g.paint, color: muted(g.paint.hue), total: sum, count: counts[gi],
        lower: below.map(function (v) { return v / most * G.TALLEST; }),
        upper: top.map(function (v) { return v / most * G.TALLEST; })
      });
      below = top;
    });
    return { bands: bands, perYear: perYear, totals: totals };
  }

  function bandPath(lower, upper) {
    var d = "", x, back = [];
    for (x = G.AXIS_L; x <= G.AXIS_R + 0.001; x += 0.4) {
      var xx = Math.min(x, G.AXIS_R);
      d += (d ? "L" : "M") + xx.toFixed(2) + " " + (G.BASE - G.heightAt(upper, xx)).toFixed(2);
      back.push(xx);
    }
    for (var i = back.length - 1; i >= 0; i--) d += "L" + back[i].toFixed(2) + " " + (G.BASE - G.heightAt(lower, back[i])).toFixed(2);
    return d + "Z";
  }

  /* ------------------------------------------------------------
     Build the big graph (drawn in the small graph's own units, so
     growing it is just scaling one group)
     ------------------------------------------------------------ */
  function build() {
    var svg = document.getElementById("tl-svg");
    k = (BIG_RIGHT - BIG_LEFT) / (G.AXIS_R - G.AXIS_L);
    var defs = el("defs", {}, svg);
    var grad = el("linearGradient", { id: "tlb-fill", gradientUnits: "userSpaceOnUse", x1: G.AXIS_L, y1: 0, x2: G.AXIS_R, y2: 0 }, defs);
    [[0, 0], [0.094, 0.11], [0.905, 0.11], [1, 0]].forEach(function (s) {
      el("stop", { offset: s[0], "stop-color": "#fff", "stop-opacity": s[1] }, grad);
    });
    var fade = el("linearGradient", { id: "tlb-fade", gradientUnits: "userSpaceOnUse", x1: G.AXIS_L, y1: 0, x2: G.AXIS_R, y2: 0 }, defs);
    [[0, 0], [0.094, 1], [0.905, 1], [1, 0]].forEach(function (s) {
      el("stop", { offset: s[0], "stop-color": "#fff", "stop-opacity": s[1] }, fade);
    });
    var mask = el("mask", { id: "tlb-mask", maskUnits: "userSpaceOnUse", x: G.AXIS_L - 1, y: 0, width: G.AXIS_R - G.AXIS_L + 2, height: 200 }, defs);
    el("rect", { x: G.AXIS_L, y: 0, width: G.AXIS_R - G.AXIS_L, height: 200, fill: "url(#tlb-fade)" }, mask);
    var floor = el("clipPath", { id: "tlb-floor", clipPathUnits: "userSpaceOnUse" }, defs);
    el("rect", { x: G.AXIS_L - 2, y: G.BASE - G.TALLEST - 10, width: G.AXIS_R - G.AXIS_L + 4, height: G.TALLEST + 10 }, floor);
    var hatch = el("pattern", { id: "tlb-hatch", patternUnits: "userSpaceOnUse", width: 1.11, height: 10, patternTransform: "rotate(30)" }, defs);
    el("line", { x1: 0.3, y1: 0, x2: 0.3, y2: 10, stroke: "#fff", "stroke-opacity": 0.31, "stroke-width": 0.265 }, hatch);

    var g = el("g", { class: "tlb-g" }, svg);
    var all = series("field");
    var outline = all.bands.length ? bandPath(all.bands[0].lower.map(function () { return 0; }), all.bands[all.bands.length - 1].upper) : "";
    parts.area = el("path", { class: "tlb-area", d: outline, fill: "url(#tlb-fill)" }, g);
    parts.hatch = el("path", { class: "tlb-hatch", d: outline, fill: "url(#tlb-hatch)" }, g);
    parts.bands = el("g", { class: "tlb-bands", mask: "url(#tlb-mask)", "clip-path": "url(#tlb-floor)" }, g);
    parts.column = el("rect", { class: "tlb-column", y: G.BASE - G.TALLEST - 2, height: G.TALLEST + 2, width: G.yearWidth }, g);
    el("path", { class: "tlb-axis", d: "M" + G.AXIS_L + " " + G.BASE + "H" + G.AXIS_R }, g);
    for (var t = 0; t < G.tickCount; t++) {
      el("path", { class: "tlb-axis", d: "M" + G.tickX(t) + " " + G.BASE + "V" + (G.BASE + 1.87) }, g);
    }
    parts.g = g;
    // labels are drawn at full size, not scaled (they fade in at the end)
    parts.labels = el("g", { class: "tlb-labels" }, svg);
    for (var t2 = 0; t2 < G.tickCount; t2 += G.labelEvery) {
      el("text", { class: "tlb-label", x: bigX(G.tickX(t2)), y: 162.3 }, parts.labels).textContent = G.firstYear + t2;
    }

    // hovering: which year is under the pointer
    var hit = el("rect", { class: "tlb-hit", x: G.AXIS_L, y: G.BASE - G.TALLEST - 4, width: G.AXIS_R - G.AXIS_L, height: G.TALLEST + 6 }, g);
    hit.addEventListener("pointermove", function (e) { pointAt(e); });
    parts.bands.addEventListener("pointermove", function (e) { pointAt(e); });
    svg.addEventListener("pointerleave", function () { showYear(null); highlight(null); });
    parts.svg = svg;

    // stats line
    var data = all;
    var busiest = 0;
    data.totals.forEach(function (n, i) { if (n >= data.totals[busiest]) busiest = i; });
    var dated = G.projects.filter(function (p) { return !isNaN(p.start); }).length;
    document.getElementById("tl-stats").textContent = dated + " projects since " + G.firstYear + " · busiest year: " + (G.firstYear + busiest);

    document.querySelectorAll(".tl-modes .tag").forEach(function (b) {
      b.addEventListener("click", function () { setMode(b.getAttribute("data-mode")); });
    });
    drawBands();
    place(0);
    fitFrame();
    phone.addEventListener("change", fitFrame);
  }

  // On phones the graph sits in the page flow, so show only its part of the frame
  function fitFrame() {
    parts.svg.setAttribute("viewBox", phone.matches ? "44 70 294 98" : "0 0 381 230.16");
    if (phone.matches) place(1);
  }

  function bigX(x) { return BIG_LEFT + (x - G.AXIS_L) * k; }

  // t = 0: exactly over the small graph; t = 1: the big graph
  var smallAt = null;
  function measureSmall() {
    var stage = document.querySelector(".stage").getBoundingClientRect();
    var r = G.svg.getBoundingClientRect();
    var u = stage.width / 381;
    smallAt = { x: (r.left - stage.left) / u, y: (r.top - stage.top) / u - 55 * (r.height / u) / 45 };
  }
  function place(t) {
    var s0 = 1, x0 = smallAt ? smallAt.x : 0, y0 = smallAt ? smallAt.y : 0;
    var s1 = k, x1 = BIG_LEFT - G.AXIS_L * k, y1 = BIG_BASE - G.BASE * k;
    var s = s0 + (s1 - s0) * t, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
    parts.g.setAttribute("transform", "translate(" + x.toFixed(3) + " " + y.toFixed(3) + ") scale(" + s.toFixed(4) + ")");
  }
  function animatePlace(from, to, ms) {
    return new Promise(function (done) {
      if (reduce || !ms) { place(to); done(); return; }
      var began = performance.now();
      (function frame(now) {
        var t = Math.min(1, (now - began) / ms);
        var e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;   // ease in-out
        place(from + (to - from) * e);
        if (t < 1) requestAnimationFrame(frame); else done();
      })(began);
    });
  }

  /* ------------------------------------------------------------
     Bands, legend, hovering
     ------------------------------------------------------------ */
  var current = null;
  function drawBands() {
    current = series(mode);
    parts.bands.textContent = "";
    current.bands.forEach(function (b, i) {
      var group = el("g", { class: "tlb-band", "data-i": i }, parts.bands);
      el("path", { d: bandPath(b.lower, b.upper), fill: b.paint.hue, "fill-opacity": b.paint.op }, group);
      group.addEventListener("pointerenter", function () { highlight(i); });
      group.addEventListener("pointerleave", function () { highlight(null); });
    });
    var legend = document.getElementById("tl-legend");
    legend.textContent = "";
    current.bands.forEach(function (b, i) {
      var pill = document.createElement("button");
      pill.type = "button";
      pill.className = "tl-key";
      pill.style.setProperty("--c", b.color);
      pill.textContent = b.name;
      pill.addEventListener("pointerenter", function () { highlight(i); });
      pill.addEventListener("pointerleave", function () { highlight(null); });
      pill.addEventListener("focus", function () { highlight(i); });
      pill.addEventListener("blur", function () { highlight(null); });
      legend.appendChild(pill);
    });
    showYear(null);
  }

  function setMode(next) {
    if (next === mode) return;
    mode = next;
    document.querySelectorAll(".tl-modes .tag").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === mode));
    });
    parts.bands.classList.add("swap");
    wait(200).then(function () {
      drawBands();
      parts.bands.classList.remove("swap");
    });
  }

  function highlight(i) {
    parts.bands.querySelectorAll(".tlb-band").forEach(function (p) {
      p.classList.toggle("dim", i !== null && +p.getAttribute("data-i") !== i);
    });
    document.querySelectorAll(".tl-key").forEach(function (b, bi) {
      b.classList.toggle("dim", i !== null && bi !== i);
    });
  }

  function pointAt(e) {
    var pt = parts.svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    var x = pt.matrixTransform(parts.g.getScreenCTM().inverse()).x;
    var yi = Math.floor((x - G.TICK_L) / G.yearWidth);
    showYear(Math.max(0, Math.min(G.lastYear - G.firstYear, yi)));
  }

  function showYear(yi) {
    var out = document.getElementById("tl-readout");
    out.textContent = "";
    var head = document.createElement("p");
    head.className = "tl-readout-head";
    var list = document.createElement("div");
    list.className = "tl-readout-list";
    if (yi === null) {
      parts.column.classList.remove("on");
      var n = G.projects.filter(function (p) { return !isNaN(p.start); }).length;
      head.textContent = "all time · " + n + " projects";
      current.bands.slice().sort(function (a, b) { return b.count - a.count; }).forEach(function (b) {
        var item = document.createElement("span");
        item.className = "tl-item";
        item.style.setProperty("--c", b.color);
        item.textContent = b.name + " " + b.count;
        list.appendChild(item);
      });
    } else {
      parts.column.setAttribute("x", G.TICK_L + yi * G.yearWidth);
      parts.column.classList.add("on");
      var items = current.perYear[yi];
      head.textContent = (G.firstYear + yi) + " · " + items.length + (items.length === 1 ? " project" : " projects");
      items.forEach(function (p) {
        var a = document.createElement("a");
        a.className = "tl-item";
        a.href = p.href;
        a.setAttribute("data-transition", "project");
        a.style.setProperty("--c", p.color);
        a.textContent = p.title;
        list.appendChild(a);
      });
    }
    out.appendChild(head);
    out.appendChild(list);
  }

  /* ------------------------------------------------------------
     Opening and closing
     ------------------------------------------------------------ */
  var pill = document.querySelector(".grid-area .corner-link");
  var pillLabel = pill.querySelector(".corner-label");

  function swapPill(text) {
    pillLabel.classList.add("swap");
    setTimeout(function () {
      pillLabel.textContent = text;
      pillLabel.classList.remove("swap");
    }, reduce ? 0 : 180);
  }

  function open() {
    if (isOpen || busy || !G) return;
    busy = true;
    isOpen = true;
    history.pushState({ timeline: true }, "", location.href);
    body.classList.add("tl-open");                    // the rest of the page fades, handles fade
    G.showAllTime();                                  // the small graph shows everything
    swapPill("return to projects");
    var grow = !phone.matches && !reduce;
    wait(320).then(function () {
      measureSmall();
      place(grow ? 0 : 1);
      body.classList.add("tl-swapped");               // the big graph takes the small one's place
      return animatePlace(grow ? 0 : 1, 1, grow ? 800 : 0);
    }).then(function () {
      body.classList.add("tl-revealed");              // title, bands, legend, readout fade in
      busy = false;
    });
  }

  function close() {
    if (!isOpen || busy) return;
    busy = true;
    isOpen = false;
    body.classList.remove("tl-revealed");
    swapPill("return home");
    highlight(null);
    var grow = !phone.matches && !reduce;
    wait(280).then(function () {
      measureSmall();
      return animatePlace(1, grow ? 0 : 1, grow ? 700 : 0);
    }).then(function () {
      body.classList.remove("tl-swapped");
      body.classList.remove("tl-open");
      G.showFiltered();
      busy = false;
    });
  }

  window.Timeline = { open: open };

  // "return to projects", Esc and the back button all close it
  pill.addEventListener("click", function (e) {
    if (!isOpen) return;
    e.preventDefault();
    if (history.state && history.state.timeline) history.back(); else close();
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && isOpen) { if (history.state && history.state.timeline) history.back(); else close(); }
  });
  window.addEventListener("popstate", function () { if (isOpen) close(); });

  function start() {
    G = window.ProjectsGraph;
    build();
  }
  if (window.ProjectsGraph) start();
  else document.addEventListener("graph:ready", start, { once: true });
})();
