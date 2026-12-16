/* ============================================================
   Reads your projects from the projects/ folder.
   ------------------------------------------------------------
   projects/list.txt   the folders to show, one per line
   projects/tags.txt   every tag, in the order "filter by tags" lists them
   projects/<folder>/project.txt   title, date, tags, text, media

   You never need to edit this file. See projects/HOW-TO-ADD-A-PROJECT.txt.
   ============================================================ */
(function () {
  "use strict";

  var ROOT = "projects/";
  var IMAGE = /\.(jpe?g|png|webp|gif|avif)$/i;
  var VIDEO = /\.(mp4|webm|mov|m4v)$/i;
  var PDF = /\.pdf$/i;
  var problems = [];

  function note(message) {
    if (problems.indexOf(message) > -1) return;
    problems.push(message);
    console.warn("[projects] " + message);
    showProblems();
  }

  function fetchText(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(r.status + " " + url);
      return r.text();
    });
  }

  function lines(text) {
    return text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").split("\n");
  }

  // list.txt / tags.txt: one entry per line, # starts a note
  function entries(text) {
    return lines(text).map(function (l) { return l.replace(/#.*$/, "").trim(); }).filter(Boolean);
  }

  function fileUrl(folder, name) {
    if (/^https?:\/\//i.test(name)) return name;
    return ROOT + encodeURIComponent(folder) + "/" + name.split("/").map(encodeURIComponent).join("/");
  }

  function youtubeId(url) {
    var m = url.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/i);
    return m ? m[1] : null;
  }
  // Google Docs, Slides and Drive files shared with "anyone with the link"
  function googleEmbed(url) {
    var m = url.match(/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([\w-]+)/i);
    if (m && m[1] === "document") return { src: "https://docs.google.com/document/d/" + m[2] + "/preview", aspect: 0.77 };
    if (m && m[1] === "presentation") return { src: "https://docs.google.com/presentation/d/" + m[2] + "/embed?start=false&loop=false", aspect: 1.64 };
    if (m) return { src: "https://docs.google.com/spreadsheets/d/" + m[2] + "/preview", aspect: 1.4 };
    var f = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/i);
    if (f) return { src: "https://drive.google.com/file/d/" + f[1] + "/preview", aspect: 0.77 };
    return null;
  }
  function vimeoId(url) {
    var m = url.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
    return m ? m[1] : null;
  }

  function mediaItem(folder, file, caption) {
    var item = { file: file, caption: caption, src: fileUrl(folder, file) };
    var yt = youtubeId(file);
    var vm = vimeoId(file);
    var gd = googleEmbed(file);
    if (gd) { item.type = "embed"; item.src = gd.src; item.aspect = gd.aspect; item.google = true; }
    else if (yt) { item.type = "embed"; item.src = "https://www.youtube-nocookie.com/embed/" + yt + "?rel=0"; item.aspect = 16 / 9; }
    else if (vm) { item.type = "embed"; item.src = "https://player.vimeo.com/video/" + vm; item.aspect = 16 / 9; }
    else if (IMAGE.test(file)) { item.type = "image"; }
    else if (VIDEO.test(file)) { item.type = "video"; item.aspect = 16 / 9; }
    else if (PDF.test(file)) { item.type = "pdf"; item.aspect = 0.8; }
    else {
      note(folder + ': "' + file + '" isn\'t an image, video, PDF, Google Doc/Slides, or YouTube/Vimeo link, so it was skipped.');
      return null;
    }
    return item;
  }

  /* project.txt
       key: value lines at the top (title, date, tags, cover, featured)
       == text ==   the description (blank line = new paragraph)
       == media ==  one file per line, "file | caption";
                    lines next to each other share a row,
                    a blank line starts a new row
       lines starting with # are notes and are ignored */
  function parseProject(folder, text) {
    var info = {};
    var body = [];
    var rows = [];
    var row = [];
    var section = "info";

    lines(text).forEach(function (line) {
      if (/^\s*#/.test(line)) return;
      var marker = line.match(/^\s*==\s*(text|media)\s*==\s*$/i);
      if (marker) { section = marker[1].toLowerCase(); return; }

      if (section === "info") {
        var kv = line.match(/^\s*([a-z]+)\s*:\s*(.*)$/i);
        if (kv) info[kv[1].toLowerCase()] = kv[2].trim();
      } else if (section === "text") {
        body.push(line);
      } else {
        if (!line.trim()) {
          if (row.length) rows.push(row);
          row = [];
          return;
        }
        // "slide: file | caption" lines right after each other form one slideshow
        var slide = line.match(/^\s*slide\s*:\s*(.*)$/i);
        var entry = slide ? slide[1] : line;
        var bar = entry.indexOf("|");
        var file = (bar > -1 ? entry.slice(0, bar) : entry).trim();
        var caption = bar > -1 ? entry.slice(bar + 1).trim() : "";
        var item = mediaItem(folder, file, caption);
        if (!item) return;
        var last = row[row.length - 1];
        if (slide) {
          if (last && last.type === "slideshow") { last.slides.push(item); return; }
          if (row.length) rows.push(row);
          row = [{ type: "slideshow", slides: [item], aspect: item.aspect }];
        } else {
          if (last && last.type === "slideshow") { rows.push(row); row = []; }
          row.push(item);
        }
      }
    });
    if (row.length) rows.push(row);

    var paragraphs = body.join("\n").trim().split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    var tags = (info.tags || "").split(",").map(function (t) { return t.trim().toLowerCase(); }).filter(Boolean);
    var when = parseDate(info.date || "", folder);
    if (!info.title) note(folder + ": project.txt has no title.");
    if (!when) note(folder + ': project.txt needs a date: a year like 2025, or a range like 2024-2026.');

    // The cover: "cover:" if given, otherwise the first image
    var coverFile = info.cover;
    if (!coverFile) {
      rows.some(function (r) {
        return r.some(function (m) {
          var first = m.type === "slideshow" ? m.slides[0] : m;
          if (first.type === "image") { coverFile = first.file; return true; }
          return false;
        });
      });
    }

    // The cover always leads the media column. If it's also listed under
    // == media ==, that line's caption is used and it isn't shown twice.
    var hero = { file: coverFile, caption: "", type: "image", src: coverFile ? fileUrl(folder, coverFile) : "" };
    rows.forEach(function (r) {
      r.forEach(function (m) {
        if (m.type === "slideshow" && m.slides.some(function (sl) { return sl.file === coverFile; })) hero.inSlideshow = true;
      });
    });
    rows = rows.map(function (r) {
      return r.filter(function (m) {
        if (m.file === coverFile && m.type === "image") { hero.caption = m.caption; return false; }
        return true;
      });
    }).filter(function (r) { return r.length; });

    // featured: yes / no, or a number to pin its spot in the carousel
    var said = (info.featured || "").trim().toLowerCase();
    var featured = null;
    if (/^(yes|y|true)$/.test(said)) featured = Infinity;
    else if (/^\d+$/.test(said)) featured = +said;
    else if (said && !/^(no|n|false)$/.test(said)) note(folder + ': "featured: ' + info.featured + '" should be yes or no.');

    return {
      folder: folder,
      href: "project.html?p=" + encodeURIComponent(folder),
      title: info.title || folder,
      dateText: when ? when.text : "",      // shown on the project page
      startYear: when ? when.start : NaN,   // a project counts in every year
      endYear: when ? when.end : NaN,       // from startYear to endYear
      year: when ? when.end : NaN,
      tags: tags,
      cover: hero.src,                      // "" = no picture: the tile shows the title
      // a small copy of the cover for tiles: projects/<folder>/tiles/<cover name>.jpg
      tile: coverFile && !/^https?:/i.test(coverFile) ? fileUrl(folder, "tiles/" + coverFile.replace(/\.[^.\/]+$/, "") + ".jpg") : "",
      hover: info.hover || "",              // what the tile says on hover (default: the title)
      hero: hero,
      featured: featured,                   // null = not in the home carousel
      paragraphs: paragraphs,
      rows: rows
    };
  }

  /* Dates are years only: "2025", or a range like "2024-2026"
     (also "2024 - 2026" or "2024 to 2026"). Ongoing: "2024-present"
     counts through the current year and shows as "2024-present". */
  function parseDate(text, folder) {
    var t = text.trim();
    var ongoing = t.match(/^(\d{4})\s*(?:-|–|—|to)\s*(present|now|ongoing)$/i);
    if (ongoing) {
      var from = +ongoing[1];
      return { start: from, end: Math.max(from, new Date().getFullYear()), text: from + "-present" };
    }
    var m = t.match(/^(\d{4})(?:\s*(?:-|–|—|to)\s*(\d{4}))?$/i);
    if (!m) {
      // something else, like "2025-04": use the year(s) it starts with, but say so
      var years = t.match(/\d{4}/g);
      if (!years) return null;
      note(folder + ': the date "' + t + '" should be just a year (like 2025), a range (like 2024-2026), or ongoing (like 2024-present).');
      m = [t, years[0], years.length > 1 ? years[years.length - 1] : null];
    }
    var start = +m[1];
    var end = m[2] ? +m[2] : start;
    if (end < start) { var swap = start; start = end; end = swap; }
    return { start: start, end: end, text: start === end ? String(start) : start + "-" + end };
  }

  // **bold**, [link text](https://...) in text and captions
  function inline(text) {
    var safe = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
    return safe
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(\S(?:[^*\n]*\S)?)\*/g, "<em>$1</em>")
      .replace(/\n/g, "<br>");
  }

  var allPromise = null;

  window.Content = {
    inline: inline,
    note: note,

    // Everything: { projects: [...newest first], tags: [...] }
    load: function () {
      if (allPromise) return allPromise;
      allPromise = Promise.all([
        fetchText(ROOT + "list.txt").then(entries).catch(function () {
          note("couldn't read projects/list.txt (open the site through Live Server, not by double-clicking the file).");
          return [];
        }),
        fetchText(ROOT + "tags.txt").then(entries).catch(function () { note("couldn't read projects/tags.txt"); return []; })
      ]).then(function (result) {
        var folders = result[0];
        var tags = result[1].map(function (t) { return t.toLowerCase(); });
        checkFolders(folders);
        return Promise.all(folders.map(function (folder, order) {
          return fetchText(ROOT + encodeURIComponent(folder) + "/project.txt")
            .then(function (text) { var p = parseProject(folder, text); p.order = order; checkFiles(p); return p; })
            .catch(function () {
              note('list.txt mentions "' + folder + '", but projects/' + folder + "/project.txt wasn't found.");
              return null;
            });
        })).then(function (projects) {
          projects = projects.filter(Boolean);
          projects.forEach(function (p) {
            p.tags.forEach(function (t) {
              if (tags.indexOf(t) === -1) note(p.folder + ': the tag "' + t + '" isn\'t in projects/tags.txt (typo?).');
            });
          });
          // newest first; projects from the same year keep their list.txt order
          projects.sort(function (a, b) {
            return (b.endYear || 0) - (a.endYear || 0) || (b.startYear || 0) - (a.startYear || 0) || a.order - b.order;
          });
          return { projects: projects, tags: tags };
        });
      });
      return allPromise;
    },

    // One project, for project.html
    loadProject: function (folder) {
      return fetchText(ROOT + encodeURIComponent(folder) + "/project.txt").then(function (text) {
        var p = parseProject(folder, text);
        checkFiles(p);
        return p;
      });
    }
  };

  /* ------------------------------------------------------------
     Only while previewing on your computer (Live Server): point out
     mistakes in a small box in the corner. Visitors never see it.
     ------------------------------------------------------------ */
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

  function checkFolders(listed) {
    if (!local) return;
    // Live Server shows a folder listing for projects/, which tells us
    // about folders that were added but not put in list.txt.
    fetch(ROOT, { cache: "no-cache" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (html) {
      var seen = {};
      (html.match(/href="[^"]+"/g) || []).forEach(function (h) {
        var name = decodeURIComponent(h.slice(6, -1).replace(/\/$/, "").split("/").pop());
        if (!name || /[.]/.test(name) || /^[_.]/.test(name) || seen[name]) return;
        seen[name] = true;
        if (listed.indexOf(name) === -1) note('the folder projects/' + name + ' isn\'t in projects/list.txt, so it won\'t show up.');
      });
    }).catch(function () {});
  }

  // Names of the files actually in a folder, from Live Server's folder listing
  function folderListing(path) {
    return fetch(path, { cache: "no-cache" }).then(function (r) { return r.ok ? r.text() : ""; }).then(function (html) {
      return (html.match(/href="[^"]+"/g) || []).map(function (h) {
        try { return decodeURIComponent(h.slice(6, -1).replace(/\/$/, "").split("/").pop()); } catch (e) { return ""; }
      }).filter(Boolean);
    }).catch(function () { return []; });
  }

  /* Every file named in project.txt must exist with exactly that spelling,
     capital letters included: Windows doesn't mind "Photo.JPG" vs
     "photo.jpg", but the live website does. */
  function checkFiles(project) {
    if (!local) return;
    var files = [project.hero.file];
    project.rows.forEach(function (r) {
      r.forEach(function (m) {
        if (m.type === "slideshow") m.slides.forEach(function (sl) { files.push(sl.file); });
        else files.push(m.file);
      });
    });
    files = files.filter(function (f) { return f && !/^https?:\/\//i.test(f); });
    folderListing(ROOT + encodeURIComponent(project.folder) + "/").then(function (names) {
      if (!names.length) return;   // no listing available: can't check
      files.forEach(function (f) {
        var name = f.split("/").pop();
        if (names.indexOf(name) > -1) return;
        var close = names.filter(function (n) { return n.toLowerCase() === name.toLowerCase(); })[0];
        if (close) note(project.folder + ': project.txt says "' + f + '" but the file is called "' + close + '". Make them match exactly (capital letters too), or it will break on the live site.');
        else note(project.folder + ': couldn\'t find "' + f + '" in the folder.');
      });
    });
  }

  var box = null;
  function showProblems() {
    if (!local) return;
    if (!document.body) { document.addEventListener("DOMContentLoaded", showProblems); return; }
    if (!box) {
      // starts small; click it to see the list
      box = document.createElement("div");
      box.className = "dev-problems";
      box.innerHTML = '<button type="button" class="dev-toggle" aria-expanded="false"></button>' +
        '<div class="dev-list" hidden><strong>only you see this (Live Server):</strong><ul></ul></div>';
      var toggle = box.querySelector(".dev-toggle");
      toggle.addEventListener("click", function () {
        var open = toggle.getAttribute("aria-expanded") !== "true";
        toggle.setAttribute("aria-expanded", String(open));
        box.querySelector(".dev-list").hidden = !open;
        box.classList.toggle("open", open);
      });
      document.body.appendChild(box);
    }
    box.querySelector(".dev-toggle").textContent = problems.length + (problems.length === 1 ? " thing to fix" : " things to fix");
    var list = box.querySelector("ul");
    list.innerHTML = "";
    problems.forEach(function (p) {
      var li = document.createElement("li");
      li.textContent = p;
      list.appendChild(li);
    });
  }
})();
