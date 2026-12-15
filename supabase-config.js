/**
 * Núcleo Compartido · Configuración Supabase, Red Resiliente, Compresión WebP/Miniaturas,
 * Exportación Segura CSV/SPSS, Calendario .ICS y Generador QR SVG Nativo (ISO/IEC 18004 V4-L)
 * Proyecto RAEE · EPISI - Universidad Nacional del Santa (2026-II)
 */
(function () {
  const SUPABASE_URL = "https://yvgksayfgvidmaiswzhi.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_vhUHnfXzLIkCBZi5DzxzFg_25esHwG1";
  const SITE_CANONICAL_URL = "https://gestion-raee-nc-oficial.vercel.app";

  // Hooks listos para activar las 5 herramientas externas opcionales (sin romper nada si están vacíos)
  const INTEGRATIONS_CONFIG = {
    sentryDsn: "", // Pegar DSN de Sentry Browser si se activa monitoreo externo
    turnstileSiteKey: "", // Pegar Site Key de Cloudflare Turnstile si se activa widget anti-bots
    resendEdgeFunctionUrl: "" // URL de Supabase Edge Function conectada a Resend para emails automáticos
  };

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeSearchText(str) {
    return String(str ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim();
  }

  function debounce(fn, waitMs = 220) {
    let timer = null;
    return function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), waitMs);
    };
  }

  function formatPeruDate(isoOrDateStr) {
    if (!isoOrDateStr) return "—";
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoOrDateStr).trim());
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    try {
      return new Date(isoOrDateStr).toLocaleDateString("es-PE", {
        timeZone: "America/Lima",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });
    } catch (_) {
      return String(isoOrDateStr);
    }
  }

  function formatExactPeruDateTime(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString("es-PE", {
        timeZone: "America/Lima",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      });
    } catch (_) {
      return String(iso);
    }
  }

  function getPeruDateParts(dateObj = new Date()) {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(dateObj);
    const y = parts.find((p) => p.type === "year").value;
    const m = parts.find((p) => p.type === "month").value;
    const d = parts.find((p) => p.type === "day").value;
    return { day: `${y}-${m}-${d}`, month: `${y}-${m}`, year: y };
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(mins).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  }

  /**
   * Llamada RPC resiliente con AbortController timeout, Prefer minimal opcional y reintentos backoff
   */
  async function rpc(rpcName, payload = {}, options = {}) {
    const {
      keepalive = false,
      minimal = false,
      timeoutMs = 12000,
      retries = keepalive ? 0 : 2
    } = options;

    const url = `${SUPABASE_URL}/rest/v1/rpc/${rpcName}`;
    const headers = {
      "Content-Type": "application/json",
      apikey: SUPABASE_PUBLISHABLE_KEY
    };
    if (minimal) {
      headers.Prefer = "return=minimal";
    }

    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = !keepalive && typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(payload),
          keepalive: Boolean(keepalive),
          signal: controller ? controller.signal : undefined
        });
        if (timer) clearTimeout(timer);

        if (!res.ok) {
          if (res.status >= 500 && attempt < retries) {
            await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
            continue;
          }
          throw new Error(`HTTP ${res.status}`);
        }
        if (minimal) return { ok: true };
        const text = await res.text();
        return text ? JSON.parse(text) : null;
      } catch (err) {
        if (timer) clearTimeout(timer);
        lastErr = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 600 * Math.pow(2, attempt)));
        }
      }
    }
    throw lastErr || new Error("No se pudo conectar con Supabase.");
  }

  /**
   * Valida magic bytes reales del archivo de imagen (JPEG, PNG, WebP, GIF) y límite 15 MB antes de decodificar
   */
  async function validateImageFile(file) {
    if (!file) return { valid: false, error: "No se seleccionó archivo." };
    if (file.size > 15 * 1024 * 1024) {
      return { valid: false, error: "La imagen supera los 15 MB. Selecciona una foto más ligera." };
    }
    try {
      const buf = await file.slice(0, 12).arrayBuffer();
      const b = new Uint8Array(buf);
      const isJpeg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
      const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
      const isGif = b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46;
      const isWebp =
        b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
        b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
      if (!isJpeg && !isPng && !isGif && !isWebp) {
        return { valid: false, error: "Formato no válido. Usa una imagen JPG, PNG o WebP." };
      }
      return { valid: true };
    } catch (_) {
      return { valid: true };
    }
  }

  function supportsWebpEncode() {
    try {
      const c = document.createElement("canvas");
      c.width = 2;
      c.height = 2;
      return c.toDataURL("image/webp").startsWith("data:image/webp");
    } catch (_) {
      return false;
    }
  }

  const USE_WEBP = supportsWebpEncode();

  /**
   * Redibuja en <canvas> eliminando metadatos EXIF/GPS y genera tanto imagen principal (1280px) como miniatura (320px)
   */
  function compressImagePair(file) {
    return new Promise((resolve, reject) => {
      const mime = USE_WEBP ? "image/webp" : "image/jpeg";
      const ext = USE_WEBP ? "webp" : "jpg";
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);

        function renderSize(maxDim, quality) {
          return new Promise((resBlob) => {
            let w = img.width;
            let h = img.height;
            if (w > maxDim || h > maxDim) {
              if (w >= h) {
                h = Math.round((h * maxDim) / w);
                w = maxDim;
              } else {
                w = Math.round((w * maxDim) / h);
                h = maxDim;
              }
            }
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, w);
            canvas.height = Math.max(1, h);
            const ctx = canvas.getContext("2d");
            if (!ctx) {
              resBlob({ blob: file, dataUrl: "" });
              return;
            }
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            const dataUrl = canvas.toDataURL(mime, quality);
            canvas.toBlob(
              (b) => resBlob({ blob: b || file, dataUrl }),
              mime,
              quality
            );
          });
        }

        Promise.all([renderSize(1280, 0.82), renderSize(320, 0.74)])
          .then(([mainImg, thumbImg]) => {
            resolve({
              ext,
              mime,
              mainBlob: mainImg.blob,
              thumbBlob: thumbImg.blob,
              thumbDataUrl: thumbImg.dataUrl
            });
          })
          .catch(reject);
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("No se pudo decodificar la imagen seleccionada."));
      };
      img.src = objectUrl;
    });
  }

  /**
   * Sube foto principal + miniatura a usuarios/<usuario>/<RAEE-XXX>/ con Cache-Control inmutable y x-upsert: false
   */
  async function uploadDonationPhotoPair(file, carpetaStorage, codigoRaee, suffixLabel = "principal") {
    const check = await validateImageFile(file);
    if (!check.valid) throw new Error(check.error);

    const { ext, mime, mainBlob, thumbBlob, thumbDataUrl } = await compressImagePair(file);
    const cleanFolder = String(carpetaStorage || "usuarios/usuario_uns/RAEE-000").replace(/^\/+|\/+$/g, "");
    const cleanCode = String(codigoRaee || "raee-000").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const stamp = Date.now();

    const mainPath = `${cleanFolder}/foto_${cleanCode}_${suffixLabel}_${stamp}.${ext}`;
    const thumbPath = `${cleanFolder}/foto_${cleanCode}_thumb_${stamp}.${ext}`;

    async function putObject(path, blob) {
      const res = await fetch(`${SUPABASE_URL}/storage/v1/object/donaciones-fotos/${path}`, {
        method: "POST",
        headers: {
          apikey: SUPABASE_PUBLISHABLE_KEY,
          "Content-Type": mime,
          "Cache-Control": "max-age=31536000, immutable",
          "x-upsert": "false"
        },
        body: blob
      });
      if (!res.ok) throw new Error(`Storage HTTP ${res.status}`);
      return `${SUPABASE_URL}/storage/v1/object/public/donaciones-fotos/${path}`;
    }

    try {
      const [fotoUrl, thumbUrl] = await Promise.all([
        putObject(mainPath, mainBlob),
        putObject(thumbPath, thumbBlob).catch(() => null)
      ]);
      return {
        fotoUrl,
        fotoPath: mainPath,
        thumbUrl: thumbUrl || fotoUrl
      };
    } catch (_) {
      // Fallback seguro: miniatura ligera (<25 KB) para no inflar filas de PostgreSQL
      return {
        fotoUrl: thumbDataUrl || null,
        fotoPath: null,
        thumbUrl: thumbDataUrl || null
      };
    }
  }

  /**
   * Exportador CSV protegido contra CSV Formula Injection (=, +, -, @, \t, \r)
   */
  function sanitizeCsvCell(val) {
    if (val === null || val === undefined) return "";
    let s = String(val).replace(/\r?\n/g, " ").trim();
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    if (/[;"']/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }

  function downloadSafeCsv(filename, headers, rows) {
    const lines = [
      headers.map(sanitizeCsvCell).join(";"),
      ...rows.map((row) => row.map(sanitizeCsvCell).join(";"))
    ];
    const content = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function downloadJson(filename, dataObj) {
    const blob = new Blob([JSON.stringify(dataObj, null, 2)], { type: "application/json;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /**
   * Generador de recordatorios Google Calendar y archivo .ICS para la cita de entrega en EPISI - UNS
   */
  function buildCalendarLinks({ codigoRaee, categoria, marca, fecha, turno, coordinador }) {
    const cleanDate = String(fecha || "").replace(/-/g, "");
    const isAfternoon = String(turno || "").toLowerCase().includes("tarde");
    const startHour = isAfternoon ? "143000" : "083000";
    const endHour = isAfternoon ? "180000" : "123000";
    const dtStart = cleanDate ? `${cleanDate}T${startHour}` : "";
    const dtEnd = cleanDate ? `${cleanDate}T${endHour}` : "";

    const title = `Entrega RAEE (${codigoRaee}) en EPISI - UNS`;
    const details = `Donación voluntaria de ${categoria} (${marca}). Código: ${codigoRaee}. Coordinación UNS: ${coordinador}. Recuerda haber cerrado tus cuentas personales y retirado SIM/MicroSD.`;
    const location = "Pabellón EPISI - Ciudad Universitaria UNS, Av. Pacífico 508, Nuevo Chimbote";

    const gcalUrl = dtStart
      ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${dtStart}/${dtEnd}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(location)}&ctz=America/Lima`
      : "#";

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//EPISI UNS//RAEE 2026-II//ES",
      "BEGIN:VEVENT",
      `UID:${codigoRaee}@gestion-raee-episi-uns`,
      dtStart ? `DTSTART;TZID=America/Lima:${dtStart}` : "",
      dtEnd ? `DTEND;TZID=America/Lima:${dtEnd}` : "",
      `SUMMARY:${title}`,
      `DESCRIPTION:${details.replace(/\n/g, "\\n")}`,
      `LOCATION:${location}`,
      "END:VEVENT",
      "END:VCALENDAR"
    ]
      .filter(Boolean)
      .join("\r\n");

    const icsDataUri = "data:text/calendar;charset=utf-8," + encodeURIComponent(icsContent);
    return { gcalUrl, icsDataUri };
  }

  /**
   * Generador nativo de Código QR escaneable en SVG (Estándar ISO/IEC 18004, Versión 4-L, 33x33, hasta 78 bytes)
   */
  function generateQrSvg(text, pixelSize = 116) {
    const rawBytes = new TextEncoder().encode(String(text || SITE_CANONICAL_URL).slice(0, 78));
    const size = 33; // Version 4
    const dataCap = 80;
    const ecLen = 20;

    // 1. Empaquetar bits en modo Byte (0100) + longitud (8 bits) + bytes + terminador + padding 0xEC/0x11
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4);
    pushBits(rawBytes.length, 8);
    for (const b of rawBytes) pushBits(b, 8);
    const maxBits = dataCap * 8;
    pushBits(0, Math.min(4, maxBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      dataCw.push(byte);
    }
    let padToggle = true;
    while (dataCw.length < dataCap) {
      dataCw.push(padToggle ? 0xec : 0x11);
      padToggle = !padToggle;
    }

    // 2. Reed-Solomon GF(256) (polinomio primitivo 0x11d)
    const gfExp = new Uint8Array(512);
    const gfLog = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) {
      gfExp[i] = x;
      gfLog[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) gfExp[i] = gfExp[i - 255];
    const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : gfExp[gfLog[a] + gfLog[b]]);

    let gen = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(gen.length + 1).fill(0);
      for (let j = 0; j < gen.length; j++) {
        next[j] ^= gen[j];
        next[j + 1] ^= gfMul(gen[j], gfExp[i]);
      }
      gen = next;
    }

    const ecCw = new Array(ecLen).fill(0);
    for (const b of dataCw) {
      const factor = b ^ ecCw[0];
      ecCw.shift();
      ecCw.push(0);
      for (let j = 0; j < ecLen; j++) {
        ecCw[j] ^= gfMul(gen[j + 1], factor);
      }
    }

    const allCw = dataCw.concat(ecCw);

    // 3. Construir matriz 33x33
    const grid = Array.from({ length: size }, () => new Uint8Array(size));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = dark ? 1 : 0;
      reserved[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setMod(r, c, inOuter && (onBorder || inCenter));
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Patrón de alineación en (26, 26)
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        setMod(26 + dr, 26 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }

    // Líneas de sincronización (timing)
    for (let i = 8; i < size - 8; i++) {
      if (!reserved[6][i]) setMod(6, i, i % 2 === 0);
      if (!reserved[i][6]) setMod(i, 6, i % 2 === 0);
    }

    // Módulo oscuro fijo y reserva de áreas de formato
    setMod(size - 8, 8, true);
    for (let i = 0; i < 9; i++) {
      if (!reserved[8][i]) reserved[8][i] = 1;
      if (!reserved[i][8]) reserved[i][8] = 1;
    }
    for (let i = 0; i < 8; i++) {
      reserved[8][size - 1 - i] = 1;
      reserved[size - 1 - i][8] = 1;
    }

    // Colocar bits de datos + EC en zig-zag con máscara 0 ((r + c) % 2 === 0)
    let bitIdx = 0;
    const totalBits = allCw.length * 8;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        const r = upward ? size - 1 - vert : vert;
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          if (reserved[r][c]) continue;
          let dark = false;
          if (bitIdx < totalBits) {
            dark = ((allCw[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1) === 1;
            bitIdx++;
          }
          if ((r + c) % 2 === 0) dark = !dark;
          grid[r][c] = dark ? 1 : 0;
        }
      }
      upward = !upward;
    }

    // Bits de formato para Nivel L (01) + Máscara 0 (000) => 0x77c4
    const fmt = 0x77c4;
    const fBit = (idx) => ((fmt >> idx) & 1) === 1;
    const tlCols = [0, 1, 2, 3, 4, 5, 7, 8];
    for (let i = 0; i < 8; i++) grid[8][tlCols[i]] = fBit(14 - i) ? 1 : 0;
    const tlRows = [7, 5, 4, 3, 2, 1, 0];
    for (let i = 0; i < 7; i++) grid[tlRows[i]][8] = fBit(6 - i) ? 1 : 0;
    for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = fBit(14 - i) ? 1 : 0;
    for (let i = 0; i < 8; i++) grid[8][size - 8 + i] = fBit(7 - i) ? 1 : 0;

    // 4. Renderizar SVG vectorial nítido
    const quiet = 2;
    const viewDim = size + quiet * 2;
    let pathD = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c]) pathD += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewDim} ${viewDim}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges" role="img" aria-label="Código QR ${escapeHtml(text)}"><rect width="100%" height="100%" fill="#ffffff" rx="2"/><path d="${pathD}" fill="#0f172a"/></svg>`;
  }

  function generateRaeeQrSvg(codigoRaee, pixelSize = 112) {
    const verifyUrl = `${SITE_CANONICAL_URL}/?verificar=${encodeURIComponent(codigoRaee)}#entrega-uns`;
    return generateQrSvg(verifyUrl, pixelSize);
  }

  window.RAEESupabase = {
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY,
    SITE_CANONICAL_URL,
    INTEGRATIONS_CONFIG,
    escapeHtml,
    normalizeSearchText,
    debounce,
    formatPeruDate,
    formatExactPeruDateTime,
    getPeruDateParts,
    formatDuration,
    rpc,
    validateImageFile,
    compressImagePair,
    uploadDonationPhotoPair,
    downloadSafeCsv,
    downloadJson,
    buildCalendarLinks,
    generateQrSvg,
    generateRaeeQrSvg
  };
})();
