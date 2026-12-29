/* 다온 놀이터 — 대표작 포스터 + 가로 선반 + 옆 패널 쇼케이스
   빌드 도구 없음. games.json 하나만 고치면 놀이터가 늘어난다. */
(function () {
  "use strict";

  var ICO = {
    pad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M8 7h8.3c2.2 0 3.4 1.2 4 4.2l1.2 5.2c.7 3.1-2.6 4.1-4.2 2.1l-2.2-2.8H9l-2.3 2.8c-1.6 2-4.8.8-4.2-2l1.4-5.6C4.6 8.3 5.8 7 8 7Z"/><path d="M8 9.5v4M6 11.5h4"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.3 4.4a1 1 0 0 1 1.5-.85l11 7.6a1 1 0 0 1 0 1.7l-11 7.6a1 1 0 0 1-1.5-.85Z"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="m8.3 10.7 7.4-4.3M8.3 13.3l7.4 4.3"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14.5 5.5-6.5 6.5 6.5 6.5"/></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9.5 5.5 6.5 6.5-6.5 6.5"/></svg>'
  };

  var SITE_TITLE = "다온 놀이터 — 원강의 브라우저 게임 놀이터";
  var CREATOR_URL = "https://github.com/daonwave323-dot";

  /* 선반 정의 — 앞의 셋은 게임 목록에 맞게 채워지고, 마지막은 빈 자리 */
  var SHELF_DEFS = [
    { key: "playable", title: "바로 플레이", sub: "지금 브라우저에서 바로 열 수 있어요.", test: function (g) { return isPlayable(g); } },
    { key: "lab", title: "3D 실험실", sub: "외부 에셋 없이 코드로 그린 3D 화면.", test: function (g) { return (g.tags || []).indexOf("3D") !== -1; } },
    { key: "soon", title: "준비 중", sub: "안드로이드 앱으로 먼저 나왔어요. 브라우저 판은 준비 중입니다.", test: function (g) { return !isPlayable(g); } },
    { key: "blank", title: "빈 자리", sub: "새 게임이 나오면 앞자리부터 차례로 채워집니다.", blanks: true }
  ];

  var DATA = null;
  var state = { genre: "all", query: "" };
  var dialog = null, detailRoot = null;
  var toastEl = null, toastTimer = null;
  var searchBar = null, searchToggle = null, searchInput = null, searchClear = null;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function pad2(n) { return ("0" + n).slice(-2); }
  function fmtDate(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!m) return iso || "—";
    return m[1] + "년 " + Number(m[2]) + "월 " + Number(m[3]) + "일";
  }
  function findGame(id) {
    for (var i = 0; i < DATA.games.length; i++) if (DATA.games[i].id === id) return DATA.games[i];
    return null;
  }
  function hostPath(url) {
    try { var u = new URL(url); return u.host + (u.pathname === "/" ? "" : u.pathname); } catch (e) { return url || ""; }
  }
  function isPlayable(g) { return g.status === "playable"; }
  function gameFormat(g) { return g.format || ((g.tags || []).indexOf("3D") !== -1 ? "3D" : "2D"); }
  function gamePlatform(g) { return g.platform || (isPlayable(g) ? "웹 브라우저" : "안드로이드 앱"); }
  function genreTags(g) { return (g.tags || []).filter(function (t) { return t !== "준비 중"; }); }
  function mainGenre(g) {
    var fmt = gameFormat(g);
    var t = genreTags(g).filter(function (x) { return x !== fmt && x !== "실험작"; });
    if (t.length) return t[0];
    var rest = genreTags(g).filter(function (x) { return x !== fmt; });
    return rest[0] || fmt || "게임";
  }
  function gameShots(g) {
    if (g.shots && g.shots.length) return g.shots.slice();
    if (g.thumb) return [g.thumb];
    return [];
  }
  function shareUrl(g) { return location.origin + location.pathname + "#game=" + g.id; }
  function featuredGame() {
    var playable = DATA.games.filter(isPlayable);
    return playable[0] || DATA.games[0] || null;
  }
  function prefersReduced() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  /* ── 토스트 (패널이 열려 있으면 패널 안에 띄워 위층에 보이게) ── */
  function toast(msg) {
    if (!toastEl) toastEl = document.getElementById("toast");
    var host = dialog && dialog.open && detailRoot ? detailRoot : document.body;
    if (toastEl.parentNode !== host) host.appendChild(toastEl);
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 2400);
  }

  /* ── 복사·공유 ─────────────────────────────────── */
  function copyText(text, okMsg, failMsg) {
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.left = "-9999px";
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        toast(ok ? okMsg : failMsg);
      } catch (e) { toast(failMsg); }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else fallback();
  }

  function shareGame(g) {
    var url = shareUrl(g);
    var title = g.title + " — 다온 놀이터";
    if (navigator.share) {
      navigator.share({ title: title, url: url }).then(function () { toast("공유했어요"); }, function (err) {
        if (err && err.name === "AbortError") return;
        copyText(url, "링크를 복사했어요", "링크를 복사하지 못했어요");
      });
      return;
    }
    copyText(url, "링크를 복사했어요", "링크를 복사하지 못했어요");
  }

  /* ── 첫 화면: 대표작 포스터 + 이어서 놀기 + 빈 자리 ── */
  function metaLine(g) {
    var shots = gameShots(g);
    return mainGenre(g) + " · " + gameFormat(g) + " · " + gamePlatform(g) + " · 스크린샷 " + shots.length + "장";
  }

  function posterHTML(g) {
    var playable = isPlayable(g);
    var thumb = g.thumb || (gameShots(g)[0] || "");
    var media = thumb ? '<img src="' + esc(thumb) + '" alt="' + esc(g.title) + ' 스크린샷">' : "";
    var tag = playable ? "대표작 · 바로 플레이" : "대표작 · 준비 중";
    var primary = playable
      ? '<a class="btn btn-primary" href="' + esc(g.url) + '" target="_blank" rel="noopener">' + ICO.play + "게임 시작</a>"
      : '<button class="btn btn-primary is-off" type="button" disabled>브라우저 판 준비 중</button>';
    return '<article class="poster" data-id="' + esc(g.id) + '">' +
      '<a class="poster-media" href="#game=' + esc(g.id) + '" aria-label="' + esc(g.title) + ' 자세히 보기">' + media +
        '<span class="poster-tag">' + esc(tag) + "</span></a>" +
      '<div class="poster-body">' +
        '<h2 class="poster-title"><a href="#game=' + esc(g.id) + '">' + esc(g.title) + "</a></h2>" +
        '<p class="poster-meta">' + esc(metaLine(g)) + "</p>" +
        '<p class="poster-desc">' + esc(g.desc || "") + "</p>" +
        '<div class="poster-actions">' + primary +
          '<a class="btn btn-outline" href="#game=' + esc(g.id) + '">자세히 보기</a>' +
          '<button class="icon-btn" type="button" data-share="' + esc(g.id) + '" aria-label="' + esc(g.title) + ' 공유" title="공유">' + ICO.share + "</button>" +
        "</div>" +
      "</div></article>";
  }

  function pickHTML(g) {
    var shots = gameShots(g);
    return '<article class="pick" data-id="' + esc(g.id) + '">' +
      '<a class="pick-media" href="#game=' + esc(g.id) + '" aria-label="' + esc(g.title) + ' 자세히 보기"><img src="' + esc(g.thumb || "") + '" alt="" loading="lazy"></a>' +
      '<div class="pick-body">' +
        '<h3 class="pick-title"><a href="#game=' + esc(g.id) + '">' + esc(g.title) + "</a></h3>" +
        '<p class="pick-meta">' + esc(mainGenre(g) + " · " + gameFormat(g) + " · 스크린샷 " + shots.length + "장") + "</p>" +
        (isPlayable(g)
          ? '<a class="btn btn-sm btn-primary" href="' + esc(g.url) + '" target="_blank" rel="noopener">' + ICO.play + "게임 시작</a>"
          : '<button class="btn btn-sm btn-primary is-off" type="button" disabled>준비 중</button>') +
      "</div></article>";
  }

  function renderHero() {
    var host = $("#spotlight");
    var g = featuredGame();
    if (!g) { host.innerHTML = ""; return; }
    var others = DATA.games.filter(function (x) { return isPlayable(x) && x.id !== g.id; });
    var blanks = DATA.placeholderCount || 0;
    var side = '<div class="side-col">';
    if (others.length) {
      side += '<div class="side-card"><p class="side-label">이어서 놀기</p>' + others.map(pickHTML).join("") + "</div>";
    }
    if (blanks) {
      side += '<aside class="blank-box" aria-label="빈 자리 안내">' +
        '<span class="blank-num">' + blanks + "</span>" +
        '<div class="blank-copy">' +
          '<p class="blank-title">빈 자리가 새 게임을 기다려요</p>' +
          '<p class="blank-text">게임이 나오면 앞자리부터 차례로 채워집니다.</p>' +
          '<a class="blank-link" href="#shelf-blank">빈 자리 구경하기 ↓</a>' +
        "</div></aside>";
    }
    side += "</div>";
    host.innerHTML = posterHTML(g) + side;
  }

  /* ── 장르 탭 ───────────────────────────────────── */
  function genreList() {
    var order = (DATA.tags || []).filter(function (t) { return t !== "전체" && t !== "준비 중"; });
    return order.filter(function (t) {
      return DATA.games.some(function (g) { return (g.tags || []).indexOf(t) !== -1; });
    });
  }

  function renderGenreTabs() {
    var genres = genreList();
    var html = '<button type="button" class="genre-tab" data-genre="all" aria-pressed="' + (state.genre === "all" ? "true" : "false") + '">전체<span class="gt-count">' + DATA.games.length + "</span></button>";
    html += genres.map(function (t) {
      var n = DATA.games.filter(function (g) { return (g.tags || []).indexOf(t) !== -1; }).length;
      return '<button type="button" class="genre-tab" data-genre="' + esc(t) + '" aria-pressed="' + (state.genre === t ? "true" : "false") + '">' + esc(t) + '<span class="gt-count">' + n + "</span></button>";
    }).join("");
    $("#genreTabs").innerHTML = html;
  }

  function syncGenreTabs() {
    var btns = document.querySelectorAll("#genreTabs .genre-tab");
    for (var i = 0; i < btns.length; i++) {
      btns[i].setAttribute("aria-pressed", btns[i].getAttribute("data-genre") === state.genre ? "true" : "false");
    }
  }

  /* ── 찾기(검색·장르) ───────────────────────────── */
  function filteredGames() {
    var q = state.query, genre = state.genre;
    return DATA.games.filter(function (g) {
      if (genre !== "all" && (g.tags || []).indexOf(genre) === -1) return false;
      if (!q) return true;
      var hay = [g.title, g.desc, g.creator, g.tool, g.format, g.platform]
        .concat(g.tags || [], g.intro || []).join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
  }

  function updateFilterStatus() {
    var fs = $("#filterStatus");
    var bits = [];
    if (state.genre !== "all") bits.push("장르 ‘" + state.genre + "’");
    if (state.query) bits.push("검색 ‘" + state.query + "’");
    if (!bits.length) { fs.hidden = true; fs.innerHTML = ""; return; }
    fs.hidden = false;
    fs.innerHTML = esc(bits.join(" · ")) + " — " + filteredGames().length + '편 <button type="button" class="filter-reset" id="filterReset">초기화</button>';
  }

  function resetFilters() {
    state.genre = "all"; state.query = "";
    if (searchInput) searchInput.value = "";
    if (searchClear) searchClear.hidden = true;
    syncGenreTabs();
    renderShelves();
  }

  function setGenre(key) {
    if (state.genre === key) return;
    state.genre = key;
    syncGenreTabs();
    renderShelves();
  }

  function setSearchOpen(open) {
    searchBar.hidden = !open;
    searchToggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) {
      searchInput.focus();
    } else {
      var had = !!state.query;
      if (had) { searchInput.value = ""; state.query = ""; searchClear.hidden = true; renderShelves(); }
      searchToggle.focus();
    }
  }

  /* ── 선반 카드 ─────────────────────────────────── */
  function tileHTML(g) {
    var playable = isPlayable(g);
    var shots = gameShots(g);
    var thumb = g.thumb || (shots[0] || "");
    var media = thumb ? '<img src="' + esc(thumb) + '" alt="' + esc(g.title) + ' 스크린샷" loading="lazy">' : "";
    var badge = playable ? '<span class="tile-status">바로 플레이</span>' : '<span class="tile-status is-soon">준비 중</span>';
    var primary = playable
      ? '<a class="btn btn-sm btn-primary" href="' + esc(g.url) + '" target="_blank" rel="noopener" aria-label="' + esc(g.title) + ' 게임 시작">' + ICO.play + "게임 시작</a>"
      : '<button class="btn btn-sm btn-primary is-off" type="button" disabled aria-label="' + esc(g.title) + ' 준비 중">준비 중</button>';
    return '<article class="tile" data-id="' + esc(g.id) + '">' +
      '<a class="tile-media" href="#game=' + esc(g.id) + '" aria-label="' + esc(g.title) + ' 자세히 보기">' + media + badge + "</a>" +
      '<div class="tile-body">' +
        '<h3 class="tile-title"><a href="#game=' + esc(g.id) + '">' + esc(g.title) + "</a></h3>" +
        '<p class="tile-meta">' + esc(mainGenre(g) + " · " + gameFormat(g) + " · " + gamePlatform(g)) + "</p>" +
        '<p class="tile-desc">' + esc(g.desc || "") + "</p>" +
        '<div class="tile-actions">' + primary +
          '<button class="icon-btn sm" type="button" data-share="' + esc(g.id) + '" aria-label="' + esc(g.title) + ' 공유" title="공유">' + ICO.share + "</button>" +
        "</div>" +
      "</div></article>";
  }

  function blankTileHTML(n) {
    return '<article class="tile is-blank" aria-hidden="true">' +
      '<div class="blank-face">' +
        '<span class="blank-plus" aria-hidden="true">＋</span>' +
        '<span class="blank-label">빈 자리 ' + pad2(n) + "</span>" +
        '<span class="blank-note">새 게임이 들어올 자리</span>' +
      "</div></article>";
  }

  function shelfHTML(o) {
    var cards = o.games.map(tileHTML).join("");
    for (var i = 0; i < (o.blanks || 0); i++) cards += blankTileHTML(i + 1);
    return '<section class="shelf" data-shelf="' + esc(o.key) + '" id="shelf-' + esc(o.key) + '" aria-label="' + esc(o.title) + '">' +
      '<header class="shelf-head">' +
        (o.no ? '<span class="shelf-no" aria-hidden="true">' + esc(o.no) + "</span>" : "") +
        '<h2 class="shelf-title">' + esc(o.title) + "</h2>" +
        '<span class="shelf-count">' + esc(o.countText) + "</span>" +
        (o.sub ? '<p class="shelf-sub">' + esc(o.sub) + "</p>" : '<p class="shelf-sub"></p>') +
        '<div class="shelf-arrows">' +
          '<button type="button" class="arrow" data-dir="-1" aria-label="' + esc(o.title) + ' 이전 카드">' + ICO.left + "</button>" +
          '<button type="button" class="arrow" data-dir="1" aria-label="' + esc(o.title) + ' 다음 카드">' + ICO.right + "</button>" +
        "</div>" +
      "</header>" +
      '<div class="shelf-track" tabindex="0" aria-label="' + esc(o.title) + ' 카드 가로 줄">' + cards + "</div>" +
      "</section>";
  }

  function updateArrows(track) {
    var shelf = track.closest(".shelf");
    if (!shelf) return;
    var prev = shelf.querySelector('.arrow[data-dir="-1"]');
    var next = shelf.querySelector('.arrow[data-dir="1"]');
    if (!prev || !next) return;
    var max = track.scrollWidth - track.clientWidth;
    if (max <= 1) { prev.disabled = true; next.disabled = true; return; }
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= max - 1;
  }

  function renderShelves() {
    var host = $("#shelfList");
    var filtering = state.genre !== "all" || !!state.query;
    var html = "";
    if (filtering) {
      var list = filteredGames();
      if (list.length) {
        html = shelfHTML({ key: "result", no: "", title: "찾은 게임", sub: "", games: list, blanks: 0, countText: list.length + "편" });
      } else {
        html = '<div class="empty"><p>조건에 맞는 게임이 아직 없어요.</p>' +
          '<button type="button" class="btn btn-outline" id="resetFilter">찾기 조건 초기화</button></div>';
      }
    } else {
      var no = 0;
      SHELF_DEFS.forEach(function (d) {
        if (d.blanks) {
          var n = DATA.placeholderCount || 0;
          if (!n) return;
          no += 1;
          html += shelfHTML({ key: d.key, no: pad2(no), title: d.title, sub: d.sub, games: [], blanks: n, countText: n + "개" });
        } else {
          var gs = DATA.games.filter(d.test);
          if (!gs.length) return;
          no += 1;
          html += shelfHTML({ key: d.key, no: pad2(no), title: d.title, sub: d.sub, games: gs, blanks: 0, countText: gs.length + "편" });
        }
      });
    }
    host.innerHTML = html;
    updateFilterStatus();
    var tracks = host.querySelectorAll(".shelf-track");
    for (var k = 0; k < tracks.length; k++) updateArrows(tracks[k]);
  }

  /* ── 상세 패널 ─────────────────────────────────── */
  function relatedGames(g) {
    var mine = genreTags(g);
    var others = DATA.games.filter(function (x) { return x.id !== g.id; });
    others.sort(function (a, b) {
      var sa = genreTags(a).filter(function (t) { return mine.indexOf(t) !== -1; }).length;
      var sb = genreTags(b).filter(function (t) { return mine.indexOf(t) !== -1; }).length;
      if (sb !== sa) return sb - sa;
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
    return others.slice(0, 4);
  }

  function renderDetail(g) {
    var playable = isPlayable(g);
    var shots = gameShots(g);
    var badgeText = shots.length ? "1 / " + shots.length : "준비 중";

    var stageInner = shots.length
      ? '<img id="dStageImg" src="' + esc(shots[0]) + '" alt="' + esc(g.title) + ' 스크린샷 1">'
      : "";
    var navBtns = shots.length > 1
      ? '<button type="button" class="d-nav prev" id="dPrev" aria-label="이전 스크린샷">' + ICO.left + "</button>" +
        '<button type="button" class="d-nav next" id="dNext" aria-label="다음 스크린샷">' + ICO.right + "</button>"
      : "";
    var strip = shots.length > 1
      ? '<div class="d-strip" id="dStrip" role="group" aria-label="스크린샷 고르기">' + shots.map(function (s, i) {
          return '<button type="button" class="' + (i === 0 ? "is-active" : "") + '" data-i="' + i + '" aria-label="스크린샷 ' + (i + 1) + '"><img src="' + esc(s) + '" alt=""></button>';
        }).join("") + "</div>"
      : "";

    var tags = genreTags(g);
    var urlRow = playable
      ? '<span class="d-url"><a href="' + esc(g.url) + '" target="_blank" rel="noopener">' + esc(hostPath(g.sourceUrl || g.url)) + '</a><button type="button" class="copy-btn" id="dCopyUrl">복사</button></span>'
      : "아직 없음 (브라우저 판 준비 중)";

    var playBlock = playable
      ? '<a class="btn btn-primary" id="dPlay" href="' + esc(g.url) + '" target="_blank" rel="noopener">' + ICO.play + "게임 시작</a>"
      : '<button class="btn btn-primary is-off" type="button" disabled>브라우저 판 준비 중</button>';

    var note = g.note ? '<p class="d-note">' + esc(g.note) + "</p>" : "";
    var intro = (g.intro || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");

    var rel = relatedGames(g);
    var relHTML = "";
    if (rel.length >= 2) {
      relHTML = '<section class="d-section" aria-labelledby="relTitle">' +
        '<h3 id="relTitle">다른 게임</h3><div class="d-related">' +
        rel.map(function (x) {
          var meta = mainGenre(x) + " · " + gameFormat(x) + " · " + (isPlayable(x) ? "바로 플레이" : "준비 중");
          return '<a class="rel-card" href="#game=' + esc(x.id) + '" aria-label="' + esc(x.title) + ' 보기">' +
            '<span class="rel-thumb"><img src="' + esc(x.thumb || "") + '" alt="" loading="lazy"></span>' +
            '<span class="rel-body"><span class="rel-title">' + esc(x.title) + '</span><span class="rel-meta">' + esc(meta) + "</span></span></a>";
        }).join("") + "</div></section>";
    }

    detailRoot.innerHTML =
      '<header class="d-head">' +
        "<div>" +
          '<p class="d-eyebrow">다온 놀이터 · ' + (playable ? "바로 플레이" : "준비 중") + "</p>" +
          '<h2 class="d-title" id="detailTitle">' + esc(g.title) + "</h2>" +
        "</div>" +
        '<button type="button" class="d-close" id="dClose" aria-label="상세 정보 닫기">' + ICO.close + "</button>" +
      "</header>" +
      '<div class="d-scroll" id="dScroll">' +
        '<figure class="d-media" style="margin:0">' +
          '<div class="d-stage" id="dStage">' + stageInner + navBtns +
            '<span class="d-counter" id="dCounter">' + esc(badgeText) + "</span>" +
          "</div>" + strip +
        "</figure>" +
        '<p class="d-lead">' + esc(g.desc || "") + "</p>" +
        '<div class="d-actions">' + playBlock +
          '<button type="button" class="btn btn-outline" id="dShare">' + ICO.share + "공유</button>" +
          '<button type="button" class="btn btn-outline" id="dCopyLink">' + ICO.link + "링크 복사</button>" +
        "</div>" +
        '<dl class="d-facts">' +
          "<div><dt>장르</dt><dd>" + esc(tags.length ? tags.join(" · ") : "—") + "</dd></div>" +
          "<div><dt>형식</dt><dd>" + esc(gameFormat(g)) + "</dd></div>" +
          "<div><dt>플랫폼</dt><dd>" + esc(gamePlatform(g)) + "</dd></div>" +
          "<div><dt>지원 기기</dt><dd>" + esc(g.devices || "—") + "</dd></div>" +
          "<div><dt>출시일</dt><dd>" + esc(fmtDate(g.date)) + "</dd></div>" +
          "<div><dt>제작 도구</dt><dd>" + esc(g.tool || "—") + "</dd></div>" +
          '<div><dt>제작</dt><dd>' + esc(g.creator || "—") + (g.creatorHandle ? " (" + esc(g.creatorHandle) + ")" : "") +
            ' <a href="' + CREATOR_URL + '" target="_blank" rel="noopener" aria-label="제작자 GitHub 새 창">↗</a></dd></div>' +
          '<div class="span2"><dt>플레이 URL</dt><dd>' + urlRow + "</dd></div>" +
        "</dl>" + note +
        '<section class="d-section" aria-labelledby="introTitle">' +
          '<h3 id="introTitle">게임 소개</h3><div class="d-intro">' + intro + "</div>" +
        "</section>" +
        relHTML +
      "</div>";

    bindDetail(g, shots);
  }

  function bindDetail(g, shots) {
    var stageImg = $("#dStageImg", detailRoot);
    var counter = $("#dCounter", detailRoot);
    var cur = 0;

    function showShot(i) {
      if (shots.length < 2 || !stageImg) return;
      cur = (i + shots.length) % shots.length;
      stageImg.src = shots[cur];
      stageImg.alt = g.title + " 스크린샷 " + (cur + 1);
      if (counter) counter.textContent = (cur + 1) + " / " + shots.length;
      var btns = detailRoot.querySelectorAll("#dStrip button");
      for (var k = 0; k < btns.length; k++) btns[k].classList.toggle("is-active", Number(btns[k].getAttribute("data-i")) === cur);
    }
    detailRoot._showShot = showShot;

    if (shots.length > 1) {
      var prev = $("#dPrev", detailRoot), next = $("#dNext", detailRoot), stripEl = $("#dStrip", detailRoot);
      if (prev) prev.addEventListener("click", function () { showShot(cur - 1); });
      if (next) next.addEventListener("click", function () { showShot(cur + 1); });
      if (stripEl) stripEl.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-i]");
        if (b) showShot(Number(b.getAttribute("data-i")));
      });
    }

    var closeBtn = $("#dClose", detailRoot);
    if (closeBtn) closeBtn.addEventListener("click", function () { dialog.close(); });
    var shareBtn = $("#dShare", detailRoot);
    if (shareBtn) shareBtn.addEventListener("click", function () { shareGame(g); });
    var copyLink = $("#dCopyLink", detailRoot);
    if (copyLink) copyLink.addEventListener("click", function () { copyText(shareUrl(g), "게임 링크를 복사했어요", "링크를 복사하지 못했어요"); });
    var copyUrl = $("#dCopyUrl", detailRoot);
    if (copyUrl) copyUrl.addEventListener("click", function () { copyText(g.url || "", "플레이 URL을 복사했어요", "복사하지 못했어요"); });
  }

  function openDetail(g) {
    var alreadyOpen = dialog.open;
    document.title = g.title + " · 다온 놀이터";
    renderDetail(g);
    if (!alreadyOpen) {
      dialog.showModal();
    } else {
      var sc = $("#dScroll", detailRoot);
      if (sc) sc.scrollTop = 0;
      var closeBtn = $("#dClose", detailRoot);
      if (closeBtn) closeBtn.focus({ preventScroll: true });
    }
  }

  /* ── 머리띠 메뉴 표시 ───────────────────────────── */
  function updateNav(key) {
    var links = document.querySelectorAll(".topnav a[data-nav]");
    for (var i = 0; i < links.length; i++) {
      if (links[i].getAttribute("data-nav") === key) links[i].setAttribute("aria-current", "page");
      else links[i].removeAttribute("aria-current");
    }
  }

  /* ── 해시 라우팅 (#game=<id> / #shelves / #about / #find / #top) ── */
  function syncFromHash() {
    if (!DATA) return;
    var h = location.hash || "";
    var m = /^#game=([\w-]+)$/.exec(h);
    if (m) {
      var g = findGame(m[1]);
      if (g) { updateNav("shelves"); openDetail(g); return; }
    }
    if (dialog.open) dialog.close();
    if (h === "#about") updateNav("about");
    else if (h === "#shelves" || h === "#find" || h === "#top" || h === "") updateNav("shelves");
    else updateNav("shelves");
  }

  /* ── 시작 ──────────────────────────────────────── */
  function bind() {
    dialog = $("#detailDrawer");
    detailRoot = $("#detailRoot");
    searchBar = $("#searchBar");
    searchToggle = $("#searchToggle");
    searchInput = $("#searchInput");
    searchClear = $("#searchClear");

    dialog.addEventListener("close", function () {
      document.title = SITE_TITLE;
      if (/^#game=/.test(location.hash)) {
        history.replaceState(null, "", location.pathname + location.search + "#shelves");
      }
      updateNav("shelves");
      if (toastEl && toastEl.parentNode === detailRoot) document.body.appendChild(toastEl);
    });
    dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });

    /* 검색 바 */
    searchToggle.addEventListener("click", function () { setSearchOpen(searchBar.hidden); });
    $("#searchClose").addEventListener("click", function () { setSearchOpen(false); });
    searchInput.addEventListener("input", function () {
      state.query = searchInput.value.trim().toLowerCase();
      searchClear.hidden = !searchInput.value;
      renderShelves();
    });
    searchClear.addEventListener("click", function () {
      searchInput.value = ""; state.query = ""; searchClear.hidden = true;
      renderShelves(); searchInput.focus();
    });
    searchInput.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { e.preventDefault(); setSearchOpen(false); }
    });

    /* 장르 탭 */
    $("#genreTabs").addEventListener("click", function (e) {
      var b = e.target.closest("button[data-genre]");
      if (b) setGenre(b.getAttribute("data-genre"));
    });

    /* 선반 화살표·스크롤 표시·공유 버튼 */
    var host = $("#shelfList");
    host.addEventListener("click", function (e) {
      var arrow = e.target.closest(".arrow");
      if (arrow) {
        var track = arrow.closest(".shelf").querySelector(".shelf-track");
        var dir = Number(arrow.getAttribute("data-dir"));
        var step = Math.max(240, Math.round(track.clientWidth * 0.72));
        try { track.scrollBy({ left: dir * step, behavior: prefersReduced() ? "auto" : "smooth" }); }
        catch (err) { track.scrollLeft += dir * step; }
        return;
      }
      var share = e.target.closest("[data-share]");
      if (share) {
        var g = findGame(share.getAttribute("data-share"));
        if (g) shareGame(g);
      }
    });
    host.addEventListener("scroll", function (e) {
      var t = e.target;
      if (t && t.classList && t.classList.contains("shelf-track")) updateArrows(t);
    }, true);
    window.addEventListener("resize", function () {
      if (!DATA) return;
      var tracks = host.querySelectorAll(".shelf-track");
      for (var i = 0; i < tracks.length; i++) updateArrows(tracks[i]);
    });

    /* 공유 버튼(첫 화면 포스터·이어서 놀기)과 필터 초기화 */
    document.addEventListener("click", function (e) {
      var share = e.target.closest("#spotlight [data-share]");
      if (share) {
        var g = findGame(share.getAttribute("data-share"));
        if (g) shareGame(g);
        return;
      }
      if (e.target.closest("#filterReset") || e.target.closest("#resetFilter")) {
        resetFilters();
      }
    });

    /* 머리띠 메뉴 */
    var navLinks = document.querySelectorAll(".topnav a[data-nav]");
    for (var i = 0; i < navLinks.length; i++) {
      navLinks[i].addEventListener("click", function (e) {
        updateNav(e.currentTarget.getAttribute("data-nav"));
      });
    }

    document.querySelector(".site-footer").addEventListener("click", function (e) {
      var b = e.target.closest("[data-footer]");
      if (b) toast("약관·문의 페이지는 아직 준비 중이에요.");
    });

    /* 키보드: Ctrl+K 찾기, 패널 열림 중 좌우 화살표로 갤러리 */
    document.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === "k" || e.key === "K")) {
        e.preventDefault();
        setSearchOpen(true);
        searchInput.select();
        return;
      }
      if (dialog && dialog.open && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        var tag = e.target && e.target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        var prev = $("#dPrev", detailRoot), next = $("#dNext", detailRoot);
        if (prev && next) { if (e.key === "ArrowLeft") prev.click(); else next.click(); }
      }
    });

    window.addEventListener("hashchange", syncFromHash);
  }

  function fillCounts() {
    var games = DATA.games || [];
    var playable = games.filter(isPlayable).length;
    var soon = games.length - playable;
    var blanks = DATA.placeholderCount || 0;
    $("#cGames").textContent = String(games.length);
    $("#cPlay").textContent = String(playable);
    $("#cSoon").textContent = String(soon);
    $("#cBlank").textContent = String(blanks);
  }

  function start() {
    fetch("games.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("games.json " + r.status); return r.json(); })
      .then(function (data) {
        DATA = data;
        fillCounts();
        renderHero();
        renderGenreTabs();
        renderShelves();
        bind();
        syncFromHash();
      })
      .catch(function (err) {
        $("#shelfList").innerHTML = '<div class="empty"><p>게임 목록(games.json)을 불러오지 못했어요.</p></div>';
        console.error("daon-playground:", err);
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
