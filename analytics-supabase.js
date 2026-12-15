/**
 * Autenticación Resiliente (@gmail.com / @uns.edu.pe), Revalidación de Sesión
 * y Analítica Inteligente de Permanencia Activa (con detección de inactividad y backoff)
 * Proyecto RAEE · EPISI - Universidad Nacional del Santa (2026-II)
 */
(function () {
  const Core = window.RAEESupabase;
  const VISITOR_ID_KEY = "raee_episi_visitor_id_v1";
  const VISIT_COUNT_KEY = "raee_episi_visit_count_v1";
  const TAB_VISIT_LOCK_KEY = "raee_episi_tab_counted_v1";
  const AUTH_USER_KEY = "raee_episi_auth_user_v1";

  function generateUUID() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function getSavedUser() {
    try {
      const raw = sessionStorage.getItem(AUTH_USER_KEY) || localStorage.getItem(AUTH_USER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.id && parsed.email ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function saveUser(user, rememberDevice = true) {
    try {
      const payload = JSON.stringify(user);
      if (rememberDevice) {
        localStorage.setItem(AUTH_USER_KEY, payload);
        sessionStorage.removeItem(AUTH_USER_KEY);
      } else {
        sessionStorage.setItem(AUTH_USER_KEY, payload);
        localStorage.removeItem(AUTH_USER_KEY);
      }
    } catch (_) {}
  }

  function clearUser() {
    try {
      localStorage.removeItem(AUTH_USER_KEY);
      sessionStorage.removeItem(AUTH_USER_KEY);
    } catch (_) {}
  }

  function getOrCreateVisitor() {
    let visitorId = null;
    let visitCount = 1;
    let isReturning = false;

    try {
      visitorId = localStorage.getItem(VISITOR_ID_KEY);
      const prevCount = parseInt(localStorage.getItem(VISIT_COUNT_KEY) || "0", 10);
      const alreadyCountedInTab = sessionStorage.getItem(TAB_VISIT_LOCK_KEY) === "1";

      if (visitorId) {
        isReturning = prevCount >= 1;
        visitCount = alreadyCountedInTab ? Math.max(1, prevCount) : Math.max(2, prevCount + 1);
      } else {
        visitorId = generateUUID();
        visitCount = 1;
        localStorage.setItem(VISITOR_ID_KEY, visitorId);
      }
      if (!alreadyCountedInTab) {
        localStorage.setItem(VISIT_COUNT_KEY, String(visitCount));
        sessionStorage.setItem(TAB_VISIT_LOCK_KEY, "1");
      }
    } catch (_) {
      visitorId = generateUUID();
    }

    return { visitorId, visitCount, isReturning };
  }

  function detectDevice() {
    const ua = navigator.userAgent || "";
    const isIpadModern = /Macintosh/i.test(ua) && navigator.maxTouchPoints && navigator.maxTouchPoints > 1;
    if (isIpadModern || /tablet|ipad|playbook|silk/i.test(ua)) return "Tablet";
    if (/mobile|android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua)) return "Celular";
    return "Computadora";
  }

  function detectOriginSource() {
    try {
      const params = new URLSearchParams(window.location.search);
      const utm = params.get("utm_source") || params.get("origen") || params.get("qr");
      if (utm) return `Campaña/QR: ${utm}`;
      if (params.get("verificar")) return `Escaneo QR (${params.get("verificar")})`;
    } catch (_) {}
    return document.referrer || "Acceso directo";
  }

  // Estado limpio de sesión analítica
  let currentUser = null;
  let trackingStarted = false;
  let sessionId = null;
  let currentVisitorId = null;
  let visitedSections = new Set(["inicio"]);
  let currentSection = "inicio";
  let interactions = 0;

  let accumulatedMs = 0;
  let lastTickMs = null;
  let lastUserActivityMs = Date.now();
  const IDLE_LIMIT_MS = 120000; // Pausa tras 2 min sin actividad real
  const SLEEP_JUMP_LIMIT_MS = 70000; // Ignora saltos de reloj si la laptop se suspendió

  let lastSentSeconds = -1;
  let lastSentInteractions = -1;
  let lastSentSectionsLen = 1;
  let heartbeatTimeout = null;
  let heartbeatStep = 0;
  let viewThrottleTimer = null;

  function resetAnalyticsMemory() {
    trackingStarted = false;
    sessionId = null;
    visitedSections = new Set(["inicio"]);
    currentSection = "inicio";
    interactions = 0;
    accumulatedMs = 0;
    lastTickMs = null;
    lastSentSeconds = -1;
    lastSentInteractions = -1;
    lastSentSectionsLen = 1;
    heartbeatStep = 0;
    if (heartbeatTimeout) {
      clearTimeout(heartbeatTimeout);
      heartbeatTimeout = null;
    }
  }

  function harvestActiveTime() {
    const now = Date.now();
    if (lastTickMs !== null && document.visibilityState !== "hidden") {
      const delta = now - lastTickMs;
      const isIdle = now - lastUserActivityMs > IDLE_LIMIT_MS;
      if (delta > 0 && delta < SLEEP_JUMP_LIMIT_MS && !isIdle) {
        accumulatedMs += delta;
      }
    }
    lastTickMs = document.visibilityState === "hidden" ? null : now;
  }

  function getActiveSeconds() {
    harvestActiveTime();
    return Math.min(14400, Math.max(0, Math.round(accumulatedMs / 1000)));
  }

  function markUserActivity() {
    const now = Date.now();
    const wasIdle = now - lastUserActivityMs > IDLE_LIMIT_MS;
    lastUserActivityMs = now;
    if (wasIdle && document.visibilityState !== "hidden") {
      lastTickMs = now;
    }
  }

  ["mousemove", "keydown", "scroll", "touchstart", "click"].forEach((evt) => {
    window.addEventListener(evt, markUserActivity, { passive: true });
  });

  function syncSession(force, useKeepalive) {
    if (!trackingStarted || !sessionId || !Core) return;
    const seconds = getActiveSeconds();
    const sectionsArray = Array.from(visitedSections);

    if (
      !force &&
      seconds === lastSentSeconds &&
      interactions === lastSentInteractions &&
      sectionsArray.length === lastSentSectionsLen
    ) {
      return;
    }

    lastSentSeconds = seconds;
    lastSentInteractions = interactions;
    lastSentSectionsLen = sectionsArray.length;

    Core.rpc(
      "actualizar_visita_web",
      {
        p_session_id: sessionId,
        p_segundos: seconds,
        p_secciones: sectionsArray,
        p_ultima_seccion: currentSection,
        p_interacciones: interactions
      },
      { keepalive: Boolean(useKeepalive), minimal: true }
    ).catch(function () {});
  }

  function scheduleNextHeartbeat() {
    if (!trackingStarted) return;
    // Backoff progresivo: 15 s -> 30 s -> 45 s para ahorrar peticiones RPC
    const delays = [15000, 20000, 30000, 45000];
    const wait = delays[Math.min(heartbeatStep, delays.length - 1)];
    heartbeatStep++;
    heartbeatTimeout = setTimeout(function () {
      if (document.visibilityState !== "hidden") {
        syncSession(false, false);
      }
      scheduleNextHeartbeat();
    }, wait);
  }

  function startVisitTracking(user) {
    if (trackingStarted || !Core) return;
    trackingStarted = true;

    sessionId = generateUUID();
    const { visitorId, visitCount, isReturning } = getOrCreateVisitor();
    currentVisitorId = visitorId;
    const initialSection = (window.location.hash || "").replace("#", "").trim() || "inicio";
    visitedSections.add(initialSection);
    currentSection = initialSection;

    accumulatedMs = 0;
    lastUserActivityMs = Date.now();
    lastTickMs = document.visibilityState === "hidden" ? null : Date.now();

    Core.rpc(
      "registrar_visita_web",
      {
        p_session_id: sessionId,
        p_visitor_id: visitorId,
        p_es_reingreso: isReturning,
        p_numero_visita: visitCount,
        p_dispositivo: detectDevice(),
        p_resolucion: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
        p_origen: detectOriginSource(),
        p_seccion_inicial: initialSection,
        p_usuario_id: user ? user.id : null,
        p_usuario_email: user ? user.email : null
      },
      { minimal: true }
    ).catch(function () {});

    scheduleNextHeartbeat();
  }

  document.addEventListener("visibilitychange", function () {
    if (!trackingStarted) return;
    if (document.visibilityState === "hidden") {
      harvestActiveTime();
      lastTickMs = null;
      syncSession(true, true);
    } else {
      lastUserActivityMs = Date.now();
      lastTickMs = Date.now();
    }
  });

  window.addEventListener("pagehide", function () {
    if (!trackingStarted) return;
    syncSession(true, true);
  });

  window.addEventListener("beforeunload", function () {
    if (!trackingStarted) return;
    syncSession(true, true);
  });

  function populateUserInUI(user) {
    const userBadgeText = document.getElementById("loggedUserEmailText");
    if (userBadgeText && user) {
      const shortName = (user.nombre || "").split(" ").slice(0, 2).join(" ");
      userBadgeText.textContent = shortName ? `${shortName} (${user.email})` : user.email;
    }
    const dropNameInput = document.getElementById("dropUserName");
    if (dropNameInput && user && user.nombre && !dropNameInput.value.trim()) {
      dropNameInput.value = user.nombre;
    }
  }

  function unlockApp(user) {
    currentUser = user;
    const gate = document.getElementById("authGateScreen");
    const appWrap = document.getElementById("appContentWrapper");

    if (gate) gate.classList.add("app-hidden");
    if (appWrap) appWrap.classList.remove("app-hidden");
    populateUserInUI(user);

    startVisitTracking(user);
    window.dispatchEvent(new CustomEvent("raee:user-authenticated", { detail: user }));
  }

  function lockApp(reasonMessage) {
    syncSession(true, true);
    clearUser();
    currentUser = null;
    resetAnalyticsMemory();

    // Limpiar formularios y tickets previos para PCs compartidas en laboratorio EPISI
    const dropForm = document.getElementById("universityDropoffForm");
    if (dropForm) dropForm.reset();
    const ticketBox = document.getElementById("generatedTicketContainer");
    if (ticketBox) {
      ticketBox.style.display = "none";
      ticketBox.innerHTML = "";
    }
    const myDonBox = document.getElementById("myDonationsList");
    if (myDonBox) myDonBox.innerHTML = "";

    const gate = document.getElementById("authGateScreen");
    const appWrap = document.getElementById("appContentWrapper");
    if (gate) gate.classList.remove("app-hidden");
    if (appWrap) appWrap.classList.add("app-hidden");

    const feedback = document.getElementById("authFeedback");
    if (feedback && typeof reasonMessage === "string" && reasonMessage) {
      feedback.textContent = reasonMessage;
      feedback.className = "auth-feedback error";
    }
  }

  // Sincronizar cierre de sesión entre pestañas abiertas del navegador
  window.addEventListener("storage", function (e) {
    if (e.key === AUTH_USER_KEY && !e.newValue && currentUser) {
      lockApp("Tu sesión se cerró en otra pestaña.");
    }
  });

  async function revalidateSavedUser(saved) {
    if (!saved || !Core) return;
    try {
      const res = await Core.rpc("verificar_sesion_usuario", {
        p_usuario_id: saved.id,
        p_token_version: saved.token_version || null
      });
      if (!res || !res.ok) {
        lockApp("Tu sesión caducó o la cuenta fue desactivada por el administrador.");
        return;
      }
      const remember = Boolean(localStorage.getItem(AUTH_USER_KEY));
      saveUser(res.usuario, remember);
      currentUser = res.usuario;
      populateUserInUI(res.usuario);
    } catch (_) {
      // Si el usuario está offline, mantener acceso a guías en caché
    }
  }

  document.addEventListener("DOMContentLoaded", function () {
    const tabLogin = document.getElementById("authTabLogin");
    const tabRegister = document.getElementById("authTabRegister");
    const nameFieldGroup = document.getElementById("authNameGroup");
    const roleFieldGroup = document.getElementById("authRoleGroup");
    const consentGroup = document.getElementById("authConsentGroup");
    const nameInput = document.getElementById("authFullName");
    const roleSelect = document.getElementById("authMemberRole");
    const consentCheck = document.getElementById("authConsentCheck");
    const rememberCheck = document.getElementById("authRememberCheck");
    const emailInput = document.getElementById("authGmailInput");
    const passInput = document.getElementById("authPasswordInput");
    const togglePassBtn = document.getElementById("btnToggleAuthPass");
    const submitBtn = document.getElementById("authSubmitBtn");
    const feedback = document.getElementById("authFeedback");
    const authForm = document.getElementById("authGateForm");
    const btnLogout = document.getElementById("btnUserLogout");

    let mode = "login";

    function setMode(newMode) {
      mode = newMode;
      if (feedback) {
        feedback.textContent = "";
        feedback.className = "auth-feedback";
      }
      const isReg = mode === "register";
      tabRegister?.classList.toggle("active", isReg);
      tabLogin?.classList.toggle("active", !isReg);
      tabRegister?.setAttribute("aria-selected", String(isReg));
      tabLogin?.setAttribute("aria-selected", String(!isReg));

      if (nameFieldGroup) nameFieldGroup.style.display = isReg ? "block" : "none";
      if (roleFieldGroup) roleFieldGroup.style.display = isReg ? "block" : "none";
      if (consentGroup) consentGroup.style.display = isReg ? "flex" : "none";
      if (nameInput) nameInput.required = isReg;
      if (consentCheck) consentCheck.required = isReg;
      if (passInput) passInput.setAttribute("autocomplete", isReg ? "new-password" : "current-password");
      if (submitBtn) submitBtn.textContent = isReg ? "Crear cuenta e ingresar" : "Iniciar sesión";

      if (isReg) {
        setTimeout(() => nameInput?.focus(), 40);
      }
    }

    tabLogin?.addEventListener("click", () => setMode("login"));
    tabRegister?.addEventListener("click", () => setMode("register"));
    btnLogout?.addEventListener("click", () => lockApp(""));

    togglePassBtn?.addEventListener("click", () => {
      if (!passInput) return;
      const show = passInput.type === "password";
      passInput.type = show ? "text" : "password";
      togglePassBtn.textContent = show ? "🙈" : "👁️";
      togglePassBtn.setAttribute("aria-label", show ? "Ocultar contraseña" : "Mostrar contraseña");
    });

    const existingUser = getSavedUser();
    if (existingUser) {
      unlockApp(existingUser);
      revalidateSavedUser(existingUser);
    }

    authForm?.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!feedback || !submitBtn || !Core) return;

      const email = (emailInput?.value || "").trim().toLowerCase();
      const password = passInput?.value || "";
      const fullName = (nameInput?.value || "").trim();
      const memberRole = roleSelect?.value || "Estudiante EPISI";
      const rememberDevice = rememberCheck ? rememberCheck.checked : true;

      if (!/^[a-z0-9._%+-]+@(gmail\.com|uns\.edu\.pe)$/.test(email)) {
        feedback.textContent = "Utiliza un correo válido @gmail.com o institucional @uns.edu.pe.";
        feedback.className = "auth-feedback error";
        return;
      }

      if (mode === "register" && fullName.length < 3) {
        feedback.textContent = "Ingresa tu nombre y apellido (mínimo 3 letras).";
        feedback.className = "auth-feedback error";
        nameInput?.focus();
        return;
      }

      if (mode === "register" && consentCheck && !consentCheck.checked) {
        feedback.textContent = "Acepta el tratamiento académico de datos para continuar.";
        feedback.className = "auth-feedback error";
        return;
      }

      if (password.length < 6) {
        feedback.textContent = "La contraseña debe tener al menos 6 caracteres.";
        feedback.className = "auth-feedback error";
        return;
      }

      submitBtn.disabled = true;
      feedback.textContent = mode === "register" ? "Creando cuenta..." : "Verificando acceso...";
      feedback.className = "auth-feedback";

      try {
        const rpcName = mode === "register" ? "registrar_usuario_web" : "iniciar_sesion_web";
        const payload =
          mode === "register"
            ? {
                p_nombre: fullName,
                p_email: email,
                p_password: password,
                p_tipo_miembro: memberRole,
                p_consentimiento: true
              }
            : { p_email: email, p_password: password };

        const result = await Core.rpc(rpcName, payload);

        if (!result || !result.ok) {
          feedback.textContent = (result && result.error) || "No se pudo completar el acceso.";
          feedback.className = "auth-feedback error";
          submitBtn.disabled = false;
          return;
        }

        saveUser(result.usuario, rememberDevice);
        feedback.textContent = "Acceso concedido. Cargando plataforma...";
        feedback.className = "auth-feedback success";
        authForm.reset();

        setTimeout(function () {
          submitBtn.disabled = false;
          unlockApp(result.usuario);
        }, 250);
      } catch (err) {
        const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;
        feedback.textContent = isOffline
          ? "Sin conexión a internet. Verifica tu red Wi-Fi o datos móviles."
          : "El servidor tardó en responder. Inténtalo nuevamente en unos segundos.";
        feedback.className = "auth-feedback error";
        submitBtn.disabled = false;
      }
    });
  });

  window.RAEEAnalytics = {
    getCurrentUser: function () {
      return currentUser || getSavedUser();
    },
    trackView: function (viewKey) {
      if (!viewKey) return;
      markUserActivity();
      currentSection = viewKey;
      visitedSections.add(viewKey);
      interactions += 1;
      if (!viewThrottleTimer) {
        viewThrottleTimer = setTimeout(function () {
          viewThrottleTimer = null;
          syncSession(false, false);
        }, 2000);
      }
    },
    trackInteraction: function () {
      markUserActivity();
      interactions += 1;
    },
    trackEducationalEvent: function (tipo, clave) {
      markUserActivity();
      interactions += 1;
      if (!Core) return;
      Core.rpc(
        "registrar_evento_educativo",
        {
          p_tipo: tipo,
          p_clave: clave,
          p_visitor_id: currentVisitorId || null
        },
        { minimal: true, retries: 0 }
      ).catch(function () {});
    }
  };
})();
