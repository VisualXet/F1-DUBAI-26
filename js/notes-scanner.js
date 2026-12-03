/**
 * Editor Handwritten Notes Photo Scanner & Smart Classifier
 * - Camera capture + Canvas sharpness/exposure pre-check (suggests retaking blurry/dark photos)
 * - Optional Gemini Vision API (using editor's own local API key — NEVER stored in repo)
 * - Offline/Zero-Key local smart parser fallback (supports phone voice-to-text or typed notes)
 */
(() => {
  window.GAD26 = window.GAD26 || {};
  const LS_GEMINI_KEY = "gad26_editor_gemini_key";

  function getSavedGeminiKey() {
    try {
      return localStorage.getItem(LS_GEMINI_KEY) || "";
    } catch {
      return "";
    }
  }

  function saveGeminiKey(key) {
    try {
      if (key && key.trim()) localStorage.setItem(LS_GEMINI_KEY, key.trim());
      else localStorage.removeItem(LS_GEMINI_KEY);
    } catch {
      // Ignore
    }
  }

  /**
   * Resizes photo for fast mobile processing and evaluates brightness + focus sharpness.
   */
  function prepareImageAndCheckQuality(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("No se pudo leer la imagen"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Imagen no válida"));
        img.onload = () => {
          const maxDim = 1400;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));

          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, w, h);

          // Sample a 220x220 center patch for fast brightness & Laplacian sharpness check
          const sw = Math.min(220, w);
          const sh = Math.min(220, h);
          const sx = Math.floor((w - sw) / 2);
          const sy = Math.floor((h - sh) / 2);
          const pixels = ctx.getImageData(sx, sy, sw, sh).data;

          const gray = new Float32Array(sw * sh);
          let sum = 0;
          for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
            const g = 0.299 * pixels[p] + 0.587 * pixels[p + 1] + 0.114 * pixels[p + 2];
            gray[i] = g;
            sum += g;
          }
          const avgBrightness = sum / gray.length;

          // Laplacian variance for focus sharpness
          let lapSum = 0;
          let lapSqSum = 0;
          let count = 0;
          for (let y = 1; y < sh - 1; y++) {
            for (let x = 1; x < sw - 1; x++) {
              const idx = y * sw + x;
              const lap =
                gray[idx - sw] +
                gray[idx + sw] +
                gray[idx - 1] +
                gray[idx + 1] -
                4 * gray[idx];
              lapSum += lap;
              lapSqSum += lap * lap;
              count++;
            }
          }
          const lapMean = lapSum / Math.max(1, count);
          const sharpness = lapSqSum / Math.max(1, count) - lapMean * lapMean;

          const warnings = [];
          if (avgBrightness < 48) warnings.push("low_light");
          if (avgBrightness > 235) warnings.push("overexposed");
          if (sharpness < 32) warnings.push("blurry");

          const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
          const base64 = dataUrl.split(",")[1];
          resolve({
            dataUrl,
            base64,
            mimeType: "image/jpeg",
            quality: {
              ok: warnings.length === 0,
              brightness: Math.round(avgBrightness),
              sharpness: Math.round(sharpness),
              warnings
            }
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /**
   * Sends the handwritten notes photo to Gemini Vision for OCR + structured classification.
   * Auto-falls back across current Flash models (and queries /v1beta/models if needed) so it never breaks on model deprecation.
   */
  async function analyzePhotoWithGemini(base64, apiKey, defaultHotel = "W Abu Dhabi – Yas Island", scanMode = "auto") {
    const key = apiKey.trim();
    const prompt =
      scanMode === "hotel"
        ? `Eres un asistente operativo de eventos para el viaje "Granada – Abu Dabi – Granada" (dic 2026).
ESTE DOCUMENTO ES EXCLUSIVAMENTE INFORMACIÓN DE SERVICIOS DE UN HOTEL (NO es agenda de eventos del viaje ni teléfonos de invitados).
Analiza la foto (folleto, carta de bienvenida, cartel de horarios, servicios, restaurantes, piscina, spa, Wi-Fi, etc.) para el hotel "${defaultHotel}".
1) Evalúa la legibilidad ("overallConfidence": "high"|"medium"|"low", "suggestRetake": true/false, "retakeReason").
2) Extrae TODA la información de servicios del hotel en UN SOLO elemento con "target": "hotel", rellenando solo los campos presentes en el documento:
   - "hotel": nombre del hotel (si no aparece, usa "${defaultHotel}")
   - "address": dirección si aparece
   - "phone": teléfono del hotel si aparece
   - "website": web si aparece
   - "checkIn": horario check-in si aparece
   - "checkOut": horario check-out si aparece
   - "breakfast": horario y lugar de desayuno si aparece
   - "lunch": horario y lugar de comida si aparece
   - "dinner": horario y lugar de cena si aparece
   - "wifiNetwork": nombre red Wi-Fi si aparece
   - "wifiPassword": clave Wi-Fi si aparece
   - "facilitiesEs": resumen ordenado en español de todos los servicios/facilities (piscinas, playa, spa, gimnasio, restaurantes, bares, shuttle, kids club, etc. con sus horarios)
   - "facilitiesEn": traducción fiel al inglés de facilitiesEs
   - "notesEs": cualquier otra información útil del documento en español
   - "notesEn": traducción fiel al inglés de notesEs
   - "titleEs": título breve resumen (ej. "Servicios y horarios · ${defaultHotel}")

Devuelve SOLO JSON válido:
{
  "overallConfidence": "high|medium|low",
  "suggestRetake": false,
  "retakeReason": "",
  "rawTranscript": "texto transcrito",
  "items": [
    {
      "target": "hotel",
      "confidence": "high|medium|low",
      "hotel": "${defaultHotel}",
      "titleEs": "Información de Hotel",
      "titleEn": "Hotel Information",
      "address": "",
      "phone": "",
      "website": "",
      "checkIn": "",
      "checkOut": "",
      "breakfast": "",
      "lunch": "",
      "dinner": "",
      "wifiNetwork": "",
      "wifiPassword": "",
      "facilitiesEs": "",
      "facilitiesEn": "",
      "notesEs": "",
      "notesEn": ""
    }
  ]
}`
        : `Eres un asistente operativo de eventos para el viaje "Granada – Abu Dabi – Granada" (F1 Abu Dabi, del 2 al 8 de diciembre de 2026).
Analiza esta foto de apuntes escritos a mano o documento.
1) Evalúa la legibilidad de la foto ("overallConfidence": "high" | "medium" | "low", "suggestRetake": true/false, "retakeReason": explicación breve si es difícil de leer o borrosa).
2) Extrae, ordena y clasifica CADA apunte en su sección exacta:
   - "schedule": actividades, vuelos, traslados, cenas, F1 o conciertos (usa fechas entre "2026-12-02" y "2026-12-08", startTime "HH:MM", endTime "HH:MM", type: "joint"|"free"|"transfer"|"f1_paddock"|"concert", titleEs, titleEn, locationEs, locationEn, notesEs, notesEn).
   - "roomServices": peticiones para habitaciones (room: número ej. "222", itemsEs, itemsEn, status: "pending"|"confirmed"|"delivered", notesEs, notesEn).
   - "contacts": personas/viajeros con teléfono o habitación (name, phone, hotel por defecto "${defaultHotel}", room, passType: "mercedes_paddock"|"tag_heuer"|"both"|"none", roleEs, roleEn).
   - "passes": entradas o accesos F1/Hospitality/conciertos (category: "mercedes_paddock"|"tag_heuer"|"concert", titleEs, titleEn, accessGate, notesEs, notesEn).
   - "hotel": folleto o información general de un hotel (hotel, address, phone, website, checkIn, checkOut, breakfast, lunch, dinner, wifiNetwork, wifiPassword, facilitiesEs, facilitiesEn, notesEs, notesEn).

Devuelve SOLO JSON válido con esta estructura exacta:
{
  "overallConfidence": "high|medium|low",
  "suggestRetake": false,
  "retakeReason": "",
  "rawTranscript": "texto transcrito",
  "items": [
    {
      "target": "schedule|roomServices|contacts|passes|hotel",
      "confidence": "high|medium|low",
      "date": "2026-12-04",
      "startTime": "10:00",
      "endTime": "12:00",
      "type": "joint",
      "room": "",
      "name": "",
      "phone": "",
      "hotel": "${defaultHotel}",
      "passType": "mercedes_paddock",
      "category": "mercedes_paddock",
      "accessGate": "",
      "status": "pending",
      "titleEs": "",
      "titleEn": "",
      "locationEs": "",
      "locationEn": "",
      "address": "",
      "website": "",
      "checkIn": "",
      "checkOut": "",
      "breakfast": "",
      "lunch": "",
      "dinner": "",
      "wifiNetwork": "",
      "wifiPassword": "",
      "facilitiesEs": "",
      "facilitiesEn": "",
      "notesEs": "",
      "notesEn": ""
    }
  ]
}`;

    const bodyPayload = JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: "image/jpeg", data: base64 } }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json"
      }
    });

    async function callModel(modelName) {
      const cleanName = modelName.replace(/^models\//, "");
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanName)}:generateContent?key=${encodeURIComponent(key)}`;
      return await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: bodyPayload
      });
    }

    const candidates = [
      "gemini-3-flash-preview",
      "gemini-2.5-flash-lite",
      "gemini-flash-latest",
      "gemini-2.5-pro",
      "gemini-2.0-flash"
    ];

    let res = null;
    let lastErr = "";
    const tried = new Set();

    for (const model of candidates) {
      tried.add(model);
      res = await callModel(model);
      if (res.ok) break;
      lastErr = `Gemini API ${res.status} (${model}): ${(await res.text()).slice(0, 140)}`;
      // Stop immediately only on invalid key / permission denied
      if (res.status === 401 || res.status === 403) break;
      // On 404 (deprecated), 429 (quota), 500/503 (high demand), try the next model automatically
    }

    // Dynamic discovery fallback if all preset models failed with 404/429/503
    if (!res || (!res.ok && res.status !== 401 && res.status !== 403)) {
      const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}`);
      if (listRes.ok) {
        const listData = await listRes.json();
        const available = (listData.models || [])
          .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
          .map((m) => m.name.replace(/^models\//, ""))
          .filter((n) => /gemini/i.test(n) && !tried.has(n));

        // Prefer newest flash/lite models first
        available.sort((a, b) => {
          const score = (n) => (/flash/i.test(n) ? 10 : 0) + (/lite/i.test(n) ? 5 : 0) + (/3|4/i.test(n) ? 3 : 0);
          return score(b) - score(a);
        });

        for (const model of available.slice(0, 4)) {
          res = await callModel(model);
          if (res.ok) break;
          lastErr = `Gemini API ${res.status} (${model}): ${(await res.text()).slice(0, 140)}`;
          if (res.status === 401 || res.status === 403) break;
        }
      }
    }

    if (!res || !res.ok) {
      throw new Error(lastErr || "No se pudo conectar con Gemini Vision");
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const cleaned = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned);
    parsed.items = Array.isArray(parsed.items)
      ? parsed.items.map((it, idx) => ({ ...it, _scanId: `scan-${Date.now()}-${idx}` }))
      : [];
    return parsed;
  }

  /**
   * Local zero-API-key smart classifier (great for offline voice-dictated or pasted notes).
   */
  function parseRawNotesLocally(rawText, defaultHotel = "W Abu Dhabi – Yas Island", scanMode = "auto") {
    if (scanMode === "hotel") {
      const clean = String(rawText || "").trim();
      if (!clean) return { overallConfidence: "low", suggestRetake: false, retakeReason: "", rawTranscript: "", items: [] };
      return {
        overallConfidence: "high",
        suggestRetake: false,
        retakeReason: "",
        rawTranscript: clean,
        items: [
          {
            _scanId: `scan-${Date.now()}-0`,
            target: "hotel",
            confidence: "high",
            hotel: defaultHotel,
            titleEs: `Servicios · ${defaultHotel}`,
            titleEn: `Services · ${defaultHotel}`,
            facilitiesEs: clean,
            facilitiesEn: clean,
            notesEs: "",
            notesEn: ""
          }
        ]
      };
    }
    const lines = String(rawText || "")
      .split(/\r?\n|;/)
      .map((l) => l.replace(/^[-•*]\s*/, "").trim())
      .filter((l) => l.length > 2);

    const items = lines.map((line, idx) => {
      const low = line.toLowerCase();
      const phoneMatch = line.match(/(\+?\d[\d\s\-]{7,}\d)/);
      const roomMatch = line.match(/(?:hab(?:itaci[oó]n)?\.?|room|rm)\s*#?\s*(\d{2,4})/i);
      const timeMatch = line.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
      const dayMatch = line.match(/\b([2-8])\s*(?:dic|dec|de diciembre)?\b/i);

      const dateStr = dayMatch ? `2026-12-0${dayMatch[1]}` : "2026-12-04";
      const startTime = timeMatch ? `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}` : "10:00";

      // 1. Contact detected
      if (phoneMatch) {
        const phone = phoneMatch[1].trim();
        const namePart = line.replace(phoneMatch[0], "").replace(/(?:hab(?:itaci[oó]n)?\.?|room)\s*#?\s*\d{2,4}/i, "").replace(/[-:,]+$/, "").trim() || "Nuevo contacto";
        const passType = low.includes("tag") ? "tag_heuer" : low.includes("mercedes") ? "mercedes_paddock" : "none";
        return {
          _scanId: `scan-${Date.now()}-${idx}`,
          target: "contacts",
          confidence: "high",
          name: namePart,
          phone,
          hotel: defaultHotel,
          room: roomMatch ? roomMatch[1] : "",
          passType,
          titleEs: namePart,
          titleEn: namePart,
          notesEs: line,
          notesEn: line
        };
      }

      // 2. Room service detected
      if (roomMatch || /(?:coca|agua|cerveza|hielo|minibar|toalla|botella|caja|vino|champagne)/i.test(low)) {
        const room = roomMatch ? roomMatch[1] : "000";
        const cleanItem = line.replace(/(?:hab(?:itaci[oó]n)?\.?|room|rm)\s*#?\s*\d{2,4}[:\-\s]*/i, "").trim() || line;
        return {
          _scanId: `scan-${Date.now()}-${idx}`,
          target: "roomServices",
          confidence: roomMatch ? "high" : "medium",
          room,
          status: "pending",
          titleEs: cleanItem,
          titleEn: cleanItem,
          notesEs: "",
          notesEn: ""
        };
      }

      // 3. F1 Pass / Hospitality
      if (/(?:paddock|tag heuer|pulsera|acreditaci[oó]n|pase vip)/i.test(low) && !timeMatch) {
        return {
          _scanId: `scan-${Date.now()}-${idx}`,
          target: "passes",
          confidence: "medium",
          category: low.includes("tag") ? "tag_heuer" : low.includes("concierto") ? "concert" : "mercedes_paddock",
          accessGate: "Yas Marina Circuit",
          status: "confirmed",
          titleEs: line,
          titleEn: line,
          notesEs: "",
          notesEn: ""
        };
      }

      // 4. Default: Schedule event
      const evType = low.includes("concierto") || low.includes("dj")
        ? "concert"
        : low.includes("vuelo") || low.includes("bus") || low.includes("traslado") || low.includes("van") || low.includes("taxi")
        ? "transfer"
        : low.includes("paddock") || low.includes("f1") || low.includes("carrera") || low.includes("libres")
        ? "f1_paddock"
        : low.includes("libre")
        ? "free"
        : "joint";

      return {
        _scanId: `scan-${Date.now()}-${idx}`,
        target: "schedule",
        confidence: timeMatch ? "high" : "medium",
        date: dateStr,
        startTime,
        endTime: startTime,
        type: evType,
        titleEs: line,
        titleEn: line,
        locationEs: "Abu Dabi",
        locationEn: "Abu Dhabi",
        notesEs: "",
        notesEn: ""
      };
    });

    return {
      overallConfidence: items.length ? "high" : "low",
      suggestRetake: items.length === 0,
      retakeReason: items.length === 0 ? "No se detectaron apuntes claros." : "",
      rawTranscript: rawText,
      items
    };
  }

  window.GAD26.scanner = {
    getSavedGeminiKey,
    saveGeminiKey,
    prepareImageAndCheckQuality,
    analyzePhotoWithGemini,
    parseRawNotesLocally
  };
})();
