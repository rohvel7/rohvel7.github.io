/* ============================================================
   Page transitions shared by every page.
   ------------------------------------------------------------
   Leaving: the content fades out and drifts the way the divider is
   about to go (the divider and the corner button stay). A clicked
   project tile/card leaves a copy of its picture on screen, which
   then grows into the project page's big image.
   Arriving from another page: the divider slides over from where it
   was, the corner button stretches to its new width, and the new
   content rides in alongside the divider while it fades in step by
   step. (arrive.js sets the starting positions.)
   ============================================================ */
(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var LEAVE_MS = reduce ? 0 : 260;
  var here = root.getAttribute("data-page");
  var BAR = window.SITE.BAR;

  function fontsReady() {
    var wait = new Promise(function (r) { setTimeout(r, 400); });
    return document.fonts ? Promise.race([document.fonts.ready, wait]) : wait;
  }

  // Let the divider (and the content riding with it) go
  function release() {
    if (!root.classList.contains("hold-rule")) return;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        root.classList.remove("hold-rule");
        root.classList.add("go");
      });
    });
  }

  window.PageTransition = {
    release: release,

    /* sequence: [{ at: ms, step: n, run: fn }, ...]
       step n adds class "s<n>" to <html>, revealing [data-step="n"].
       options.manual: don't let the divider go yet (the page calls
       PageTransition.release() itself). */
    start: function (sequence, options) {
      var ready = root.classList.contains("arrived") ? Promise.resolve() : fontsReady();
      ready.then(function () {
        if (!(options && options.manual)) release();
        sequence.forEach(function (item) {
          setTimeout(function () {
            if (item.step) root.classList.add("s" + item.step);
            if (item.run) item.run();
          }, reduce ? 0 : item.at);
        });
      });
    }
  };

  // Copy of a clicked tile's picture that stays put while the page fades
  function leaveCopyOf(link) {
    var img = link.querySelector("img");
    var stage = document.querySelector(".stage");
    if (!img || !stage || window.SITE.phoneLayout()) return;
    var s = stage.getBoundingClientRect();
    var r = img.getBoundingClientRect();
    var u = s.width / 381;
    var radius = parseFloat(getComputedStyle(link).borderTopLeftRadius) || 0;
    try {
      sessionStorage.setItem("rv-expand", JSON.stringify({
        src: img.currentSrc || img.src,
        x: (r.left - s.left) / u, y: (r.top - s.top) / u,
        w: r.width / u, h: r.height / u, r: radius / u
      }));
    } catch (e) { return; }
    var box = document.createElement("div");
    box.className = "expand-clone";
    box.style.cssText = "left:" + r.left + "px;top:" + r.top + "px;width:" + r.width + "px;height:" + r.height + "px;border-radius:" + radius + "px";
    var copy = new Image();
    copy.alt = "";
    copy.src = img.currentSrc || img.src;
    box.appendChild(copy);
    document.body.appendChild(box);
  }

  function fromReferrer(page) {
    try {
      var ref = new URL(document.referrer);
      return ref.origin === location.origin && /all-projects\.html$/.test(ref.pathname) && page === "projects";
    } catch (e) { return false; }
  }

  document.addEventListener("click", function (e) {
    var link = e.target.closest("a[data-transition]");
    if (!link || e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // new tab etc.
    e.preventDefault();

    var dest = link.getAttribute("data-transition");
    try { sessionStorage.setItem("rv-from", here); } catch (err) {}
    if (BAR[dest] != null) root.style.setProperty("--leave-dir", BAR[dest] < BAR[here] ? -1 : 1);
    if (link.hasAttribute("data-expand")) leaveCopyOf(link);
    document.dispatchEvent(new CustomEvent("page:leave"));
    root.classList.add("leaving");

    setTimeout(function () {
      // "return to projects": go back if that's where we came from, so the
      // projects page comes back exactly as it was
      if (link.hasAttribute("data-back") && fromReferrer(dest) && history.length > 1) history.back();
      else window.location.href = link.href;
    }, LEAVE_MS);
  });

  /* Coming back with the back button can restore a page exactly as it
     was when you left it (faded out). Fade it back in, and slide the
     divider over from the page you just came from. */
  window.addEventListener("pageshow", function (e) {
    if (!e.persisted) return;
    document.querySelectorAll(".expand-clone").forEach(function (c) { c.remove(); });
    var from = null;
    try { from = sessionStorage.getItem("rv-from"); sessionStorage.removeItem("rv-from"); } catch (err) {}
    if (from && from !== here && BAR[from] != null && BAR[here] != null) {
      root.style.setProperty("--rule-from", (BAR[from] - BAR[here]).toFixed(2));
      root.style.setProperty("--pill-from", window.SITE.PILL[from]);
      root.classList.add("snap", "hold-rule");
      void root.offsetHeight;
      root.classList.remove("snap");
      root.classList.remove("go");
      release();
    }
    root.classList.remove("leaving");
  });
})();
