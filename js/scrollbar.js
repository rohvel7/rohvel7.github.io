/* ============================================================
   The thin custom scrollbar (only the thumb is drawn).
   Scrollbar(scroller, bar): bar is a .scrollbar with a
   .scrollbar-thumb inside. It hides itself when nothing overflows,
   and the thumb can be dragged.
   ============================================================ */
(function () {
  "use strict";

  window.Scrollbar = function (scroller, bar) {
    var thumb = bar.querySelector(".scrollbar-thumb");
    var thumbH = 0;
    var trackH = 0;

    function update() {
      var room = scroller.scrollHeight - scroller.clientHeight;
      var overflow = getComputedStyle(scroller).overflowY;
      if (room <= 1 || overflow === "visible" || overflow === "hidden") {
        bar.hidden = true;
        return;
      }
      bar.hidden = false;
      trackH = bar.clientHeight;
      thumbH = Math.max(trackH * scroller.clientHeight / scroller.scrollHeight, trackH * 0.08);
      thumb.style.height = thumbH + "px";
      thumb.style.transform = "translateY(" + ((trackH - thumbH) * scroller.scrollTop / room) + "px)";
    }

    var ticking = false;
    scroller.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () { ticking = false; update(); });
    });
    window.addEventListener("resize", update);
    if (window.ResizeObserver) {
      var watch = new ResizeObserver(update);
      watch.observe(scroller);
      if (scroller.firstElementChild) watch.observe(scroller.firstElementChild);
    }

    var grabY = 0;
    var grabScroll = 0;
    thumb.addEventListener("pointerdown", function (e) {
      grabY = e.clientY;
      grabScroll = scroller.scrollTop;
      thumb.setPointerCapture(e.pointerId);
      thumb.classList.add("dragging");
      e.preventDefault();
    });
    thumb.addEventListener("pointermove", function (e) {
      if (!thumb.classList.contains("dragging")) return;
      var room = scroller.scrollHeight - scroller.clientHeight;
      scroller.scrollTop = grabScroll + (e.clientY - grabY) * room / Math.max(1, trackH - thumbH);
    });
    function drop() { thumb.classList.remove("dragging"); }
    thumb.addEventListener("pointerup", drop);
    thumb.addEventListener("pointercancel", drop);

    update();
    return { update: update };
  };
})();
