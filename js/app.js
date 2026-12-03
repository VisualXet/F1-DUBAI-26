(() => {
  const { t, pickLang, formatDayLabel } = window.GAD26.i18n;
  const {
    initAppState,
    saveLocalState,
    fetchRemoteState,
    getSavedLang,
    saveLang,
    getSavedTheme,
    saveTheme,
    getSavedFont,
    saveFont,
    getSyncMeta,
    verifyEditorPin,
    encryptTokenWithPassphrase,
    decryptTokenWithPassphrase,
    unlockVaultWithPin,
    getEditorSessionToken,
    clearEditorSessionToken,
    getPendingSync,
    setPendingSync,
    publishToGithub
  } = window.GAD26.storage;
  const { generateQrSvg } = window.GAD26.qr;
  const { renderPrintDocument, buildPrintBodyHtml } = window.GAD26.print;
  const {
    getSavedGeminiKey,
    saveGeminiKey,
    prepareImageAndCheckQuality,
    analyzePhotoWithGemini,
    parseRawNotesLocally
  } = window.GAD26.scanner;

  const DAYS = [
    { date: "2026-12-02", img: "./assets/day-02.jpg" },
    { date: "2026-12-03", img: "./assets/day-03.jpg" },
    { date: "2026-12-04", img: "./assets/day-04.jpg" },
    { date: "2026-12-05", img: "./assets/day-05.jpg" },
    { date: "2026-12-06", img: "./assets/day-06.jpg" },
    { date: "2026-12-07", img: "./assets/day-07.jpg" },
    { date: "2026-12-08", img: "./assets/day-08.jpg" }
  ];

  const SVG = {
    chevron: `<svg class="accord-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`,
    back: `<svg class="icon" viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>`,
    pin: `<svg class="icon" viewBox="0 0 24 24"><path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z"/><circle cx="12" cy="11" r="2.2"/></svg>`,
    phone: `<svg class="icon" viewBox="0 0 24 24"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.3 1.8.6 2.7a2 2 0 0 1-.4 2.1L8 9.8a16 16 0 0 0 6.2 6.2l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.5 2.7.6a2 2 0 0 1 1.7 2z"/></svg>`,
    chat: `<svg class="icon" viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-1.9 5.3A8.5 8.5 0 0 1 8.5 20L3 21l1-5.5A8.5 8.5 0 1 1 21 11.5z"/></svg>`,
    lock: `<svg class="icon" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`
  };

  let appState = null;
  let pendingRemoteState = null;
  let lang = getSavedLang();
  let theme = getSavedTheme();
  let fontSize = getSavedFont();
  let activeTab = "schedule";
  let selectedDay = null; // null => Days visual scroll; "YYYY-MM-DD" => expanded Day detail
  let isEditor = false;
  let menuOpen = false;

  const filters = {
    viewMode: "cards",
    pdfZoom: null,
    hotelQuery: "",
    roomQuery: "",
    roomStatus: "all",
    contactQuery: "",
    contactPaddock: "all",
    printScope: "day",
    printDay: "2026-12-04",
    printLang: lang,
    customPublicUrl: ""
  };

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString(lang === "en" ? "en-GB" : "es-ES", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch {
      return iso;
    }
  }

  function getAbuDhabiTodayStr() {
    try {
      return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dubai" });
    } catch {
      return new Date().toISOString().slice(0, 10);
    }
  }

  function getDefaultPublicUrl() {
    if (filters.customPublicUrl) return filters.customPublicUrl;
    const current = window.location.origin + window.location.pathname;
    if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1" || location.protocol === "file:") {
      return (appState && appState.trip && appState.trip.publicUrl) || "https://visualxet.github.io/F1-DUBAI-26/";
    }
    return current.replace(/index\.html$/, "");
  }

  function renderPaddockMiniLogos(passType) {
    if (!passType || passType === "none") return "";
    let html = "";
    if (passType === "mercedes_paddock" || passType === "both") {
      html += `<img class="mini-logo" src="./assets/badge-mercedes-paddock.jpg" alt="Mercedes" />`;
    }
    if (passType === "tag_heuer" || passType === "both") {
      html += `<img class="mini-logo" src="./assets/badge-tagheuer-paddock.jpg" alt="TAG Heuer" />`;
    }
    return html;
  }

  function renderPaddockBadges(passType) {
    if (!passType || passType === "none") return "";
    let out = "";
    if (passType === "mercedes_paddock" || passType === "both") {
      out += `<span class="paddock-badge paddock-badge--mercedes">
        <img class="mini-logo" src="./assets/badge-mercedes-paddock.jpg" alt="Mercedes Paddock Club" />
        <span>Mercedes Paddock</span>
      </span>`;
    }
    if (passType === "tag_heuer" || passType === "both") {
      out += `<span class="paddock-badge paddock-badge--tag">
        <img class="mini-logo" src="./assets/badge-tagheuer-paddock.jpg" alt="TAG Heuer Paddock Club" />
        <span>TAG Heuer Paddock</span>
      </span>`;
    }
    return out ? `<div class="paddock-strip">${out}</div>` : "";
  }

  // ---------- PDF-like Zoom / Pan Viewer ----------

  function getFitZoom(viewportEl) {
    const avail = (viewportEl ? viewportEl.clientWidth : Math.min(window.innerWidth - 48, 760)) - 22;
    return Math.max(0.45, Math.min(1.0, Number((avail / 780).toFixed(2))));
  }

  function buildPdfZoomShell(title, subtitle, tableHtml) {
    const z = filters.pdfZoom || getFitZoom(null);
    return `
      <div class="pdf-toolbar">
        <span style="color:var(--text-muted);">${escapeHtml(t(lang, "zoomHint"))}</span>
        <div class="pdf-zoom-controls">
          <button class="btn btn-sm" id="pdfZoomOutBtn" type="button">${escapeHtml(t(lang, "zoomOut"))}</button>
          <span class="pill" id="pdfZoomPct">${Math.round(z * 100)}%</span>
          <button class="btn btn-sm" id="pdfZoomInBtn" type="button">${escapeHtml(t(lang, "zoomIn"))}</button>
          <button class="btn btn-sm" id="pdfZoomFitBtn" type="button">${escapeHtml(t(lang, "zoomFit"))}</button>
        </div>
      </div>
      <div class="pdf-viewport" id="pdfViewport">
        <div class="pdf-sizer" id="pdfSizer">
          <div class="pdf-sheet" id="pdfSheet">
            <div class="pdf-sheet-header">
              <h3>${escapeHtml(title)}</h3>
              <span>${escapeHtml(subtitle)}</span>
            </div>
            ${tableHtml}
          </div>
        </div>
      </div>
    `;
  }

  function wirePdfZoomControls(container) {
    const vp = container.querySelector("#pdfViewport");
    const sizer = container.querySelector("#pdfSizer");
    const sheet = container.querySelector("#pdfSheet");
    const pct = container.querySelector("#pdfZoomPct");
    if (!vp || !sizer || !sheet) return;

    const applyZoom = (val) => {
      const z = Math.max(0.4, Math.min(2.2, Number(val.toFixed(2))));
      filters.pdfZoom = z;
      sheet.style.transform = `scale(${z})`;
      sizer.style.width = `${Math.ceil(sheet.offsetWidth * z)}px`;
      sizer.style.height = `${Math.ceil(sheet.offsetHeight * z)}px`;
      if (pct) pct.textContent = `${Math.round(z * 100)}%`;
    };

    applyZoom(filters.pdfZoom || getFitZoom(vp));

    container.querySelector("#pdfZoomOutBtn")?.addEventListener("click", () => applyZoom((filters.pdfZoom || getFitZoom(vp)) - 0.15));
    container.querySelector("#pdfZoomInBtn")?.addEventListener("click", () => applyZoom((filters.pdfZoom || getFitZoom(vp)) + 0.15));
    container.querySelector("#pdfZoomFitBtn")?.addEventListener("click", () => applyZoom(getFitZoom(vp)));

    let startDist = 0;
    let startZoom = 1;
    vp.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        startDist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        startZoom = filters.pdfZoom || getFitZoom(vp);
      }
    }, { passive: true });
    vp.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && startDist > 0) {
        const dist = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        applyZoom(startZoom * (dist / startDist));
      }
    }, { passive: true });
  }

  // ---------- Scroll Reveal Observer ----------

  function observeScrollReveal(container) {
    const els = container.querySelectorAll(".day-cover-card, .hotel-card");
    if (!els.length) return;
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("in-view"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    els.forEach((el, idx) => {
      el.style.transitionDelay = `${Math.min(idx * 45, 220)}ms`;
      io.observe(el);
    });
  }

  // ---------- Menu & Chrome ----------

  function setMenuOpen(open) {
    menuOpen = open;
    const menu = document.getElementById("contextMenu");
    const btn = document.getElementById("menuToggleBtn");
    menu.classList.toggle("hidden", !open);
    btn.setAttribute("aria-expanded", String(open));
  }

  function updateHeaderAndChrome() {
    document.documentElement.lang = lang;
    document.documentElement.setAttribute("data-theme", theme);
    document.documentElement.setAttribute("data-font", fontSize);

    document.getElementById("menuBtnLabel").textContent = t(lang, "menuBtn");
    document.getElementById("menuNavLabel").textContent = t(lang, "menuNav");
    document.getElementById("menuPrefsLabel").textContent = t(lang, "menuPrefs");
    document.getElementById("menuInfoLabel").textContent = t(lang, "menuInfo");
    document.getElementById("menuEditorLabel").textContent = t(lang, "menuEditor");
    document.getElementById("menuEditorDot").classList.toggle("hidden", !isEditor);

    const tabLabels = {
      schedule: t(lang, "tabSchedule"),
      passes: t(lang, "tabPasses"),
      hotels: t(lang, "tabHotels"),
      rooms: t(lang, "tabRooms"),
      contacts: t(lang, "tabContacts"),
      print: t(lang, "tabPrint")
    };
    document.querySelectorAll(".nav-item").forEach((btn) => {
      const key = btn.dataset.tab;
      btn.textContent = tabLabels[key];
      if (key === "rooms") {
        btn.classList.toggle("hidden", !isEditor);
      }
      btn.classList.toggle("active", key === activeTab);
    });

    const cardsBtn = document.getElementById("menuViewCardsBtn");
    const listBtn = document.getElementById("menuViewListBtn");
    cardsBtn.textContent = t(lang, "viewCards");
    listBtn.textContent = t(lang, "viewList");
    cardsBtn.classList.toggle("active", filters.viewMode === "cards");
    listBtn.classList.toggle("active", filters.viewMode === "list");

    const fontLabels = { normal: t(lang, "fontNormal"), large: t(lang, "fontLarge"), xlarge: t(lang, "fontXLarge") };
    document.getElementById("fontToggleBtn").textContent = fontLabels[fontSize] || "A";
    document.getElementById("themeToggleBtn").textContent = theme === "dark" ? t(lang, "themeLight") : t(lang, "themeDark");
    document.getElementById("langToggleBtn").textContent = lang === "es" ? "EN" : "ES";
    document.getElementById("syncBtn").textContent = t(lang, "syncNow");
    document.getElementById("editorToggleBtn").textContent = isEditor ? t(lang, "lockEditor") : t(lang, "unlockEditor");

    // Admin-only Info & Operational Status
    const adminInfoSec = document.getElementById("adminInfoSection");
    adminInfoSec.classList.toggle("hidden", !isEditor);
    if (isEditor) {
      const syncMeta = getSyncMeta();
      const onlineStr = navigator.onLine ? t(lang, "online") : t(lang, "offline");
      document.getElementById("adminInfoBox").innerHTML = `
        <div class="admin-info-row"><span>${escapeHtml(t(lang, "connectionLabel"))}</span><strong>${escapeHtml(onlineStr)}</strong></div>
        <div class="admin-info-row"><span>${escapeHtml(t(lang, "lastSync"))}</span><strong>${escapeHtml(formatDateTime(appState.meta.updatedAt))}</strong></div>
        <div class="admin-info-row"><span>${escapeHtml(t(lang, "lastChecked"))}</span><strong>${escapeHtml(formatDateTime(syncMeta && syncMeta.lastCheckedAt))}</strong></div>
        <div class="admin-info-row"><span>${escapeHtml(t(lang, "opVersion"))}</span><strong>v${escapeHtml(appState.meta.version || 1)} · SW v30${getPendingSync() ? " · Pendiente subir" : ""}</strong></div>
        <div class="admin-info-row"><span>${escapeHtml(t(lang, "hotelInfo"))}</span><strong>${escapeHtml(appState.trip.hotel.name)}</strong></div>
      `;
    }

    // Update available banner text (if visible)
    document.getElementById("updateBannerText").textContent = t(lang, "updateAvailableMsg");
    document.getElementById("updateBannerBtn").textContent = t(lang, "updateNowBtn");
    document.getElementById("updateBanner").classList.toggle("hidden", !pendingRemoteState);
    document.getElementById("editorMenuSection").classList.toggle("hidden", !isEditor);
    document.getElementById("openScannerBtn").textContent = t(lang, "openScannerBtn");
    document.getElementById("publishGithubBtn").textContent = t(lang, "publishGithubBtn");
    document.getElementById("copyGuestLinkBtn").textContent = t(lang, "copyGuestLink");
    document.getElementById("editorQrBtn").textContent = t(lang, "editorQrBtn");
    document.getElementById("exportJsonBtn").textContent = t(lang, "exportJson");
    document.getElementById("copyJsonBtn").textContent = t(lang, "copyJson");
    document.getElementById("importJsonLabel").textContent = t(lang, "importJson");
    document.getElementById("resetServerBtn").textContent = t(lang, "resetLocal");
    document.getElementById("clearExamplesBtn").textContent = t(lang, "clearExamples");
  }

  // ---------- 1-Line Expandable Accordion Helper ----------

  function wireAccordions(container) {
    container.querySelectorAll(".accord-summary").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".accord-card");
        card.classList.toggle("open");
      });
    });
  }

  // ---------- Tab Renderers ----------

  function formatTimeRange(startTime, endTime) {
    const s = String(startTime || "").trim();
    const e = String(endTime || "").trim();
    if (!e || e === s) return s;
    return `${s} – ${e}`;
  }

  function renderScheduleTab(container) {
    const allEvents = [...appState.schedule].sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

    // List / PDF Mode
    if (filters.viewMode === "list") {
      const targetEvents = selectedDay ? allEvents.filter((e) => e.date === selectedDay) : allEvents;
      const uniqueDays = [...new Set(targetEvents.map((e) => e.date))];
      const rowsHtml = uniqueDays
        .map((d) => {
          const dayItems = targetEvents.filter((e) => e.date === d);
          return `
            <tr class="pdf-day-sep"><td colspan="5">${escapeHtml(formatDayLabel(d, lang))} · ${d}</td></tr>
            ${dayItems
              .map((ev) => `
                <tr>
                  <td style="white-space:nowrap;"><strong>${escapeHtml(formatTimeRange(ev.startTime, ev.endTime))}</strong></td>
                  <td>${escapeHtml(t(lang, `type_${ev.type}`))}</td>
                  <td><strong>${escapeHtml(pickLang(ev.title, lang))}</strong></td>
                  <td>${escapeHtml(pickLang(ev.location, lang))}</td>
                  <td>${escapeHtml(pickLang(ev.publicNotes, lang)) || "—"}</td>
                </tr>
              `)
              .join("")}
          `;
        })
        .join("");

      container.innerHTML = `
        <div class="section-bar">
          <h2 class="section-title">${escapeHtml(t(lang, "tabSchedule"))}</h2>
          ${isEditor ? `<button class="btn btn-primary btn-sm" id="addEventBtn" type="button">${escapeHtml(t(lang, "addEvent"))}</button>` : ""}
        </div>
        ${buildPdfZoomShell(
          pickLang(appState.trip.title, lang),
          pickLang(appState.trip.subtitle, lang),
          `<table class="pdf-table">
            <thead>
              <tr>
                <th style="width:13%">${lang === "en" ? "Time" : "Horario"}</th>
                <th style="width:14%">${escapeHtml(t(lang, "type"))}</th>
                <th style="width:27%">${lang === "en" ? "Activity" : "Actividad"}</th>
                <th style="width:22%">${lang === "en" ? "Venue" : "Lugar"}</th>
                <th style="width:24%">${escapeHtml(t(lang, "notesLabel"))}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>`
        )}
      `;
      if (isEditor) document.getElementById("addEventBtn").addEventListener("click", () => openEventModal(null));
      wirePdfZoomControls(container);
      return;
    }

    // Expanded Day Detail View (with dynamic spring transition + 1-line expandable cards)
    if (selectedDay) {
      const dayObj = DAYS.find((d) => d.date === selectedDay) || { date: selectedDay, img: "./assets/hero-f1-abudhabi.jpg" };
      const dayEvents = allEvents.filter((e) => e.date === selectedDay);

      container.innerHTML = `
        <div class="day-detail-view">
          <div class="day-detail-hero">
            <img src="${dayObj.img}" alt="${escapeHtml(formatDayLabel(selectedDay, lang))}" />
            <div class="day-detail-hero-inner">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
                <button class="back-pill" id="backToDaysBtn" type="button">${SVG.back}<span>${escapeHtml(t(lang, "backToDays"))}</span></button>
                ${isEditor ? `<button class="btn btn-primary btn-sm" id="addEventBtn" type="button">${escapeHtml(t(lang, "addEvent"))}</button>` : ""}
              </div>
              <div class="day-detail-title-anim">
                <div class="day-cover-date">${escapeHtml(formatDayLabel(selectedDay, lang))}</div>
                <div class="day-cover-summary">${dayEvents.length} ${escapeHtml(dayEvents.length === 1 ? t(lang, "eventSingular") : t(lang, "eventsCount"))}</div>
              </div>
            </div>
          </div>

          <div class="accord-list">
            ${
              dayEvents.length === 0
                ? `<div class="card"><p style="margin:0;color:var(--text-muted);">${escapeHtml(t(lang, "noResults"))}</p></div>`
                : dayEvents
                    .map((ev, idx) => {
                      const grp = (appState.groups || []).find((g) => g.id === ev.groupId);
                      const grpLabel = grp ? pickLang(grp.label, lang) : ev.groupId;
                      const pubNotes = pickLang(ev.publicNotes, lang);
                      return `
                        <article class="accord-card stagger-in" style="animation-delay:${420 + idx * 90}ms;">
                          <button class="accord-summary" type="button">
                            <span class="accord-key">${escapeHtml(ev.startTime)}</span>
                            <span class="accord-title">${escapeHtml(pickLang(ev.title, lang))}</span>
                            ${SVG.chevron}
                          </button>
                          <div class="accord-body-wrap">
                            <div class="accord-body-inner">
                              <div class="accord-body">
                                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px;">
                                  <span class="badge badge-${escapeHtml(ev.type)}">${escapeHtml(t(lang, `type_${ev.type}`))}</span>
                                  <span class="pill">${escapeHtml(formatTimeRange(ev.startTime, ev.endTime))}</span>
                                  <span class="pill">${escapeHtml(grpLabel)}</span>
                                </div>
                                <div class="card-meta">${SVG.pin}<span>${escapeHtml(pickLang(ev.location, lang))}</span></div>
                                ${pubNotes ? `<div class="card-notes">${escapeHtml(pubNotes)}</div>` : ""}
                                ${
                                  isEditor && ev.internalNotes
                                    ? `<div class="internal-notes">${SVG.lock}<span><strong>${escapeHtml(t(lang, "internalNotesLabel"))}:</strong> ${escapeHtml(ev.internalNotes)}</span></div>`
                                    : ""
                                }
                                ${
                                  isEditor
                                    ? `<div class="card-actions">
                                        <button class="btn btn-sm" data-action="edit-event" data-id="${escapeHtml(ev.id)}" type="button">${escapeHtml(t(lang, "edit"))}</button>
                                        <button class="btn btn-sm btn-danger" data-action="delete-event" data-id="${escapeHtml(ev.id)}" type="button">${escapeHtml(t(lang, "delete"))}</button>
                                      </div>`
                                    : ""
                                }
                              </div>
                            </div>
                          </div>
                        </article>
                      `;
                    })
                    .join("")
            }
          </div>
        </div>
      `;

      document.getElementById("backToDaysBtn").addEventListener("click", () => {
        const view = container.querySelector(".day-detail-view");
        if (view) view.classList.add("exiting");
        setTimeout(() => {
          selectedDay = null;
          renderMain();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }, 220);
      });
      if (isEditor) {
        document.getElementById("addEventBtn").addEventListener("click", () => openEventModal({ date: selectedDay }));
      }
      wireAccordions(container);
      return;
    }

    // Main Scroll: Visual Days Stack ONLY (1 image per day, click to dynamically expand)
    const todayStr = getAbuDhabiTodayStr();
    container.innerHTML = `
      ${
        isEditor
          ? `<div class="section-bar"><h2 class="section-title">${escapeHtml(t(lang, "tabSchedule"))}</h2><button class="btn btn-primary btn-sm" id="addEventBtn" type="button">${escapeHtml(t(lang, "addEvent"))}</button></div>`
          : ""
      }
      <div class="days-stack">
        ${DAYS.map((dObj) => {
          const dayItems = allEvents.filter((e) => e.date === dObj.date);
          const isPast = dObj.date < todayStr;
          const summary = dayItems.map((e) => pickLang(e.title, lang)).slice(0, 2).join(" · ") || "—";
          const countLabel = isPast
            ? t(lang, "dayPassed")
            : `${dayItems.length} ${dayItems.length === 1 ? t(lang, "eventSingular") : t(lang, "eventsCount")}`;
          return `
            <button class="day-cover-card ${isPast ? "day-cover-card--past" : ""}" data-open-day="${dObj.date}" type="button">
              <img class="day-cover-img" src="${dObj.img}" alt="${escapeHtml(formatDayLabel(dObj.date, lang))}" loading="lazy" />
              <div class="day-cover-overlay"></div>
              <div class="day-cover-body">
                <div class="day-cover-top">
                  <span class="day-cover-date">${escapeHtml(formatDayLabel(dObj.date, lang))}</span>
                  <span class="day-cover-count">${escapeHtml(countLabel)}</span>
                </div>
                ${!isPast ? `<p class="day-cover-summary">${escapeHtml(summary)}</p>` : ""}
              </div>
            </button>
          `;
        }).join("")}
      </div>
    `;

    container.querySelectorAll("[data-open-day]").forEach((card) => {
      card.addEventListener("click", () => {
        openDayCinematically(card.dataset.openDay, card);
      });
    });
    if (isEditor) {
      document.getElementById("addEventBtn").addEventListener("click", () => openEventModal(null));
    }
    observeScrollReveal(container);
  }

  function renderPassesTab(container) {
    const passes = appState.passes || [];
    const concerts = appState.concerts || [];

    const passesHtml = passes
      .map((p) => {
        const logoSrc =
          p.category === "mercedes_paddock"
            ? "./assets/badge-mercedes-paddock.jpg"
            : p.category === "tag_heuer"
            ? "./assets/badge-tagheuer-paddock.jpg"
            : "";
        const schedHtml =
          Array.isArray(p.scheduleItems) && p.scheduleItems.length
            ? `<div class="hosp-schedule">
                <div class="hosp-schedule-title">${escapeHtml(t(lang, "hospitalityScheduleLabel"))}</div>
                ${p.scheduleItems
                  .map(
                    (it) => `<div class="hosp-row">
                      <strong>${escapeHtml(pickLang(it.day, lang))}</strong>
                      <span>${escapeHtml(pickLang(it.text, lang))}</span>
                    </div>`
                  )
                  .join("")}
              </div>`
            : "";

        return `
          <article class="accord-card">
            <button class="accord-summary" type="button">
              ${logoSrc ? `<img class="mini-logo" src="${logoSrc}" alt="" />` : `<span class="status-dot status-dot--${escapeHtml(p.status)}"></span>`}
              <span class="accord-title">${escapeHtml(pickLang(p.title, lang))}</span>
              ${SVG.chevron}
            </button>
            <div class="accord-body-wrap">
              <div class="accord-body-inner">
                <div class="accord-body">
                  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
                    <span class="badge badge-f1_paddock">${escapeHtml(t(lang, `pass_${p.category}`))}</span>
                    <span class="badge badge-${escapeHtml(p.status)}">${escapeHtml(t(lang, `status_${p.status}`))}</span>
                  </div>
                  <div style="font-size:0.82rem;color:var(--text-muted);line-height:1.55;">
                    <strong>${escapeHtml(t(lang, "group"))}:</strong> ${escapeHtml(pickLang(p.holderGroup, lang))}<br/>
                    <strong>${escapeHtml(t(lang, "gate"))}:</strong> ${escapeHtml(p.accessGate)}<br/>
                    <strong>${escapeHtml(t(lang, "dressCode"))}:</strong> ${escapeHtml(pickLang(p.dressCode, lang))}
                  </div>
                  ${pickLang(p.notes, lang) ? `<div class="card-notes">${escapeHtml(pickLang(p.notes, lang))}</div>` : ""}
                  ${schedHtml}
                  ${
                    isEditor
                      ? `<div class="card-actions">
                          <button class="btn btn-sm" data-action="edit-pass" data-id="${escapeHtml(p.id)}" type="button">${escapeHtml(t(lang, "edit"))}</button>
                          <button class="btn btn-sm btn-danger" data-action="delete-pass" data-id="${escapeHtml(p.id)}" type="button">${escapeHtml(t(lang, "delete"))}</button>
                        </div>`
                      : ""
                  }
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    const concertsHtml = concerts
      .map(
        (c) => `
          <article class="concert-card">
            <button class="concert-cover-btn" type="button">
              <img src="${escapeHtml(c.img)}" alt="${escapeHtml(c.artist)}" loading="lazy" />
              <div class="concert-cover-overlay"></div>
              <div class="concert-cover-body">
                <div class="concert-top-meta">
                  <span class="concert-day-pill">${escapeHtml(formatDayLabel(c.date, lang))} · ${escapeHtml(c.time)}</span>
                  <span class="concert-day-pill" style="color:var(--gold);border-color:rgba(212,168,83,0.4);">${escapeHtml(pickLang(c.tag, lang))}</span>
                </div>
                <div>
                  <div class="concert-artist">${escapeHtml(c.artist)}</div>
                  <div class="concert-sub">${escapeHtml(c.venue)}</div>
                </div>
              </div>
            </button>
            <div class="concert-details-wrap">
              <div class="concert-details-inner">
                <div class="concert-details-body">
                  <div class="card-meta">${SVG.pin}<span>${escapeHtml(c.venue)} · ${escapeHtml(c.time)}</span></div>
                  <div style="font-size:0.8rem;color:var(--accent);font-weight:600;margin-bottom:6px;">${escapeHtml(pickLang(c.access, lang))}</div>
                  <div class="card-notes">${escapeHtml(pickLang(c.notes, lang))}</div>
                </div>
              </div>
            </div>
          </article>
        `
      )
      .join("");

    container.innerHTML = `
      <div class="section-bar">
        <h2 class="section-title">${escapeHtml(t(lang, "tabPasses"))}</h2>
        ${isEditor ? `<button class="btn btn-primary btn-sm" id="addPassBtn" type="button">${escapeHtml(t(lang, "addPass"))}</button>` : ""}
      </div>
      <div class="sub-heading">${escapeHtml(t(lang, "hospitalityHeading"))}</div>
      <div class="accord-list">${passesHtml}</div>

      ${
        concerts.length
          ? `<div class="sub-heading">${escapeHtml(t(lang, "concertsHeading"))}</div>
             <div class="concerts-stack">${concertsHtml}</div>`
          : ""
      }
    `;
    wireAccordions(container);
    container.querySelectorAll(".concert-cover-btn").forEach((btn) => {
      btn.addEventListener("click", () => btn.closest(".concert-card").classList.toggle("open"));
    });
    if (isEditor) document.getElementById("addPassBtn").addEventListener("click", () => openPassModal(null));
  }

  function getRoomOccupants(roomNumber) {
    const target = String(roomNumber || "").trim().toLowerCase();
    if (!target) return [];
    return (appState.contacts || []).filter((c) => String(c.room || "").trim().toLowerCase() === target);
  }

  function renderRoomsTab(container) {
    const q = filters.roomQuery.trim().toLowerCase();
    const rooms = (appState.roomServices || [])
      .filter((r) => {
        if (filters.roomStatus !== "all" && r.status !== filters.roomStatus) return false;
        if (q) {
          const occ = getRoomOccupants(r.room);
          const occText = occ.map((g) => `${g.name} ${g.phone} ${g.hotel || ""}`).join(" ");
          const hay = `${r.room} ${r.hotel || ""} ${occText} ${pickLang(r.items, lang)} ${pickLang(r.notes, lang)}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true }));

    const body =
      rooms.length === 0
        ? `<div class="card"><p style="margin:0;color:var(--text-muted);">${escapeHtml(t(lang, "noResults"))}</p></div>`
        : filters.viewMode === "list"
        ? buildPdfZoomShell(
            t(lang, "tabRooms"),
            pickLang(appState.trip.title, lang),
            `<table class="pdf-table">
              <thead>
                <tr>
                  <th style="width:10%">${escapeHtml(t(lang, "roomNumber"))}</th>
                  <th style="width:32%">${escapeHtml(t(lang, "roomGuestsTitle"))}</th>
                  <th style="width:28%">${escapeHtml(t(lang, "itemsLabel"))}</th>
                  <th style="width:12%">${escapeHtml(t(lang, "status"))}</th>
                  <th style="width:18%">${escapeHtml(t(lang, "notesLabel"))}</th>
                </tr>
              </thead>
              <tbody>
                ${rooms
                  .map((r) => {
                    const occ = getRoomOccupants(r.room);
                    const guestsCell = occ.length
                      ? occ
                          .map((g) => {
                            const ptLabel = g.passType && g.passType !== "none" ? t(lang, `pass_${g.passType}`) : "";
                            return `<div><strong>${escapeHtml(g.name)}</strong>${g.phone ? ` · ${escapeHtml(g.phone)}` : ""}${ptLabel ? ` <span style="opacity:0.8;">(${escapeHtml(ptLabel)})</span>` : ""}</div>`;
                          })
                          .join("")
                      : "—";
                    return `<tr>
                      <td><strong>${escapeHtml(r.room)}</strong>${occ.length >= 2 ? `<div style="font-size:0.72em;color:#0f766e;font-weight:700;">${escapeHtml(t(lang, "doubleRoomTag"))}</div>` : ""}</td>
                      <td>${guestsCell}</td>
                      <td style="white-space:pre-line;">${escapeHtml(pickLang(r.items, lang)) || "—"}</td>
                      <td>${escapeHtml(t(lang, `status_${r.status}`))}</td>
                      <td style="white-space:pre-line;">${escapeHtml(pickLang(r.notes, lang)) || "—"}</td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>`
          )
        : `<div class="accord-list">
            ${rooms
              .map((r) => {
                const occ = getRoomOccupants(r.room);
                const hotelName = r.hotel || (occ[0] && occ[0].hotel) || appState.trip.hotel.name;
                const rawItems = pickLang(r.items, lang);
                const itemLines = rawItems.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                const firstLine = itemLines[0] || "";
                const extraCount = itemLines.length > 1 ? ` (+${itemLines.length - 1})` : "";
                const summaryTitle = occ.length
                  ? `${occ.map((g) => g.name).join(" · ")}${firstLine ? ` — ${firstLine}${extraCount}` : ""}`
                  : firstLine
                  ? `${firstLine}${extraCount}`
                  : `${t(lang, "roomNumber")} ${r.room}`;
                const guestsHtml = occ.length
                  ? `<div class="room-guest-list">
                      ${occ
                        .map((g) => {
                          const cleanDigits = String(g.phone || "").replace(/[^0-9+]/g, "");
                          const waDigits = cleanDigits.replace(/^\+/, "");
                          return `
                            <div class="room-guest-row">
                              <div class="room-guest-row-head">
                                <div class="room-guest-name-wrap">
                                  ${renderPaddockMiniLogos(g.passType)}
                                  <span>${escapeHtml(g.name)}</span>
                                </div>
                                ${renderPaddockBadges(g.passType)}
                              </div>
                              ${
                                g.phone
                                  ? `<div class="room-guest-actions">
                                      <a class="phone-link" href="tel:${escapeHtml(cleanDigits)}">${SVG.phone}<span>${escapeHtml(g.phone)}</span></a>
                                      ${waDigits ? `<a class="phone-link" href="https://wa.me/${escapeHtml(waDigits)}" target="_blank" rel="noopener noreferrer">${SVG.chat}<span>${escapeHtml(t(lang, "whatsappNow"))}</span></a>` : ""}
                                    </div>`
                                  : ""
                              }
                            </div>
                          `;
                        })
                        .join("")}
                    </div>`
                  : "";
                return `
                <article class="accord-card">
                  <button class="accord-summary" type="button">
                    <span class="accord-key">${escapeHtml(r.room)}</span>
                    <span class="accord-title">${escapeHtml(summaryTitle)}</span>
                    ${occ.length >= 2 ? `<span class="room-double-tag">${escapeHtml(t(lang, "doubleRoomTag"))}</span>` : ""}
                    <span class="status-dot status-dot--${escapeHtml(r.status)}"></span>
                    ${SVG.chevron}
                  </button>
                  <div class="accord-body-wrap">
                    <div class="accord-body-inner">
                      <div class="accord-body">
                        <div class="card-meta">${SVG.pin}<span><strong>${escapeHtml(hotelName)}</strong></span></div>
                        ${guestsHtml}
                        <span class="badge badge-${escapeHtml(r.status)}">${escapeHtml(t(lang, `status_${r.status}`))}</span>
                        ${rawItems ? `<div class="card-notes" style="white-space:pre-line;margin-top:8px;">${escapeHtml(rawItems)}</div>` : ""}
                        ${pickLang(r.notes, lang) ? `<div class="card-notes" style="white-space:pre-line;opacity:0.85;">${escapeHtml(pickLang(r.notes, lang))}</div>` : ""}
                        ${
                          isEditor
                            ? `<div class="card-actions">
                                <button class="btn btn-sm" data-action="edit-room" data-id="${escapeHtml(r.id)}" type="button">${escapeHtml(t(lang, "edit"))}</button>
                                <button class="btn btn-sm btn-danger" data-action="delete-room" data-id="${escapeHtml(r.id)}" type="button">${escapeHtml(t(lang, "delete"))}</button>
                              </div>`
                            : ""
                        }
                      </div>
                    </div>
                  </div>
                </article>
              `;
              })
              .join("")}
          </div>`;

    container.innerHTML = `
      <div class="section-bar">
        <h2 class="section-title">${escapeHtml(t(lang, "tabRooms"))}</h2>
        ${isEditor ? `<button class="btn btn-primary btn-sm" id="addRoomBtn" type="button">${escapeHtml(t(lang, "addRoomService"))}</button>` : ""}
      </div>
      <div class="filters-bar">
        <input class="input" id="roomSearchInput" type="search" value="${escapeHtml(filters.roomQuery)}" placeholder="${escapeHtml(t(lang, "roomPlaceholder"))}" />
        <select class="select" id="roomStatusFilter">
          <option value="all">${escapeHtml(t(lang, "allStatuses"))}</option>
          <option value="pending" ${filters.roomStatus === "pending" ? "selected" : ""}>${escapeHtml(t(lang, "status_pending"))}</option>
          <option value="confirmed" ${filters.roomStatus === "confirmed" ? "selected" : ""}>${escapeHtml(t(lang, "status_confirmed"))}</option>
          <option value="delivered" ${filters.roomStatus === "delivered" ? "selected" : ""}>${escapeHtml(t(lang, "status_delivered"))}</option>
        </select>
      </div>
      ${body}
    `;

    document.getElementById("roomSearchInput").addEventListener("input", (e) => {
      filters.roomQuery = e.target.value;
      renderMain();
    });
    document.getElementById("roomStatusFilter").addEventListener("change", (e) => {
      filters.roomStatus = e.target.value;
      renderMain();
    });
    if (isEditor) document.getElementById("addRoomBtn").addEventListener("click", () => openRoomModal(null));
    if (filters.viewMode === "list") wirePdfZoomControls(container);
    else wireAccordions(container);
  }

  function renderContactsTab(container) {
    const q = filters.contactQuery.trim().toLowerCase();
    const filtered = (appState.contacts || []).filter((c) => {
      const pt = c.passType || "none";
      if (filters.contactPaddock === "mercedes_paddock" && pt !== "mercedes_paddock" && pt !== "both") return false;
      if (filters.contactPaddock === "tag_heuer" && pt !== "tag_heuer" && pt !== "both") return false;
      if (!q) return true;
      const hay = `${c.name} ${c.hotel || ""} ${c.phone} ${c.room || ""} ${pickLang(c.role, lang)}`.toLowerCase();
      return hay.includes(q);
    });

    // Group roommates together by room number (even if alphabetically apart), rooms sorted numerically, no-room contacts last
    const roomBuckets = new Map();
    const noRoomList = [];
    filtered.forEach((c) => {
      const rm = String(c.room || "").trim();
      if (!rm) {
        noRoomList.push(c);
      } else {
        const key = rm.toLowerCase();
        if (!roomBuckets.has(key)) roomBuckets.set(key, { room: rm, members: [] });
        roomBuckets.get(key).members.push(c);
      }
    });
    const sortedGroups = Array.from(roomBuckets.values()).sort((a, b) =>
      a.room.localeCompare(b.room, undefined, { numeric: true })
    );
    sortedGroups.forEach((g) => g.members.sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""))));
    noRoomList.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));

    const contacts = [...sortedGroups.flatMap((g) => g.members), ...noRoomList];

    const renderContactCard = (c, isDouble) => {
      const cleanDigits = String(c.phone || "").replace(/[^0-9+]/g, "");
      const waDigits = cleanDigits.replace(/^\+/, "");
      const hotelName = c.hotel || appState.trip.hotel.name;
      return `
        <article class="accord-card">
          <button class="accord-summary" type="button">
            ${renderPaddockMiniLogos(c.passType)}
            <span class="accord-title">${escapeHtml(c.name)}</span>
            ${c.room ? `<span class="accord-key" style="min-width:auto;font-size:0.82rem;">${escapeHtml(c.room)}</span>` : ""}
            ${isDouble ? `<span class="room-double-tag">${escapeHtml(t(lang, "doubleRoomTag"))}</span>` : ""}
            ${SVG.chevron}
          </button>
          <div class="accord-body-wrap">
            <div class="accord-body-inner">
              <div class="accord-body">
                <div class="card-meta">${SVG.pin}<span><strong>${escapeHtml(hotelName)}</strong>${c.room ? ` · ${escapeHtml(t(lang, "roomNumber"))} ${escapeHtml(c.room)}${isDouble ? ` (${escapeHtml(t(lang, "doubleRoomTag"))})` : ""}` : ""}</span></div>
                <div style="color:var(--text-muted);margin-bottom:6px;">${escapeHtml(pickLang(c.role, lang))}</div>
                ${renderPaddockBadges(c.passType)}
                <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
                  <a class="phone-link" href="tel:${escapeHtml(cleanDigits)}">${SVG.phone}<span>${escapeHtml(c.phone)}</span></a>
                  ${waDigits ? `<a class="phone-link" href="https://wa.me/${escapeHtml(waDigits)}" target="_blank" rel="noopener noreferrer">${SVG.chat}<span>${escapeHtml(t(lang, "whatsappNow"))}</span></a>` : ""}
                </div>
                ${
                  isEditor
                    ? `<div class="card-actions">
                        <button class="btn btn-sm" data-action="edit-contact" data-id="${escapeHtml(c.id)}" type="button">${escapeHtml(t(lang, "edit"))}</button>
                        <button class="btn btn-sm btn-danger" data-action="delete-contact" data-id="${escapeHtml(c.id)}" type="button">${escapeHtml(t(lang, "delete"))}</button>
                      </div>`
                    : ""
                }
              </div>
            </div>
          </div>
        </article>
      `;
    };

    const body =
      contacts.length === 0
        ? `<div class="card"><p style="margin:0;color:var(--text-muted);">${escapeHtml(t(lang, "noResults"))}</p></div>`
        : filters.viewMode === "list"
        ? buildPdfZoomShell(
            t(lang, "tabContacts"),
            pickLang(appState.trip.title, lang),
            `<table class="pdf-table">
              <thead>
                <tr>
                  <th style="width:22%">${escapeHtml(t(lang, "contactName"))}</th>
                  <th style="width:18%">${escapeHtml(t(lang, "contactPhone"))}</th>
                  <th style="width:24%">${escapeHtml(t(lang, "contactHotelLabel"))}</th>
                  <th style="width:10%">${escapeHtml(t(lang, "roomNumber"))}</th>
                  <th style="width:26%">Paddock Club</th>
                </tr>
              </thead>
              <tbody>
                ${contacts
                  .map((c) => {
                    const cleanDigits = String(c.phone || "").replace(/[^0-9+]/g, "");
                    const ptLabel = c.passType && c.passType !== "none" ? t(lang, `pass_${c.passType}`) : "—";
                    const hotelName = c.hotel || appState.trip.hotel.name;
                    return `<tr>
                      <td><strong>${escapeHtml(c.name)}</strong></td>
                      <td><a href="tel:${escapeHtml(cleanDigits)}" style="color:#0f766e;font-weight:700;">${escapeHtml(c.phone)}</a></td>
                      <td>${escapeHtml(hotelName)}</td>
                      <td>${escapeHtml(c.room || "—")}</td>
                      <td>${escapeHtml(ptLabel)}</td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>`
          )
        : `<div class="accord-list">
            ${sortedGroups
              .map((g) => {
                const isDouble = g.members.length >= 2;
                if (isDouble) {
                  const hotelName = g.members[0].hotel || appState.trip.hotel.name;
                  return `
                    <div class="contact-room-group">
                      <div class="contact-room-group-head">
                        <span>${escapeHtml(t(lang, "roomNumber"))} ${escapeHtml(g.room)} · ${escapeHtml(hotelName)}</span>
                        <span class="room-double-tag">${escapeHtml(t(lang, "doubleRoomTag"))} (${g.members.length})</span>
                      </div>
                      <div class="accord-list">
                        ${g.members.map((c) => renderContactCard(c, true)).join("")}
                      </div>
                    </div>
                  `;
                }
                return renderContactCard(g.members[0], false);
              })
              .join("")}
            ${noRoomList.map((c) => renderContactCard(c, false)).join("")}
          </div>`;

    container.innerHTML = `
      <div class="section-bar">
        <h2 class="section-title">${escapeHtml(t(lang, "tabContacts"))}</h2>
        ${isEditor ? `<button class="btn btn-primary btn-sm" id="addContactBtn" type="button">${escapeHtml(t(lang, "addContact"))}</button>` : ""}
      </div>
      <div class="filters-bar">
        <input class="input" id="contactSearchInput" type="search" value="${escapeHtml(filters.contactQuery)}" placeholder="${escapeHtml(t(lang, "contactSearchPlaceholder"))}" />
        <select class="select" id="contactPaddockFilter">
          <option value="all">${escapeHtml(t(lang, "allPaddocks"))}</option>
          <option value="mercedes_paddock" ${filters.contactPaddock === "mercedes_paddock" ? "selected" : ""}>${escapeHtml(t(lang, "pass_mercedes_paddock"))}</option>
          <option value="tag_heuer" ${filters.contactPaddock === "tag_heuer" ? "selected" : ""}>${escapeHtml(t(lang, "pass_tag_heuer"))}</option>
        </select>
      </div>
      ${body}
    `;

    document.getElementById("contactSearchInput").addEventListener("input", (e) => {
      filters.contactQuery = e.target.value;
      renderMain();
    });
    document.getElementById("contactPaddockFilter").addEventListener("change", (e) => {
      filters.contactPaddock = e.target.value;
      renderMain();
    });
    if (isEditor) document.getElementById("addContactBtn").addEventListener("click", () => openContactModal(null));
    if (filters.viewMode === "list") wirePdfZoomControls(container);
    else wireAccordions(container);
  }

  function renderPrintTab(container) {
    if (!isEditor && filters.printScope === "rooms") {
      filters.printScope = "day";
    }
    const dayOptions = DAYS
      .map((d) => `<option value="${d.date}" ${filters.printDay === d.date ? "selected" : ""}>${escapeHtml(formatDayLabel(d.date, lang))} (${d.date})</option>`)
      .join("");

    const previewHtml = buildPrintBodyHtml(appState, {
      scope: filters.printScope,
      day: filters.printDay,
      lang: filters.printLang
    });

    container.innerHTML = `
      <div class="section-bar">
        <h2 class="section-title">${escapeHtml(t(lang, "tabPrint"))}</h2>
      </div>
      <section class="card" style="margin-bottom:14px;">
        <div class="filters-bar">
          <div>
            <label class="field-label">${escapeHtml(t(lang, "printScope"))}</label>
            <select class="select" id="printScopeSelect">
              <option value="day" ${filters.printScope === "day" ? "selected" : ""}>${escapeHtml(t(lang, "scopeDay"))}</option>
              <option value="full" ${filters.printScope === "full" ? "selected" : ""}>${escapeHtml(t(lang, "scopeFull"))}</option>
              <option value="guest" ${filters.printScope === "guest" ? "selected" : ""}>${escapeHtml(t(lang, "scopeGuest"))}</option>
              ${isEditor ? `<option value="rooms" ${filters.printScope === "rooms" ? "selected" : ""}>${escapeHtml(t(lang, "scopeRooms"))}</option>` : ""}
            </select>
          </div>
          <div id="printDayWrap" class="${filters.printScope === "day" ? "" : "hidden"}">
            <label class="field-label">${escapeHtml(t(lang, "printDaySelect"))}</label>
            <select class="select" id="printDaySelect">${dayOptions}</select>
          </div>
          <div>
            <label class="field-label">${escapeHtml(t(lang, "printLang"))}</label>
            <select class="select" id="printLangSelect">
              <option value="es" ${filters.printLang === "es" ? "selected" : ""}>Español (ES)</option>
              <option value="en" ${filters.printLang === "en" ? "selected" : ""}>English (EN)</option>
            </select>
          </div>
        </div>
        <button class="btn btn-primary" id="doPrintBtn" type="button">${escapeHtml(t(lang, "generatePrint"))}</button>
      </section>

      ${buildPdfZoomShell(pickLang(appState.trip.title, lang), t(lang, `scope${filters.printScope.charAt(0).toUpperCase() + filters.printScope.slice(1)}`), previewHtml)}
    `;

    wirePdfZoomControls(container);

    document.getElementById("printScopeSelect").addEventListener("change", (e) => {
      filters.printScope = e.target.value;
      renderMain();
    });
    document.getElementById("printDaySelect").addEventListener("change", (e) => {
      filters.printDay = e.target.value;
      renderMain();
    });
    document.getElementById("printLangSelect").addEventListener("change", (e) => {
      filters.printLang = e.target.value;
      renderMain();
    });
    document.getElementById("doPrintBtn").addEventListener("click", () => {
      renderPrintDocument(appState, {
        scope: filters.printScope,
        day: filters.printDay,
        lang: filters.printLang
      });
      window.print();
    });
  }

  function resolveHotelCoverImg(h) {
    if (h && h.img && String(h.img).trim()) return String(h.img).trim();
    const n = String((h && h.name) || "").toLowerCase();
    if (/marriot+.*palm|palm.*jumeirah/.test(n)) return "./assets/hotel-marriott-palm.jpg";
    if (/w\s+abu\s*dhabi/.test(n)) return "./assets/hotel-w-abudhabi.jpg";
    return "";
  }

  function ensureHotelDirectorySeeded() {
    if (!appState) return;
    if (!Array.isArray(appState.hotelDirectory) || appState.hotelDirectory.length === 0) {
      const defDir =
        window.GAD26 && window.GAD26.DEFAULT_STATE && Array.isArray(window.GAD26.DEFAULT_STATE.hotelDirectory)
          ? JSON.parse(JSON.stringify(window.GAD26.DEFAULT_STATE.hotelDirectory))
          : [];
      if (defDir.length) {
        appState.hotelDirectory = defDir;
      } else if (appState.trip && appState.trip.hotel && appState.trip.hotel.name) {
        appState.hotelDirectory = [
          {
            id: "htl-base",
            name: appState.trip.hotel.name,
            tag: { es: "Hotel Base", en: "Base Hotel" },
            address: appState.trip.hotel.address || "",
            phone: appState.trip.hotel.emergencyPhone || "",
            website: "",
            checkIn: "15:00",
            checkOut: "12:00",
            breakfast: "",
            lunch: "",
            dinner: "",
            wifiNetwork: "",
            wifiPassword: "",
            facilities: { es: "", en: "" },
            notes: { es: "", en: "" },
            img: ""
          }
        ];
      } else {
        appState.hotelDirectory = [];
      }
    }
    // Auto-ensure hotels already assigned to guests (e.g. Marriott Palm Jumeirah) appear in hotelDirectory
    const seen = new Set(appState.hotelDirectory.map((h) => String(h.name || "").trim().toLowerCase().replace(/\s+/g, " ")));
    (appState.contacts || []).forEach((c) => {
      const raw = String(c.hotel || "").trim();
      if (!raw) return;
      const norm = raw.toLowerCase().replace(/\s+/g, " ");
      if (seen.has(norm)) return;
      // Avoid creating duplicate if Marriott Palm Jumeirah is already matched with 1 't' or 2 't's
      if (/marriot+.*palm/.test(norm) && Array.from(seen).some((k) => /marriot+.*palm/.test(k))) return;
      seen.add(norm);
      const isMarriottPalm = /marriot+.*palm/.test(norm);
      appState.hotelDirectory.unshift({
        id: `htl-${norm.replace(/[^a-z0-9]+/g, "-").slice(0, 24)}`,
        name: isMarriottPalm ? "Marriott Resort Palm Jumeirah, Dubai" : raw,
        tag: isMarriottPalm
          ? { es: "Palm West Beach · Dubai", en: "Palm West Beach · Dubai" }
          : { es: "Hotel del viaje", en: "Trip Hotel" },
        address: isMarriottPalm ? "Palm West Beach, Palm Jumeirah, Dubai, UAE" : "",
        phone: isMarriottPalm ? "+971 4 666 1111" : "",
        website: isMarriottPalm ? "https://www.marriott.com/en-us/hotels/dxbpj-marriott-resort-palm-jumeirah-dubai/overview/" : "",
        checkIn: "15:00",
        checkOut: "12:00",
        breakfast: "",
        lunch: "",
        dinner: "",
        wifiNetwork: "",
        wifiPassword: "",
        facilities: { es: "", en: "" },
        notes: { es: "", en: "" },
        img: isMarriottPalm ? "./assets/hotel-marriott-palm.jpg" : ""
      });
    });
  }

  function renderHotelsTab(container) {
    ensureHotelDirectorySeeded();
    const q = (filters.hotelQuery || "").trim().toLowerCase();
    const list = (appState.hotelDirectory || []).filter((h) => {
      if (!q) return true;
      const hay = `${h.name} ${pickLang(h.tag, lang)} ${h.address || ""} ${h.phone || ""} ${pickLang(h.facilities, lang)} ${pickLang(h.notes, lang)}`.toLowerCase();
      return hay.includes(q);
    });

    const body =
      list.length === 0
        ? `<div class="card"><p style="margin:0;color:var(--text-muted);">${escapeHtml(t(lang, "noResults"))}</p></div>`
        : filters.viewMode === "list"
        ? buildPdfZoomShell(
            t(lang, "tabHotels"),
            pickLang(appState.trip.title, lang),
            `<table class="pdf-table">
              <thead>
                <tr>
                  <th style="width:22%">${escapeHtml(t(lang, "hotelNameLabel"))}</th>
                  <th style="width:24%">${escapeHtml(t(lang, "hotelAddressLabel"))} / ${escapeHtml(t(lang, "hotelPhoneLabel"))}</th>
                  <th style="width:24%">${escapeHtml(t(lang, "hotelBreakfast"))} / ${escapeHtml(t(lang, "hotelLunch"))} / ${escapeHtml(t(lang, "hotelDinner"))}</th>
                  <th style="width:30%">Wi-Fi & Facilities</th>
                </tr>
              </thead>
              <tbody>
                ${list
                  .map((h) => {
                    const hours = [
                      h.breakfast ? `${t(lang, "hotelBreakfast")}: ${h.breakfast}` : "",
                      h.lunch ? `${t(lang, "hotelLunch")}: ${h.lunch}` : "",
                      h.dinner ? `${t(lang, "hotelDinner")}: ${h.dinner}` : ""
                    ]
                      .filter(Boolean)
                      .join("\n");
                    const wifi = h.wifiNetwork ? `Wi-Fi: ${h.wifiNetwork}${h.wifiPassword ? ` (${h.wifiPassword})` : ""}` : "";
                    return `<tr>
                      <td><strong>${escapeHtml(h.name)}</strong>${pickLang(h.tag, lang) ? `<div style="font-size:0.8em;opacity:0.75;">${escapeHtml(pickLang(h.tag, lang))}</div>` : ""}</td>
                      <td>${escapeHtml(h.address || "—")}${h.phone ? `<div style="margin-top:3px;"><strong>${escapeHtml(h.phone)}</strong></div>` : ""}</td>
                      <td style="white-space:pre-line;">${escapeHtml(hours || "—")}</td>
                      <td style="white-space:pre-line;">${escapeHtml([wifi, pickLang(h.facilities, lang)].filter(Boolean).join("\n") || "—")}</td>
                    </tr>`;
                  })
                  .join("")}
              </tbody>
            </table>`
          )
        : `<div class="hotels-stack">
            ${list
              .map((h) => {
                const guestsHere = (appState.contacts || []).filter(
                  (c) => String(c.hotel || "").trim().toLowerCase() === String(h.name || "").trim().toLowerCase()
                ).length;
                const cleanDigits = String(h.phone || "").replace(/[^0-9+]/g, "");
                const mapsQuery = encodeURIComponent(`${h.name} ${h.address || "Abu Dhabi"}`);
                const tagText = pickLang(h.tag, lang);
                const facText = pickLang(h.facilities, lang);
                const notesText = pickLang(h.notes, lang);
                const resolvedImg = resolveHotelCoverImg(h);
                const coverVisual = resolvedImg
                  ? `<img class="hotel-cover-img" src="${escapeHtml(resolvedImg)}" alt="${escapeHtml(h.name)}" loading="lazy" />`
                  : `<div class="hotel-cover-placeholder"></div>`;

                return `
                  <article class="hotel-card">
                    <button class="hotel-cover-btn" type="button">
                      ${coverVisual}
                      <div class="hotel-cover-scrim"></div>
                      <div class="hotel-cover-body">
                        <div class="hotel-cover-top">
                          <span class="hotel-pill">${escapeHtml(tagText || "F1 Hotel · Abu Dhabi")}</span>
                          ${
                            guestsHere > 0
                              ? `<span class="hotel-pill hotel-pill--gold">${guestsHere} ${escapeHtml(guestsHere === 1 ? t(lang, "hotelGuestSingular") : t(lang, "hotelGuestsCount"))}</span>`
                              : !h.img && isEditor
                              ? `<span class="hotel-pill hotel-pill--gold">${escapeHtml(t(lang, "hotelPhotoPending"))}</span>`
                              : ""
                          }
                        </div>
                        <div>
                          <div class="hotel-cover-title">${escapeHtml(h.name)}</div>
                          <div class="hotel-cover-sub">
                            <span>${escapeHtml(h.address || "Abu Dhabi, UAE")}</span>
                            <svg class="icon chevron" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>
                          </div>
                        </div>
                      </div>
                    </button>
                    <div class="hotel-details-wrap">
                      <div class="hotel-details-inner">
                        <div class="hotel-details-body">
                          <div style="display:flex;gap:8px;flex-wrap:wrap;">
                            ${h.phone ? `<a class="phone-link" href="tel:${escapeHtml(cleanDigits)}">${SVG.phone}<span>${escapeHtml(h.phone)}</span></a>` : ""}
                            <a class="phone-link" href="https://www.google.com/maps/search/?api=1&query=${mapsQuery}" target="_blank" rel="noopener noreferrer">${SVG.pin}<span>${escapeHtml(t(lang, "hotelOpenMaps"))}</span></a>
                            ${h.website ? `<a class="phone-link" href="${escapeHtml(h.website)}" target="_blank" rel="noopener noreferrer"><span>Web</span></a>` : ""}
                          </div>

                          <div class="hotel-info-grid">
                            ${
                              h.checkIn || h.checkOut
                                ? `<div class="hotel-info-tile">
                                    <span class="hotel-tile-label">${escapeHtml(t(lang, "hotelCheckIn"))} / ${escapeHtml(t(lang, "hotelCheckOut"))}</span>
                                    <span class="hotel-tile-val">${escapeHtml(h.checkIn || "15:00")} · ${escapeHtml(h.checkOut || "12:00")}</span>
                                  </div>`
                                : ""
                            }
                            ${
                              h.breakfast
                                ? `<div class="hotel-info-tile">
                                    <span class="hotel-tile-label">${escapeHtml(t(lang, "hotelBreakfast"))}</span>
                                    <span class="hotel-tile-val">${escapeHtml(h.breakfast)}</span>
                                  </div>`
                                : ""
                            }
                            ${
                              h.lunch
                                ? `<div class="hotel-info-tile">
                                    <span class="hotel-tile-label">${escapeHtml(t(lang, "hotelLunch"))}</span>
                                    <span class="hotel-tile-val">${escapeHtml(h.lunch)}</span>
                                  </div>`
                                : ""
                            }
                            ${
                              h.dinner
                                ? `<div class="hotel-info-tile">
                                    <span class="hotel-tile-label">${escapeHtml(t(lang, "hotelDinner"))}</span>
                                    <span class="hotel-tile-val">${escapeHtml(h.dinner)}</span>
                                  </div>`
                                : ""
                            }
                            ${
                              h.wifiNetwork || h.wifiPassword
                                ? `<div class="hotel-info-tile hotel-info-tile--full">
                                    <span class="hotel-tile-label">Wi-Fi</span>
                                    <div class="hotel-wifi-row">
                                      <span class="hotel-tile-val">${escapeHtml(h.wifiNetwork || "—")}${h.wifiPassword ? ` · <strong>${escapeHtml(h.wifiPassword)}</strong>` : ""}</span>
                                      ${h.wifiPassword ? `<button class="btn btn-sm" type="button" data-copy-wifi="${escapeHtml(h.wifiPassword)}">${escapeHtml(t(lang, "hotelCopyWifi"))}</button>` : ""}
                                    </div>
                                  </div>`
                                : ""
                            }
                            ${
                              facText
                                ? `<div class="hotel-info-tile hotel-info-tile--full">
                                    <span class="hotel-tile-label">Facilities</span>
                                    <span class="hotel-tile-val" style="white-space:pre-line;">${escapeHtml(facText)}</span>
                                  </div>`
                                : ""
                            }
                          </div>

                          ${notesText ? `<div class="card-notes" style="white-space:pre-line;">${escapeHtml(notesText)}</div>` : ""}

                          ${
                            isEditor
                              ? `<div class="card-actions">
                                  <button class="btn btn-sm" data-action="edit-hotel" data-id="${escapeHtml(h.id)}" type="button">${escapeHtml(t(lang, "edit"))}</button>
                                  <button class="btn btn-sm btn-danger" data-action="delete-hotel" data-id="${escapeHtml(h.id)}" type="button">${escapeHtml(t(lang, "delete"))}</button>
                                </div>`
                              : ""
                          }
                        </div>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join("")}
          </div>`;

    container.innerHTML = `
      <div class="section-bar">
        <h2 class="section-title">${escapeHtml(t(lang, "tabHotels"))}</h2>
        ${isEditor ? `<button class="btn btn-primary btn-sm" id="addHotelBtn" type="button">${escapeHtml(t(lang, "addHotel"))}</button>` : ""}
      </div>
      <div class="filters-bar">
        <input class="input" id="hotelSearchInput" type="search" value="${escapeHtml(filters.hotelQuery || "")}" placeholder="${escapeHtml(t(lang, "hotelSearchPlaceholder"))}" />
      </div>
      ${body}
    `;

    document.getElementById("hotelSearchInput").addEventListener("input", (e) => {
      filters.hotelQuery = e.target.value;
      renderMain();
    });
    if (isEditor) document.getElementById("addHotelBtn").addEventListener("click", () => openHotelModal(null));

    if (filters.viewMode === "list") {
      wirePdfZoomControls(container);
    } else {
      container.querySelectorAll(".hotel-cover-btn").forEach((btn) => {
        btn.addEventListener("click", () => btn.closest(".hotel-card").classList.toggle("open"));
      });
      container.querySelectorAll("[data-copy-wifi]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const val = btn.dataset.copyWifi || "";
          try {
            await navigator.clipboard.writeText(val);
            showToast(t(lang, "hotelWifiCopied"));
          } catch {
            prompt("Wi-Fi", val);
          }
        });
      });
      observeScrollReveal(container);
    }
  }

  function renderMain() {
    if (activeTab === "rooms" && !isEditor) {
      activeTab = "schedule";
    }
    updateHeaderAndChrome();
    const main = document.getElementById("mainView");
    if (activeTab === "schedule") renderScheduleTab(main);
    else if (activeTab === "passes") renderPassesTab(main);
    else if (activeTab === "hotels") renderHotelsTab(main);
    else if (activeTab === "rooms") renderRoomsTab(main);
    else if (activeTab === "contacts") renderContactsTab(main);
    else renderPrintTab(main);
  }

  // ---------- Editor Helpers: Hotels, Time Dropdowns, Auto ES<->EN Translate ----------

  function getKnownHotels() {
    ensureHotelDirectorySeeded();
    const set = new Set();
    (appState.hotelDirectory || []).forEach((h) => { if (h && h.name && h.name.trim()) set.add(h.name.trim()); });
    if (appState && appState.trip && appState.trip.hotel && appState.trip.hotel.name) {
      set.add(appState.trip.hotel.name.trim());
    }
    (appState.hotels || []).forEach((h) => { if (h && h.trim()) set.add(h.trim()); });
    (appState.contacts || []).forEach((c) => { if (c.hotel && c.hotel.trim()) set.add(c.hotel.trim()); });
    return Array.from(set);
  }

  function ensureHotelSaved(hotelName) {
    const clean = String(hotelName || "").trim();
    if (!clean) return;
    appState.hotels = appState.hotels || [];
    if (!appState.hotels.some((h) => h.toLowerCase() === clean.toLowerCase())) {
      appState.hotels.push(clean);
    }
    ensureHotelDirectorySeeded();
    if (!appState.hotelDirectory.some((h) => String(h.name || "").trim().toLowerCase() === clean.toLowerCase())) {
      appState.hotelDirectory.push({
        id: `htl-${Date.now()}`,
        name: clean,
        tag: { es: "Hotel del viaje", en: "Trip Hotel" },
        address: "",
        phone: "",
        website: "",
        checkIn: "15:00",
        checkOut: "12:00",
        breakfast: "",
        lunch: "",
        dinner: "",
        wifiNetwork: "",
        wifiPassword: "",
        facilities: { es: "", en: "" },
        notes: { es: "", en: "" },
        img: ""
      });
    }
  }

  function buildGlassHotelPickerHtml(fieldName, currentHotel) {
    const hotels = getKnownHotels();
    const activeVal = currentHotel || (hotels[0] || "");
    const isKnown = hotels.includes(activeVal);
    const dirMap = new Map(
      (appState.hotelDirectory || []).map((h) => [String(h.name || "").trim().toLowerCase(), h])
    );

    return `
      <div class="hotel-picker" data-hotel-picker="${escapeHtml(fieldName)}">
        <input type="hidden" name="${escapeHtml(fieldName)}" value="${escapeHtml(activeVal)}" />
        <button class="hotel-picker-trigger" type="button">
          <span class="hotel-picker-label">${escapeHtml(activeVal || (lang === "en" ? "Select hotel..." : "Seleccionar hotel..."))}</span>
          <svg class="icon chevron" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg>
        </button>
        <div class="hotel-picker-panel hidden">
          ${hotels
            .map((h) => {
              const info = dirMap.get(h.toLowerCase());
              const sub = info ? info.address || pickLang(info.tag, lang) : "";
              return `
                <button class="hotel-picker-opt ${h === activeVal ? "selected" : ""}" type="button" data-hotel-opt="${escapeHtml(h)}">
                  <span class="hotel-picker-opt-name">${escapeHtml(h)}</span>
                  ${sub ? `<span class="hotel-picker-opt-sub">${escapeHtml(sub)}</span>` : ""}
                </button>
              `;
            })
            .join("")}
          <button class="hotel-picker-opt hotel-picker-opt--new ${!isKnown ? "selected" : ""}" type="button" data-hotel-opt="__new__">
            <span class="hotel-picker-opt-name">+ ${lang === "en" ? "Add new hotel..." : "Añadir nuevo hotel..."}</span>
          </button>
        </div>
        <input class="input hotel-picker-custom ${isKnown ? "hidden" : ""}" name="${escapeHtml(fieldName)}Custom" style="margin-top:6px;" value="${escapeHtml(!isKnown ? activeVal : "")}" placeholder="${lang === "en" ? "Type new hotel name..." : "Escribe el nombre del nuevo hotel..."}" />
      </div>
    `;
  }

  function wireGlassHotelPicker(form, fieldName) {
    const wrap = form.querySelector(`[data-hotel-picker="${fieldName}"]`);
    if (!wrap) return;
    const hidden = wrap.querySelector(`input[name="${fieldName}"]`);
    const trigger = wrap.querySelector(".hotel-picker-trigger");
    const label = wrap.querySelector(".hotel-picker-label");
    const panel = wrap.querySelector(".hotel-picker-panel");
    const custom = wrap.querySelector(".hotel-picker-custom");

    trigger.addEventListener("click", () => {
      const open = panel.classList.toggle("hidden") === false;
      wrap.classList.toggle("open", open);
    });

    wrap.querySelectorAll("[data-hotel-opt]").forEach((opt) => {
      opt.addEventListener("click", () => {
        const val = opt.dataset.hotelOpt;
        wrap.querySelectorAll("[data-hotel-opt]").forEach((o) => o.classList.remove("selected"));
        opt.classList.add("selected");
        panel.classList.add("hidden");
        wrap.classList.remove("open");

        if (val === "__new__") {
          hidden.value = "__new__";
          label.textContent = lang === "en" ? "+ New hotel" : "+ Nuevo hotel";
          custom.classList.remove("hidden");
          custom.focus();
        } else {
          hidden.value = val;
          label.textContent = val;
          custom.classList.add("hidden");
        }
      });
    });
  }

  function buildGlassTimeWheelHtml(inputName, initialTime) {
    const parts = String(initialTime || "10:00").trim().split(":");
    const selH = String(Math.min(23, Math.max(0, parseInt(parts[0], 10) || 0))).padStart(2, "0");
    const rawM = Math.min(59, Math.max(0, parseInt(parts[1], 10) || 0));
    const selM = String(rawM).padStart(2, "0");

    const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
    const mins = Array.from({ length: 12 }, (_, i) => String(i * 5).padStart(2, "0"));
    if (!mins.includes(selM)) {
      mins.push(selM);
      mins.sort();
    }

    return `
      <input type="hidden" name="${escapeHtml(inputName)}" value="${selH}:${selM}" />
      <div class="time-wheel-group" data-time-wheel="${escapeHtml(inputName)}">
        <div class="time-wheel-highlight"></div>
        <div class="time-wheel-col" data-wheel-part="h">
          <div class="time-wheel-pad"></div>
          ${hours.map((h) => `<div class="time-wheel-item ${h === selH ? "active" : ""}" data-val="${h}">${h}</div>`).join("")}
          <div class="time-wheel-pad"></div>
        </div>
        <span class="time-wheel-sep">:</span>
        <div class="time-wheel-col" data-wheel-part="m">
          <div class="time-wheel-pad"></div>
          ${mins.map((m) => `<div class="time-wheel-item ${m === selM ? "active" : ""}" data-val="${m}">${m}</div>`).join("")}
          <div class="time-wheel-pad"></div>
        </div>
      </div>
    `;
  }

  function wireGlassTimeWheels(form) {
    const ITEM_H = 40;
    form.querySelectorAll("[data-time-wheel]").forEach((group) => {
      const name = group.dataset.timeWheel;
      const hiddenInput = form.querySelector(`input[name="${name}"]`);
      const hCol = group.querySelector('[data-wheel-part="h"]');
      const mCol = group.querySelector('[data-wheel-part="m"]');
      if (!hiddenInput || !hCol || !mCol) return;

      const syncHidden = () => {
        const hAct = hCol.querySelector(".time-wheel-item.active");
        const mAct = mCol.querySelector(".time-wheel-item.active");
        if (hAct && mAct) hiddenInput.value = `${hAct.dataset.val}:${mAct.dataset.val}`;
      };

      const wireCol = (col) => {
        const items = Array.from(col.querySelectorAll(".time-wheel-item"));
        const initIdx = Math.max(0, items.findIndex((el) => el.classList.contains("active")));
        requestAnimationFrame(() => {
          col.scrollTo({ top: initIdx * ITEM_H, behavior: "instant" });
        });

        let raf = null;
        col.addEventListener("scroll", () => {
          if (raf) cancelAnimationFrame(raf);
          raf = requestAnimationFrame(() => {
            const idx = Math.max(0, Math.min(items.length - 1, Math.round(col.scrollTop / ITEM_H)));
            items.forEach((el, i) => el.classList.toggle("active", i === idx));
            syncHidden();
          });
        }, { passive: true });

        items.forEach((el, i) => {
          el.addEventListener("click", () => {
            col.scrollTo({ top: i * ITEM_H, behavior: "smooth" });
          });
        });
      };

      wireCol(hCol);
      wireCol(mCol);
    });
  }

  const translateCache = new Map();
  async function autoTranslateText(text, from, to) {
    const clean = String(text || "").trim();
    if (!clean || !navigator.onLine) return "";
    const cacheKey = `${from}|${to}|${clean}`;
    if (translateCache.has(cacheKey)) return translateCache.get(cacheKey);
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=${from}|${to}`;
      const res = await fetch(url);
      if (!res.ok) return "";
      const data = await res.json();
      const translated = data && data.responseData && data.responseData.translatedText;
      if (translated && !/MYMEMORY WARNING/i.test(translated)) {
        translateCache.set(cacheKey, translated);
        return translated;
      }
    } catch {
      // Offline or rate-limited
    }
    return "";
  }

  async function autoTranslateMultiline(text, from, to) {
    const lines = String(text || "").split(/\r?\n/);
    const out = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) {
        out.push("");
      } else {
        const tr = await autoTranslateText(trimmed, from, to);
        out.push(tr || trimmed);
      }
    }
    return out.join("\n");
  }

  function wireAutoTranslatePairs(form, pairs) {
    pairs.forEach(([esName, enName]) => {
      const esEl = form.querySelector(`[name="${esName}"]`);
      const enEl = form.querySelector(`[name="${enName}"]`);
      if (!esEl || !enEl) return;

      let activeLock = false;

      const bindDir = (srcEl, dstEl, from, to) => {
        let timer = null;
        let lastTranslatedSrc = srcEl.value.trim();

        const run = async () => {
          if (activeLock) return;
          const val = srcEl.value.trim();
          if (!val || val === lastTranslatedSrc) return;
          lastTranslatedSrc = val;
          activeLock = true;
          const prevPlaceholder = dstEl.placeholder;
          dstEl.placeholder = from === "es" ? "Translating..." : "Traduciendo...";
          try {
            const tr = val.includes("\n")
              ? await autoTranslateMultiline(val, from, to)
              : await autoTranslateText(val, from, to);
            if (tr && srcEl.value.trim() === val) {
              dstEl.value = tr;
            }
          } finally {
            dstEl.placeholder = prevPlaceholder;
            activeLock = false;
          }
        };

        srcEl.addEventListener("input", () => {
          clearTimeout(timer);
          timer = setTimeout(run, 650);
        });
        srcEl.addEventListener("blur", () => {
          clearTimeout(timer);
          run();
        });
      };

      bindDir(esEl, enEl, "es", "en");
      bindDir(enEl, esEl, "en", "es");
    });
  }

  // ---------- Editor CRUD Modals ----------

  function closeCrudModal() {
    document.getElementById("crudModal").classList.add("hidden");
  }

  let isPublishing = false;

  async function syncPushToGithub(silent = false) {
    const tok = getEditorSessionToken();
    if (!tok) return false;
    if (!navigator.onLine) {
      setPendingSync(true);
      if (!silent) showToast(lang === "en" ? "Saved offline (will upload when online)" : "Guardado en el móvil (se subirá al volver cobertura)");
      return false;
    }
    if (isPublishing) return false;
    isPublishing = true;
    try {
      await publishToGithub("VisualXet", "F1-DUBAI-26", tok, appState);
      setPendingSync(false);
      updateHeaderAndChrome();
      if (!silent) showToast(t(lang, "publishSuccess"));
      return true;
    } catch (err) {
      setPendingSync(true);
      if (!silent) showToast(`${t(lang, "publishError")}: ${err.message}`);
      return false;
    } finally {
      isPublishing = false;
    }
  }

  async function commitLocalEdit() {
    appState.meta.version = (appState.meta.version || 1) + 1;
    appState.meta.updatedAt = new Date().toISOString();
    await saveLocalState(appState);
    setPendingSync(true);
    renderMain();
    if (isEditor && getEditorSessionToken()) {
      await syncPushToGithub(false);
    }
  }

  function openEventModal(existing) {
    const modal = document.getElementById("crudModal");
    const form = document.getElementById("crudForm");
    const isReal = existing && existing.id;
    document.getElementById("crudModalTitle").textContent = isReal ? t(lang, "edit") : t(lang, "addEvent");

    const ev = isReal
      ? existing
      : {
          id: `evt-${Date.now()}`,
          date: (existing && existing.date) || DAYS[0].date,
          startTime: "10:00",
          endTime: "12:00",
          type: "joint",
          groupId: "all",
          title: { es: "", en: "" },
          location: { es: "", en: "" },
          publicNotes: { es: "", en: "" },
          internalNotes: ""
        };

    form.innerHTML = `
      <div class="form-row-2">
        <div>
          <label class="field-label">${t(lang, "date")}</label>
          <select class="select" name="date">
            ${DAYS.map((d) => `<option value="${d.date}" ${ev.date === d.date ? "selected" : ""}>${escapeHtml(formatDayLabel(d.date, lang))} (${d.date})</option>`).join("")}
          </select>
        </div>
        <div>
          <label class="field-label">${t(lang, "type")}</label>
          <select class="select" name="type">
            ${["joint", "free", "transfer", "f1_paddock", "concert"]
              .map((tp) => `<option value="${tp}" ${ev.type === tp ? "selected" : ""}>${t(lang, `type_${tp}`)}</option>`)
              .join("")}
          </select>
        </div>
      </div>
      <div class="form-row-2">
        <div>
          <label class="field-label">${t(lang, "startTime")}</label>
          ${buildGlassTimeWheelHtml("startTime", ev.startTime)}
        </div>
        <div>
          <div class="endtime-toggle-row">
            <label class="field-label" style="margin:0;">${t(lang, "endTime")}</label>
            <label class="endtime-check-label">
              <input type="checkbox" id="eventHasEndTime" ${ev.endTime ? "checked" : ""} />
              <span>${lang === "en" ? "Set end" : "Con fin"}</span>
            </label>
          </div>
          <div id="eventEndTimeWrap" class="${ev.endTime ? "" : "endtime-disabled"}">
            ${buildGlassTimeWheelHtml("endTime", ev.endTime || ev.startTime || "12:00")}
          </div>
        </div>
      </div>
      <div>
        <label class="field-label">${t(lang, "group")}</label>
        <select class="select" name="groupId">
          ${(appState.groups || []).map((g) => `<option value="${g.id}" ${ev.groupId === g.id ? "selected" : ""}>${escapeHtml(pickLang(g.label, lang))}</option>`).join("")}
        </select>
      </div>
      <div><label class="field-label">${t(lang, "titleEs")}</label><input class="input" name="titleEs" value="${escapeHtml(ev.title.es)}" required /></div>
      <div><label class="field-label">${t(lang, "titleEn")}</label><input class="input" name="titleEn" value="${escapeHtml(ev.title.en)}" /></div>
      <div><label class="field-label">${t(lang, "locationEs")}</label><input class="input" name="locationEs" value="${escapeHtml(ev.location.es)}" /></div>
      <div><label class="field-label">${t(lang, "locationEn")}</label><input class="input" name="locationEn" value="${escapeHtml(ev.location.en)}" /></div>
      <div><label class="field-label">${t(lang, "publicNotesEs")}</label><textarea class="textarea" name="pubEs">${escapeHtml(ev.publicNotes.es)}</textarea></div>
      <div><label class="field-label">${t(lang, "publicNotesEn")}</label><textarea class="textarea" name="pubEn">${escapeHtml(ev.publicNotes.en)}</textarea></div>
      <div><label class="field-label">${t(lang, "internalNotesLabel")}</label><textarea class="textarea" name="internalNotes">${escapeHtml(ev.internalNotes || "")}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn" type="button" id="crudCancel">${t(lang, "cancel")}</button>
        <button class="btn btn-primary" type="submit">${t(lang, "save")}</button>
      </div>
    `;

    wireAutoTranslatePairs(form, [
      ["titleEs", "titleEn"],
      ["locationEs", "locationEn"],
      ["pubEs", "pubEn"]
    ]);

    modal.classList.remove("hidden");
    wireGlassTimeWheels(form);
    const hasEndCheck = document.getElementById("eventHasEndTime");
    const endWrap = document.getElementById("eventEndTimeWrap");
    hasEndCheck.addEventListener("change", () => {
      endWrap.classList.toggle("endtime-disabled", !hasEndCheck.checked);
    });
    document.getElementById("crudCancel").onclick = closeCrudModal;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const tEs = fd.get("titleEs") || fd.get("titleEn") || "";
      const tEn = fd.get("titleEn") || tEs;
      const lEs = fd.get("locationEs") || fd.get("locationEn") || "";
      const lEn = fd.get("locationEn") || lEs;
      const pEs = fd.get("pubEs") || fd.get("pubEn") || "";
      const pEn = fd.get("pubEn") || pEs;
      const updated = {
        id: ev.id,
        date: fd.get("date"),
        startTime: fd.get("startTime"),
        endTime: hasEndCheck.checked ? fd.get("endTime") : "",
        type: fd.get("type"),
        groupId: fd.get("groupId"),
        title: { es: tEs, en: tEn },
        location: { es: lEs, en: lEn },
        publicNotes: { es: pEs, en: pEn },
        internalNotes: fd.get("internalNotes")
      };
      const idx = appState.schedule.findIndex((x) => x.id === ev.id);
      if (idx >= 0) appState.schedule[idx] = updated;
      else appState.schedule.push(updated);
      closeCrudModal();
      await commitLocalEdit();
    };
  }

  function openPassModal(existing) {
    const modal = document.getElementById("crudModal");
    const form = document.getElementById("crudForm");
    document.getElementById("crudModalTitle").textContent = existing ? t(lang, "edit") : t(lang, "addPass");

    const p = existing || {
      id: `pass-${Date.now()}`,
      category: "mercedes_paddock",
      day: "2026-12-04",
      title: { es: "", en: "" },
      holderGroup: { es: "", en: "" },
      accessGate: "",
      dressCode: { es: "", en: "" },
      status: "confirmed",
      notes: { es: "", en: "" }
    };

    form.innerHTML = `
      <div class="form-row-2">
        <div>
          <label class="field-label">${t(lang, "category")}</label>
          <select class="select" name="category">
            <option value="mercedes_paddock" ${p.category === "mercedes_paddock" ? "selected" : ""}>${t(lang, "pass_mercedes_paddock")}</option>
            <option value="tag_heuer" ${p.category === "tag_heuer" ? "selected" : ""}>${t(lang, "pass_tag_heuer")}</option>
            <option value="concert" ${p.category === "concert" ? "selected" : ""}>${t(lang, "pass_concert")}</option>
          </select>
        </div>
        <div>
          <label class="field-label">${t(lang, "status")}</label>
          <select class="select" name="status">
            <option value="confirmed" ${p.status === "confirmed" ? "selected" : ""}>${t(lang, "status_confirmed")}</option>
            <option value="pending" ${p.status === "pending" ? "selected" : ""}>${t(lang, "status_pending")}</option>
            <option value="distributed" ${p.status === "distributed" ? "selected" : ""}>${t(lang, "status_distributed")}</option>
          </select>
        </div>
      </div>
      <div><label class="field-label">${t(lang, "titleEs")}</label><input class="input" name="titleEs" value="${escapeHtml(p.title.es)}" required /></div>
      <div><label class="field-label">${t(lang, "titleEn")}</label><input class="input" name="titleEn" value="${escapeHtml(p.title.en)}" required /></div>
      <div><label class="field-label">${t(lang, "holderGroupEs")}</label><input class="input" name="groupEs" value="${escapeHtml(p.holderGroup.es)}" /></div>
      <div><label class="field-label">${t(lang, "holderGroupEn")}</label><input class="input" name="groupEn" value="${escapeHtml(p.holderGroup.en)}" /></div>
      <div><label class="field-label">${t(lang, "gate")}</label><input class="input" name="gate" value="${escapeHtml(p.accessGate)}" /></div>
      <div><label class="field-label">${t(lang, "dressCodeEs")}</label><input class="input" name="dressEs" value="${escapeHtml(p.dressCode.es)}" /></div>
      <div><label class="field-label">${t(lang, "dressCodeEn")}</label><input class="input" name="dressEn" value="${escapeHtml(p.dressCode.en)}" /></div>
      <div><label class="field-label">${t(lang, "notesEs")}</label><textarea class="textarea" name="notesEs">${escapeHtml(p.notes.es)}</textarea></div>
      <div><label class="field-label">${t(lang, "notesEn")}</label><textarea class="textarea" name="notesEn">${escapeHtml(p.notes.en)}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn" type="button" id="crudCancel">${t(lang, "cancel")}</button>
        <button class="btn btn-primary" type="submit">${t(lang, "save")}</button>
      </div>
    `;

    wireAutoTranslatePairs(form, [
      ["titleEs", "titleEn"],
      ["groupEs", "groupEn"],
      ["dressEs", "dressEn"],
      ["notesEs", "notesEn"]
    ]);

    modal.classList.remove("hidden");
    document.getElementById("crudCancel").onclick = closeCrudModal;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const tEs = fd.get("titleEs") || fd.get("titleEn") || "";
      const gEs = fd.get("groupEs") || fd.get("groupEn") || "";
      const dEs = fd.get("dressEs") || fd.get("dressEn") || "";
      const nEs = fd.get("notesEs") || fd.get("notesEn") || "";
      const updated = {
        id: p.id,
        category: fd.get("category"),
        day: p.day,
        title: { es: tEs, en: fd.get("titleEn") || tEs },
        holderGroup: { es: gEs, en: fd.get("groupEn") || gEs },
        accessGate: fd.get("gate"),
        dressCode: { es: dEs, en: fd.get("dressEn") || dEs },
        status: fd.get("status"),
        notes: { es: nEs, en: fd.get("notesEn") || nEs }
      };
      const idx = appState.passes.findIndex((x) => x.id === p.id);
      if (idx >= 0) appState.passes[idx] = updated;
      else appState.passes.push(updated);
      closeCrudModal();
      await commitLocalEdit();
    };
  }

  function openRoomModal(existing) {
    const modal = document.getElementById("crudModal");
    const form = document.getElementById("crudForm");
    document.getElementById("crudModalTitle").textContent = existing ? t(lang, "edit") : t(lang, "addRoomService");

    const r = existing || {
      id: `rs-${Date.now()}`,
      room: "",
      hotel: appState.trip.hotel.name,
      items: { es: "", en: "" },
      status: "pending",
      notes: { es: "", en: "" }
    };

    const initialOccupants = r.room ? getRoomOccupants(r.room) : [];
    const oldRoomNumber = String(r.room || "").trim();
    const initialContactIds = new Set(initialOccupants.map((c) => c.id));

    const hotels = getKnownHotels();
    const currentHotel = r.hotel || (initialOccupants[0] && initialOccupants[0].hotel) || appState.trip.hotel.name;
    const isKnownHotel = hotels.includes(currentHotel);

    const guestDrafts = initialOccupants.length
      ? initialOccupants.map((c) => ({
          contactId: c.id,
          name: c.name || "",
          phone: c.phone || "",
          passType: c.passType || "mercedes_paddock"
        }))
      : [{ contactId: "", name: "", phone: "", passType: "mercedes_paddock" }];

    function buildGuestCardHtml(g, idx) {
      const contactOpts = (appState.contacts || [])
        .map(
          (ct) =>
            `<option value="${escapeHtml(ct.id)}">${escapeHtml(ct.name)}${ct.room ? ` (Hab. ${escapeHtml(ct.room)})` : ""}</option>`
        )
        .join("");
      return `
        <div class="room-guest-editor-card" data-guest-idx="${idx}">
          <input type="hidden" class="rg-contact-id" value="${escapeHtml(g.contactId || "")}" />
          <div class="room-guest-card-top">
            <span class="room-guest-badge">${escapeHtml(t(lang, "guestLabel"))} ${idx + 1}</span>
            ${
              guestDrafts.length > 1
                ? `<button class="btn btn-sm btn-danger rg-remove-btn" type="button" data-remove-idx="${idx}">${escapeHtml(t(lang, "removeGuestFromRoom"))}</button>`
                : ""
            }
          </div>
          ${
            !g.contactId && (appState.contacts || []).length
              ? `<select class="select rg-pick-contact" style="font-size:0.8rem;">
                  <option value="">${escapeHtml(t(lang, "pickExistingContact"))}</option>
                  ${contactOpts}
                </select>`
              : ""
          }
          <div class="form-row-2">
            <div><label class="field-label">${escapeHtml(t(lang, "contactName"))}</label><input class="input rg-name" value="${escapeHtml(g.name)}" placeholder="${lang === "en" ? "Full name" : "Nombre y apellidos"}" /></div>
            <div><label class="field-label">${escapeHtml(t(lang, "contactPhone"))}</label><input class="input rg-phone" value="${escapeHtml(g.phone)}" placeholder="+34 600..." /></div>
          </div>
          <div>
            <label class="field-label">${escapeHtml(t(lang, "paddockPassLabel"))}</label>
            <select class="select rg-pass">
              <option value="mercedes_paddock" ${g.passType === "mercedes_paddock" ? "selected" : ""}>${escapeHtml(t(lang, "pass_mercedes_paddock"))}</option>
              <option value="tag_heuer" ${g.passType === "tag_heuer" ? "selected" : ""}>${escapeHtml(t(lang, "pass_tag_heuer"))}</option>
              <option value="both" ${g.passType === "both" ? "selected" : ""}>${escapeHtml(t(lang, "pass_both"))}</option>
              <option value="none" ${!g.passType || g.passType === "none" ? "selected" : ""}>${escapeHtml(t(lang, "pass_none"))}</option>
            </select>
          </div>
        </div>
      `;
    }

    form.innerHTML = `
      <div class="form-row-2">
        <div><label class="field-label">${t(lang, "roomNumber")}</label><input class="input" name="room" value="${escapeHtml(r.room)}" required /></div>
        <div>
          <label class="field-label">${t(lang, "status")}</label>
          <select class="select" name="status">
            <option value="pending" ${r.status === "pending" ? "selected" : ""}>${t(lang, "status_pending")}</option>
            <option value="confirmed" ${r.status === "confirmed" ? "selected" : ""}>${t(lang, "status_confirmed")}</option>
            <option value="delivered" ${r.status === "delivered" ? "selected" : ""}>${t(lang, "status_delivered")}</option>
          </select>
        </div>
      </div>
      <div>
        <label class="field-label">${t(lang, "contactHotelLabel")}</label>
        ${buildGlassHotelPickerHtml("hotelSelect", currentHotel)}
      </div>
      <div class="room-guests-editor">
        <div class="room-guests-editor-head">
          <label class="field-label" style="margin:0;">${escapeHtml(t(lang, "roomGuestsTitle"))}</label>
          <button class="btn btn-sm btn-primary" type="button" id="addRoomGuestBtn"></button>
        </div>
        <div id="roomGuestsList" style="display:flex;flex-direction:column;gap:8px;"></div>
      </div>
      <div><label class="field-label">${t(lang, "itemsEs")} (una línea por artículo)</label><textarea class="textarea" rows="4" name="itemsEs" placeholder="2 cajas Coca-Cola Zero&#10;2 botellas agua con gas&#10;1 cubo de hielo">${escapeHtml(r.items.es)}</textarea></div>
      <div><label class="field-label">${t(lang, "itemsEn")} (one item per line)</label><textarea class="textarea" rows="4" name="itemsEn" placeholder="2 cases Coca-Cola Zero&#10;2 bottles sparkling water&#10;1 ice bucket">${escapeHtml(r.items.en)}</textarea></div>
      <div><label class="field-label">${t(lang, "notesEs")}</label><textarea class="textarea" name="notesEs">${escapeHtml(r.notes.es)}</textarea></div>
      <div><label class="field-label">${t(lang, "notesEn")}</label><textarea class="textarea" name="notesEn">${escapeHtml(r.notes.en)}</textarea></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn" type="button" id="crudCancel">${t(lang, "cancel")}</button>
        <button class="btn btn-primary" type="submit">${t(lang, "save")}</button>
      </div>
    `;

    wireGlassHotelPicker(form, "hotelSelect");

    const guestsListEl = document.getElementById("roomGuestsList");
    const addGuestBtn = document.getElementById("addRoomGuestBtn");

    function snapshotGuestDraftsFromDom() {
      const cards = guestsListEl.querySelectorAll(".room-guest-editor-card");
      cards.forEach((card, i) => {
        if (!guestDrafts[i]) return;
        guestDrafts[i].contactId = card.querySelector(".rg-contact-id").value;
        guestDrafts[i].name = card.querySelector(".rg-name").value;
        guestDrafts[i].phone = card.querySelector(".rg-phone").value;
        guestDrafts[i].passType = card.querySelector(".rg-pass").value;
      });
    }

    function renderGuestDrafts() {
      addGuestBtn.textContent = guestDrafts.length < 2 ? t(lang, "addSecondGuest") : t(lang, "addAnotherGuest");
      guestsListEl.innerHTML = guestDrafts.map((g, idx) => buildGuestCardHtml(g, idx)).join("");

      guestsListEl.querySelectorAll(".rg-remove-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          snapshotGuestDraftsFromDom();
          const idx = Number(btn.dataset.removeIdx);
          guestDrafts.splice(idx, 1);
          renderGuestDrafts();
        });
      });

      guestsListEl.querySelectorAll(".rg-pick-contact").forEach((sel) => {
        sel.addEventListener("change", () => {
          const picked = (appState.contacts || []).find((ct) => ct.id === sel.value);
          if (!picked) return;
          const cardIdx = Number(sel.closest(".room-guest-editor-card").dataset.guestIdx);
          snapshotGuestDraftsFromDom();
          guestDrafts[cardIdx] = {
            contactId: picked.id,
            name: picked.name || "",
            phone: picked.phone || "",
            passType: picked.passType || "mercedes_paddock"
          };
          renderGuestDrafts();
        });
      });
    }

    renderGuestDrafts();
    addGuestBtn.addEventListener("click", () => {
      snapshotGuestDraftsFromDom();
      guestDrafts.push({ contactId: "", name: "", phone: "", passType: "mercedes_paddock" });
      renderGuestDrafts();
    });

    wireAutoTranslatePairs(form, [
      ["itemsEs", "itemsEn"],
      ["notesEs", "notesEn"]
    ]);

    modal.classList.remove("hidden");
    document.getElementById("crudCancel").onclick = closeCrudModal;
    form.onsubmit = async (e) => {
      e.preventDefault();
      snapshotGuestDraftsFromDom();
      const fd = new FormData(form);
      const newRoomNum = String(fd.get("room") || "").trim();
      const chosenHotel =
        fd.get("hotelSelect") === "__new__"
          ? String(fd.get("hotelSelectCustom") || "").trim() || appState.trip.hotel.name
          : fd.get("hotelSelect");
      ensureHotelSaved(chosenHotel);

      // Sync guests in this room with appState.contacts
      appState.contacts = appState.contacts || [];
      const keptContactIds = new Set();
      const activeGuestNames = [];

      guestDrafts.forEach((g, idx) => {
        const cleanName = String(g.name || "").trim();
        const cleanPhone = String(g.phone || "").trim();
        const passType = g.passType || "mercedes_paddock";
        if (!cleanName) return;
        activeGuestNames.push(cleanName);

        let existingCt = g.contactId ? appState.contacts.find((c) => c.id === g.contactId) : null;
        if (!existingCt) {
          existingCt = appState.contacts.find(
            (c) => String(c.name || "").trim().toLowerCase() === cleanName.toLowerCase()
          );
        }

        if (existingCt) {
          existingCt.name = cleanName;
          if (cleanPhone) existingCt.phone = cleanPhone;
          existingCt.passType = passType;
          existingCt.hotel = chosenHotel;
          existingCt.room = newRoomNum;
          keptContactIds.add(existingCt.id);
        } else {
          const newId = `ct-${Date.now()}-${idx}`;
          const groupId =
            passType === "mercedes_paddock"
              ? "paddock-mercedes"
              : passType === "tag_heuer"
              ? "paddock-tag"
              : "all";
          appState.contacts.push({
            id: newId,
            name: cleanName,
            phone: cleanPhone,
            hotel: chosenHotel,
            groupId,
            passType,
            role: { es: "Invitado", en: "Guest" },
            room: newRoomNum
          });
          keptContactIds.add(newId);
        }
      });

      // Unlink any contact that was previously assigned to this room and was removed in the modal
      if (oldRoomNumber) {
        appState.contacts.forEach((c) => {
          if (initialContactIds.has(c.id) && !keptContactIds.has(c.id)) {
            if (String(c.room || "").trim().toLowerCase() === oldRoomNumber.toLowerCase()) {
              c.room = "";
            }
          }
        });
      }

      const iEs = fd.get("itemsEs") || fd.get("itemsEn") || "";
      const nEs = fd.get("notesEs") || fd.get("notesEn") || "";
      const updated = {
        id: r.id,
        room: newRoomNum,
        hotel: chosenHotel,
        guestName: activeGuestNames.length ? activeGuestNames.join(" & ") : `Habitación ${newRoomNum}`,
        items: { es: iEs, en: fd.get("itemsEn") || iEs },
        status: fd.get("status"),
        notes: { es: nEs, en: fd.get("notesEn") || nEs },
        updatedAt: new Date().toISOString()
      };
      const idx = appState.roomServices.findIndex((x) => x.id === r.id);
      if (idx >= 0) appState.roomServices[idx] = updated;
      else appState.roomServices.push(updated);
      closeCrudModal();
      await commitLocalEdit();
    };
  }

  function openContactModal(existing) {
    const modal = document.getElementById("crudModal");
    const form = document.getElementById("crudForm");
    document.getElementById("crudModalTitle").textContent = existing ? t(lang, "edit") : t(lang, "addContact");

    const c = existing || {
      id: `ct-${Date.now()}`,
      name: "",
      phone: "",
      hotel: appState.trip.hotel.name,
      groupId: "all",
      passType: "mercedes_paddock",
      role: { es: "", en: "" },
      room: ""
    };

    const hotels = getKnownHotels();
    const currentHotel = c.hotel || appState.trip.hotel.name;
    const isKnownHotel = hotels.includes(currentHotel);

    form.innerHTML = `
      <div><label class="field-label">${t(lang, "contactName")}</label><input class="input" name="name" value="${escapeHtml(c.name)}" required /></div>
      <div>
        <label class="field-label">${t(lang, "contactHotelLabel")}</label>
        ${buildGlassHotelPickerHtml("hotelSelect", currentHotel)}
      </div>
      <div class="form-row-2">
        <div><label class="field-label">${t(lang, "contactPhone")}</label><input class="input" name="phone" value="${escapeHtml(c.phone)}" required /></div>
        <div><label class="field-label">${t(lang, "roomNumber")}</label><input class="input" name="room" value="${escapeHtml(c.room || "")}" /></div>
      </div>
      <div>
        <label class="field-label">${t(lang, "paddockPassLabel")}</label>
        <select class="select" name="passType">
          <option value="mercedes_paddock" ${c.passType === "mercedes_paddock" ? "selected" : ""}>${t(lang, "pass_mercedes_paddock")}</option>
          <option value="tag_heuer" ${c.passType === "tag_heuer" ? "selected" : ""}>${t(lang, "pass_tag_heuer")}</option>
          <option value="both" ${c.passType === "both" ? "selected" : ""}>${t(lang, "pass_both")}</option>
          <option value="none" ${!c.passType || c.passType === "none" ? "selected" : ""}>${t(lang, "pass_none")}</option>
        </select>
      </div>
      <div><label class="field-label">${t(lang, "contactRoleEs")}</label><input class="input" name="roleEs" value="${escapeHtml(c.role.es)}" /></div>
      <div><label class="field-label">${t(lang, "contactRoleEn")}</label><input class="input" name="roleEn" value="${escapeHtml(c.role.en)}" /></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn" type="button" id="crudCancel">${t(lang, "cancel")}</button>
        <button class="btn btn-primary" type="submit">${t(lang, "save")}</button>
      </div>
    `;

    wireGlassHotelPicker(form, "hotelSelect");

    wireAutoTranslatePairs(form, [["roleEs", "roleEn"]]);

    modal.classList.remove("hidden");
    document.getElementById("crudCancel").onclick = closeCrudModal;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const chosenHotel =
        fd.get("hotelSelect") === "__new__"
          ? String(fd.get("hotelSelectCustom") || "").trim() || appState.trip.hotel.name
          : fd.get("hotelSelect");
      ensureHotelSaved(chosenHotel);
      const rEs = fd.get("roleEs") || fd.get("roleEn") || "";
      const rEn = fd.get("roleEn") || rEs;
      const updated = {
        id: c.id,
        name: fd.get("name"),
        phone: fd.get("phone"),
        hotel: chosenHotel,
        groupId: c.groupId || "all",
        passType: fd.get("passType"),
        role: { es: rEs, en: rEn },
        room: fd.get("room")
      };
      appState.contacts = appState.contacts || [];
      const idx = appState.contacts.findIndex((x) => x.id === c.id);
      if (idx >= 0) appState.contacts[idx] = updated;
      else appState.contacts.push(updated);
      closeCrudModal();
      await commitLocalEdit();
    };
  }

  function openHotelModal(existing) {
    ensureHotelDirectorySeeded();
    const modal = document.getElementById("crudModal");
    const form = document.getElementById("crudForm");
    document.getElementById("crudModalTitle").textContent = existing ? t(lang, "edit") : t(lang, "addHotel");

    const h = existing || {
      id: `htl-${Date.now()}`,
      name: "",
      tag: { es: "", en: "" },
      address: "",
      phone: "",
      website: "",
      checkIn: "15:00",
      checkOut: "12:00",
      breakfast: "",
      lunch: "",
      dinner: "",
      wifiNetwork: "",
      wifiPassword: "",
      facilities: { es: "", en: "" },
      notes: { es: "", en: "" },
      img: ""
    };

    form.innerHTML = `
      <div><label class="field-label">${escapeHtml(t(lang, "hotelNameLabel"))}</label><input class="input" name="name" value="${escapeHtml(h.name)}" required /></div>
      <div class="form-row-2">
        <div><label class="field-label">${escapeHtml(t(lang, "hotelTagEs"))}</label><input class="input" name="tagEs" value="${escapeHtml((h.tag && h.tag.es) || "")}" placeholder="Ej. Hotel Base · Yas Island" /></div>
        <div><label class="field-label">${escapeHtml(t(lang, "hotelTagEn"))}</label><input class="input" name="tagEn" value="${escapeHtml((h.tag && h.tag.en) || "")}" placeholder="e.g. Base Hotel · Yas Island" /></div>
      </div>
      <div><label class="field-label">${escapeHtml(t(lang, "hotelAddressLabel"))}</label><input class="input" name="address" value="${escapeHtml(h.address || "")}" placeholder="Yas Island, Abu Dhabi, UAE" /></div>
      <div class="form-row-2">
        <div><label class="field-label">${escapeHtml(t(lang, "hotelPhoneLabel"))}</label><input class="input" name="phone" value="${escapeHtml(h.phone || "")}" placeholder="+971 2..." /></div>
        <div><label class="field-label">${escapeHtml(t(lang, "hotelWebLabel"))}</label><input class="input" name="website" value="${escapeHtml(h.website || "")}" placeholder="https://..." /></div>
      </div>
      <div class="form-row-2">
        <div><label class="field-label">${escapeHtml(t(lang, "hotelCheckIn"))}</label><input class="input" name="checkIn" value="${escapeHtml(h.checkIn || "15:00")}" placeholder="15:00" /></div>
        <div><label class="field-label">${escapeHtml(t(lang, "hotelCheckOut"))}</label><input class="input" name="checkOut" value="${escapeHtml(h.checkOut || "12:00")}" placeholder="12:00" /></div>
      </div>
      <div><label class="field-label">${escapeHtml(t(lang, "hotelBreakfast"))}</label><input class="input" name="breakfast" value="${escapeHtml(h.breakfast || "")}" placeholder="06:30 – 10:30" /></div>
      <div class="form-row-2">
        <div><label class="field-label">${escapeHtml(t(lang, "hotelLunch"))}</label><input class="input" name="lunch" value="${escapeHtml(h.lunch || "")}" placeholder="12:30 – 15:30" /></div>
        <div><label class="field-label">${escapeHtml(t(lang, "hotelDinner"))}</label><input class="input" name="dinner" value="${escapeHtml(h.dinner || "")}" placeholder="18:30 – 22:30" /></div>
      </div>
      <div class="form-row-2">
        <div><label class="field-label">${escapeHtml(t(lang, "hotelWifiNet"))}</label><input class="input" name="wifiNetwork" value="${escapeHtml(h.wifiNetwork || "")}" /></div>
        <div><label class="field-label">${escapeHtml(t(lang, "hotelWifiPass"))}</label><input class="input" name="wifiPassword" value="${escapeHtml(h.wifiPassword || "")}" /></div>
      </div>
      <div><label class="field-label">${escapeHtml(t(lang, "hotelFacilitiesEs"))}</label><textarea class="textarea" rows="3" name="facilitiesEs" placeholder="Piscina, Spa, Gimnasio 24h, Shuttle circuito...">${escapeHtml((h.facilities && h.facilities.es) || "")}</textarea></div>
      <div><label class="field-label">${escapeHtml(t(lang, "hotelFacilitiesEn"))}</label><textarea class="textarea" rows="3" name="facilitiesEn" placeholder="Pool, Spa, 24h Gym, Circuit shuttle...">${escapeHtml((h.facilities && h.facilities.en) || "")}</textarea></div>
      <div><label class="field-label">${escapeHtml(t(lang, "notesEs"))}</label><textarea class="textarea" rows="2" name="notesEs">${escapeHtml((h.notes && h.notes.es) || "")}</textarea></div>
      <div><label class="field-label">${escapeHtml(t(lang, "notesEn"))}</label><textarea class="textarea" rows="2" name="notesEn">${escapeHtml((h.notes && h.notes.en) || "")}</textarea></div>
      <div><label class="field-label">${escapeHtml(t(lang, "hotelImgLabel"))}</label><input class="input" name="img" value="${escapeHtml(h.img || "")}" placeholder="./assets/hotel-....jpg" /></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button class="btn" type="button" id="crudCancel">${t(lang, "cancel")}</button>
        <button class="btn btn-primary" type="submit">${t(lang, "save")}</button>
      </div>
    `;

    wireAutoTranslatePairs(form, [
      ["tagEs", "tagEn"],
      ["facilitiesEs", "facilitiesEn"],
      ["notesEs", "notesEn"]
    ]);

    modal.classList.remove("hidden");
    document.getElementById("crudCancel").onclick = closeCrudModal;
    form.onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const cleanName = String(fd.get("name") || "").trim();
      const tEs = fd.get("tagEs") || fd.get("tagEn") || "";
      const fEs = fd.get("facilitiesEs") || fd.get("facilitiesEn") || "";
      const nEs = fd.get("notesEs") || fd.get("notesEn") || "";
      const updated = {
        id: h.id,
        name: cleanName,
        tag: { es: tEs, en: fd.get("tagEn") || tEs },
        address: String(fd.get("address") || "").trim(),
        phone: String(fd.get("phone") || "").trim(),
        website: String(fd.get("website") || "").trim(),
        checkIn: String(fd.get("checkIn") || "").trim(),
        checkOut: String(fd.get("checkOut") || "").trim(),
        breakfast: String(fd.get("breakfast") || "").trim(),
        lunch: String(fd.get("lunch") || "").trim(),
        dinner: String(fd.get("dinner") || "").trim(),
        wifiNetwork: String(fd.get("wifiNetwork") || "").trim(),
        wifiPassword: String(fd.get("wifiPassword") || "").trim(),
        facilities: { es: fEs, en: fd.get("facilitiesEn") || fEs },
        notes: { es: nEs, en: fd.get("notesEn") || nEs },
        img: String(fd.get("img") || "").trim()
      };
      const idx = appState.hotelDirectory.findIndex((x) => x.id === h.id);
      if (idx >= 0) appState.hotelDirectory[idx] = updated;
      else appState.hotelDirectory.push(updated);
      ensureHotelSaved(cleanName);
      closeCrudModal();
      await commitLocalEdit();
    };
  }

  // ---------- Event Listeners & Boot ----------

  function wireGlobalEvents() {
    window.addEventListener("scroll", () => {
      document.getElementById("stickyNav").classList.toggle("scrolled", window.scrollY > 8);
    }, { passive: true });

    document.getElementById("brandHomeBtn").addEventListener("click", () => {
      activeTab = "schedule";
      selectedDay = null;
      filters.viewMode = "cards";
      setMenuOpen(false);
      renderMain();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("menuToggleBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      setMenuOpen(!menuOpen);
    });
    document.addEventListener("click", (e) => {
      if (menuOpen && !e.target.closest(".menu-wrap")) setMenuOpen(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && menuOpen) setMenuOpen(false);
    });

    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeTab = btn.dataset.tab;
        if (activeTab === "schedule") selectedDay = null;
        setMenuOpen(false);
        renderMain();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    document.getElementById("menuViewCardsBtn").addEventListener("click", () => {
      filters.viewMode = "cards";
      setMenuOpen(false);
      renderMain();
    });
    document.getElementById("menuViewListBtn").addEventListener("click", () => {
      filters.viewMode = "list";
      setMenuOpen(false);
      renderMain();
    });

    document.getElementById("fontToggleBtn").addEventListener("click", () => {
      const order = ["normal", "large", "xlarge"];
      fontSize = order[(order.indexOf(fontSize) + 1) % order.length];
      saveFont(fontSize);
      updateHeaderAndChrome();
    });

    document.getElementById("themeToggleBtn").addEventListener("click", () => {
      theme = theme === "dark" ? "light" : "dark";
      saveTheme(theme);
      updateHeaderAndChrome();
    });

    document.getElementById("langToggleBtn").addEventListener("click", () => {
      lang = lang === "es" ? "en" : "es";
      filters.printLang = lang;
      saveLang(lang);
      renderMain();
    });

    document.getElementById("syncBtn").addEventListener("click", async () => {
      setMenuOpen(false);
      showToast(t(lang, "syncing"));
      try {
        const remote = await fetchRemoteState();
        const localVer = (appState.meta && appState.meta.version) || 0;
        const remoteVer = (remote.meta && remote.meta.version) || 0;
        if (remoteVer !== localVer || remote.meta.updatedAt !== appState.meta.updatedAt) {
          appState = remote;
          await saveLocalState(appState);
          showToast(t(lang, "syncSuccess"));
        } else {
          showToast(t(lang, "syncUpToDate"));
        }
        renderMain();
      } catch {
        showToast(t(lang, "syncError"));
      } finally {
        updateHeaderAndChrome();
      }
    });

    const pinModal = document.getElementById("pinModal");
    document.getElementById("editorToggleBtn").addEventListener("click", () => {
      setMenuOpen(false);
      if (isEditor) {
        isEditor = false;
        clearEditorSessionToken();
        renderMain();
        return;
      }
      document.getElementById("pinModalTitle").textContent = t(lang, "unlockEditor");
      document.getElementById("pinModalPrompt").textContent = t(lang, "pinPrompt");
      document.getElementById("pinInput").placeholder = t(lang, "pinPlaceholder");
      document.getElementById("pinInput").value = "";
      document.getElementById("pinError").classList.add("hidden");
      document.getElementById("pinCancelBtn").textContent = t(lang, "cancel");
      document.getElementById("pinSubmitBtn").textContent = t(lang, "unlock");
      pinModal.classList.remove("hidden");
      document.getElementById("pinInput").focus();
    });

    document.getElementById("pinCancelBtn").addEventListener("click", () => pinModal.classList.add("hidden"));

    document.getElementById("pinForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const pin = document.getElementById("pinInput").value;
      const ok = await verifyEditorPin(pin, appState.meta.editorPinHash);
      if (!ok) {
        const errEl = document.getElementById("pinError");
        errEl.textContent = t(lang, "pinInvalid");
        errEl.classList.remove("hidden");
        return;
      }
      try {
        await unlockVaultWithPin(pin);
      } catch {
        // Offline / file:// fallback: editor still unlocks locally
      }
      isEditor = true;
      pinModal.classList.add("hidden");
      renderMain();
      if (getPendingSync() && navigator.onLine && getEditorSessionToken()) {
        await syncPushToGithub(false);
      } else {
        showToast(lang === "en" ? "Editor unlocked (auto-sync active)" : "Modo Editor activo (publicación automática activada)");
      }
    });

    document.getElementById("copyGuestLinkBtn").addEventListener("click", async () => {
      setMenuOpen(false);
      const url = getDefaultPublicUrl();
      try {
        await navigator.clipboard.writeText(url);
        showToast(`${t(lang, "copiedGuestLink")}: ${url}`);
      } catch {
        prompt(t(lang, "copiedGuestLink"), url);
      }
    });

    const qrModal = document.getElementById("qrModal");
    function renderEditorQrModal() {
      const publicUrl = getDefaultPublicUrl();
      document.getElementById("qrModalTitle").textContent = t(lang, "qrTitle");
      document.getElementById("qrModalDesc").textContent = t(lang, "qrDesc");
      document.getElementById("qrUrlLabel").textContent = t(lang, "publicUrlLabel");
      document.getElementById("qrUrlInput").value = publicUrl;
      document.getElementById("qrUpdateBtn").textContent = t(lang, "updateQr");
      document.getElementById("qrDownloadBtn").textContent = t(lang, "downloadQr");
      document.getElementById("qrCloseBtn").textContent = t(lang, "close");
      try {
        document.getElementById("qrModalPreview").innerHTML = generateQrSvg(publicUrl, 220);
      } catch (err) {
        document.getElementById("qrModalPreview").innerHTML = `<p style="color:#b91c1c;font-size:12px;">${escapeHtml(err.message)}</p>`;
      }
    }

    document.getElementById("editorQrBtn").addEventListener("click", () => {
      setMenuOpen(false);
      if (!isEditor) return;
      renderEditorQrModal();
      qrModal.classList.remove("hidden");
    });

    document.getElementById("qrUpdateBtn").addEventListener("click", () => {
      const val = document.getElementById("qrUrlInput").value.trim();
      if (val) {
        filters.customPublicUrl = val;
        renderEditorQrModal();
      }
    });

    document.getElementById("qrDownloadBtn").addEventListener("click", () => {
      const svg = generateQrSvg(getDefaultPublicUrl(), 400);
      const blob = new Blob([svg], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "qr-invitados-abu-dhabi-2026.svg";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("qrCloseBtn").addEventListener("click", () => qrModal.classList.add("hidden"));

    document.getElementById("exportJsonBtn").addEventListener("click", () => {
      setMenuOpen(false);
      const blob = new Blob([JSON.stringify(appState, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "trip-state.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    document.getElementById("copyJsonBtn").addEventListener("click", async () => {
      setMenuOpen(false);
      await navigator.clipboard.writeText(JSON.stringify(appState, null, 2));
      showToast(t(lang, "copiedJson"));
    });

    document.getElementById("importJsonInput").addEventListener("change", async (e) => {
      setMenuOpen(false);
      const file = e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        if (!parsed.trip || !Array.isArray(parsed.schedule)) throw new Error("Invalid");
        appState = parsed;
        await saveLocalState(appState);
        renderMain();
        showToast(t(lang, "syncSuccess"));
      } catch {
        showToast("JSON inválido");
      } finally {
        e.target.value = "";
      }
    });

    document.getElementById("resetServerBtn").addEventListener("click", async () => {
      setMenuOpen(false);
      try {
        const remote = await fetchRemoteState();
        appState = remote;
        await saveLocalState(appState);
        renderMain();
        showToast(t(lang, "syncSuccess"));
      } catch {
        showToast(t(lang, "syncError"));
      }
    });

    document.getElementById("clearExamplesBtn").addEventListener("click", async () => {
      setMenuOpen(false);
      if (!confirm(t(lang, "confirmClearExamples"))) return;
      appState.schedule = [];
      appState.passes = [];
      appState.roomServices = [];
      appState.contacts = [];
      await commitLocalEdit();
      showToast(t(lang, "clearedExamples"));
    });

    const pubModal = document.getElementById("publishModal");
    function refreshPublishModalFields() {
      const hasEnc = Boolean(appState.meta && appState.meta.encryptedPublishToken);
      document.getElementById("encryptedPublishBox").classList.toggle("hidden", !hasEnc);
      document.getElementById("rawTokenPublishBox").classList.toggle("hidden", hasEnc);
      if (appState.meta && appState.meta.githubOwner && !document.getElementById("ghOwnerInput").value) {
        document.getElementById("ghOwnerInput").value = appState.meta.githubOwner;
      }
      if (appState.meta && appState.meta.githubRepo) {
        document.getElementById("ghRepoInput").value = appState.meta.githubRepo;
      }
    }

    document.getElementById("publishGithubBtn").addEventListener("click", async () => {
      setMenuOpen(false);
      if (getEditorSessionToken()) {
        showToast(t(lang, "syncing"));
        await syncPushToGithub(false);
        return;
      }
      document.getElementById("publishModalTitle").textContent = t(lang, "publishModalTitle");
      document.getElementById("publishModalDesc").textContent = t(lang, "publishModalDesc");
      document.getElementById("ghOwnerLabel").textContent = t(lang, "ghOwnerLabel");
      document.getElementById("ghRepoLabel").textContent = t(lang, "ghRepoLabel");
      document.getElementById("ghPassphraseLabel").textContent = t(lang, "ghPassphraseLabel");
      document.getElementById("ghTokenLabel").textContent = t(lang, "ghTokenLabel");
      document.getElementById("toggleSetupEncryptBtn").textContent = t(lang, "setupEncryptBtn");
      document.getElementById("setupEncryptDesc").textContent = t(lang, "setupEncryptDesc");
      document.getElementById("setupPassphraseInput").placeholder = t(lang, "setupPassphrasePlaceholder");
      document.getElementById("saveEncryptedTokenBtn").textContent = t(lang, "saveEncryptedTokenBtn");
      document.getElementById("publishCancelBtn").textContent = t(lang, "cancel");
      document.getElementById("publishSubmitBtn").textContent = t(lang, "publishNow");

      document.getElementById("ghTokenInput").value = "";
      document.getElementById("ghPassphraseInput").value = "";
      document.getElementById("setupRawTokenInput").value = "";
      document.getElementById("setupPassphraseInput").value = "";
      document.getElementById("setupEncryptBox").classList.add("hidden");
      document.getElementById("publishStatusMsg").classList.add("hidden");
      refreshPublishModalFields();
      pubModal.classList.remove("hidden");
    });

    document.getElementById("toggleSetupEncryptBtn").addEventListener("click", () => {
      document.getElementById("setupEncryptBox").classList.toggle("hidden");
    });

    document.getElementById("saveEncryptedTokenBtn").addEventListener("click", async () => {
      const rawTok = document.getElementById("setupRawTokenInput").value.trim();
      const pass = document.getElementById("setupPassphraseInput").value;
      const owner = document.getElementById("ghOwnerInput").value.trim();
      const repo = document.getElementById("ghRepoInput").value.trim() || "F1-DUBAI-26";
      const statusEl = document.getElementById("publishStatusMsg");
      statusEl.classList.remove("hidden");

      if (!rawTok || pass.length < 8) {
        statusEl.style.color = "var(--danger)";
        statusEl.textContent = lang === "en" ? "Enter token and passphrase (min 8 chars)." : "Introduce el token y una clave de al menos 8 caracteres.";
        return;
      }
      try {
        const encObj = await encryptTokenWithPassphrase(rawTok, pass);
        appState.meta.encryptedPublishToken = encObj;
        if (owner) appState.meta.githubOwner = owner;
        appState.meta.githubRepo = repo;
        await commitLocalEdit();
        document.getElementById("setupRawTokenInput").value = "";
        document.getElementById("setupPassphraseInput").value = "";
        document.getElementById("setupEncryptBox").classList.add("hidden");
        refreshPublishModalFields();
        statusEl.style.color = "var(--success)";
        statusEl.textContent = t(lang, "encryptedSavedOk");
      } catch (err) {
        statusEl.style.color = "var(--danger)";
        statusEl.textContent = err.message;
      }
    });

    document.getElementById("publishCancelBtn").addEventListener("click", () => {
      document.getElementById("ghTokenInput").value = "";
      document.getElementById("ghPassphraseInput").value = "";
      pubModal.classList.add("hidden");
    });

    document.getElementById("publishForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const owner = document.getElementById("ghOwnerInput").value;
      const repo = document.getElementById("ghRepoInput").value;
      const statusEl = document.getElementById("publishStatusMsg");
      statusEl.classList.remove("hidden");
      statusEl.style.color = "var(--text-muted)";
      statusEl.textContent = t(lang, "syncing");

      let token = "";
      try {
        const hasEnc = Boolean(appState.meta && appState.meta.encryptedPublishToken);
        if (hasEnc) {
          const pass = document.getElementById("ghPassphraseInput").value;
          if (!pass) throw new Error(lang === "en" ? "Enter Publish Passphrase" : "Introduce la Clave de Publicación");
          token = await decryptTokenWithPassphrase(appState.meta.encryptedPublishToken, pass);
        } else {
          token = document.getElementById("ghTokenInput").value.trim();
          if (!token) throw new Error(lang === "en" ? "Enter GitHub Token" : "Introduce el Token de GitHub");
        }

        appState.meta.githubOwner = owner.trim();
        appState.meta.githubRepo = repo.trim();
        await saveLocalState(appState);

        await publishToGithub(owner, repo, token, appState);
        token = "";
        document.getElementById("ghTokenInput").value = "";
        document.getElementById("ghPassphraseInput").value = "";
        pubModal.classList.add("hidden");
        showToast(t(lang, "publishSuccess"));
      } catch (err) {
        token = "";
        statusEl.style.color = "var(--danger)";
        statusEl.textContent = `${t(lang, "publishError")}: ${err.message}`;
      }
    });

    document.getElementById("mainView").addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn || !isEditor) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === "edit-event") {
        openEventModal(appState.schedule.find((x) => x.id === id));
      } else if (action === "delete-event") {
        if (confirm(t(lang, "confirmDelete"))) {
          appState.schedule = appState.schedule.filter((x) => x.id !== id);
          await commitLocalEdit();
        }
      } else if (action === "edit-pass") {
        openPassModal(appState.passes.find((x) => x.id === id));
      } else if (action === "delete-pass") {
        if (confirm(t(lang, "confirmDelete"))) {
          appState.passes = appState.passes.filter((x) => x.id !== id);
          await commitLocalEdit();
        }
      } else if (action === "edit-room") {
        openRoomModal(appState.roomServices.find((x) => x.id === id));
      } else if (action === "delete-room") {
        if (confirm(t(lang, "confirmDelete"))) {
          appState.roomServices = appState.roomServices.filter((x) => x.id !== id);
          await commitLocalEdit();
        }
      } else if (action === "edit-contact") {
        openContactModal((appState.contacts || []).find((x) => x.id === id));
      } else if (action === "delete-contact") {
        if (confirm(t(lang, "confirmDelete"))) {
          appState.contacts = (appState.contacts || []).filter((x) => x.id !== id);
          await commitLocalEdit();
        }
      } else if (action === "edit-hotel") {
        ensureHotelDirectorySeeded();
        openHotelModal((appState.hotelDirectory || []).find((x) => x.id === id));
      } else if (action === "delete-hotel") {
        if (confirm(t(lang, "confirmDelete"))) {
          ensureHotelDirectorySeeded();
          appState.hotelDirectory = (appState.hotelDirectory || []).filter((x) => x.id !== id);
          await commitLocalEdit();
        }
      }
    });

    wireScannerModal();

    document.getElementById("updateBannerBtn").addEventListener("click", async () => {
      if (!pendingRemoteState) return;
      appState = pendingRemoteState;
      pendingRemoteState = null;
      await saveLocalState(appState);
      renderMain();
      showToast(t(lang, "syncSuccess"));
    });

    window.addEventListener("online", async () => {
      updateHeaderAndChrome();
      if (isEditor && getPendingSync() && getEditorSessionToken()) {
        await syncPushToGithub(false);
      } else {
        checkForRemoteUpdate();
      }
    });
    window.addEventListener("offline", updateHeaderAndChrome);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        checkForRemoteUpdate();
      }
    });
  }

  function wireScannerModal() {
    const modal = document.getElementById("scannerModal");
    const photoInput = document.getElementById("scannerPhotoInput");
    const galleryInput = document.getElementById("scannerGalleryInput");
    const previewWrap = document.getElementById("scannerPreviewWrap");
    const previewImg = document.getElementById("scannerPreviewImg");
    const retakeBtn = document.getElementById("scannerRetakeBtn");
    const retakeAlert = document.getElementById("scannerRetakeAlert");
    const apiKeyInput = document.getElementById("scannerApiKeyInput");
    const statusEl = document.getElementById("scannerStatus");
    const queueWrap = document.getElementById("scannerQueueWrap");
    const queueList = document.getElementById("scannerQueueList");
    const manualText = document.getElementById("scannerManualText");

    let capturedBase64 = null;
    let scanQueue = [];
    let editingId = null;
    let scanZoom = 1;
    let scanRot = 0;

    const scannerVp = document.getElementById("scannerViewport");
    const scannerSizer = document.getElementById("scannerSizer");
    const scanZoomPct = document.getElementById("scanZoomPct");

    function applyScannerZoom(newZoom, newRot = scanRot) {
      scanZoom = Math.max(0.5, Math.min(3.5, Number(newZoom.toFixed(2))));
      scanRot = ((newRot % 360) + 360) % 360;
      const baseW = Math.min(scannerVp.clientWidth || 300, Math.max(240, window.innerWidth - 56));
      const natW = previewImg.naturalWidth || baseW;
      const natH = previewImg.naturalHeight || 240;
      const aspect = natH / Math.max(1, natW);
      const dispW = Math.round(baseW * scanZoom);
      const dispH = Math.round(dispW * aspect);
      const isSideways = scanRot === 90 || scanRot === 270;

      previewImg.style.width = `${dispW}px`;
      previewImg.style.height = `${dispH}px`;
      if (scanRot === 0) {
        previewImg.style.transform = "none";
        scannerSizer.style.width = `${dispW}px`;
        scannerSizer.style.height = `${dispH}px`;
      } else if (scanRot === 90) {
        previewImg.style.transform = `translateX(${dispH}px) rotate(90deg)`;
        scannerSizer.style.width = `${dispH}px`;
        scannerSizer.style.height = `${dispW}px`;
      } else if (scanRot === 180) {
        previewImg.style.transform = `translate(${dispW}px, ${dispH}px) rotate(180deg)`;
        scannerSizer.style.width = `${dispW}px`;
        scannerSizer.style.height = `${dispH}px`;
      } else {
        previewImg.style.transform = `translateY(${dispW}px) rotate(270deg)`;
        scannerSizer.style.width = `${dispH}px`;
        scannerSizer.style.height = `${dispW}px`;
      }
      scanZoomPct.textContent = `${Math.round(scanZoom * 100)}%`;
      if (isSideways) scannerVp.scrollTo(0, 0);
    }

    document.getElementById("scanZoomOutBtn").addEventListener("click", () => applyScannerZoom(scanZoom - 0.3));
    document.getElementById("scanZoomInBtn").addEventListener("click", () => applyScannerZoom(scanZoom + 0.35));
    document.getElementById("scanZoomFitBtn").addEventListener("click", () => applyScannerZoom(1, scanRot));
    document.getElementById("scanRotateBtn").addEventListener("click", () => applyScannerZoom(scanZoom, scanRot + 90));

    let pinchStartDist = 0;
    let pinchStartZoom = 1;
    scannerVp.addEventListener("touchstart", (e) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        pinchStartDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchStartZoom = scanZoom;
      }
    }, { passive: false });
    scannerVp.addEventListener("touchmove", (e) => {
      if (e.touches.length === 2 && pinchStartDist > 0) {
        e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        applyScannerZoom(pinchStartZoom * (dist / pinchStartDist));
      }
    }, { passive: false });
    scannerVp.addEventListener("touchend", () => {
      if (pinchStartDist > 0) pinchStartDist = 0;
    }, { passive: true });

    const scannerModeSelect = document.getElementById("scannerModeSelect");
    const scannerTargetHotelWrap = document.getElementById("scannerTargetHotelWrap");
    const scannerTargetHotelSelect = document.getElementById("scannerTargetHotelSelect");

    function populateScannerHotels() {
      ensureHotelDirectorySeeded();
      const opts = (appState.hotelDirectory || []).map(
        (h) => `<option value="${escapeHtml(h.name)}">${escapeHtml(h.name)}</option>`
      );
      scannerTargetHotelSelect.innerHTML = opts.join("") || `<option value="${escapeHtml(appState.trip.hotel.name)}">${escapeHtml(appState.trip.hotel.name)}</option>`;
    }

    scannerModeSelect.addEventListener("change", () => {
      const isHotel = scannerModeSelect.value === "hotel";
      scannerTargetHotelWrap.classList.toggle("hidden", !isHotel);
      if (isHotel) populateScannerHotels();
    });

    function refreshScannerLabels() {
      document.getElementById("scannerModalTitle").textContent = t(lang, "scannerTitle");
      document.getElementById("scannerModalDesc").textContent = t(lang, "scannerDesc");
      document.getElementById("scannerCloseBtn").textContent = t(lang, "close");
      document.getElementById("scannerTakePhotoLabel").textContent = t(lang, "scannerTakePhoto");
      document.getElementById("scannerGalleryLabel").textContent = t(lang, "scannerGallery");
      retakeBtn.textContent = t(lang, "scannerRetake");
      document.getElementById("scannerApiKeyLabel").textContent = t(lang, "scannerApiKeyLabel");
      document.getElementById("scannerAnalyzeBtn").textContent = t(lang, "scannerAnalyze");
      document.getElementById("scannerFallbackSummary").textContent = t(lang, "scannerFallbackSummary");
      document.getElementById("scannerParseLocalBtn").textContent = t(lang, "scannerParseLocal");
      document.getElementById("scannerQueueTitle").textContent = t(lang, "scannerQueueTitle");
      document.getElementById("scannerApproveAllBtn").textContent = t(lang, "scannerApproveAll");
      populateScannerHotels();
    }

    function placeScanItemIntoState(it) {
      if (it.target === "hotel") {
        ensureHotelDirectorySeeded();
        const chosenName = String(
          (scannerModeSelect.value === "hotel" && scannerTargetHotelSelect.value) ||
            it.hotel ||
            (appState.hotelDirectory[0] && appState.hotelDirectory[0].name) ||
            appState.trip.hotel.name
        ).trim();
        let h = appState.hotelDirectory.find(
          (x) => String(x.name || "").trim().toLowerCase() === chosenName.toLowerCase()
        );
        if (!h && /marriot+.*palm/i.test(chosenName)) {
          h = appState.hotelDirectory.find((x) => /marriot+.*palm/i.test(String(x.name || "")));
        }
        if (!h) {
          h = {
            id: `htl-${Date.now()}`,
            name: chosenName,
            tag: { es: "Hotel del viaje", en: "Trip Hotel" },
            address: "",
            phone: "",
            website: "",
            checkIn: "15:00",
            checkOut: "12:00",
            breakfast: "",
            lunch: "",
            dinner: "",
            wifiNetwork: "",
            wifiPassword: "",
            facilities: { es: "", en: "" },
            notes: { es: "", en: "" },
            img: ""
          };
          appState.hotelDirectory.push(h);
        }
        const mergeLine = (prev, next) => {
          const p = String(prev || "").trim();
          const n = String(next || "").trim();
          if (!n) return p;
          if (!p) return n;
          if (p.toLowerCase().includes(n.toLowerCase())) return p;
          return `${p}\n${n}`;
        };
        if (it.address) h.address = it.address;
        if (it.phone) h.phone = it.phone;
        if (it.website) h.website = it.website;
        if (it.checkIn) h.checkIn = it.checkIn;
        if (it.checkOut) h.checkOut = it.checkOut;
        if (it.breakfast) h.breakfast = it.breakfast;
        if (it.lunch) h.lunch = it.lunch;
        if (it.dinner) h.dinner = it.dinner;
        if (it.wifiNetwork) h.wifiNetwork = it.wifiNetwork;
        if (it.wifiPassword) h.wifiPassword = it.wifiPassword;
        h.facilities = h.facilities || { es: "", en: "" };
        h.facilities.es = mergeLine(h.facilities.es, it.facilitiesEs || it.facilitiesEn);
        h.facilities.en = mergeLine(h.facilities.en, it.facilitiesEn || it.facilitiesEs);
        h.notes = h.notes || { es: "", en: "" };
        h.notes.es = mergeLine(h.notes.es, it.notesEs || it.notesEn);
        h.notes.en = mergeLine(h.notes.en, it.notesEn || it.notesEs);
        ensureHotelSaved(h.name);
      } else if (it.target === "roomServices") {
        appState.roomServices.push({
          id: `rs-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          room: it.room || "000",
          guestName: `Habitación ${it.room || "000"}`,
          items: { es: it.titleEs || it.titleEn || "", en: it.titleEn || it.titleEs || "" },
          status: it.status || "pending",
          notes: { es: it.notesEs || "", en: it.notesEn || it.notesEs || "" },
          updatedAt: new Date().toISOString()
        });
      } else if (it.target === "contacts") {
        appState.contacts = appState.contacts || [];
        appState.contacts.push({
          id: `ct-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          name: it.name || it.titleEs || "Contacto",
          phone: it.phone || "",
          hotel: it.hotel || appState.trip.hotel.name,
          groupId: "all",
          passType: it.passType || "none",
          role: { es: it.notesEs || "", en: it.notesEn || it.notesEs || "" },
          room: it.room || ""
        });
      } else if (it.target === "passes") {
        appState.passes.push({
          id: `pass-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          category: it.category || "mercedes_paddock",
          day: it.date || "2026-12-04",
          title: { es: it.titleEs || "", en: it.titleEn || it.titleEs || "" },
          holderGroup: { es: "Grupo", en: "Group" },
          accessGate: it.accessGate || "Yas Marina Circuit",
          dressCode: { es: "Smart Casual", en: "Smart Casual" },
          status: it.status || "confirmed",
          notes: { es: it.notesEs || "", en: it.notesEn || it.notesEs || "" }
        });
      } else {
        appState.schedule.push({
          id: `evt-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          date: it.date || "2026-12-04",
          startTime: it.startTime || "10:00",
          endTime: it.endTime || it.startTime || "12:00",
          type: it.type || "joint",
          groupId: "all",
          title: { es: it.titleEs || "", en: it.titleEn || it.titleEs || "" },
          location: { es: it.locationEs || "Abu Dabi", en: it.locationEn || it.locationEs || "Abu Dhabi" },
          publicNotes: { es: it.notesEs || "", en: it.notesEn || it.notesEs || "" },
          internalNotes: ""
        });
      }
    }

    function renderScanQueue() {
      queueWrap.classList.toggle("hidden", scanQueue.length === 0);
      if (scanQueue.length === 0) {
        queueList.innerHTML = "";
        return;
      }

      queueList.innerHTML = scanQueue
        .map((it) => {
          const isEditing = editingId === it._scanId;
          const conf = it.confidence || "medium";
          const targetLabel = t(lang, `target_${it.target || "schedule"}`);
          const metaLine =
            it.target === "hotel"
              ? [
                  it.hotel,
                  it.breakfast ? `${t(lang, "hotelBreakfast")}: ${it.breakfast}` : "",
                  it.lunch ? `${t(lang, "hotelLunch")}: ${it.lunch}` : "",
                  it.dinner ? `${t(lang, "hotelDinner")}: ${it.dinner}` : "",
                  it.wifiNetwork ? `Wi-Fi: ${it.wifiNetwork}` : ""
                ]
                  .filter(Boolean)
                  .join(" · ")
              : it.target === "roomServices"
              ? `${t(lang, "roomNumber")} ${it.room || "—"}`
              : it.target === "contacts"
              ? `${it.phone || "—"} · ${it.hotel || appState.trip.hotel.name}${it.room ? ` · Hab. ${it.room}` : ""}`
              : it.target === "passes"
              ? `${it.accessGate || "Yas Marina"}`
              : `${it.date || "2026-12-04"} · ${it.startTime || "10:00"} · ${it.locationEs || ""}`;

          if (isEditing) {
            return `
              <form class="scan-item-card form-grid" data-scan-form="${escapeHtml(it._scanId)}">
                <div class="form-row-2">
                  <div>
                    <label class="field-label">${t(lang, "category")}</label>
                    <select class="select" name="target">
                      <option value="schedule" ${it.target === "schedule" ? "selected" : ""}>${t(lang, "target_schedule")}</option>
                      <option value="roomServices" ${it.target === "roomServices" ? "selected" : ""}>${t(lang, "target_roomServices")}</option>
                      <option value="contacts" ${it.target === "contacts" ? "selected" : ""}>${t(lang, "target_contacts")}</option>
                      <option value="passes" ${it.target === "passes" ? "selected" : ""}>${t(lang, "target_passes")}</option>
                      <option value="hotel" ${it.target === "hotel" ? "selected" : ""}>${t(lang, "target_hotel")}</option>
                    </select>
                  </div>
                  <div>
                    <label class="field-label">${t(lang, "date")}</label>
                    <select class="select" name="date">
                      ${DAYS.map((d) => `<option value="${d.date}" ${it.date === d.date ? "selected" : ""}>${d.date}</option>`).join("")}
                    </select>
                  </div>
                </div>
                <div class="form-row-2">
                  <div><label class="field-label">${t(lang, "startTime")}</label><input class="input" name="startTime" value="${escapeHtml(it.startTime || "10:00")}" /></div>
                  <div><label class="field-label">${t(lang, "roomNumber")}</label><input class="input" name="room" value="${escapeHtml(it.room || "")}" /></div>
                </div>
                <div class="form-row-2">
                  <div><label class="field-label">${t(lang, "contactName")} / ${t(lang, "titleEs")}</label><input class="input" name="titleEs" value="${escapeHtml(it.titleEs || it.name || "")}" required /></div>
                  <div><label class="field-label">${t(lang, "contactPhone")}</label><input class="input" name="phone" value="${escapeHtml(it.phone || "")}" /></div>
                </div>
                <div><label class="field-label">${t(lang, "notesLabel")}</label><textarea class="textarea" name="notesEs">${escapeHtml(it.notesEs || "")}</textarea></div>
                <div class="scan-item-actions">
                  <button class="btn btn-sm btn-primary" type="submit">${t(lang, "save")}</button>
                  <button class="btn btn-sm" type="button" data-scan-action="cancel-edit">${t(lang, "cancel")}</button>
                </div>
              </form>
            `;
          }

          return `
            <div class="scan-item-card ${conf === "low" ? "scan-item-card--low" : ""}">
              <div class="scan-item-head">
                <span class="badge badge-f1_paddock">${escapeHtml(targetLabel)}</span>
                <span class="badge badge-${conf === "high" ? "confirmed" : "pending"}">${escapeHtml(t(lang, `conf_${conf}`))}</span>
              </div>
              <div style="font-weight:700;font-size:0.9rem;">${escapeHtml(it.titleEs || it.name || "—")}</div>
              <div style="font-size:0.76rem;color:var(--text-muted);margin-top:2px;">${escapeHtml(metaLine)}</div>
              ${it.facilitiesEs ? `<div class="card-notes" style="margin-top:6px;white-space:pre-line;">${escapeHtml(it.facilitiesEs)}</div>` : ""}
              ${it.notesEs ? `<div class="card-notes" style="margin-top:6px;">${escapeHtml(it.notesEs)}</div>` : ""}
              <div class="scan-item-actions">
                <button class="btn btn-sm btn-primary" type="button" data-scan-action="approve" data-id="${escapeHtml(it._scanId)}">${escapeHtml(t(lang, "scannerApprove"))}</button>
                <button class="btn btn-sm" type="button" data-scan-action="edit" data-id="${escapeHtml(it._scanId)}">${escapeHtml(t(lang, "edit"))}</button>
                <button class="btn btn-sm btn-danger" type="button" data-scan-action="delete" data-id="${escapeHtml(it._scanId)}">${escapeHtml(t(lang, "delete"))}</button>
              </div>
            </div>
          `;
        })
        .join("");
    }

    document.getElementById("openScannerBtn").addEventListener("click", () => {
      setMenuOpen(false);
      if (!isEditor) return;
      refreshScannerLabels();
      apiKeyInput.value = getSavedGeminiKey();
      statusEl.classList.add("hidden");
      retakeAlert.classList.add("hidden");
      renderScanQueue();
      modal.classList.remove("hidden");
    });

    document.getElementById("scannerCloseBtn").addEventListener("click", () => modal.classList.add("hidden"));

    retakeBtn.addEventListener("click", () => {
      photoInput.value = "";
      photoInput.click();
    });

    async function handleScannerFile(file) {
      if (!file) return;
      statusEl.classList.add("hidden");
      retakeAlert.classList.add("hidden");
      try {
        const res = await prepareImageAndCheckQuality(file);
        capturedBase64 = res.base64;
        previewImg.onload = () => applyScannerZoom(1, 0);
        previewImg.src = res.dataUrl;
        previewWrap.classList.remove("hidden");
        retakeBtn.style.display = "inline-flex";
        if (!res.quality.ok) {
          retakeAlert.textContent = t(lang, "scannerQualityWarn");
          retakeAlert.classList.remove("hidden");
        }
      } catch (err) {
        statusEl.style.color = "var(--danger)";
        statusEl.textContent = err.message;
        statusEl.classList.remove("hidden");
      }
    }

    photoInput.addEventListener("change", (e) => handleScannerFile(e.target.files[0]));
    galleryInput.addEventListener("change", (e) => handleScannerFile(e.target.files[0]));

    document.getElementById("scannerAnalyzeBtn").addEventListener("click", async () => {
      if (!capturedBase64) {
        statusEl.style.color = "var(--warning)";
        statusEl.textContent = t(lang, "scannerNeedPhoto");
        statusEl.classList.remove("hidden");
        return;
      }
      const key = apiKeyInput.value.trim();
      if (!key) {
        statusEl.style.color = "var(--warning)";
        statusEl.textContent = t(lang, "scannerNeedKey");
        statusEl.classList.remove("hidden");
        return;
      }
      saveGeminiKey(key);
      statusEl.style.color = "var(--text-muted)";
      statusEl.textContent = t(lang, "scannerAnalyzing");
      statusEl.classList.remove("hidden");
      retakeAlert.classList.add("hidden");

      try {
        const scanMode = scannerModeSelect.value || "auto";
        const defaultHotelName =
          scanMode === "hotel" && scannerTargetHotelSelect.value
            ? scannerTargetHotelSelect.value
            : appState.trip.hotel.name;
        const result = await analyzePhotoWithGemini(capturedBase64, key, defaultHotelName, scanMode);
        scanQueue = result.items || [];
        editingId = null;
        if (result.suggestRetake || result.overallConfidence === "low") {
          retakeAlert.textContent = result.retakeReason || t(lang, "scannerLowConfWarn");
          retakeAlert.classList.remove("hidden");
        }
        statusEl.classList.add("hidden");
        renderScanQueue();
      } catch (err) {
        statusEl.style.color = "var(--danger)";
        statusEl.textContent = err.message;
      }
    });

    document.getElementById("scannerParseLocalBtn").addEventListener("click", () => {
      const txt = manualText.value.trim();
      if (!txt) return;
      const scanMode = scannerModeSelect.value || "auto";
      const defaultHotelName =
        scanMode === "hotel" && scannerTargetHotelSelect.value
          ? scannerTargetHotelSelect.value
          : appState.trip.hotel.name;
      const result = parseRawNotesLocally(txt, defaultHotelName, scanMode);
      scanQueue = result.items;
      editingId = null;
      statusEl.classList.add("hidden");
      renderScanQueue();
    });

    document.getElementById("scannerApproveAllBtn").addEventListener("click", async () => {
      if (!scanQueue.length) return;
      for (const it of scanQueue) placeScanItemIntoState(it);
      scanQueue = [];
      editingId = null;
      await commitLocalEdit();
      renderScanQueue();
      showToast(t(lang, "scannerAllPlaced"));
    });

    queueList.addEventListener("click", async (e) => {
      const btn = e.target.closest("[data-scan-action]");
      if (!btn) return;
      const act = btn.dataset.scanAction;
      const id = btn.dataset.id;

      if (act === "approve") {
        const item = scanQueue.find((x) => x._scanId === id);
        if (item) {
          placeScanItemIntoState(item);
          scanQueue = scanQueue.filter((x) => x._scanId !== id);
          await commitLocalEdit();
          renderScanQueue();
          showToast(t(lang, "scannerPlaced"));
        }
      } else if (act === "edit") {
        editingId = id;
        renderScanQueue();
      } else if (act === "cancel-edit") {
        editingId = null;
        renderScanQueue();
      } else if (act === "delete") {
        scanQueue = scanQueue.filter((x) => x._scanId !== id);
        renderScanQueue();
      }
    });

    queueList.addEventListener("submit", (e) => {
      const form = e.target.closest("[data-scan-form]");
      if (!form) return;
      e.preventDefault();
      const id = form.dataset.scanForm;
      const fd = new FormData(form);
      const item = scanQueue.find((x) => x._scanId === id);
      if (item) {
        item.target = fd.get("target");
        item.date = fd.get("date");
        item.startTime = fd.get("startTime");
        item.room = fd.get("room");
        item.phone = fd.get("phone");
        item.titleEs = fd.get("titleEs");
        item.titleEn = fd.get("titleEs");
        item.name = fd.get("titleEs");
        item.notesEs = fd.get("notesEs");
        item.notesEn = fd.get("notesEs");
        item.confidence = "high";
      }
      editingId = null;
      renderScanQueue();
    });
  }

  async function checkForRemoteUpdate() {
    if (!navigator.onLine || !appState || location.protocol === "file:") return;
    if (getPendingSync()) return; // Never overwrite unsynced offline editor changes!
    try {
      const remote = await fetchRemoteState();
      const localVer = Number((appState.meta && appState.meta.version) || 0);
      const remoteVer = Number((remote.meta && remote.meta.version) || 0);
      const localTs = Date.parse((appState.meta && appState.meta.updatedAt) || 0) || 0;
      const remoteTs = Date.parse((remote.meta && remote.meta.updatedAt) || 0) || 0;
      if (remoteVer > localVer || (remoteVer === localVer && remoteTs > localTs)) {
        pendingRemoteState = remote;
        updateHeaderAndChrome();
      } else {
        pendingRemoteState = null;
        updateHeaderAndChrome();
      }
    } catch {
      // Offline or unreachable — stay silent
    }
  }

  function openDayCinematically(dayDate, sourceCard) {
    const srcRect = sourceCard ? sourceCard.getBoundingClientRect() : null;
    const dayObj = DAYS.find((d) => d.date === dayDate) || { date: dayDate, img: "./assets/hero-f1-abudhabi.jpg" };

    // Build full-screen cinematic zoom-push + speed streaks + FLIP hero morph layer
    const layer = document.createElement("div");
    layer.className = "cinema-transition-layer";
    layer.innerHTML = `
      <div class="cinema-backdrop"></div>
      <div class="cinema-streak cinema-streak--red"></div>
      <div class="cinema-streak cinema-streak--teal"></div>
    `;

    let clone = null;
    if (srcRect) {
      clone = document.createElement("div");
      clone.className = "cinema-hero-clone";
      clone.style.top = `${srcRect.top}px`;
      clone.style.left = `${srcRect.left}px`;
      clone.style.width = `${srcRect.width}px`;
      clone.style.height = `${srcRect.height}px`;
      clone.innerHTML = `<img src="${dayObj.img}" alt="" />`;
      layer.appendChild(clone);
    }
    document.body.appendChild(layer);

    // Switch state & render target day detail
    selectedDay = dayDate;
    renderMain();
    window.scrollTo({ top: 0, behavior: "instant" });

    const targetHero = document.querySelector(".day-detail-hero");
    if (clone && targetHero) {
      const dstRect = targetHero.getBoundingClientRect();
      targetHero.style.visibility = "hidden";
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          clone.style.top = `${dstRect.top}px`;
          clone.style.left = `${dstRect.left}px`;
          clone.style.width = `${dstRect.width}px`;
          clone.style.height = `${dstRect.height}px`;
          clone.style.borderRadius = "22px";
          clone.style.opacity = "0";
        });
      });
      setTimeout(() => {
        targetHero.style.visibility = "visible";
      }, 720);
    }

    setTimeout(() => {
      layer.remove();
    }, 1120);
  }

  function runIntroSplash() {
    const splash = document.getElementById("introSplash");
    if (!splash) return;
    let dismissed = false;
    const dismiss = () => {
      if (dismissed) return;
      dismissed = true;
      splash.classList.add("intro-exit");
      setTimeout(() => splash.remove(), 650);
    };
    splash.addEventListener("click", dismiss);
    setTimeout(dismiss, 2350);
  }

  async function boot() {
    runIntroSplash();
    if ("serviceWorker" in navigator && (location.protocol === "http:" || location.protocol === "https:")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
    const { state } = await initAppState();
    appState = state;
    ensureHotelDirectorySeeded();
    if (getEditorSessionToken()) {
      isEditor = true;
    }
    wireGlobalEvents();
    renderMain();
    if (isEditor && getPendingSync() && navigator.onLine) {
      setTimeout(() => syncPushToGithub(false), 1200);
    } else {
      setTimeout(checkForRemoteUpdate, 1400);
    }
  }

  boot();
})();
