/**
 * Autenticación de Usuarios (Gmail + Contraseña) y Analítica Web con Supabase
 * Proyecto RAEE · EPISI - Universidad Nacional del Santa (2026-II)
 */

(function () {
  const SUPABASE_URL = "https://yvgksayfgvidmaiswzhi.supabase.co";
  const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_vhUHnfXzLIkCBZi5DzxzFg_25esHwG1";

  const VISITOR_ID_KEY = "raee_episi_visitor_id_v1";
  const VISIT_COUNT_KEY = "raee_episi_visit_count_v1";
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

  async function callSupabaseRpc(rpcName, payload, useKeepalive) {
    const url = `${SUPABASE_URL}/rest/v1/rpc/${rpcName}`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_PUBLISHABLE_KEY
      },
      body: JSON.stringify(payload),
      keepalive: Boolean(useKeepalive)
    });

    if (!response.ok) {
      throw new Error(`Error del servidor (${response.status})`);
    }
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  function getSavedUser() {
    try {
      const raw = localStorage.getItem(AUTH_USER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.id && parsed.email ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function saveUser(user) {
    try {
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    } catch (_) {}
  }

  function clearUser() {
    try {
      localStorage.removeItem(AUTH_USER_KEY);
    } catch (_) {}
  }

  function getOrCreateVisitor() {
    let visitorId = null;
    let visitCount = 1;
    let isReturning = false;

    try {
      visitorId = localStorage.getItem(VISITOR_ID_KEY);
      const prevCount = parseInt(localStorage.getItem(VISIT_COUNT_KEY) || "0", 10);

      if (visitorId) {
        isReturning = true;
        visitCount = Math.max(2, prevCount + 1);
      } else {
        visitorId = generateUUID();
        visitCount = 1;
        localStorage.setItem(VISITOR_ID_KEY, visitorId);
      }
      localStorage.setItem(VISIT_COUNT_KEY, String(visitCount));
    } catch (_) {
      visitorId = generateUUID();
    }

    return { visitorId, visitCount, isReturning };
  }

  function detectDevice() {
    const ua = navigator.userAgent || "";
    if (/tablet|ipad|playbook|silk/i.test(ua)) return "Tablet";
    if (/mobile|android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua)) return "Celular";
    return "Computadora";
  }

  let trackingStarted = false;
  let sessionId = null;
  const visitedSections = new Set(["inicio"]);
  let currentSection = "inicio";
  let interactions = 0;

  let accumulatedMs = 0;
  let activeStartMs = null;
  let lastSentSeconds = -1;
  let lastSentInteractions = -1;
  let lastSentSectionsLen = 1;
  let heartbeatTimer = null;

  function getActiveSeconds() {
    let totalMs = accumulatedMs;
    if (activeStartMs !== null) {
      totalMs += Date.now() - activeStartMs;
    }
    return Math.max(0, Math.round(totalMs / 1000));
  }

  function syncSession(force, useKeepalive) {
    if (!trackingStarted || !sessionId) return;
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

    callSupabaseRpc(
      "actualizar_visita_web",
      {
        p_session_id: sessionId,
        p_segundos: seconds,
        p_secciones: sectionsArray,
        p_ultima_seccion: currentSection,
        p_interacciones: interactions
      },
      useKeepalive
    ).catch(function () {});
  }

  function startVisitTracking(user) {
    if (trackingStarted) return;
    trackingStarted = true;

    sessionId = generateUUID();
    const { visitorId, visitCount, isReturning } = getOrCreateVisitor();
    const initialSection = (window.location.hash || "").replace("#", "").trim() || "inicio";
    visitedSections.add(initialSection);
    currentSection = initialSection;

    accumulatedMs = 0;
    activeStartMs = document.visibilityState === "hidden" ? null : Date.now();

    callSupabaseRpc(
      "registrar_visita_web",
      {
        p_session_id: sessionId,
        p_visitor_id: visitorId,
        p_es_reingreso: isReturning,
        p_numero_visita: visitCount,
        p_dispositivo: detectDevice(),
        p_resolucion: `${window.screen?.width || 0}x${window.screen?.height || 0}`,
        p_origen: document.referrer || "Acceso directo",
        p_seccion_inicial: initialSection,
        p_usuario_id: user ? user.id : null,
        p_usuario_email: user ? user.email : null
      },
      false
    ).catch(function () {});

    heartbeatTimer = setInterval(function () {
      if (document.visibilityState !== "hidden") {
        syncSession(false, false);
      }
    }, 15000);
  }

  document.addEventListener("visibilitychange", function () {
    if (!trackingStarted) return;
    if (document.visibilityState === "hidden") {
      if (activeStartMs !== null) {
        accumulatedMs += Date.now() - activeStartMs;
        activeStartMs = null;
      }
      syncSession(true, true);
    } else {
      activeStartMs = Date.now();
    }
  });

  window.addEventListener("pagehide", function () {
    if (!trackingStarted) return;
    if (activeStartMs !== null) {
      accumulatedMs += Date.now() - activeStartMs;
      activeStartMs = null;
    }
    syncSession(true, true);
  });

  function unlockApp(user) {
    const gate = document.getElementById("authGateScreen");
    const appWrap = document.getElementById("appContentWrapper");
    const userBadgeText = document.getElementById("loggedUserEmailText");

    if (gate) gate.classList.add("app-hidden");
    if (appWrap) appWrap.classList.remove("app-hidden");
    if (userBadgeText && user) {
      userBadgeText.textContent = user.email;
    }

    startVisitTracking(user);
  }

  function lockApp() {
    syncSession(true, true);
    clearUser();
    trackingStarted = false;
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    const gate = document.getElementById("authGateScreen");
    const appWrap = document.getElementById("appContentWrapper");
    if (gate) gate.classList.remove("app-hidden");
    if (appWrap) appWrap.classList.add("app-hidden");
  }

  document.addEventListener("DOMContentLoaded", function () {
    const tabLogin = document.getElementById("authTabLogin");
    const tabRegister = document.getElementById("authTabRegister");
    const nameFieldGroup = document.getElementById("authNameGroup");
    const nameInput = document.getElementById("authFullName");
    const emailInput = document.getElementById("authGmailInput");
    const passInput = document.getElementById("authPasswordInput");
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
      if (mode === "register") {
        tabRegister?.classList.add("active");
        tabLogin?.classList.remove("active");
        if (nameFieldGroup) nameFieldGroup.style.display = "block";
        if (nameInput) nameInput.required = true;
        if (submitBtn) submitBtn.textContent = "Crear cuenta e ingresar";
      } else {
        tabLogin?.classList.add("active");
        tabRegister?.classList.remove("active");
        if (nameFieldGroup) nameFieldGroup.style.display = "none";
        if (nameInput) nameInput.required = false;
        if (submitBtn) submitBtn.textContent = "Iniciar sesión";
      }
    }

    tabLogin?.addEventListener("click", () => setMode("login"));
    tabRegister?.addEventListener("click", () => setMode("register"));
    btnLogout?.addEventListener("click", lockApp);

    const existingUser = getSavedUser();
    if (existingUser) {
      unlockApp(existingUser);
    }

    authForm?.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!feedback || !submitBtn) return;

      const email = (emailInput?.value || "").trim().toLowerCase();
      const password = passInput?.value || "";
      const fullName = (nameInput?.value || "").trim();

      if (!email.endsWith("@gmail.com")) {
        feedback.textContent = "Por favor, utiliza una dirección de correo de Gmail (@gmail.com).";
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
            ? { p_nombre: fullName, p_email: email, p_password: password }
            : { p_email: email, p_password: password };

        const result = await callSupabaseRpc(rpcName, payload, false);

        if (!result || !result.ok) {
          feedback.textContent = (result && result.error) || "No se pudo completar el acceso.";
          feedback.className = "auth-feedback error";
          submitBtn.disabled = false;
          return;
        }

        saveUser(result.usuario);
        feedback.textContent = "Acceso concedido. Cargando plataforma...";
        feedback.className = "auth-feedback success";
        authForm.reset();

        setTimeout(function () {
          submitBtn.disabled = false;
          unlockApp(result.usuario);
        }, 350);
      } catch (err) {
        feedback.textContent = "No se pudo conectar con la base de datos. Inténtalo nuevamente.";
        feedback.className = "auth-feedback error";
        submitBtn.disabled = false;
      }
    });
  });

  window.RAEEAnalytics = {
    trackView: function (viewKey) {
      if (!viewKey) return;
      currentSection = viewKey;
      visitedSections.add(viewKey);
      interactions += 1;
      syncSession(true, false);
    },
    trackInteraction: function () {
      interactions += 1;
    }
  };
})();
