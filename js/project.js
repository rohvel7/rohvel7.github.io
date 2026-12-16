(function () {
  "use strict";

  var root = document.documentElement;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var GROW_MS = reduce ? 0 : 800;   // same as the divider's slide
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  var folder = new URLSearchParams(location.search).get("p");
  var titleEl = document.getElementById("title");
  var tagsEl = document.getElementById("tags");
  var textEl = document.getElementById("text");
  var mediaEl = document.getElementById("media");

  if (!folder) { notFound(); return; }
  window.Content.loadProject(folder).then(function (project) {
    try { render(project); } catch (e) { console.error(e); window.Content.note(folder + ": something went wrong showing this project (" + e.message + ")"); }
  }, notFound);

  function notFound() {
    document.title = "Project not found · Rohit Velankar";
    titleEl.textContent = "project not found";
    textEl.innerHTML = "<p>there's no project at this address (yet).</p>";
    if (folder && local) window.Content.note('there\'s no projects/' + folder + '/project.txt');
    dropClone();
    window.PageTransition.start([{ at: 0, step: 1 }, { at: 200, step: 2 }, { at: 400, step: 3 }]);
  }

  /* ------------------------------------------------------------
     Build the page from project.txt
     ------------------------------------------------------------ */
  function render(project) {
    document.title = project.title + " · Rohit Velankar";
    titleEl.textContent = project.title;
    fitTitle();

    project.tags.forEach(function (tag) {
      var li = document.createElement("li");
      li.className = "tag-static";
      li.textContent = tag;
      tagsEl.appendChild(li);
    });

    document.getElementById("date").textContent = project.dateText;

    project.paragraphs.forEach(function (p) {
      var el = document.createElement("p");
      el.innerHTML = window.Content.inline(p);
      textEl.appendChild(el);
    });

    // The cover always comes first, full width. Then the rows from == media ==.
    var heroRow = project.hero.src && !project.hero.inSlideshow ? makeRow([project.hero], true) : null;
    var rows = project.rows.map(function (items) { return makeRow(items, false); });
    if (heroRow) mediaEl.appendChild(heroRow);
    rows.forEach(function (r) { mediaEl.appendChild(r); });

    window.Scrollbar(document.getElementById("info-scroll"), document.getElementById("info-bar"));
    window.Scrollbar(document.getElementById("media-scroll"), document.getElementById("media-bar"));

    // Fade in in order of importance: big picture, title, tags, text,
    // then the other pictures one row at a time
    function rowsIn(start) {
      rows.forEach(function (r, i) {
        setTimeout(function () { r.classList.add("in"); }, reduce ? 0 : start + i * 180);
      });
    }

    var clone = window.expandClone;
    if (clone && heroRow) {
      heroRow.classList.add("in", "wait");
      grow(clone, heroRow).then(function () {
        heroRow.classList.remove("wait");
        requestAnimationFrame(dropClone);
      });
      window.PageTransition.start([
        { at: 150, step: 1 },
        { at: 400, step: 2 },
        { at: 650, step: 3 },
        { at: 0, run: function () { rowsIn(1000); } }
      ], { manual: true });
    } else {
      dropClone();
      window.PageTransition.start([
        { at: 0, run: function () { if (heroRow) heroRow.classList.add("in"); } },
        { at: 300, step: 1 },
        { at: 550, step: 2 },
        { at: 800, step: 3 },
        { at: 0, run: function () { rowsIn(1100); } }
      ]);
    }
  }

  // Long titles: shrink a little rather than run on for many lines
  function fitTitle() {
    [17.64, 14.5, 12].some(function (size) {
      root.style.setProperty("--title-size", size);
      var lineH = parseFloat(getComputedStyle(titleEl).lineHeight);
      return titleEl.scrollHeight / lineH <= 3.2;
    });
  }

  function makeRow(items, isHero) {
    var row = document.createElement("div");
    row.className = "media-row" + (isHero ? " hero" : "") + (items.length === 1 ? " single" : "");
    items.forEach(function (item) {
      row.appendChild(item.type === "slideshow" ? makeSlideshow(item) : makeItem(item, isHero));
    });
    return row;
  }

  /* ------------------------------------------------------------
     Slideshow: one frame, arrows, dots, the caption follows along.
     The frame takes the first slide's shape; other slides fit inside
     it without being cropped.
     ------------------------------------------------------------ */
  var ARROW = '<svg viewBox="0 0 3.6 1.8" aria-hidden="true"><path d="M0.1 0.9H3.45M2.66 0.11L3.45 0.9L2.66 1.69"/></svg>';

  function makeSlideshow(deck) {
    var fig = document.createElement("figure");
    fig.className = "media-item slideshow";
    fig.style.setProperty("--a", 1.5);
    var box = document.createElement("div");
    box.className = "media-box";
    box.tabIndex = 0;
    box.setAttribute("role", "group");
    box.setAttribute("aria-roledescription", "slideshow");
    box.setAttribute("aria-label", "slideshow, use the arrow keys");
    fig.appendChild(box);

    var slides = deck.slides.map(function (item, i) {
      var slide = makeItem(item, false);          // reuse the normal item, then take its picture
      var inner = slide.querySelector(".media-box").firstChild;
      var wrap = document.createElement("div");
      wrap.className = "slide" + (i === 0 ? " on" : "");
      if (inner) wrap.appendChild(inner);
      box.appendChild(wrap);
      if (i === 0 && inner && inner.tagName === "IMG") {
        inner.addEventListener("load", function () { fig.style.setProperty("--a", inner.naturalWidth / inner.naturalHeight); });
      } else if (i === 0 && item.aspect) {
        fig.style.setProperty("--a", item.aspect);
      }
      return { el: wrap, caption: item.caption };
    });

    var cap = document.createElement("figcaption");
    cap.className = "media-caption";
    var controls = document.createElement("div");
    controls.className = "slide-controls";
    var prev = document.createElement("button");
    var next = document.createElement("button");
    prev.type = next.type = "button";
    prev.className = "slide-arrow prev";
    next.className = "slide-arrow next";
    prev.setAttribute("aria-label", "previous");
    next.setAttribute("aria-label", "next");
    prev.innerHTML = next.innerHTML = ARROW;
    var dots = document.createElement("div");
    dots.className = "slide-dots";
    var dotEls = slides.map(function (s, i) {
      var d = document.createElement("button");
      d.type = "button";
      d.className = "slide-dot";
      d.setAttribute("aria-label", "slide " + (i + 1));
      d.addEventListener("click", function () { go(i); });
      dots.appendChild(d);
      return d;
    });
    controls.appendChild(prev);
    controls.appendChild(dots);
    controls.appendChild(next);
    fig.appendChild(controls);
    fig.appendChild(cap);
    if (slides.length < 2) controls.hidden = true;

    var current = 0;
    function go(i) {
      current = (i + slides.length) % slides.length;
      slides.forEach(function (s, k) { s.el.classList.toggle("on", k === current); });
      dotEls.forEach(function (d, k) {
        if (k === current) d.setAttribute("aria-current", "true");
        else d.removeAttribute("aria-current");
      });
      cap.innerHTML = slides[current].caption ? window.Content.inline(slides[current].caption) : "";
      cap.hidden = !slides[current].caption;
    }
    prev.addEventListener("click", function () { go(current - 1); });
    next.addEventListener("click", function () { go(current + 1); });
    box.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") { e.preventDefault(); go(current - 1); }
      if (e.key === "ArrowRight") { e.preventDefault(); go(current + 1); }
    });
    // swipe on touch screens
    var startX = null;
    box.addEventListener("pointerdown", function (e) { if (e.pointerType !== "mouse") startX = e.clientX; });
    box.addEventListener("pointerup", function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX;
      startX = null;
      if (dx < -40) go(current + 1);
      if (dx > 40) go(current - 1);
    });
    go(0);
    return fig;
  }

  function makeItem(item, isHero) {
    var fig = document.createElement("figure");
    fig.className = "media-item";
    if (item.aspect) fig.style.setProperty("--a", item.aspect);
    var box = document.createElement("div");
    box.className = "media-box" + (item.type === "pdf" ? " pdf" : "");
    fig.appendChild(box);

    function missing() {
      box.innerHTML = "";
      var msg = document.createElement("div");
      msg.className = "media-missing";
      msg.textContent = local ? "couldn't find " + item.file : "";
      box.appendChild(msg);
    }

    if (item.type === "image") {
      var img = document.createElement("img");
      img.alt = item.caption ? item.caption.replace(/\*+|\[|\]\([^)]*\)/g, "") : "";
      img.decoding = "async";
      if (!isHero) img.loading = "lazy";
      img.addEventListener("load", function () {
        fig.style.setProperty("--a", img.naturalWidth / img.naturalHeight);
      });
      img.addEventListener("error", missing);
      img.src = item.src;
      box.appendChild(img);
    } else if (item.type === "video") {
      var video = document.createElement("video");
      video.controls = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.addEventListener("loadedmetadata", function () {
        if (video.videoWidth) fig.style.setProperty("--a", video.videoWidth / video.videoHeight);
      });
      video.addEventListener("error", missing);
      video.src = item.src;
      box.appendChild(video);
    } else if (item.type === "embed") {
      var frame = document.createElement("iframe");
      frame.src = item.src;
      frame.title = item.caption || "video";
      frame.loading = "lazy";
      frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      box.appendChild(frame);
    } else if (item.type === "pdf") {
      var pdf = document.createElement("iframe");
      pdf.src = item.src + "#view=FitH";
      pdf.title = item.caption || item.file;
      pdf.loading = "lazy";
      box.appendChild(pdf);
      if (local) fetch(item.src, { method: "HEAD" }).then(function (r) { if (!r.ok) missing(); }).catch(function () {});
    }

    if (item.caption || item.type === "pdf") {
      var cap = document.createElement("figcaption");
      cap.className = "media-caption";
      cap.innerHTML = item.caption ? window.Content.inline(item.caption) : "";
      if (item.type === "pdf") {
        // phones can't always show PDFs inside a page, so offer the file itself
        var open = document.createElement("a");
        open.className = "open-link";
        open.href = item.src;
        open.target = "_blank";
        open.rel = "noopener";
        open.textContent = (item.caption ? " · " : "") + "open pdf ↗";
        cap.appendChild(open);
      }
      fig.appendChild(cap);
    }
    return fig;
  }

  /* ------------------------------------------------------------
     The clicked tile's picture grows into the big picture, while the
     divider slides over and the title starts fading in
     ------------------------------------------------------------ */
  function grow(clone, heroRow) {
    var img = heroRow.querySelector("img");
    var loaded = img.complete ? Promise.resolve() : new Promise(function (r) {
      img.addEventListener("load", r);
      img.addEventListener("error", r);
      setTimeout(r, 1500);
    });
    return loaded.then(function () {
      // the big picture's shape is only known once it has loaded
      if (img.naturalWidth) heroRow.firstChild.style.setProperty("--a", img.naturalWidth / img.naturalHeight);
      var box = heroRow.querySelector(".media-box").getBoundingClientRect();
      var radius = getComputedStyle(heroRow.querySelector(".media-box")).borderTopLeftRadius;
      var from = clone.getBoundingClientRect();
      window.PageTransition.release();
      if (!clone.animate || !GROW_MS) return;
      var anim = clone.animate([
        { left: from.left + "px", top: from.top + "px", width: from.width + "px", height: from.height + "px", borderRadius: clone.style.borderRadius },
        { left: box.left + "px", top: box.top + "px", width: box.width + "px", height: box.height + "px", borderRadius: radius }
      ], { duration: GROW_MS, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" });
      return anim.finished;
    });
  }

  function dropClone() {
    if (window.expandClone) window.expandClone.remove();
    window.expandClone = null;
  }

  // Scrolling over the corner button still scrolls the pictures
  document.querySelector(".media-panel").addEventListener("wheel", function (e) {
    var scroller = document.getElementById("media-scroll");
    if (scroller.contains(e.target) || e.ctrlKey) return;
    if (getComputedStyle(scroller).overflowY === "visible") return;
    scroller.scrollTop += e.deltaY;
    e.preventDefault();
  }, { passive: false });
})();
