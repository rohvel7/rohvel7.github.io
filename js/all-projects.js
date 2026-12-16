(function () {
  "use strict";

  // Everything waits for the project folders to load (js/content.js)
  window.Content.load().then(function (data) { setUp(data); });

  function setUp(data) {
  var TAGS = data.tags;
  var SVGNS = "http://www.w3.org/2000/svg";
  var root = document.documentElement;

  // Newest first (content.js already sorted them)
  var projects = data.projects.map(function (p) {
    return { data: p, start: p.startYear, end: p.endYear, tags: p.tags };
  });

  /* ------------------------------------------------------------
     Filter state: [startYear, endYear) and the selected tags
     ------------------------------------------------------------ */
  var dated = projects.filter(function (p) { return !isNaN(p.start); });
  var thisYear = new Date().getFullYear();
  var firstYear = dated.length ? Math.min.apply(null, dated.map(function (p) { return p.start; })) : thisYear;
  var lastYear = dated.length ? Math.max.apply(null, dated.map(function (p) { return p.end; })) : thisYear;
  var tickCount = lastYear - firstYear + 2;   // one tick per year, plus one after the last year

  var startTick = 0;                // default: all time
  var endTick = tickCount - 1;
  var selectedTags = [];            // most recently selected first

  /* The filters are kept in the address (all-projects.html#years=...&tags=...),
     so going back from a project, reloading, or sharing the link keeps them */
  (function readFilters() {
    var params = new URLSearchParams(location.hash.slice(1));
    var years = (params.get("years") || "").match(/^(\d{4})-(\d{4})$/);
    if (years) {
      startTick = Math.max(0, Math.min(tickCount - 2, years[1] - firstYear));
      endTick = Math.max(startTick + 1, Math.min(tickCount - 1, years[2] - firstYear));
    }
    (params.get("tags") || "").split(",").forEach(function (t) {
      t = t.trim().toLowerCase();
      if (t && TAGS.indexOf(t) > -1 && selectedTags.indexOf(t) === -1) selectedTags.push(t);
    });
  })();

  function saveFilters() {
    var parts = [];
    if (startTick !== 0 || endTick !== tickCount - 1) parts.push("years=" + (firstYear + startTick) + "-" + (firstYear + endTick));
    if (selectedTags.length) parts.push("tags=" + selectedTags.map(encodeURIComponent).join(","));
    history.replaceState(null, "", location.pathname + location.search + (parts.length ? "#" + parts.join("&") : ""));
  }

  function hasSelectedTags(p) {
    for (var i = 0; i < selectedTags.length; i++) {
      if (p.tags.indexOf(selectedTags[i]) === -1) return false;   // must have every selected tag
    }
    return true;
  }

  function matches(p) {
    var start = firstYear + startTick;
    var end = firstYear + endTick;    // not included
    // a project spanning several years shows if any of them is in range
    if (!isNaN(p.start) && (p.end < start || p.start >= end)) return false;
    return hasSelectedTags(p);
  }

  /* ------------------------------------------------------------
     Date graph: a smoothed bar graph of projects per year
     (all numbers below are design units, same as the Inkscape file)
     ------------------------------------------------------------ */
  var svg = document.getElementById("timeline");
  var AXIS_L = 13.54, AXIS_R = 104.07;   // ends of the axis line
  var TICK_L = 19.76, TICK_R = 95.43;    // first and last tick
  var BASE = 90.07;                      // axis line height
  var TALLEST = 23.78;                   // height of the busiest year
  var HANDLE_TOP = 60.6;
  var yearWidth = (TICK_R - TICK_L) / (tickCount - 1);

  function tickX(k) { return TICK_L + k * yearWidth; }

  function el(name, attrs, parent) {
    var node = document.createElementNS(SVGNS, name);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }

  // Height of each year = how many projects (with the selected tags)
  // are from that year, scaled so the busiest year is full height.
  // The year axis itself always covers all your projects.
  function yearHeights(allTime) {
    var counts = [];
    for (var y = firstYear; y <= lastYear; y++) {
      counts.push(dated.filter(function (p) { return p.start <= y && y <= p.end && (allTime || hasSelectedTags(p)); }).length);
    }
    var most = Math.max.apply(null, counts.concat(1));
    return counts.map(function (c) { return c / most * TALLEST; });
  }

  // Flat across each year, with smooth S-curves where years meet
  function heightAt(heights, x) {
    var blend = 0.9 * yearWidth;
    var k = Math.round((x - TICK_L) / yearWidth);           // nearest year boundary
    if (k >= 1 && k <= heights.length - 1 && Math.abs(x - tickX(k)) < blend / 2) {
      var t = (x - (tickX(k) - blend / 2)) / blend;
      var s = t * t * (3 - 2 * t);
      return heights[k - 1] + (heights[k] - heights[k - 1]) * s;
    }
    var i = Math.floor((x - TICK_L) / yearWidth);
    return heights[Math.max(0, Math.min(heights.length - 1, i))];
  }

  function shapeFor(heights) {
    var d = "M" + AXIS_L + " " + BASE;
    for (var x = AXIS_L; x <= AXIS_R + 0.001; x += 0.4) {
      d += "L" + x.toFixed(2) + " " + (BASE - heightAt(heights, Math.min(x, AXIS_R))).toFixed(2);
    }
    return d + "L" + AXIS_R + " " + BASE + "Z";
  }

  var defs = el("defs", {}, svg);
  var grad = el("linearGradient", { id: "tl-fill", gradientUnits: "userSpaceOnUse", x1: AXIS_L, y1: 0, x2: AXIS_R, y2: 0 }, defs);
  [[0, 0], [0.094, 0.11], [0.905, 0.11], [1, 0]].forEach(function (stop) {
    el("stop", { offset: stop[0], "stop-color": "#fff", "stop-opacity": stop[1] }, grad);
  });
  var hatch = el("pattern", { id: "tl-hatch", patternUnits: "userSpaceOnUse", width: 1.11, height: 10, patternTransform: "rotate(30)" }, defs);
  el("line", { x1: 0.3, y1: 0, x2: 0.3, y2: 10, stroke: "#fff", "stroke-opacity": 0.31, "stroke-width": 0.265 }, hatch);
  var clip = el("clipPath", { id: "tl-clip" }, defs);
  var clipShape = el("path", {}, clip);
  var areaShape = el("path", { class: "tl-area" }, svg);

  var shownHeights = yearHeights();
  function drawShape(heights) {
    var d = shapeFor(heights);
    areaShape.setAttribute("d", d);
    clipShape.setAttribute("d", d);
  }
  drawShape(shownHeights);

  // When the tags change, the graph reshapes over a quarter second
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var morph = null;
  function reshapeGraph(allTime) {
    var from = shownHeights.slice();
    var to = yearHeights(allTime);
    var began = performance.now();
    var length = reduceMotion.matches ? 0 : 280;
    cancelAnimationFrame(morph);
    (function frame(now) {
      var t = length ? Math.min(1, (now - began) / length) : 1;
      var ease = 1 - Math.pow(1 - t, 3);
      shownHeights = from.map(function (h, i) { return h + (to[i] - h) * ease; });
      drawShape(shownHeights);
      if (t < 1) morph = requestAnimationFrame(frame);
    })(began);
  }
  var hatchRect = el("rect", { class: "tl-hatch", y: HANDLE_TOP - 5, height: BASE - HANDLE_TOP + 5, "clip-path": "url(#tl-clip)" }, svg);
  el("path", { class: "tl-axis", d: "M" + AXIS_L + " " + BASE + "H" + AXIS_R }, svg);

  var labelEvery = Math.max(1, Math.ceil(17 / yearWidth));
  for (var k = 0; k < tickCount; k++) {
    el("path", { class: "tl-tick", d: "M" + tickX(k) + " " + BASE + "V" + (BASE + 1.87) }, svg);
    if (k % labelEvery === 0) {
      el("text", { class: "tl-label", x: tickX(k), y: 96.88 }, svg).textContent = firstYear + k;
    }
  }

  function makeHandle(side) {
    var g = el("g", { class: "tl-handle", tabindex: 0, role: "slider" }, svg);
    var flagX = side === "start" ? -3.62 : 0;
    el("rect", { class: "tl-hit", x: -3, y: HANDLE_TOP - 2, width: 6, height: BASE - HANDLE_TOP + 4 }, g);
    el("rect", { class: "tl-ring", x: flagX - 0.8, y: HANDLE_TOP - 0.8, width: 3.62 + 1.6, height: 1.47 + 1.6, rx: 0.6 }, g);
    el("line", { x1: 0, y1: HANDLE_TOP, x2: 0, y2: BASE }, g);
    el("rect", { class: "tl-flag", x: flagX, y: HANDLE_TOP, width: 3.62, height: 1.47 }, g);
    g.setAttribute("aria-label", side === "start" ? "Start year" : "End year");
    g.setAttribute("aria-valuemin", firstYear);
    g.setAttribute("aria-valuemax", lastYear + 1);
    return g;
  }
  var startHandle = makeHandle("start");
  var endHandle = makeHandle("end");

  function drawRange() {
    startHandle.setAttribute("transform", "translate(" + tickX(startTick) + " 0)");
    endHandle.setAttribute("transform", "translate(" + tickX(endTick) + " 0)");
    hatchRect.setAttribute("x", tickX(startTick));
    hatchRect.setAttribute("width", tickX(endTick) - tickX(startTick));
    startHandle.setAttribute("aria-valuenow", firstYear + startTick);
    startHandle.setAttribute("aria-valuetext", "from " + (firstYear + startTick));
    endHandle.setAttribute("aria-valuenow", firstYear + endTick);
    endHandle.setAttribute("aria-valuetext", "through " + (firstYear + endTick - 1));
  }

  function setRange(which, tick) {
    if (which === "start") tick = Math.max(0, Math.min(endTick - 1, tick));
    else tick = Math.max(startTick + 1, Math.min(tickCount - 1, tick));
    if (which === "start" && tick !== startTick) startTick = tick;
    else if (which === "end" && tick !== endTick) endTick = tick;
    else return;
    drawRange();
    showProjects();
    saveFilters();
  }

  // Drag a handle by grabbing it
  function svgX(e) {
    var pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse()).x;
  }
  function nearestTick(x) { return Math.round((x - TICK_L) / yearWidth); }

  var dragging = null;
  var lastDown = 0;
  var lastUp = 0;
  var before = null;          // the range before a possible double click
  svg.addEventListener("pointerdown", function (e) {
    var now = performance.now();
    if (now - lastDown > 450) before = [startTick, endTick];
    lastDown = now;
    // only grabbing a handle moves it; clicking the graph itself doesn't
    var onHandle = e.target.closest(".tl-handle");
    if (!onHandle) return;
    dragging = onHandle === startHandle ? "start" : "end";
    svg.setPointerCapture(e.pointerId);
    svg.classList.add("dragging");
    e.preventDefault();
  });
  svg.addEventListener("pointermove", function (e) {
    if (dragging) setRange(dragging, nearestTick(svgX(e)));
  });
  function stopDrag() {
    dragging = null;
    svg.classList.remove("dragging");
  }
  svg.addEventListener("pointerup", function (e) {
    stopDrag();
    var now = performance.now();
    if (now - lastUp < 400 && window.Timeline && before) {
      // a double click: put the handles back where they were, then open
      startTick = before[0];
      endTick = before[1];
      drawRange();
      showProjects();
      saveFilters();
      lastUp = 0;
      window.Timeline.open();
      return;
    }
    lastUp = now;
  });
  svg.addEventListener("pointercancel", stopDrag);

  // Keyboard: arrow keys move a focused handle by one year
  [startHandle, endHandle].forEach(function (handle) {
    var which = handle === startHandle ? "start" : "end";
    handle.addEventListener("keydown", function (e) {
      var now = which === "start" ? startTick : endTick;
      var to = null;
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = now - 1;
      if (e.key === "ArrowRight" || e.key === "ArrowUp") to = now + 1;
      if (e.key === "Home") to = 0;
      if (e.key === "End") to = tickCount - 1;
      if (to === null) return;
      e.preventDefault();
      setRange(which, to);
    });
  });

  // What the project timeline (js/timeline.js) needs from this page
  window.ProjectsGraph = {
    projects: projects, firstYear: firstYear, lastYear: lastYear, tickCount: tickCount,
    tickX: tickX, yearWidth: yearWidth, AXIS_L: AXIS_L, AXIS_R: AXIS_R, TICK_L: TICK_L,
    BASE: BASE, TALLEST: TALLEST, HANDLE_TOP: HANDLE_TOP, labelEvery: Math.max(1, Math.ceil(17 / yearWidth)),
    heightAt: heightAt, svg: svg,
    showAllTime: function () { reshapeGraph(true); },
    showFiltered: function () { reshapeGraph(false); }
  };

  /* ------------------------------------------------------------
     Tags: selected ones turn white and jump to the front
     ------------------------------------------------------------ */
  var tagsBox = document.getElementById("tags");
  var tagButtons = {};

  TAGS.forEach(function (tag) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "tag";
    b.textContent = tag;
    b.addEventListener("click", function () {
      var at = selectedTags.indexOf(tag);
      if (at > -1) selectedTags.splice(at, 1);
      else selectedTags.unshift(tag);
      drawTags();
      reshapeGraph();
      showProjects();
      saveFilters();
    });
    tagButtons[tag] = b;
  });

  function drawTags() {
    var order = selectedTags.concat(TAGS.filter(function (t) { return selectedTags.indexOf(t) === -1; }));
    order.forEach(function (tag) {
      var b = tagButtons[tag];
      b.setAttribute("aria-pressed", String(selectedTags.indexOf(tag) > -1));
      tagsBox.appendChild(b);   // appending an existing button moves it
    });
  }

  /* ------------------------------------------------------------
     Project grid
     ------------------------------------------------------------ */
  var grid = document.getElementById("grid");
  var scroller = document.getElementById("grid-scroll");
  var empty = document.getElementById("empty");
  var entered = false;
  var TITLE_TILE_SHAPE = 1.5;   // width / height of tiles that show a title instead of a picture

  /* Every tile has its cover's own shape (nothing is cropped), so the
     layout needs each picture's size. That's known as soon as the start
     of the file arrives; p.sized resolves then (or if it fails). */
  function whenSized(img, done) {
    var began = performance.now();
    (function check() {
      if (img.naturalWidth) done(img.naturalWidth / img.naturalHeight);
      else if (img.dataset.failed || performance.now() - began > 4000) done(null);
      else requestAnimationFrame(check);
    })();
  }

  projects.forEach(function (p, i) {
    var li = document.createElement("div");
    var a = document.createElement("a");
    var img = document.createElement("img");
    var title = document.createElement("span");
    li.className = "tile-item";
    li.setAttribute("role", "listitem");
    p.shape = TITLE_TILE_SHAPE;
    a.className = "tile";
    a.href = p.data.href;
    a.setAttribute("data-transition", "project");
    a.setAttribute("data-expand", "");
    title.className = "tile-title";
    title.textContent = p.data.hover || p.data.title;   // shown on hover

    // No picture (or it won't load): the tile shows the title instead
    function titleTile() {
      img.dataset.failed = "1";
      if (img.parentNode) img.remove();
      p.shape = TITLE_TILE_SHAPE;
      a.style.setProperty("--a", p.shape);
      a.classList.add("text-tile");
      a.removeAttribute("data-expand");
      var name = document.createElement("span");
      name.className = "tile-name";
      name.textContent = p.data.title;
      a.insertBefore(name, title);
    }
    a.appendChild(title);
    a.style.setProperty("--a", p.shape);
    if (p.data.cover) {
      img.alt = "";
      img.decoding = "async";
      // the small tile copy first; if there isn't one, the full picture; if
      // that's missing too, the title
      img.addEventListener("error", function () {
        if (p.data.tile && img.getAttribute("src") === p.data.tile) {
          window.Content.note(p.data.folder + ": no small tile copy yet, so the tile loads the full picture (send me the folder and I'll make one).");
          img.src = p.data.cover;
        } else {
          titleTile();
        }
      });
      img.src = p.data.tile || p.data.cover;
      a.insertBefore(img, title);
      p.sized = new Promise(function (resolve) {
        whenSized(img, function (shape) {
          if (shape) { p.shape = shape; a.style.setProperty("--a", shape); }
          resolve();
        });
      });
    } else {
      titleTile();
      p.sized = Promise.resolve();
    }
    li.appendChild(a);
    p.item = li;
  });

  // Lay the tiles out once the picture sizes are in (or after a short wait)
  var sizesKnown = Promise.race([
    Promise.all(projects.map(function (p) { return p.sized; })),
    new Promise(function (r) { setTimeout(r, 1500); })
  ]);
  var laidOut = false;
  var shownNow = [];

  // 3 columns, or 2 on phones and whenever 3 would make tiles narrower than
  // MIN_TILE pixels. Each tile goes into whichever column is shortest, so
  // the order still reads left to right.
  var MIN_TILE = 210;
  var phone = window.matchMedia("(max-width: 720px), (max-aspect-ratio: 1/1)");
  var columns = 0;
  function columnCount() {
    if (phone.matches) return 2;
    var gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
    var width = parseFloat(getComputedStyle(grid).width);   // without the padding
    return (width - 2 * gap) / 3 >= MIN_TILE ? 3 : 2;
  }
  function layout() {
    var count = columnCount();
    columns = count;
    var cols = [];
    var heights = [];
    grid.textContent = "";
    for (var c = 0; c < count; c++) {
      var col = document.createElement("div");
      col.className = "grid-col";
      col.setAttribute("role", "presentation");
      grid.appendChild(col);
      cols.push(col);
      heights.push(0);
    }
    shownNow.forEach(function (p) {
      var k = heights.indexOf(Math.min.apply(null, heights));
      cols[k].appendChild(p.item);
      heights[k] += 1 / p.shape + 0.1;     // tile height for a column 1 wide, plus the gap
    });
    if (scrollbar) scrollbar.update();
  }
  phone.addEventListener("change", function () { if (laidOut) layout(); });
  window.addEventListener("resize", function () {
    if (laidOut && columnCount() !== columns) layout();
  });

  var found = document.getElementById("found");

  function showProjects() {
    var shown = projects.filter(matches);
    shown.forEach(function (p) { if (entered) p.item.classList.add("in"); });
    shownNow = shown;
    if (laidOut) layout();
    empty.hidden = shown.length > 0;
    found.textContent = shown.length + (shown.length === 1 ? " project found" : " projects found");
    scroller.scrollTop = 0;
    if (scrollbar) scrollbar.update();
  }

  /* ------------------------------------------------------------
     Scrollbar (js/scrollbar.js) and where you'd scrolled to
     ------------------------------------------------------------ */
  var scrollbar = null;

  // Clicking into a project remembers how far down the grid you were
  document.addEventListener("page:leave", function () {
    try { sessionStorage.setItem("rv-grid-scroll", String(scroller.scrollTop)); } catch (e) {}
  });

  // Scrolling over the scrollbar or the corner button still scrolls the grid
  document.querySelector(".grid-area").addEventListener("wheel", function (e) {
    if (scroller.contains(e.target) || e.ctrlKey) return;
    if (getComputedStyle(scroller).overflowY === "visible") return;
    scroller.scrollTop += e.deltaY;
    e.preventDefault();
  }, { passive: false });

  /* ------------------------------------------------------------
     Start
     ------------------------------------------------------------ */
  drawRange();
  drawTags();
  shownHeights = yearHeights();
  drawShape(shownHeights);
  showProjects();
  scrollbar = window.Scrollbar(scroller, document.getElementById("scrollbar"));

  document.dispatchEvent(new CustomEvent("graph:ready"));

  var backFromProject = root.getAttribute("data-from") === "project";
  var placed = sizesKnown.then(function () {
    laidOut = true;
    layout();
    if (backFromProject) {
      var y = 0;
      try { y = parseFloat(sessionStorage.getItem("rv-grid-scroll")) || 0; } catch (e) {}
      scroller.scrollTop = y;
      scrollbar.update();
    }
  });

  // Entrance: title, then tiles one by one, then the filters.
  // Coming back from a project, everything simply fades back in together.
  function tilesIn(quick) {
    placed.then(function () {
      entered = true;
      var items = shownNow.map(function (p) { return p.item; });
      items.forEach(function (li, i) {
        setTimeout(function () { li.classList.add("in"); }, quick ? 0 : Math.min(i, 8) * 90);
      });
      projects.forEach(function (p) {
        if (items.indexOf(p.item) === -1) p.item.classList.add("in");
      });
    });
  }

  if (backFromProject) {
    window.PageTransition.start([
      { at: 0, step: 1 },
      { at: 100, step: 2, run: function () { tilesIn(true); } },
      { at: 200, step: 3 }
    ]);
    return;
  }
  var visibleTiles = Math.min(shownNow.length, 7);
  // Coming from home, the tiles start sooner so they slide in with the divider
  var tilesAt = root.classList.contains("arrived") ? 120 : 250;

  window.PageTransition.start([
    { at: 0, step: 1 },
    { at: tilesAt, step: 2, run: function () { tilesIn(false); } },
    { at: tilesAt + visibleTiles * 90 + 400, step: 3 }
  ]);
  }
})();
