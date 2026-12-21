/* 다온 아케이드 — 첫 판 (빌드 도구 없음, games.json 하나만 고치면 카드가 늘어난다) */
(function () {
  "use strict";

  var ICO = {
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>'
  };
  var SITE_TITLE = "다온 아케이드 — AI와 함께 만든 브라우저 게임";
  var CREATOR_URL = "https://github.com/daonwave323-dot";

  var DATA = null;
  var state = { tag: "전체", tool: null, query: "", sort: "default", genresExpanded: false };

  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmtNum(v) { return v == null ? "0" : Number(v).toLocaleString("ko-KR"); }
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

  var toastTimer = null;
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.hidden = true; }, 2600);
  }

  /* ── 복사·공유 ───────────────────────────────────── */
  function copyText(text, okMsg, failMsg) {
    function fallback() {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.left = "-9999px";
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
    var url = location.origin + location.pathname + "#game=" + g.id;
    var title = g.title + " — 다온 아케이드";
    if (navigator.share) {
      navigator.share({ title: title, url: url }).then(function () { toast("공유했어요"); }, function () {
        copyText(url, "링크를 복사했어요", "링크를 복사하지 못했어요");
      });
      return;
    }
    copyText(url, "링크를 복사했어요", "링크를 복사하지 못했어요");
  }

  /* ── 필터 칩 ─────────────────────────────────────── */
  function renderGenreChips() {
    var box = $("#genreChips");
    var list = DATA.tags.slice();
    if (state.genresExpanded && DATA.moreGenres) list = list.concat(DATA.moreGenres);
    box.innerHTML = list.map(function (t) {
      var on = t === state.tag;
      return '<button type="button" class="chip' + (on ? " is-active" : "") + '" data-tag="' + esc(t) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(t) + "</button>";
    }).join("");
    var more = $("#moreGenres");
    more.textContent = state.genresExpanded ? "접기 ⌃" : "모두 보기 ⌄";
    more.setAttribute("aria-expanded", state.genresExpanded ? "true" : "false");
  }

  function renderToolChips() {
    var tools = [];
    DATA.games.forEach(function (g) { if (g.tool && tools.indexOf(g.tool) === -1) tools.push(g.tool); });
    var html = '<button type="button" class="chip' + (state.tool === null ? " is-active" : "") + '" data-tool="" aria-pressed="' + (state.tool === null ? "true" : "false") + '">전체 도구</button>';
    html += tools.map(function (t) {
      var on = state.tool === t;
      return '<button type="button" class="chip' + (on ? " is-active" : "") + '" data-tool="' + esc(t) + '" aria-pressed="' + (on ? "true" : "false") + '">' + esc(t) + "</button>";
    }).join("");
    $("#toolChips").innerHTML = html;
  }

  /* ── 실시간 차트 (집계 전이라 플레이 가능한 게임만 고정 표시) ── */
  function renderChart() {
    var list = DATA.games.filter(function (g) { return g.status === "playable"; });
    var box = $("#chartList");
    if (!list.length) {
      box.innerHTML = '<li class="chart-empty">아직 보여 줄 게임이 없어요.</li>';
      return;
    }
    box.innerHTML = list.map(function (g, i) {
      return '<li><a class="chart-item" href="' + esc(g.url) + '" target="_blank" rel="noopener">' +
        '<span class="chart-rank">' + (i + 1) + "</span>" +
        '<span class="chart-thumb"><img src="' + esc(g.thumb) + '" alt=""></span>' +
        '<span class="chart-info"><span class="chart-name">' + esc(g.title) + '</span><span class="chart-stat">접속자 집계 전</span></span>' +
        "</a></li>";
    }).join("");
  }

  /* ── 카드 ────────────────────────────────────────── */
  function blankThumb() {
    return '<div class="thumb-blank" aria-hidden="true"><div class="blank-mark"><span class="plus">＋</span><span class="txt">준비 중</span></div></div>';
  }

  function cardHTML(g) {
    var playable = g.status === "playable";
    var thumb = g.thumb ? '<img src="' + esc(g.thumb) + '" alt="" loading="lazy">' : blankThumb();
    var preview = g.preview ? '<video muted loop playsinline preload="none" poster="' + esc(g.thumb || "") + '" src="' + esc(g.preview) + '"></video>' : "";
    var badge = playable ? "" : '<span class="thumb-badge is-soon">준비 중</span>';
    var tool = (g.tool && g.thumb) ? '<span class="thumb-tool">' + esc(g.tool) + "</span>" : "";
    var meta = "제작: " + esc(g.creator || "—") + (g.tool ? " · " + esc(g.tool) : "");
    var footBtn = playable
      ? '<a class="play-pill" href="' + esc(g.url) + '" target="_blank" rel="noopener" data-stop="1">▶ 지금 플레이</a>'
      : '<span class="play-pill is-soon">준비 중</span>';
    return '<article class="card" data-id="' + esc(g.id) + '" tabindex="0" role="button" aria-label="' + esc(g.title) + ' 상세 보기">' +
      '<div class="thumb">' + thumb + preview + badge + tool + "</div>" +
      '<div class="card-body">' +
        '<h3 class="card-title">' + esc(g.title) + "</h3>" +
        '<p class="card-meta">' + meta + "</p>" +
        '<p class="card-desc">' + esc(g.desc || "") + "</p>" +
        '<div class="card-foot">' +
          '<div class="card-stats">' +
            '<span class="stat" title="조회수 (집계 기능 준비 중)">' + ICO.eye + "<span>" + fmtNum(g.views) + "</span></span>" +
            '<span class="stat" title="플레이 수 (집계 기능 준비 중)">' + ICO.play + "<span>" + fmtNum(g.plays) + "</span></span>" +
          "</div>" + footBtn +
        "</div>" +
      "</div></article>";
  }

  function blankCardHTML() {
    return '<article class="card is-blank" aria-hidden="true">' +
      '<div class="thumb">' + blankThumb() + "</div>" +
      '<div class="card-body">' +
        '<h3 class="card-title">새 게임 자리</h3>' +
        '<p class="card-meta">아직 게임이 들어오지 않았어요</p>' +
        '<p class="card-desc">게임이 나오면 이 자리가 카드로 바뀝니다.</p>' +
        '<div class="card-foot">' +
          '<div class="card-stats">' +
            '<span class="stat">' + ICO.eye + "<span>0</span></span>" +
            '<span class="stat">' + ICO.play + "<span>0</span></span>" +
          "</div>" +
          '<span class="play-pill is-soon">준비 중</span>' +
        "</div>" +
      "</div></article>";
  }

  function filtered() {
    var q = state.query;
    var tag = state.tag;
    var tool = state.tool;
    var named = DATA.games.filter(function (g) {
      var tags = g.tags || [];
      if (tag !== "전체" && tags.indexOf(tag) === -1) return false;
      if (tool !== null && g.tool !== tool) return false;
      if (!q) return true;
      var hay = [g.title, g.desc, g.creator, g.tool].concat(tags).join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    if (state.sort === "new") {
      named = named.slice().sort(function (a, b) { return String(b.date || "").localeCompare(String(a.date || "")); });
    }
    var showBlanks = !q && tool === null && (tag === "전체" || tag === "준비 중");
    return { named: named, blanks: showBlanks ? (DATA.placeholderCount || 0) : 0 };
  }

  function renderGrid() {
    var r = filtered();
    var grid = $("#gameGrid");
    var html = r.named.map(cardHTML).join("");
    for (var i = 0; i < r.blanks; i++) html += blankCardHTML();
    if (!html) {
      html = '<div class="empty"><p>조건에 맞는 게임이 아직 없어요.</p><button type="button" class="btn" id="resetFilter">필터 초기화</button></div>';
    }
    grid.innerHTML = html;

    var count = $("#resultCount");
    if (state.query || state.tag !== "전체" || state.tool !== null) {
      count.textContent = (state.sort === "new" ? "신작순 · " : "") + "결과 " + r.named.length + "개";
    } else {
      var playable = r.named.filter(function (g) { return g.status === "playable"; }).length;
      var namedSoon = r.named.length - playable;
      count.textContent = (state.sort === "new" ? "신작순 · " : "") +
        "플레이 가능 " + playable + " · 준비 중 " + namedSoon + " · 빈 자리 " + r.blanks;
    }

    // preview 영상이 나중에 붙으면 마우스 올릴 때만 재생 (지금은 전부 null)
    var cards = grid.querySelectorAll(".card");
    for (var c = 0; c < cards.length; c++) {
      (function (card) {
        var v = card.querySelector("video");
        if (!v) return;
        card.addEventListener("mouseenter", function () { var p = v.play(); if (p && p.catch) p.catch(function () {}); });
        card.addEventListener("mouseleave", function () { v.pause(); v.currentTime = 0; });
      })(cards[c]);
    }
  }

  /* ── 게임 상세 (같은 페이지 안에서 뷰 전환) ──────── */
  function detailShots(g) {
    if (g.shots && g.shots.length) return g.shots.slice();
    if (g.thumb) return [g.thumb];
    return [];
  }

  function relatedGames(g) {
    var mine = g.tags || [];
    var others = DATA.games.filter(function (x) { return x.id !== g.id; });
    others.sort(function (a, b) {
      var sa = (a.tags || []).filter(function (t) { return mine.indexOf(t) !== -1 && t !== "준비 중"; }).length;
      var sb = (b.tags || []).filter(function (t) { return mine.indexOf(t) !== -1 && t !== "준비 중"; }).length;
      if (sb !== sa) return sb - sa;
      return String(b.date || "").localeCompare(String(a.date || ""));
    });
    return others.slice(0, 4);
  }

  function renderDetail(g) {
    var playable = g.status === "playable";
    var shots = detailShots(g);
    var hasShots = shots.length > 0;
    var stageInner;
    if (g.preview) {
      stageInner = '<video id="dStageImg" controls muted playsinline preload="metadata" poster="' + esc(g.thumb || "") + '" src="' + esc(g.preview) + '"></video>';
    } else if (hasShots) {
      stageInner = '<img id="dStageImg" src="' + esc(shots[0]) + '" alt="' + esc(g.title) + ' 스크린샷 1">';
    } else {
      stageInner = blankThumb();
    }
    var badgeText = g.preview ? "" : (hasShots ? "1 / " + shots.length : "준비 중");
    var navBtns = shots.length > 1
      ? '<button type="button" class="d-nav prev" id="dPrev" aria-label="이전 스크린샷">‹</button><button type="button" class="d-nav next" id="dNext" aria-label="다음 스크린샷">›</button>'
      : "";
    var strip = shots.length > 1
      ? '<div class="d-strip" id="dStrip" role="group" aria-label="스크린샷 고르기">' + shots.map(function (s, i) {
          return '<button type="button" class="' + (i === 0 ? "is-active" : "") + '" data-i="' + i + '" aria-label="스크린샷 ' + (i + 1) + '"><img src="' + esc(s) + '" alt=""></button>';
        }).join("") + "</div>"
      : "";

    var playBlock = playable
      ? '<a class="btn btn-primary d-start" href="' + esc(g.url) + '" target="_blank" rel="noopener">▶ 게임 시작 ↗</a>'
      : '<button class="btn btn-primary d-start" type="button" disabled>준비 중</button>';
    var urlBlock = playable
      ? '<div><dt>플레이 URL</dt><dd><span class="d-url"><a href="' + esc(g.url) + '" target="_blank" rel="noopener">' + esc(hostPath(g.sourceUrl || g.url)) + "</a><button type=\"button\" class=\"copy-btn\" id=\"dCopyUrl\" aria-label=\"플레이 URL 복사\">복사</button></span></dd></div>"
      : '<div><dt>플레이 URL</dt><dd>아직 없음 (준비 중)</dd></div>';
    var tagBtns = (g.tags || []).map(function (t) {
      return '<button type="button" class="d-tag-btn" data-tagjump="' + esc(t) + '">' + esc(t) + "</button>";
    }).join("");
    var note = g.note ? '<p class="d-note">' + esc(g.note) + "</p>" : "";
    var statusPill = playable ? '<span class="tag-pill is-play">플레이 가능</span>' : '<span class="tag-pill is-soon">준비 중</span>';
    var intro = (g.intro || []).map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("");

    var rel = relatedGames(g);
    var relHTML = "";
    if (rel.length >= 2) {
      relHTML = '<section class="d-section" aria-labelledby="relTitle">' +
        '<h2 id="relTitle">이런 게임은 어때요</h2><div class="rel-list">' +
        rel.map(function (x) {
          var t = x.thumb ? '<img src="' + esc(x.thumb) + '" alt="" loading="lazy">' : blankThumb();
          return '<button type="button" class="rel-card" data-go="' + esc(x.id) + '">' +
            '<span class="thumb">' + t + "</span>" +
            '<span class="rel-body"><span class="rel-title">' + esc(x.title) + "</span>" +
            '<span class="rel-stats"><span class="stat">' + ICO.eye + " " + fmtNum(x.views) + '</span><span class="stat">' + ICO.play + " " + fmtNum(x.plays) + "</span></span></span></button>";
        }).join("") + "</div></section>";
    }

    $("#detailRoot").innerHTML =
      '<a class="back-link" href="#games">← 게임 목록</a>' +
      '<div class="d-head">' +
        '<h1 class="d-title" id="detailTitle">' + esc(g.title) + "</h1>" +
        '<div class="d-creator">제작 <a href="' + CREATOR_URL + '" target="_blank" rel="noopener">' + esc(g.creator || "—") + (g.creatorHandle ? " (" + esc(g.creatorHandle) + ")" : "") + " ↗</a></div>" +
      "</div>" +
      '<div class="d-grid">' +
        '<div class="d-media">' +
          '<div class="d-stage" id="dStage">' + stageInner + navBtns + '<span class="d-badge" id="dBadge"' + (badgeText ? "" : " hidden") + ">" + esc(badgeText) + "</span></div>" +
          strip +
        "</div>" +
        '<aside class="d-panel">' +
          '<div class="d-status-row">' + statusPill + '<span class="tag-pill">' + esc(g.tool || "—") + "</span></div>" +
          '<p class="d-desc">' + esc(g.desc || "") + "</p>" +
          '<div class="d-stats">' +
            '<span class="stat">' + ICO.eye + " <b>" + fmtNum(g.views) + "</b> 조회</span>" +
            '<span class="stat">' + ICO.play + " <b>" + fmtNum(g.plays) + "</b> 플레이</span>" +
          "</div>" +
          playBlock +
          '<button type="button" class="btn d-share" id="dShare">공유</button>' +
          '<dl class="d-info">' +
            urlBlock +
            "<div><dt>지원 기기</dt><dd>" + esc(g.devices || "—") + "</dd></div>" +
            "<div><dt>출시일</dt><dd>" + esc(fmtDate(g.date)) + "</dd></div>" +
            '<div><dt>태그</dt><dd class="d-tags">' + tagBtns + "</dd></div>" +
          "</dl>" +
          '<a class="d-comments-link" href="#comments">댓글 0개 ↓</a>' +
          note +
        "</aside>" +
      "</div>" +
      relHTML +
      '<section class="d-section d-intro" aria-labelledby="introTitle"><h2 id="introTitle">게임 소개</h2>' + intro + "</section>" +
      '<section class="d-section d-cta"><button type="button" class="btn" id="registerBtn">이 게임을 만드셨나요? 내 게임으로 등록</button></section>' +
      '<section class="d-section d-comments" id="comments" aria-labelledby="commentsTitle">' +
        '<h2 id="commentsTitle">댓글</h2>' +
        '<p class="d-comments-count">댓글 0개</p>' +
        '<div class="comment-box"><textarea rows="2" placeholder="댓글 기능은 아직 준비 중이에요." aria-label="댓글 입력" disabled></textarea><button type="button" class="btn" disabled>로그인하고 댓글 달기</button></div>' +
        '<p class="d-nocomments">아직 댓글이 없어요.</p>' +
      "</section>";

    bindDetail(g, shots);
  }

  function bindDetail(g, shots) {
    var stageImg = $("#dStageImg");
    var badge = $("#dBadge");
    var cur = 0;

    function showShot(i) {
      if (shots.length < 2 || !stageImg || g.preview) return;
      cur = (i + shots.length) % shots.length;
      stageImg.src = shots[cur];
      stageImg.alt = g.title + " 스크린샷 " + (cur + 1);
      if (badge) { badge.textContent = (cur + 1) + " / " + shots.length; badge.hidden = false; }
      var btns = document.querySelectorAll("#dStrip button");
      for (var k = 0; k < btns.length; k++) btns[k].classList.toggle("is-active", Number(btns[k].getAttribute("data-i")) === cur);
    }

    if (shots.length > 1 && !g.preview) {
      var prev = $("#dPrev"), next = $("#dNext"), stripEl = $("#dStrip");
      if (prev) prev.addEventListener("click", function () { showShot(cur - 1); });
      if (next) next.addEventListener("click", function () { showShot(cur + 1); });
      if (stripEl) stripEl.addEventListener("click", function (e) {
        var b = e.target.closest("button[data-i]");
        if (b) showShot(Number(b.getAttribute("data-i")));
      });
    }
    if (g.preview && stageImg && stageImg.tagName === "VIDEO") {
      stageImg.addEventListener("loadedmetadata", function () {
        if (isFinite(stageImg.duration) && badge) {
          var s = Math.round(stageImg.duration);
          badge.textContent = Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2);
          badge.hidden = false;
        }
      });
    }

    var shareBtn = $("#dShare");
    if (shareBtn) shareBtn.addEventListener("click", function () { shareGame(g); });
    var copyBtn = $("#dCopyUrl");
    if (copyBtn) copyBtn.addEventListener("click", function () { copyText(g.url || "", "플레이 URL을 복사했어요", "복사하지 못했어요"); });

    var tags = document.querySelectorAll("[data-tagjump]");
    for (var t = 0; t < tags.length; t++) {
      tags[t].addEventListener("click", function (e) {
        var tag = e.currentTarget.getAttribute("data-tagjump");
        state.tag = tag; state.tool = null; state.sort = "default";
        state.query = ""; var input = $("#searchInput"); input.value = ""; $("#searchClear").hidden = true;
        renderGenreChips(); renderToolChips(); renderGrid();
        location.hash = "#games";
      });
    }

    var relBox = document.querySelector(".rel-list");
    if (relBox) relBox.addEventListener("click", function (e) {
      var b = e.target.closest("[data-go]");
      if (b) location.hash = "#game=" + b.getAttribute("data-go");
    });

    var reg = $("#registerBtn");
    if (reg) reg.addEventListener("click", function () { toast("내 게임 등록은 아직 준비 중이에요."); });
  }

  function showDetail(g) {
    $("#view-home").hidden = true;
    $("#view-detail").hidden = false;
    document.title = g.title + " 게임 — 다온 아케이드";
    renderDetail(g);
    window.scrollTo(0, 0);
  }

  function scrollToId(id) {
    var el = document.getElementById(id);
    if (el) el.scrollIntoView({ block: "start" });
  }

  function showHome(hash) {
    var wasDetail = !$("#view-detail").hidden;
    $("#view-detail").hidden = true;
    $("#view-home").hidden = false;
    document.title = SITE_TITLE;
    if (hash === "#new") {
      state.sort = "new";
      renderGrid();
      scrollToId("games");
    } else if (hash && hash.length > 1) {
      var id = hash.slice(1);
      if (id === "top") { if (wasDetail) window.scrollTo(0, 0); }
      else scrollToId(id);
    } else if (wasDetail) {
      window.scrollTo(0, 0);
    }
  }

  /* ── 해시 라우팅 (#game=<id> / #games / #new / #about / #chart) ── */
  function syncFromHash() {
    var h = location.hash || "";
    var m = /^#game=([\w-]+)$/.exec(h);
    if (m && DATA) {
      var g = findGame(m[1]);
      if (g) { showDetail(g); return; }
    }
    showHome(h);
  }

  /* ── 시작 ────────────────────────────────────────── */
  function bind() {
    $("#genreChips").addEventListener("click", function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      state.tag = b.getAttribute("data-tag");
      state.sort = "default";
      renderGenreChips();
      renderGrid();
    });
    $("#toolChips").addEventListener("click", function (e) {
      var b = e.target.closest(".chip");
      if (!b) return;
      var t = b.getAttribute("data-tool");
      state.tool = t === "" ? null : t;
      state.sort = "default";
      renderToolChips();
      renderGrid();
    });
    $("#moreGenres").addEventListener("click", function () {
      state.genresExpanded = !state.genresExpanded;
      renderGenreChips();
    });
    $("#moreTools").addEventListener("click", function () {
      toast("지금은 Pickle AI로 만든 게임만 있어요.");
    });

    var input = $("#searchInput");
    var clearBtn = $("#searchClear");
    input.addEventListener("input", function () {
      state.query = input.value.trim().toLowerCase();
      clearBtn.hidden = !input.value;
      renderGrid();
      if (!$("#view-detail").hidden) location.hash = "#games";
    });
    clearBtn.addEventListener("click", function () {
      input.value = ""; state.query = ""; clearBtn.hidden = true;
      renderGrid(); input.focus();
    });

    $("#gameGrid").addEventListener("click", function (e) {
      if (e.target.closest("[data-stop]")) return;            // "지금 플레이"는 원본으로 바로 링크 아웃
      if (e.target.closest("#resetFilter")) {
        state.tag = "전체"; state.tool = null; state.sort = "default";
        state.query = ""; input.value = ""; clearBtn.hidden = true;
        renderGenreChips(); renderToolChips(); renderGrid(); return;
      }
      var card = e.target.closest(".card[data-id]");
      if (!card) return;
      location.hash = "#game=" + card.getAttribute("data-id");
    });
    $("#gameGrid").addEventListener("keydown", function (e) {
      if (e.key !== "Enter" && e.key !== " ") return;
      var card = e.target.closest(".card[data-id]");
      if (!card) return;
      e.preventDefault();
      location.hash = "#game=" + card.getAttribute("data-id");
    });

    // 헤더 메뉴
    var navBtns = document.querySelectorAll("[data-nav]");
    for (var i = 0; i < navBtns.length; i++) {
      navBtns[i].addEventListener("click", function (e) {
        var k = e.currentTarget.getAttribute("data-nav");
        if (k === "mine") toast("내 게임은 로그인 기능이 붙으면 열려요. 아직 준비 중이에요.");
        if (k === "submit") toast("게임 제출은 아직 준비 중이에요.");
      });
    }
    document.querySelector(".site-footer").addEventListener("click", function (e) {
      var b = e.target.closest("[data-footer]");
      if (b) toast("약관·문의 페이지는 아직 준비 중이에요.");
    });

    document.addEventListener("keydown", function (e) {
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !$("#view-detail").hidden) {
        var prev = $("#dPrev"), next = $("#dNext");
        if (prev && next && document.activeElement && document.activeElement.tagName !== "TEXTAREA") {
          if (e.key === "ArrowLeft") prev.click(); else next.click();
        }
      }
    });

    var sel = $("#langSelect");
    sel.addEventListener("change", function () {
      if (sel.value !== "ko") { sel.value = "ko"; toast("그 언어는 아직 준비 중이에요. 지금은 한국어만 열려 있어요."); }
    });
    $("#contentLevel").addEventListener("change", function () {
      var c = $("#contentLevel"); c.value = "all";
    });
    $("#loginBtn").addEventListener("click", function () {
      toast("로그인은 아직 준비 중이에요. 지금은 누구나 그냥 플레이할 수 있어요.");
    });
    window.addEventListener("hashchange", syncFromHash);
  }

  function start() {
    fetch("games.json", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw new Error("games.json " + r.status); return r.json(); })
      .then(function (data) {
        DATA = data;
        var playable = data.games.filter(function (g) { return g.status === "playable"; }).length;
        $("#heroPlayable").textContent = String(playable);
        if (data.site && data.site.updated) $("#heroUpdated").textContent = data.site.updated;
        bind();
        renderGenreChips();
        renderToolChips();
        renderChart();
        renderGrid();
        syncFromHash();
      })
      .catch(function (err) {
        $("#gameGrid").innerHTML = '<div class="empty"><p>게임 목록(games.json)을 불러오지 못했어요.</p></div>';
        console.error("daon-arcade:", err);
      });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
