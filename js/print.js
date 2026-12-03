window.GAD26 = window.GAD26 || {};
(() => {
  const { t, pickLang, formatDayLabel } = window.GAD26.i18n;
  const { generateQrSvg } = window.GAD26.qr;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Generates a clean, print-shop-ready document inside #printArea.
   * SECURITY/PRIVACY: Never includes internalNotes, PIN hashes, or GitHub repo URLs.
   */
  function buildPrintBodyHtml(state, options) {
    const { scope, day, lang } = options;
    let bodyHtml = "";

    if (scope === "day" || scope === "full" || scope === "guest") {
      const events = state.schedule
        .filter((e) => (scope === "day" ? e.date === day : true))
        .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

      const days = [...new Set(events.map((e) => e.date))];
      bodyHtml += `<section class="print-section">`;
      for (const d of days) {
        const dayEvents = events.filter((e) => e.date === d);
        bodyHtml += `<div class="print-day-block">
        <h2 class="print-day-title">${escapeHtml(formatDayLabel(d, lang))} · ${escapeHtml(d)}</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:15%">${lang === "en" ? "Time" : "Horario"}</th>
              <th style="width:16%">${t(lang, "type")}</th>
              <th style="width:34%">${lang === "en" ? "Activity & Venue" : "Actividad y Lugar"}</th>
              <th style="width:35%">${t(lang, "notesLabel")}</th>
            </tr>
          </thead>
          <tbody>
            ${dayEvents
            .map(
              (ev) => `<tr>
                  <td><strong>${escapeHtml(ev.endTime && ev.endTime !== ev.startTime ? `${ev.startTime}–${ev.endTime}` : ev.startTime)}</strong></td>
                  <td><span class="print-badge">${escapeHtml(t(lang, `type_${ev.type}`))}</span></td>
                  <td>
                    <div><strong>${escapeHtml(pickLang(ev.title, lang))}</strong></div>
                    <div class="print-muted">${escapeHtml(pickLang(ev.location, lang))}</div>
                  </td>
                  <td>${escapeHtml(pickLang(ev.publicNotes, lang)) || "—"}</td>
                </tr>`
            )
            .join("")}
          </tbody>
        </table>
      </div>`;
      }
      bodyHtml += `</section>`;
    }

    if (scope === "guest" || scope === "full") {
      bodyHtml += `<section class="print-section">
      <h2 class="print-day-title">${t(lang, "tabPasses")}</h2>
      <table class="print-table">
        <thead>
          <tr>
            <th>${t(lang, "category")}</th>
            <th>${lang === "en" ? "Pass / Event" : "Pase / Evento"}</th>
            <th>${t(lang, "gate")}</th>
            <th>${t(lang, "dressCode")}</th>
          </tr>
        </thead>
        <tbody>
          ${state.passes
          .map(
            (p) => `<tr>
                <td><strong>${escapeHtml(t(lang, `pass_${p.category}`))}</strong></td>
                <td>${escapeHtml(pickLang(p.title, lang))}<br><span class="print-muted">${escapeHtml(pickLang(p.holderGroup, lang))}</span></td>
                <td>${escapeHtml(p.accessGate)}</td>
                <td>${escapeHtml(pickLang(p.dressCode, lang))}</td>
              </tr>`
          )
          .join("")}
        </tbody>
      </table>
    </section>`;
    }

    if (scope === "rooms") {
      const rooms = [...state.roomServices].sort((a, b) => a.room.localeCompare(b.room, undefined, { numeric: true }));
      bodyHtml += `<section class="print-section">
      <h2 class="print-day-title">${t(lang, "scopeRooms")}</h2>
      <table class="print-table">
        <thead>
          <tr>
            <th style="width:10%">${t(lang, "roomNumber")}</th>
            <th style="width:32%">${t(lang, "roomGuestsTitle")}</th>
            <th style="width:26%">${t(lang, "itemsLabel")}</th>
            <th style="width:12%">${t(lang, "status")}</th>
            <th style="width:20%">${t(lang, "notesLabel")}</th>
          </tr>
        </thead>
        <tbody>
          ${rooms
          .map((r) => {
            const occ = (state.contacts || []).filter(
              (c) => String(c.room || "").trim().toLowerCase() === String(r.room || "").trim().toLowerCase()
            );
            const guestsHtml = occ.length
              ? occ
                  .map((g) => {
                    const ptLabel = g.passType && g.passType !== "none" ? t(lang, `pass_${g.passType}`) : "";
                    return `<div><strong>${escapeHtml(g.name)}</strong>${g.phone ? ` · ${escapeHtml(g.phone)}` : ""}${ptLabel ? ` <span class="print-muted">(${escapeHtml(ptLabel)})</span>` : ""}</div>`;
                  })
                  .join("")
              : "—";
            return `<tr>
                <td><strong>${escapeHtml(r.room)}</strong>${occ.length >= 2 ? `<div class="print-muted">${escapeHtml(t(lang, "doubleRoomTag"))}</div>` : ""}</td>
                <td>${guestsHtml}</td>
                <td style="white-space:pre-line;">${escapeHtml(pickLang(r.items, lang)) || "—"}</td>
                <td>${escapeHtml(t(lang, `status_${r.status}`))}</td>
                <td style="white-space:pre-line;">${escapeHtml(pickLang(r.notes, lang)) || "—"}</td>
              </tr>`;
          })
          .join("")}
        </tbody>
      </table>
    </section>`;
    }

    return bodyHtml;
  }

  /**
   * Generates a clean, print-shop-ready document inside #printArea.
   * SECURITY/PRIVACY: Never includes internalNotes, PIN hashes, QR admin links, or GitHub repo URLs.
   */
  function renderPrintDocument(state, options) {
    const { scope, day, lang } = options;
    const container = document.getElementById("printArea");
    if (!container) return;

    const title = pickLang(state.trip.title, lang);
    const subtitle = pickLang(state.trip.subtitle, lang);
    const hotel = state.trip.hotel;
    const scopeTitleMap = {
      day: `${t(lang, "scopeDay")}: ${formatDayLabel(day, lang)} (${day})`,
      full: t(lang, "scopeFull"),
      rooms: t(lang, "scopeRooms"),
      guest: t(lang, "scopeGuest")
    };
    const bodyHtml = buildPrintBodyHtml(state, options);

    container.innerHTML = `
    <div class="print-doc">
      <header class="print-header">
        <div>
          <div class="print-kicker">${escapeHtml(scopeTitleMap[scope] || "")}</div>
          <h1>${escapeHtml(title)}</h1>
          <p class="print-sub">${escapeHtml(subtitle)}</p>
          <p class="print-meta">
            <strong>${escapeHtml(t(lang, "hotelInfo"))}:</strong> ${escapeHtml(hotel.name)} · ${escapeHtml(hotel.emergencyPhone)}
          </p>
        </div>
      </header>
      ${bodyHtml}
      <footer class="print-footer">
        <span>${escapeHtml(title)} · ${escapeHtml(state.trip.timezone)}</span>
        <span>${lang === "en" ? "Printed" : "Impreso"}: ${new Date().toLocaleString(lang === "en" ? "en-GB" : "es-ES")}</span>
      </footer>
    </div>
  `;
  }

  window.GAD26.print = { renderPrintDocument, buildPrintBodyHtml };
})();
