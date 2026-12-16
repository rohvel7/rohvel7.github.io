(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ------------------------------------------------------------
     links / documents: pills spring out from behind the button
     ------------------------------------------------------------ */
  var menuRows = Array.prototype.slice.call(document.querySelectorAll("[data-menu]"));

  // Each pill starts tucked behind its button. This measures how far
  // each one has to travel (offsetLeft ignores transforms, so it reads
  // the pill's final spot even while it's hidden).
  function measurePills() {
    menuRows.forEach(function (row) {
      var btn = row.querySelector(".nav-btn");
      var btnCenter = btn.offsetLeft + btn.offsetWidth / 2;
      row.querySelectorAll(".pill").forEach(function (pill, i) {
        var pillCenter = pill.offsetLeft + pill.offsetWidth / 2;
        pill.style.setProperty("--from", (btnCenter - pillCenter) + "px");
        pill.style.setProperty("--i", i);
      });
    });
  }

  function setMenu(row, open) {
    var btn = row.querySelector(".nav-btn");
    var pills = row.querySelector(".pills");
    btn.setAttribute("aria-expanded", String(open));
    row.classList.toggle("is-open", open);
    pills.inert = !open;
  }

  menuRows.forEach(function (row) {
    row.querySelector(".nav-btn").addEventListener("click", function () {
      setMenu(row, !row.classList.contains("is-open"));
    });
  });

  /* ------------------------------------------------------------
     about me: the whole block springs up, the text fades in
     ------------------------------------------------------------ */
  var aboutBtn = document.querySelector(".btn-about");
  var aboutText = document.getElementById("about");
  var moreBtn = document.querySelector(".btn-more");
  var moreText = document.getElementById("more-about");
  var introCol = document.querySelector(".intro-col");
  var introBar = window.Scrollbar(introCol, document.getElementById("intro-bar"));
  var body = document.body;

  /* Scrolling the left side with the same soft spring as "about me"
     (on phones the whole page scrolls instead). Scrolling yourself
     during the glide stops it. */
  var glide = null;

  function leftScroller() {
    return window.SITE.phoneLayout() ? document.scrollingElement : introCol;
  }

  function springProgress(t) {             // t in seconds; matches --soft in style.css
    var zeta = 0.82, omega = 10.5;
    var wd = omega * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + (zeta * omega / wd) * Math.sin(wd * t));
  }

  function glideTo(target, then) {
    var el = leftScroller();
    if (glide) glide.stop();
    var from = el.scrollTop;
    var max = el.scrollHeight - el.clientHeight;
    target = Math.max(0, Math.min(max, target));
    if (reduceMotion.matches || Math.abs(target - from) < 1) {
      el.scrollTop = target;
      if (then) then();
      return;
    }
    var began = performance.now();
    var frame = null;
    var stopped = false;
    function stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      ["wheel", "touchstart", "keydown"].forEach(function (type) { window.removeEventListener(type, stop); });
      glide = null;
      if (then) then();
    }
    ["wheel", "touchstart", "keydown"].forEach(function (type) { window.addEventListener(type, stop, { passive: true }); });
    glide = { stop: stop };
    (function step(now) {
      var t = (now - began) / 1000;
      if (t >= 0.77) { el.scrollTop = target; stop(); return; }
      el.scrollTop = from + (target - from) * springProgress(t);
      frame = requestAnimationFrame(step);
    })(began);
  }

  // Where to scroll so the end of "more about me" sits at the bottom of the
  // screen, with the same margin the buttons have below them (16.84 units)
  function moreTarget() {
    var el = leftScroller();
    var u = parseFloat(getComputedStyle(document.querySelector(".name")).fontSize) / 17.64;   // one design unit
    var last = moreText.lastElementChild || moreText;
    var boxTop = el === introCol ? introCol.getBoundingClientRect().top : 0;
    var bottom = el.scrollTop + (last.getBoundingClientRect().bottom - boxTop);
    return bottom - el.clientHeight + 16.84 * u;
  }

  /* more about me: shows the extra sections, lets the left side scroll,
     and glides down to them. Closing it glides back to the top first. */
  function setMore(open, then) {
    moreBtn.setAttribute("aria-expanded", String(open));
    moreText.inert = !open;
    if (open) {
      body.classList.add("more-open");
      introBar.update();
      glideTo(moreTarget(), then);
      return;
    }
    glideTo(0, function () {
      body.classList.remove("more-open");
      introBar.update();
      if (then) then();
    });
  }

  moreBtn.addEventListener("click", function () {
    setMore(!body.classList.contains("more-open"));
  });

  // Closing "about me" closes "more about me" too
  function setAbout(open) {
    if (!open && body.classList.contains("more-open")) {
      setMore(false, function () { setAbout(false); });
      return;
    }
    aboutBtn.setAttribute("aria-expanded", String(open));
    body.classList.toggle("about-open", open);
    aboutText.inert = !open;
  }

  aboutBtn.addEventListener("click", function () {
    setAbout(!body.classList.contains("about-open"));
  });

  // Esc closes everything
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    menuRows.forEach(function (row) { setMenu(row, false); });
    setAbout(false);
  });

  measurePills();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measurePills);
  window.addEventListener("resize", measurePills);

  /* ------------------------------------------------------------
     Entrance: name, then subtitle, then featured projects, then
     the links / documents / about me buttons
     ------------------------------------------------------------ */
  // Coming back from all projects, the same order plays faster, so
  // the featured projects are already sliding in with the divider.
  var arriving = document.documentElement.classList.contains("arrived");
  window.PageTransition.start(arriving ? [
    { at: 0, step: 1 },
    { at: 200, step: 2 },
    { at: 400, step: 3 },
    { at: 950, step: 4 }
  ] : [
    { at: 0, step: 1 },
    { at: 450, step: 2 },
    { at: 950, step: 3 },
    { at: 1550, step: 4 }
  ]);

  /* ------------------------------------------------------------
     Featured projects: wheel, trackpad, swipe, arrow keys or dots.
     Moves one project at a time and loops forever.
     ------------------------------------------------------------ */
  var SLIDE_MS = 600;    // how long one slide takes

  var track = document.getElementById("track");
  var carousel = document.getElementById("carousel");
  var dotsBox = document.getElementById("dots");

  // Projects with "featured: yes" in their project.txt, newest first
  // (any with a number, like "featured: 1", go first in that order)
  window.Content.load().then(function (data) {
    var featured = data.projects.filter(function (p) { return p.featured !== null; });
    featured.sort(function (a, b) { return a.featured === b.featured ? 0 : a.featured - b.featured; });
    buildCarousel(featured);
  });

  function buildCarousel(projects) {
    var count = projects.length;

    function makeCard(project, isCopy) {
      var li = document.createElement("li");
      var a = document.createElement("a");
      var img = document.createElement("img");
      a.className = "card";
      a.href = project.href;
      a.setAttribute("data-transition", "project");
      a.setAttribute("data-expand", "");
      // No picture (or it won't load): the card shows the title instead
      function titleCard() {
        if (img.parentNode) img.remove();
        a.classList.add("text-tile");
        a.removeAttribute("data-expand");
        var name = document.createElement("span");
        name.className = "tile-name";
        name.textContent = project.title;
        a.appendChild(name);
      }
      if (project.cover) {
        img.alt = project.title;
        img.decoding = "async";
        img.draggable = false;
        img.addEventListener("error", titleCard);
        img.src = project.cover;
        a.appendChild(img);
      } else {
        titleCard();
      }
      li.appendChild(a);
      if (isCopy) {
        // copies exist only so the loop looks seamless
        li.setAttribute("aria-hidden", "true");
        a.tabIndex = -1;
      }
      return li;
    }

    if (!count) return;
    if (count === 1) {
      track.appendChild(makeCard(projects[0], false));
      return;   // one project: nothing to move
    }

    // Track order: [copy of last] [1 2 3 4 5] [copy of 1] [copy of 2].
    // Real project k sits at position k + 1. Sliding onto a copy and then
    // quietly jumping to the real one makes the loop look endless.
    track.appendChild(makeCard(projects[count - 1], true));
    var realCards = projects.map(function (p) {
      var li = makeCard(p, false);
      track.appendChild(li);
      return li.firstChild;
    });
    track.appendChild(makeCard(projects[0], true));
    track.appendChild(makeCard(projects[1], true));

    var dots = projects.map(function (project, k) {
      var dot = document.createElement("button");
      dot.type = "button";
      dot.className = "dot";
      dot.setAttribute("aria-label", "Show " + project.title);
      dot.addEventListener("click", function () { go(k + 1); });
      dotsBox.appendChild(dot);
      return dot;
    });

    var pos = 1;
    var settleTimer = null;

    function slideMs() { return reduceMotion.matches ? 0 : SLIDE_MS; }

    function render(animate) {
      track.style.transitionDuration = animate ? slideMs() + "ms" : "0ms";
      track.style.setProperty("--i", pos);
    }

    function realIndex(p) { return ((p - 1) % count + count) % count; }

    function setActive(k) {
      dots.forEach(function (dot, j) {
        if (j === k) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
    }

    function canGo(p) { return p >= 0 && p <= count + 2; }

    function go(p) {
      if (!canGo(p)) return;
      pos = p;
      render(true);
      setActive(realIndex(pos));
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, slideMs() + 40);
    }

    // After landing on a copy, jump to the real card (looks identical)
    function settle() {
      if (pos > count) pos -= count;
      else if (pos < 1) pos += count;
      else return;
      render(false);
      void track.offsetHeight;
    }

    /* Mouse wheel and trackpad: one notch or one swipe = one project.
       After a trackpad swipe, the trackpad keeps sending smaller and
       smaller "coasting" events. Those are ignored, but a new swipe
       (the events start getting bigger again) counts right away. */
    var lastWheel = 0;
    var lockUntil = 0;
    var locked = false;
    var travel = 0;
    var sizes = [];

    function average(list) {
      var sum = 0;
      for (var k = 0; k < list.length; k++) sum += list[k];
      return sum / list.length;
    }

    carousel.addEventListener("wheel", function (e) {
      if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;   // zooming or sideways
      e.preventDefault();

      var now = performance.now();
      var gap = now - lastWheel;
      lastWheel = now;
      var dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);

      if (gap > 150) {             // a pause means a brand-new gesture
        locked = false;
        travel = 0;
        sizes = [];
      }
      sizes.push(Math.abs(dy));
      if (sizes.length > 8) sizes.shift();

      if (now < lockUntil) return;   // still sliding

      if (locked) {
        var growing = sizes.length === 8 &&
          average(sizes.slice(4)) > average(sizes.slice(0, 4)) * 1.4 &&
          average(sizes.slice(4)) > 5;
        if (!growing) return;        // just coasting
        locked = false;
        travel = 0;
      }

      travel += dy;
      if (Math.abs(travel) >= 20) {
        go(pos + (travel > 0 ? 1 : -1));
        travel = 0;
        locked = true;
        lockUntil = now + Math.max(slideMs() - 150, 200);
        sizes = [];
      }
    }, { passive: false });

    /* Touch screens: the cards follow your finger, then snap to the
       next or previous project. */
    var startY = 0;
    var startTime = 0;
    var dragging = false;
    var dragged = false;
    var stepPx = 1;

    carousel.addEventListener("pointerdown", function (e) {
      if (e.pointerType === "mouse") return;
      dragging = true;
      dragged = false;
      startY = e.clientY;
      startTime = performance.now();
      stepPx = realCards[1].offsetTop - realCards[0].offsetTop;
      track.style.transitionDuration = "0ms";
    });

    carousel.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dy = e.clientY - startY;
      if (Math.abs(dy) > 8) dragged = true;
      dy = Math.max(-stepPx, Math.min(stepPx, dy));
      track.style.setProperty("--drag", dy + "px");
    });

    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      var dy = e.clientY - startY;
      var speed = dy / Math.max(1, performance.now() - startTime);   // px per ms
      track.style.setProperty("--drag", "0px");
      if (dy < -40 || speed < -0.4) go(pos + 1);
      else if (dy > 40 || speed > 0.4) go(pos - 1);
      else render(true);   // not far enough: slide back
    }
    carousel.addEventListener("pointerup", endDrag);
    carousel.addEventListener("pointercancel", endDrag);

    // A swipe shouldn't also count as tapping the card
    carousel.addEventListener("click", function (e) {
      if (dragged) {
        e.preventDefault();
        e.stopPropagation();
        dragged = false;
      }
    }, true);

    // Keyboard: arrow keys while a card has focus
    carousel.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); go(pos + 1); }
      if (e.key === "ArrowUp") { e.preventDefault(); go(pos - 1); }
    });

    // Tabbing to a card brings it into view
    track.addEventListener("focusin", function (e) {
      var k = realCards.indexOf(e.target.closest(".card"));
      if (k > -1 && realIndex(pos) !== k) go(k + 1);
    });

    // Browsers sometimes scroll a hidden-overflow box to show a focused
    // element; keep it pinned so the slide math stays right.
    carousel.addEventListener("scroll", function () { carousel.scrollTop = 0; });

    render(false);
    setActive(0);
  }
})();
