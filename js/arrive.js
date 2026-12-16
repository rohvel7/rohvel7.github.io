/* ============================================================
   Runs before each page is drawn (it's loaded without "defer").
   Hides content for the entrance animation and, when you came from
   another page of the site, notes where the divider line and the
   corner button were so they can slide over from there.
   ============================================================ */
(function () {
  "use strict";
  var d = document.documentElement;

  // Where the divider sits on each page and how wide the corner
  // button is there (design units)
  var BAR = { home: 150.11, projects: 115.55, project: 141.66 };
  var PILL = { home: 59.13, projects: 59.13, project: 78.18 };
  window.SITE = { BAR: BAR, PILL: PILL };

  var here = d.getAttribute("data-page");
  d.className += " js";

  var from = null;
  try {
    from = sessionStorage.getItem("rv-from");
    sessionStorage.removeItem("rv-from");
  } catch (e) {}

  if (from && from !== here && BAR[from] != null && BAR[here] != null) {
    d.className += " arrived hold-rule";
    d.setAttribute("data-from", from);
    d.style.setProperty("--rule-from", (BAR[from] - BAR[here]).toFixed(2));
    d.style.setProperty("--pill-from", PILL[from]);
  }

  function phoneLayout() {
    return window.innerWidth <= 720 || window.innerWidth <= window.innerHeight;
  }
  window.SITE.phoneLayout = phoneLayout;

  /* Project pages: if you clicked a tile or card, put a copy of its
     picture exactly where it was, so it can grow into place
     (project.js does the growing). Called at the top of <body>. */
  window.placeExpandClone = function () {
    var raw = null;
    try { raw = sessionStorage.getItem("rv-expand"); sessionStorage.removeItem("rv-expand"); } catch (e) {}
    if (!raw || phoneLayout()) return;
    var at = JSON.parse(raw);
    var w = window.innerWidth;
    var h = window.innerHeight;
    var u = Math.min(w / 381, h / 230.16);
    var left = (w - 381 * u) / 2;
    var top = (h - 230.16 * u) / 2;
    var box = document.createElement("div");
    box.className = "expand-clone";
    box.style.left = left + at.x * u + "px";
    box.style.top = top + at.y * u + "px";
    box.style.width = at.w * u + "px";
    box.style.height = at.h * u + "px";
    box.style.borderRadius = at.r * u + "px";
    var img = new Image();
    img.alt = "";
    img.src = at.src;
    box.appendChild(img);
    document.body.appendChild(box);
    window.expandClone = box;
  };
})();
