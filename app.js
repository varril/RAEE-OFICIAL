/**
 * Plataforma Interactiva · Gestión y Reutilización de RAEE
 * E.A.P.I.S.I. - Universidad Nacional del Santa (UNS) · 2026-II
 */

document.addEventListener("DOMContentLoaded", () => {
  const Core = window.RAEESupabase;
  const escapeHtml = Core ? Core.escapeHtml : (v) => String(v ?? "");

  /* =========================================================================
     1. SISTEMA DE NAVEGACIÓN POR VISTAS INDEPENDIENTES + HISTORIAL + TECLADO
     ========================================================================= */
  const moduleViews = document.querySelectorAll(".module-view");
  const navTabBtns = document.querySelectorAll(".nav-tab-btn");
  const mainNav = document.getElementById("mainNav");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");

  // Inyectar miga de pan superior estilo Evernex en los módulos 1 al 10
  moduleViews.forEach((sec, idx) => {
    const viewName = sec.getAttribute("data-view");
    if (viewName && viewName !== "inicio" && !sec.querySelector(".module-top-crumb")) {
      const titleText = sec.querySelector(".section-title")?.textContent?.trim() || `Sección ${idx}`;
      const crumb = document.createElement("div");
      crumb.className = "module-top-crumb";
      crumb.innerHTML = `<span style="cursor:pointer;" data-goto-view="inicio">Inicio</span> <span>-</span> <span style="cursor:pointer;" data-goto-view="inicio">Guía Green IT EPISI</span> <span>-</span> <span>${escapeHtml(titleText)}</span>`;
      sec.insertBefore(crumb, sec.firstChild);
    }
  });

  // Barra superior de progreso de lectura (#49AE54) y botón flotante Back-to-Top
  const readingProgressBar = document.getElementById("readingProgressBar");
  const backToTopFab = document.getElementById("backToTopFab");
  window.addEventListener(
    "scroll",
    () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (scrollTop / docHeight) * 100));
      if (readingProgressBar) readingProgressBar.style.width = `${pct.toFixed(1)}%`;
      if (backToTopFab) backToTopFab.classList.toggle("visible", scrollTop > 320);
    },
    { passive: true }
  );
  backToTopFab?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  // Fachada ligera para YouTube (ahorra ~800 KB de scripts hasta que el usuario hace clic)
  const ytLite = document.getElementById("ytLiteTutorialWeb");
  function activateYtLite() {
    if (!ytLite || ytLite.dataset.loaded === "1") return;
    ytLite.dataset.loaded = "1";
    const vid = ytLite.getAttribute("data-yt-id") || "IrlIWoPpPKI";
    ytLite.outerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?autoplay=1&rel=0" title="Tutorial para el uso correcto de la página web — Gestión de RAEE EPISI UNS" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen style="width:100%; height:100%; border:0; aspect-ratio:16/9; border-radius:12px;"></iframe>`;
    window.RAEEAnalytics?.trackEducationalEvent("video_guia", "tutorial_uso_web");
  }
  ytLite?.addEventListener("click", activateYtLite);
  ytLite?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      activateYtLite();
    }
  });

  function showView(viewKey, historyMode = "push") {
    if (!viewKey) return;
    let found = false;

    moduleViews.forEach((sec) => {
      if (sec.getAttribute("data-view") === viewKey) {
        sec.classList.add("active");
        found = true;
      } else {
        sec.classList.remove("active");
      }
    });

    if (!found) return;

    navTabBtns.forEach((btn) => {
      const active = btn.getAttribute("data-goto-view") === viewKey;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });

    if (mainNav?.classList.contains("open")) {
      mainNav.classList.remove("open");
      mobileMenuBtn?.setAttribute("aria-expanded", "false");
    }

    if (historyMode === "push") {
      try {
        if (window.location.hash !== `#${viewKey}`) {
          history.pushState({ viewKey }, "", `#${viewKey}`);
        }
      } catch (_) {}
      window.RAEEAnalytics?.trackView(viewKey);
    } else if (historyMode === "pop") {
      window.RAEEAnalytics?.trackView(viewKey);
    }

    if (viewKey === "entrega-uns") {
      ensureDonationsDataLoaded();
    }

    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? "auto" : "smooth" });
  }

  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-goto-view]");
    if (trigger) {
      e.preventDefault();
      const targetKey = trigger.getAttribute("data-goto-view");
      showView(targetKey, "push");
      document.getElementById("searchResultsPanel")?.classList.remove("visible");
      return;
    }

    // Cerrar buscador o menú móvil al hacer clic fuera
    const searchPanel = document.getElementById("searchResultsPanel");
    if (searchPanel?.classList.contains("visible") && !e.target.closest(".search-bar-section")) {
      searchPanel.classList.remove("visible");
    }
    if (mainNav?.classList.contains("open") && !e.target.closest(".site-header")) {
      mainNav.classList.remove("open");
      mobileMenuBtn?.setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.getElementById("searchResultsPanel")?.classList.remove("visible");
      if (mainNav?.classList.contains("open")) {
        mainNav.classList.remove("open");
        mobileMenuBtn?.setAttribute("aria-expanded", "false");
      }
      return;
    }
    if (e.key === "Enter" || e.key === " ") {
      const trigger = e.target.closest("[data-goto-view][role='button']");
      if (trigger) {
        e.preventDefault();
        showView(trigger.getAttribute("data-goto-view"), "push");
      }
    }
  });

  window.addEventListener("popstate", () => {
    const hashKey = window.location.hash.replace("#", "").trim() || "inicio";
    showView(hashKey, "pop");
  });

  /* =========================================================================
     2. SUB-PESTAÑAS DEL PROTOCOLO DE DONACIONES (MÓDULO 6) CON ARIA
     ========================================================================= */
  const protocolBtns = document.querySelectorAll(".protocol-subtab-btn");
  const protocolPanels = document.querySelectorAll(".protocol-panel");

  protocolBtns.forEach((btn, idx) => {
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", idx === 0 ? "true" : "false");
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-protocol-tab");
      protocolBtns.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      protocolPanels.forEach((p) => {
        p.classList.toggle("active", p.id === targetId);
      });
      window.RAEEAnalytics?.trackInteraction();
    });
  });

  /* =========================================================================
     3. CONTROLES DE ACCESIBILIDAD Y MODO OSCURO CON PERSISTENCIA
     ========================================================================= */
  const btnFontDec = document.getElementById("btnFontDec");
  const btnFontReset = document.getElementById("btnFontReset");
  const btnFontInc = document.getElementById("btnFontInc");
  const btnThemeToggle = document.getElementById("btnThemeToggle");
  const THEME_KEY = "raee_episi_theme_v1";
  const SCALE_KEY = "raee_episi_font_scale_v1";

  function syncThemeButtonLabel() {
    if (!btnThemeToggle) return;
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    btnThemeToggle.textContent = isDark ? "☀️ Modo Claro" : "🌙 Modo Oscuro";
  }
  syncThemeButtonLabel();

  function setFontScale(scale, activeBtn, persist = true) {
    document.documentElement.style.setProperty("--font-scale", String(scale));
    [btnFontDec, btnFontReset, btnFontInc].forEach((b) => b?.classList.remove("active"));
    activeBtn?.classList.add("active");
    if (persist) {
      try {
        localStorage.setItem(SCALE_KEY, String(scale));
      } catch (_) {}
      window.RAEEAnalytics?.trackInteraction();
    }
  }

  try {
    const savedScale = parseFloat(localStorage.getItem(SCALE_KEY) || "1");
    if (savedScale === 0.92) setFontScale(0.92, btnFontDec, false);
    else if (savedScale === 1.12) setFontScale(1.12, btnFontInc, false);
  } catch (_) {}

  btnFontDec?.addEventListener("click", () => setFontScale(0.92, btnFontDec));
  btnFontReset?.addEventListener("click", () => setFontScale(1, btnFontReset));
  btnFontInc?.addEventListener("click", () => setFontScale(1.12, btnFontInc));

  btnThemeToggle?.addEventListener("click", () => {
    const isDark = document.documentElement.getAttribute("data-theme") === "dark";
    if (isDark) {
      document.documentElement.removeAttribute("data-theme");
      try { localStorage.setItem(THEME_KEY, "light"); } catch (_) {}
    } else {
      document.documentElement.setAttribute("data-theme", "dark");
      try { localStorage.setItem(THEME_KEY, "dark"); } catch (_) {}
    }
    syncThemeButtonLabel();
    window.RAEEAnalytics?.trackInteraction();
  });

  mobileMenuBtn?.addEventListener("click", () => {
    const isOpen = mainNav.classList.toggle("open");
    mobileMenuBtn.setAttribute("aria-expanded", String(isOpen));
  });

  /* =========================================================================
     4. MÓDULO 3: REUTILIZACIÓN EN CASA (6 TUTORIALES CON LINKS YOUTUBE)
     ========================================================================= */
  const HOME_TUTORIALS = [
    {
      num: 1,
      icon: "📹",
      tag: "SEGURIDAD DEL HOGAR",
      gradient: "linear-gradient(135deg, #0d2a36, #174456)",
      title: "1. Convertir un smartphone viejo en cámara de seguridad",
      videoTitle: "Así VIGILO mi CASA remotamente y en TIEMPO Real con un MÓVIL VIEJO — Alfred Camera",
      videoUrl: "https://www.youtube.com/watch?v=fVIladI5PNc",
      summary:
        "Transforma un smartphone antiguo con cámara funcional en una cámara de vigilancia remota en tiempo real con alertas de movimiento usando AlfredCamera.",
      needsTitle: "Qué necesitas",
      needs: [
        "Un teléfono antiguo con cámara funcional y sistema operativo todavía compatible con la app.",
        "Tu teléfono actual, que servirá como visor.",
        "Conexión a internet para ambos teléfonos (Wi‑Fi o datos móviles).",
        "AlfredCamera instalada en los dos dispositivos y una cuenta de acceso (misma cuenta o vinculación por código QR).",
        "Un soporte estable y un punto de alimentación seguro, si el teléfono necesita carga."
      ],
      stepsTitle: "Procedimiento detallado",
      steps: [
        "Comprueba el teléfono antiguo. Abre la cámara normal y confirma que enfoca, que el lente está limpio y que el equipo no se reinicia ni se calienta de forma anormal. Revisa que la batería no esté hinchada ni dañada.",
        "Instala AlfredCamera en ambos teléfonos desde sus tiendas oficiales. Comprueba que la app abra en los dos. Si el sistema antiguo no permite instalarla, el video no ofrece un método alternativo.",
        "Abre la app en cada dispositivo e inicia sesión con la misma cuenta, o usa el flujo de vinculación por QR que aparece en el video. Protege la cuenta con una contraseña única y autenticación adicional si está disponible.",
        "En el teléfono antiguo, selecciona el rol “Cámara”. Acepta los permisos necesarios de cámara y micrófono para habilitar el video en directo y, si lo deseas, el audio.",
        "En el teléfono actual, selecciona “Reproductor” o la opción equivalente de visor. Confirma que el teléfono antiguo aparezca como cámara vinculada y abre la transmisión en vivo.",
        "Coloca el teléfono antiguo sobre una superficie firme, orientado al área que deseas supervisar. Evita apuntarlo hacia ventanas con luz directa o espacios donde no tengas autorización para grabar.",
        "Prueba la imagen desde el visor. Camina por el campo de visión, verifica que la cámara detecte el movimiento y que llegue la notificación. Ajusta sensibilidad según el entorno para reducir alertas por sombras o mascotas.",
        "Prueba el audio bidireccional únicamente si lo necesitas. Comprueba el volumen y evita dejar conversaciones privadas al alcance de otras personas.",
        "Antes de depender del sistema, prueba la conexión durante un periodo prolongado y reinicia ambos teléfonos una vez para verificar que la cámara vuelva a estar disponible."
      ]
    },
    {
      num: 2,
      icon: "🎬",
      tag: "MULTIMEDIA Y STREAMING",
      gradient: "linear-gradient(135deg, #112a36, #286e34)",
      title: "2. Crear un centro multimedia con un portátil antiguo",
      videoTitle: "INSTALAR LibreELEC — Convierte tu viejo PC en un centro multimedia Kodi",
      videoUrl: "https://www.youtube.com/watch?v=yFuytcu5BGA",
      summary:
        "Dedica un portátil o PC antiguo exclusivamente a centro multimedia con LibreELEC y Kodi para reproducir películas, series y música conectado a tu televisor.",
      needsTitle: "Qué necesitas",
      needs: [
        "Portátil o PC que quieras dedicar a multimedia, con salida de video para conectarlo a una pantalla y teclado disponible durante la instalación.",
        "Memoria USB vacía o con copia de seguridad de sus archivos.",
        "Conexión a internet para descargar la imagen y configurar la red.",
        "La herramienta oficial LibreELEC USB‑SD Creator y una imagen compatible con la arquitectura del equipo (ej. Generic AMD/Intel/Nvidia x86_64)."
      ],
      stepsTitle: "Procedimiento detallado",
      steps: [
        "En otro equipo, visita el sitio oficial de LibreELEC y descarga USB‑SD Creator para el sistema que estás usando. Elige siempre la versión vigente compatible con tu hardware.",
        "Abre el creador, selecciona la arquitectura del equipo destino y descarga la imagen (para muchos PC x86_64 la opción genérica puede ser apropiada; revisa las especificaciones del portátil).",
        "Inserta la memoria USB y confirma cuidadosamente que la unidad seleccionada sea la correcta. La opción de escribir sobrescribe y formatea esa memoria.",
        "Espera a que termine la escritura. Si Windows ofrece formatear el USB al finalizar, cancela el aviso; no reformatees el medio que acabas de crear.",
        "Con el portátil apagado, inserta el USB y enciéndelo. Abre el menú de arranque con la tecla correspondiente a tu marca y modelo (por ejemplo, en una HP Mini se usa Esc y luego F9).",
        "Selecciona la memoria USB. Cuando aparezca el menú de LibreELEC, elige “Install LibreELEC”. Detente aquí si no confirmaste tu copia de seguridad: los pasos siguientes borran el disco interno.",
        "Selecciona el disco interno correcto como destino. Revisa dos veces el nombre y tamaño del disco y confirma el borrado únicamente si aceptas que el sistema anterior y los archivos desaparezcan.",
        "Al terminar, retira el USB y reinicia. Sigue el asistente inicial de Kodi/LibreELEC: establece un nombre, conecta el Wi‑Fi y activa SSH o Samba solo si los necesitas con credenciales seguras.",
        "Conecta el equipo a la pantalla por HDMI u otra salida compatible, comprueba sonido e imagen y añade contenido o complementos desde fuentes legítimas."
      ],
      extraNoteTitle: "Lo que puede variar",
      extraNote:
        "La tecla de arranque, compatibilidad, controladores y versión de Kodi dependen del hardware y de la fecha (el video menciona Kodi 17.6, versión antigua). Una vez instalado, el portátil queda dedicado principalmente como centro multimedia."
    },
    {
      num: 3,
      icon: "💽",
      tag: "BACKUPS Y ARCHIVOS",
      gradient: "linear-gradient(135deg, #0d2a36, #2f7d38)",
      title: "3. Transformar un disco duro antiguo en almacenamiento externo",
      videoTitle: "Convierte tu disco duro viejo en un disco externo USB ¡Fácil y rápido!",
      videoUrl: "https://www.youtube.com/watch?v=RNLtc1AChnw",
      summary:
        "Reutiliza un disco duro SATA de 2,5 pulgadas de una laptop en desuso montándolo en una carcasa USB para guardar backups, fotos y videos familiares.",
      needsTitle: "Materiales",
      needs: [
        "HDD SATA de 2,5 pulgadas que funcione.",
        "Carcasa externa que especifique compatibilidad con SATA de 2,5 pulgadas y con el grosor de tu disco.",
        "Cable USB suministrado y destornillador pequeño.",
        "Computadora para comprobar que lo reconoce y hacer una copia de prueba."
      ],
      stepsTitle: "Procedimiento detallado",
      steps: [
        "Si el disco aún está dentro de la laptop, apaga y desconecta el equipo antes de extraerlo. Si no tienes experiencia abriendo la computadora, solicita ayuda para evitar dañar el disco o el portátil.",
        "Identifica la interfaz y dimensiones impresas en el disco. Este procedimiento trabaja con SATA de 2,5 pulgadas (un disco M.2, IDE o de 3,5 pulgadas requiere una solución distinta).",
        "Antes de montarlo, decide qué hacer con los datos. Si necesitas recuperarlos, no inicialices ni formatees todavía: conéctalo solo para lectura o consulta a un técnico.",
        "Abre la carcasa liberando los clips con cuidado sin usar fuerza excesiva para no quebrar la tapa plástica.",
        "Si el disco tiene un marco lateral de montaje, retira sus tornillos con el destornillador apropiado y aparta el marco.",
        "Alinea los conectores SATA del disco y de la placa adaptadora. Empuja de manera uniforme y suave; no fuerces los pines ni inclines el conector.",
        "Desliza el disco y la placa dentro del cuerpo de la carcasa y fija la placa con los tornillos pequeños incluidos para que no se mueva al transportarlo.",
        "Cierra la tapa y asegúrate de que el cable pueda conectarse sin tensión. Conecta primero al puerto de la carcasa y luego a la computadora.",
        "Comprueba que el sistema detecte la unidad y su capacidad. Copia archivos de prueba no importantes, expulsa la unidad de forma segura y vuelve a conectarla.",
        "Solo si el disco está vacío o ya respaldaste todo y quieres prepararlo para uso nuevo, crea una partición y formatéalo desde el sistema operativo."
      ]
    },
    {
      num: 4,
      icon: "🖼️",
      tag: "DECORACIÓN INTERACTIVA",
      gradient: "linear-gradient(135deg, #123746, #0d2a36)",
      title: "4. Usar una tablet antigua como marco digital de fotos",
      videoTitle: "Crea fácil un marco digital con una tablet vieja",
      videoUrl: "https://www.youtube.com/watch?v=ypNWam-sH94",
      summary:
        "Convierte tu tablet antigua en una pieza decorativa interactiva montándola en un marco con paspartú para mostrar una presentación continua de tus fotos favoritas.",
      needsTitle: "Materiales y preparación",
      needs: [
        "Tablet funcional con pantalla legible (prueba Wi‑Fi, carga, botones y reproducción antes de montarla).",
        "Marco con profundidad suficiente, cristal, paspartú y tapa trasera.",
        "Cartón limpio y firme para calzar la tablet sin presionar la pantalla.",
        "Cable y cargador compatibles, considerando cómo saldrá el cable por detrás.",
        "Fotos que tengas permiso de mostrar."
      ],
      stepsTitle: "Procedimiento detallado",
      steps: [
        "Mide la tablet, el área visible de la pantalla y el hueco del paspartú. Comprueba en seco que la pantalla quedará centrada y que el marco no tapa parte importante de la imagen.",
        "Desmonta la parte trasera del marco y retira el soporte interior que estorbe. Conserva el cristal y la tapa evitando astillar la madera o rayar el cristal.",
        "Coloca el paspartú contra el cristal con la abertura orientada correctamente. Sitúa la tablet detrás y céntrala para que la pantalla coincida con el hueco.",
        "Añade tiras de cartón en los bordes para impedir que la tablet se deslice sin apoyar el peso del marco sobre la pantalla ni tapar zonas que disipen calor.",
        "Enciende la presentación antes de cerrar y verifica orientación, recorte, brillo y orden de reproducción usando una app o función de presentación compatible con tu tablet.",
        "Conecta la alimentación si hace falta y haz una salida holgada para el cable. Deja acceso al botón de encendido y controles necesarios.",
        "Coloca una pieza trasera de cartón para mantener la tablet en su posición y vuelve a instalar la tapa sin doblar ni empujar la pantalla.",
        "Prueba el conjunto todavía sobre una mesa. Déjalo encendido y supervisado para comprobar que no se calienta de forma anormal ni se afloja el cable antes de colocarlo en su ubicación final."
      ]
    },
    {
      num: 5,
      icon: "🌱",
      tag: "IOT Y JARDINERÍA",
      gradient: "linear-gradient(135deg, #215e2b, #0d2a36)",
      title: "5. Crear una maceta tecnológica con sensor de humedad",
      videoTitle: "How to make a smart plant with Arduino and an HW-080 humidity sensor?",
      videoUrl: "https://www.youtube.com/watch?v=B_nb781-J4o",
      summary:
        "Integra una placa Arduino Micro, una pantalla OLED I²C de 128×64 y un sensor de humedad de suelo HW‑080 para monitorear el estado de tu planta.",
      needsTitle: "Componentes",
      needs: [
        "Arduino Micro (el video usa este modelo).",
        "Sensor de humedad de suelo HW‑080 y sus cables.",
        "Pantalla OLED I²C monocromática de 128×64, compatible con 3V.",
        "Cables jumper, cable USB para programar y computador con Arduino IDE.",
        "Maceta con planta y una pequeña cantidad de su sustrato para calibración."
      ],
      wiringTable: [
        { comp: "OLED", term: "VCC / GND", pin: "3V / GND" },
        { comp: "OLED I²C", term: "SDA / SCL", pin: "Pin digital 2 / pin digital 3" },
        { comp: "Sensor HW‑080", term: "VCC / GND / salida analógica", pin: "5V / GND / A1" }
      ],
      wiringWarning:
        "Estos pines corresponden al Arduino Micro mostrado; confirma el pinout de tu placa y el voltaje admitido por tus módulos antes de conectarlos. No coloques Arduino, pantalla ni uniones eléctricas dentro de la tierra o donde puedan mojarse.",
      stepsTitle: "Procedimiento detallado",
      steps: [
        "Revisa la identificación de cada módulo y sus terminales antes de alimentar. Con el USB desconectado, conecta GND común, la OLED según la tabla y la salida analógica del HW‑080 a A1.",
        "Conecta el Arduino al computador por USB. Abre Arduino IDE y selecciona el modelo de placa y puerto correctos.",
        "Instala las librerías gráficas Adafruit_GFX y Adafruit_SSD1306 (el código usa también Wire para I²C). Si no compila, revisa versión de librería, placa y dirección I²C.",
        "Usa la lógica descrita: definir pantalla 128×64, leer la entrada A1, guardar el valor y compararlo con una variable de umbral (el ejemplo inicia en 325) para dibujar una cara diferente según la lectura.",
        "Antes de confiar en el umbral, abre el Monitor Serie y observa la lectura con la sonda al aire o en sustrato seco, y después en sustrato húmedo. No sumerjas el módulo electrónico; solo la sonda para suelo.",
        "Ajusta el umbral entre los valores medidos. Confirma la dirección de lectura de tu módulo e invierte la comparación si tu sensor responde al revés.",
        "Prueba el sensor en la maceta y compara la indicación con el estado real del sustrato en varios días; no uses una lectura aislada como orden automática de riego.",
        "Fija la placa y las conexiones en una caja protegida, con la sonda separada de los componentes. Desconecta el montaje antes de mover o limpiar cables."
      ]
    },
    {
      num: 6,
      icon: "🎮",
      tag: "EDUCACIÓN DIGITAL",
      gradient: "linear-gradient(135deg, #174456, #0d2a36)",
      title: "6. Preparar una tablet o teléfono para aprendizaje infantil",
      videoTitle: "Tutorial de cómo descargar y usar Khan Academy Kids",
      videoUrl: "https://www.youtube.com/watch?v=bIhEjd-dR1k",
      summary:
        "Convierte una tablet o smartphone antiguo en una herramienta educativa segura para niños instalando y configurando Khan Academy Kids desde tiendas oficiales.",
      needsTitle: "Antes de instalar",
      needs: [
        "Carga el dispositivo y revisa pantalla, altavoces, botones y conexión Wi‑Fi.",
        "Actualiza el sistema si el equipo permite hacerlo y libera espacio suficiente.",
        "Un adulto debe comprobar que la aplicación aparezca en la tienda oficial (App Store o Google Play). No descargues instaladores de sitios desconocidos.",
        "Decide si el uso será en casa o en una clase, y configura el perfil adecuado."
      ],
      stepsTitle: "Instalación y configuración",
      steps: [
        "Abre App Store en iPad/iPhone o Google Play en Android. Busca “Khan Academy Kids” y verifica el nombre del desarrollador y el icono oficial antes de instalar.",
        "Pulsa Descargar/Instalar. Espera a que termine y abre la app (la descarga y configuración inicial requieren internet).",
        "En la pantalla de inicio, elige “At Home” si se usará en casa o “At School” si se usará en un entorno escolar.",
        "Sigue las opciones de perfil vigentes: para uso familiar busca el flujo de estudiante o familiar (no crees una cuenta docente si no corresponde).",
        "Completa cualquier comprobación para adultos (“Grown-Ups Only”) bajo supervisión del adulto responsable. No entregues la contraseña adulta al niño.",
        "Abre una actividad breve (letras, lectura, matemáticas, lógica o libros) y verifica que el audio, los controles y el contenido funcionen bien.",
        "Configura controles parentales del dispositivo, limita compras y revisa permisos innecesarios de micrófono, cámara o ubicación.",
        "Usa la app junto al niño al principio y comprueba si el material en inglés se ajusta a su objetivo (edad de referencia 2–8 años)."
      ],
      extraNoteTitle: "Reutilización responsable",
      extraNote:
        "En un dispositivo antiguo, la compatibilidad de la tienda oficial es el primer filtro. Si la app no está disponible, no es seguro instalar una versión no oficial; prueba otra app educativa reconocida que siga siendo compatible."
    }
  ];

  const homeReuseGrid = document.getElementById("homeReuseGrid");
  if (homeReuseGrid) {
    homeReuseGrid.innerHTML = HOME_TUTORIALS.map((item) => {
      const wiringHtml = item.wiringTable
        ? `
          <h4>Cableado que muestra el video</h4>
          <table class="data-table">
            <thead>
              <tr>
                <th>Componente</th>
                <th>Terminal del módulo</th>
                <th>Arduino Micro (video)</th>
              </tr>
            </thead>
            <tbody>
              ${item.wiringTable
                .map(
                  (row) => `
                  <tr>
                    <td><strong>${row.comp}</strong></td>
                    <td>${row.term}</td>
                    <td>${row.pin}</td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
          <p style="font-size:0.8rem; color:var(--brand-amber); margin-bottom:0.6rem;"><strong>⚠️ Nota de seguridad:</strong> ${item.wiringWarning}</p>
        `
        : "";

      const extraNoteHtml = item.extraNote
        ? `
          <h4>${item.extraNoteTitle}</h4>
          <p style="font-size:0.84rem;">${item.extraNote}</p>
        `
        : "";

      return `
        <article class="card">
          <div class="card-thumb" style="background: ${item.gradient}; display:flex; align-items:center; justify-content:center; flex-direction:column; color:#ffffff; padding:1rem; text-align:center;">
            <span class="card-num-badge">Tutorial #${item.num}</span>
            <div style="font-size:2.8rem; line-height:1; margin-bottom:0.35rem;">${item.icon}</div>
            <span style="font-size:0.75rem; font-weight:700; background:rgba(255,255,255,0.18); padding:0.18rem 0.65rem; border-radius:999px;">
              ${item.tag}
            </span>
          </div>

          <h3>${item.title}</h3>
          <p>${item.summary}</p>

          <p style="font-size:0.8rem; color:var(--text-muted); margin-top:0.6rem;">
            <strong>🎥 Video analizado:</strong> ${item.videoTitle}
          </p>

          <div style="display:flex; gap:0.55rem; flex-wrap:wrap; margin-top:0.95rem;">
            <a href="${item.videoUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-primary btn-youtube-track" style="flex:1; font-size:0.83rem; padding:0.56rem 0.9rem;">
              ▶️ Ver Video en YouTube
            </a>
            <button type="button" class="btn btn-secondary toggle-tutorial-btn" data-target="tutorial-panel-${item.num}" style="flex:1; font-size:0.83rem; padding:0.56rem 0.9rem;">
              📖 Ver Procedimiento
            </button>
          </div>

          <div class="tutorial-detail-panel" id="tutorial-panel-${item.num}">
            <h4>${item.needsTitle}</h4>
            <ul class="card-list" style="margin-top:0.25rem; margin-bottom:0.6rem;">
              ${item.needs.map((n) => `<li>${n}</li>`).join("")}
            </ul>
            ${wiringHtml}
            <h4>${item.stepsTitle}</h4>
            <ol class="tutorial-steps-ol">
              ${item.steps.map((s) => `<li>${s}</li>`).join("")}
            </ol>
            ${extraNoteHtml}
          </div>
        </article>
      `;
    }).join("");

    homeReuseGrid.querySelectorAll(".toggle-tutorial-btn").forEach((btn, idx) => {
      btn.addEventListener("click", () => {
        const panelId = btn.getAttribute("data-target");
        const panel = document.getElementById(panelId);
        if (!panel) return;
        const isOpen = panel.classList.toggle("open");
        btn.textContent = isOpen ? "▲ Ocultar Procedimiento" : "📖 Ver Procedimiento";
        if (isOpen) {
          window.RAEEAnalytics?.trackEducationalEvent("tutorial_procedimiento", `Tutorial #${idx + 1}`);
        } else {
          window.RAEEAnalytics?.trackInteraction();
        }
      });
    });
    homeReuseGrid.querySelectorAll(".btn-youtube-track").forEach((link, idx) => {
      link.addEventListener("click", () => {
        window.RAEEAnalytics?.trackEducationalEvent("tutorial_youtube", `Video #${idx + 1}`);
      });
    });
  }

  /* =========================================================================
     5. MÓDULO 2: CATÁLOGO DE DISPOSITIVOS DE INGENIERÍA DE SISTEMAS (EPISI)
     ========================================================================= */
  const DEVICE_CATALOG = [
    {
      category: "computo",
      icon: "💻",
      gradient: "linear-gradient(135deg, #0d2a36, #174456)",
      title: "Laptops, Netbooks y PCs de Escritorio",
      riskBadge: "Plomo, Litio y BFR",
      valueBadge: "Oro, Cobre, RAM y SSD",
      description:
        "Equipos principales de programación y desarrollo en la EPISI. Suelen reemplazarse por lentitud de software o desgaste de batería.",
      reuseTip:
        "Amplía la RAM, instala un SSD, conviértela en centro multimedia con LibreELEC/Kodi o instala GNU/Linux.",
      storageTip:
        "Guárdala apagada en lugar seco; si la batería está hinchada, no la cargues ni manipules."
    },
    {
      category: "moviles",
      icon: "📱",
      gradient: "linear-gradient(135deg, #112a36, #2d7a36)",
      title: "Smartphones, Celulares y Tablets",
      riskBadge: "Litio, Cobalto y Mercurio",
      valueBadge: "Oro, Plata y Paladio",
      description:
        "Dispositivos de uso diario y pruebas móviles. Tienen alta rotación cada 18 a 24 meses.",
      reuseTip:
        "Transfórmalo en cámara de seguridad Wi-Fi (AlfredCamera), marco digital de fotos o tablet educativa (Khan Academy Kids).",
      storageTip:
        "Retira SIM y MicroSD, borra tus datos personales y guárdalo lejos del calor."
    },
    {
      category: "componentes",
      icon: "💽",
      gradient: "linear-gradient(135deg, #123746, #1e5f6b)",
      title: "Discos Duros (HDD), SSD y Memorias RAM",
      riskBadge: "Níquel y Soldaduras",
      valueBadge: "Contactos de Oro y Aluminio",
      description:
        "Unidades extraídas al actualizar ordenadores portátiles o de escritorio.",
      reuseTip:
        "Coloca tu disco SATA de 2,5 pulgadas en una carcasa USB compatible para convertirlo en almacenamiento externo.",
      storageTip:
        "Verifica primero si contiene datos importantes antes de formatear y guárdalo en bolsa antiestática."
    },
    {
      category: "componentes",
      icon: "🧩",
      gradient: "linear-gradient(135deg, #0d2a36, #255c34)",
      title: "Placas Madre, Sensores y Microcontroladores",
      riskBadge: "Plomo y Cadmio",
      valueBadge: "Oro, Plata, Cobre y Sensores",
      description:
        "Placas base, tarjetas de video y kits de electrónica/IoT (Arduino Micro, sensor HW-080, pantallas OLED).",
      reuseTip:
        "Ideales para crear una maceta tecnológica con sensor de humedad o prácticas de identificación de hardware.",
      storageTip:
        "Nunca quemes ni tritures placas; mantenlas intactas en una caja rígida."
    },
    {
      category: "perifericos",
      icon: "🖥️",
      gradient: "linear-gradient(135deg, #0b2f4a, #0d2a36)",
      title: "Monitores LCD/LED y Pantallas",
      riskBadge: "Mercurio y Plomo",
      valueBadge: "Paneles LCD y Cobre",
      description:
        "Monitores externos de escritorio o pantallas reutilizables como segunda pantalla.",
      reuseTip:
        "Úsalo como segundo monitor para programar o conectarlo a un portátil con LibreELEC.",
      storageTip:
        "No abras monitores ni pantallas en prácticas básicas; evita golpear el cristal."
    },
    {
      category: "perifericos",
      icon: "⌨️",
      gradient: "linear-gradient(135deg, #174456, #0d2a36)",
      title: "Teclados, Mouses, Impresoras y Routers",
      riskBadge: "Plásticos BFR y Tóners",
      valueBadge: "Motores, Switches y Cobre",
      description:
        "Periféricos y routers Wi-Fi descartados por cambios de proveedor o fallas menores.",
      reuseTip:
        "Configura routers antiguos como repetidores Wi-Fi o dona periféricos funcionales para laboratorio.",
      storageTip:
        "Retira cartuchos de tinta o tóner antes de almacenar una impresora."
    },
    {
      category: "energia",
      icon: "🔌",
      gradient: "linear-gradient(135deg, #1f4557, #0d2a36)",
      title: "Cargadores, Fuentes de Poder y Cables",
      riskBadge: "PVC y Retardantes",
      valueBadge: "Cobre Electrolítico Puro",
      description:
        "Cables USB, HDMI, adaptadores de corriente de laptops y fuentes ATX acumulados en casa.",
      reuseTip:
        "No abras fuentes de poder ni cargadores sellados; entrega los dañados en canales autorizados.",
      storageTip:
        "Enrolla cada cable ordenadamente sin cortarlos ni quemarlos."
    },
    {
      category: "energia",
      icon: "🔋",
      gradient: "linear-gradient(135deg, #3b181e, #0d2a36)",
      title: "Baterías de Litio, Powerbanks y UPS",
      riskBadge: "Alto Riesgo: Litio y Plomo",
      valueBadge: "Litio, Cobalto y Níquel",
      description:
        "Baterías agotadas o hinchadas de celulares, laptops y sistemas de respaldo eléctrico.",
      reuseTip:
        "Nunca reutilices, cargues ni perfores baterías hinchadas; aíslalas y derívalas a un gestor RAEE.",
      storageTip:
        "Cubre los contactos de baterías intactas extraíbles con cinta aislante."
    }
  ];

  const deviceCatalogGrid = document.getElementById("deviceCatalogGrid");
  const filterTabs = document.querySelectorAll(".filter-tab");

  function renderDeviceCatalog(category = "todos") {
    if (!deviceCatalogGrid) return;
    const filtered =
      category === "todos"
        ? DEVICE_CATALOG
        : DEVICE_CATALOG.filter((item) => item.category === category);

    deviceCatalogGrid.innerHTML = filtered
      .map(
        (dev) => `
        <article class="card">
          <div class="card-thumb" style="background:${dev.gradient}; display:flex; align-items:center; justify-content:center; font-size:2.8rem; height:120px;">
            <span>${dev.icon}</span>
          </div>
          <div class="device-card-meta">
            <span class="badge badge-danger">${dev.riskBadge}</span>
            <span class="badge badge-green">${dev.valueBadge}</span>
          </div>
          <h3>${dev.title}</h3>
          <p>${dev.description}</p>
          <div class="device-detail-box">
            <p><strong>🛠️ Reutilización:</strong> ${dev.reuseTip}</p>
            <p><strong>📦 Almacenamiento:</strong> ${dev.storageTip}</p>
          </div>
        </article>
      `
      )
      .join("");
  }

  filterTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      filterTabs.forEach((t) => t.classList.remove("active"));
      tab.classList.add("active");
      renderDeviceCatalog(tab.getAttribute("data-category") || "todos");
      window.RAEEAnalytics?.trackInteraction();
    });
  });

  renderDeviceCatalog("todos");

  /* =========================================================================
     6. ASISTENTE DE DIAGNÓSTICO Y REPARACIÓN
     ========================================================================= */
  const wizardDeviceSelect = document.getElementById("wizardDeviceSelect");
  const wizardStateSelect = document.getElementById("wizardStateSelect");
  const btnRunDiagnosis = document.getElementById("btnRunDiagnosis");
  const wizardOutput = document.getElementById("wizardOutput");

  const DIAGNOSIS_RULES = {
    lento: {
      badge: "Prioridad 1 · Repotenciación o Reutilización en Casa (No Desechar)",
      summary:
        "Tu equipo sigue siendo funcional. La lentitud suele deberse al disco mecánico o al sistema operativo, por lo que puedes repotenciarlo o darle un nuevo rol en casa.",
      step1Title: "1. Revisión Técnica",
      step1Text:
        "Verifica el estado del disco, la memoria RAM y que la batería no esté hinchada ni presente sobrecalentamiento.",
      step2Title: "2. Tutoriales de Segunda Vida",
      step2Text:
        "Convierte tu portátil en centro multimedia con LibreELEC/Kodi, tu celular en cámara con AlfredCamera o tu tablet en marco digital o herramienta con Khan Academy Kids.",
      step3Title: "3. Donación en la UNS",
      step3Text:
        "Si ya no lo necesitas, comunícate a los números 992863544, 960724968 o 900721790 para donarlo voluntariamente en la EPISI - UNS."
    },
    falla_leve: {
      badge: "Prioridad 2 · Reparación Focalizada o Evaluación Segura",
      summary:
        "Una falla en el cargador, disco o componente modular no justifica desechar el aparato completo.",
      step1Title: "1. Identifica la Pieza Dañada",
      step1Text:
        "Comprueba si el problema proviene del adaptador de corriente, cable desconectado o módulo reemplazable según el manual del fabricante.",
      step2Title: "2. Recupera Piezas Compatibles",
      step2Text:
        "Un disco SATA de 2,5 pulgadas puede aprovecharse en una carcasa USB externa (ver Tutorial #3 en Reutilización en Casa).",
      step3Title: "3. Entrega la Pieza Inservible",
      step3Text:
        "Lleva únicamente la pieza dañada o batería agotada a los canales autorizados de RAEE."
    },
    funcional_antiguo: {
      badge: "Prioridad 3 · Segunda Vida en Casa o Donación en la UNS",
      summary:
        "Los dispositivos guardados en cajones pierden valor útil. Prioriza siempre el equipo completo cuando todavía funciona.",
      step1Title: "1. Borrado Seguro de Datos",
      step1Text:
        "Haz copia de seguridad de tus archivos, cierra tus sesiones y restablece el equipo de fábrica antes de cederlo.",
      step2Title: "2. Reutilización en Casa",
      step2Text:
        "Sigue cualquiera de los 6 tutoriales con video de nuestra sección Reutilización en Casa.",
      step3Title: "3. Donar en la Universidad",
      step3Text:
        "Comunícate al 992863544, 960724968 o 900721790 y revisa nuestro Protocolo de Donaciones EPISI."
    },
    inservible: {
      badge: "Prioridad 4 · Seguridad Primero y Quinta Ruta RAEE en Chimbote",
      summary:
        "Si presenta batería hinchada, calor, fuga o daño irreversible, no lo enciendas ni desarmes: aíslalo y derívalo a un canal formal.",
      step1Title: "1. Regla Principal de Seguridad",
      step1Text:
        "No abras fuentes de poder, monitores, pantallas ni baterías hinchadas; no quemes cables ni intentes extraer metales con químicos.",
      step2Title: "2. Almacenamiento Seguro",
      step2Text:
        "Mantenlo identificado en una caja seca separado de la basura común.",
      step3Title: "3. Quinta Ruta en Chimbote",
      step3Text:
        "Consulta a la Gerencia de Gestión Ambiental de la MPS, el mapa «Trae tu RAEE» del MINAM o EO-RS autorizadas para RAEE."
    }
  };

  function runWizardDiagnosis() {
    if (!wizardDeviceSelect || !wizardStateSelect || !wizardOutput) return;
    const deviceLabel = wizardDeviceSelect.options[wizardDeviceSelect.selectedIndex].text;
    const stateKey = wizardStateSelect.value;
    const rule = DIAGNOSIS_RULES[stateKey] || DIAGNOSIS_RULES.lento;

    wizardOutput.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.5rem;">
        <strong style="font-size:1.05rem;">Diagnóstico para: ${deviceLabel}</strong>
        <span class="badge badge-green">${rule.badge}</span>
      </div>
      <p style="font-size:0.9rem; color:var(--text-secondary);">${rule.summary}</p>
      <div class="wizard-steps-grid">
        <div class="wizard-step-card">
          <h4>${rule.step1Title}</h4>
          <p>${rule.step1Text}</p>
        </div>
        <div class="wizard-step-card">
          <h4>${rule.step2Title}</h4>
          <p>${rule.step2Text}</p>
        </div>
        <div class="wizard-step-card">
          <h4>${rule.step3Title}</h4>
          <p>${rule.step3Text}</p>
        </div>
      </div>
    `;
  }

  btnRunDiagnosis?.addEventListener("click", () => {
    runWizardDiagnosis();
    window.RAEEAnalytics?.trackEducationalEvent("diagnostico", `${wizardDeviceSelect?.value || "equipo"}_${wizardStateSelect?.value || "estado"}`);
  });
  wizardDeviceSelect?.addEventListener("change", () => {
    runWizardDiagnosis();
    window.RAEEAnalytics?.trackInteraction();
  });
  wizardStateSelect?.addEventListener("change", () => {
    runWizardDiagnosis();
    window.RAEEAnalytics?.trackInteraction();
  });
  runWizardDiagnosis();

  /* =========================================================================
     7. CHECKLIST DE ALMACENAMIENTO Y BORRADO DE DATOS (PERSISTENTE)
     ========================================================================= */
  const storageChecks = document.querySelectorAll(".storage-check");
  const checklistProgressText = document.getElementById("checklistProgressText");
  const CHECKLIST_KEY = "raee_episi_checklist_v1";

  function updateChecklistUI(save = false) {
    const total = storageChecks.length;
    const states = Array.from(storageChecks).map((c) => c.checked);
    const checked = states.filter(Boolean).length;
    const pct = total > 0 ? Math.round((checked / total) * 100) : 0;
    if (checklistProgressText) {
      checklistProgressText.textContent = `Progreso de preparación: ${checked} de ${total} pasos completados (${pct} %)`;
    }
    if (save) {
      try {
        localStorage.setItem(CHECKLIST_KEY, JSON.stringify(states));
      } catch (_) {}
    }
  }

  try {
    const savedStates = JSON.parse(localStorage.getItem(CHECKLIST_KEY) || "null");
    if (Array.isArray(savedStates)) {
      storageChecks.forEach((chk, i) => {
        chk.checked = Boolean(savedStates[i]);
      });
      updateChecklistUI(false);
    }
  } catch (_) {}

  storageChecks.forEach((chk) => {
    chk.addEventListener("change", () => {
      updateChecklistUI(true);
      window.RAEEAnalytics?.trackInteraction();
    });
  });

  /* =========================================================================
     8. CALCULADORA DE IMPACTO RAEE (SANITIZACIÓN, RESET Y TRASLADO A DONACIÓN)
     ========================================================================= */
  const calcInputs = document.querySelectorAll(".calc-input");
  const calcTotalWeight = document.getElementById("calcTotalWeight");
  const calcComparisonText = document.getElementById("calcComparisonText");
  const calcCopperValue = document.getElementById("calcCopperValue");
  const calcPreciousValue = document.getElementById("calcPreciousValue");
  const calcWaterSaved = document.getElementById("calcWaterSaved");
  const btnResetCalculator = document.getElementById("btnResetCalculator");
  const btnTransferCalcToDonation = document.getElementById("btnTransferCalcToDonation");

  function updateCalculator() {
    let totalWeightKg = 0;
    let totalCopperG = 0;
    let totalPreciousG = 0;

    calcInputs.forEach((input) => {
      const raw = parseFloat(input.value || "0");
      const qty = Number.isFinite(raw) ? Math.min(200, Math.max(0, Math.floor(raw))) : 0;
      if (String(qty) !== input.value && input.value !== "") {
        input.value = String(qty);
      }
      const weight = parseFloat(input.getAttribute("data-weight") || "0");
      const copper = parseFloat(input.getAttribute("data-copper") || "0");
      const gold = parseFloat(input.getAttribute("data-gold") || "0");

      totalWeightKg += qty * weight;
      totalCopperG += qty * copper;
      totalPreciousG += qty * gold;
    });

    const pctOfLocal = Math.round((totalWeightKg / 4.01) * 100);
    const waterLiters = Math.round(totalWeightKg * 4000);

    if (calcTotalWeight) {
      calcTotalWeight.textContent = `${totalWeightKg.toFixed(2).replace(".", ",")} kg`;
    }
    if (calcComparisonText) {
      calcComparisonText.textContent = `Equivale al ${pctOfLocal} % de la generación anual promedio por habitante en Nuevo Chimbote (4,01 kg/año, Campos Grijalva, 2026).`;
    }
    if (calcCopperValue) {
      calcCopperValue.textContent = `${Math.round(totalCopperG)} g de Cobre y Aluminio`;
    }
    if (calcPreciousValue) {
      calcPreciousValue.textContent = `${totalPreciousG.toFixed(2).replace(".", ",")} g de Oro, Plata y Paladio`;
    }
    if (calcWaterSaved) {
      calcWaterSaved.textContent = `~${waterLiters.toLocaleString("es-PE")} litros de agua protegidos`;
    }
  }

  calcInputs.forEach((input) =>
    input.addEventListener("input", () => {
      updateCalculator();
      window.RAEEAnalytics?.trackInteraction();
    })
  );

  btnResetCalculator?.addEventListener("click", () => {
    calcInputs.forEach((input) => {
      input.value = "0";
    });
    updateCalculator();
    window.RAEEAnalytics?.trackInteraction();
  });

  btnTransferCalcToDonation?.addEventListener("click", () => {
    const categoryMap = [
      "Laptop / Ordenador Portátil",
      "Smartphone / Teléfono Celular",
      "Monitor, Teclado, Mouse o Router",
      "Cargadores, Cables o Batería Aislada",
      "Monitor, Teclado, Mouse o Router",
      "Disco Duro (HDD/SSD) o Memoria RAM"
    ];
    const summaryParts = [];
    let primaryCategory = "";
    calcInputs.forEach((inp, idx) => {
      const q = Math.max(0, parseInt(inp.value || "0", 10));
      if (q > 0) {
        if (!primaryCategory) primaryCategory = categoryMap[idx] || "";
        const label = inp.closest(".calc-item")?.querySelector("strong")?.textContent?.replace(/^[^\wÁÉÍÓÚáéíóú]+/, "").trim() || "Equipo";
        summaryParts.push(`${q} ${label}`);
      }
    });
    const catSelect = document.getElementById("dropDeviceCategory");
    const brandInput = document.getElementById("dropDeviceBrand");
    if (catSelect && primaryCategory) catSelect.value = primaryCategory;
    if (brandInput && summaryParts.length && !brandInput.value.trim()) {
      brandInput.value = summaryParts.join(", ").slice(0, 160);
    }
    window.RAEEAnalytics?.trackEducationalEvent("calculadora", "traslado_a_donacion");
    showView("entrega-uns", "push");
  });

  updateCalculator();

  /* =========================================================================
     9. BUSCADOR GLOBAL DE CONTENIDOS
     ========================================================================= */
  const SEARCH_ITEMS = [
    {
      view: "inicio",
      title: "Inicio · Tutorial para el uso correcto de la página web",
      desc: "Video explicativo en YouTube sobre cómo navegar y aprovechar todas las funciones de la plataforma RAEE EPISI - UNS.",
      keywords: "inicio portada tutorial uso correcto pagina web video guia navegacion"
    },
    {
      view: "identificacion",
      title: "1. ¿Qué son los RAEE y Ciclo de Vida (ACV)?",
      desc: "Definición legal D.S. 009-2019-MINAM, riesgos de plomo y mercurio, y recuperación de materiales.",
      keywords: "que son raee ciclo de vida acv plomo mercurio cadmio oro cobre economia circular"
    },
    {
      view: "dispositivos-episi",
      title: "2. Equipos de Ingeniería de Sistemas (EPISI)",
      desc: "Catálogo interactivo de laptops, smartphones, discos duros, RAM, placas madre, monitores y baterías.",
      keywords: "equipos episi sistemas laptop celular smartphone disco duro ssd ram placa monitor router"
    },
    {
      view: "reutilizacion-casa",
      title: "3. Reutilización en Casa (6 Tutoriales Paso a Paso + Videos YouTube)",
      desc: "Alfred Camera, LibreELEC/Kodi, disco duro externo USB, marco digital de fotos, maceta con Arduino HW-080 y OLED, y Khan Academy Kids.",
      keywords: "reutilizacion en casa tutoriales youtube alfred camera camara de seguridad libreelec kodi centro multimedia disco duro externo sata 2.5 marco digital tablet arduino hw-080 oled maceta humedad khan academy kids ninos"
    },
    {
      view: "diagnostico",
      title: "4. Diagnóstico y Reparación de Dispositivos",
      desc: "Asistente paso a paso para evaluar laptops lentas, fallas leves o reutilización antes de desechar.",
      keywords: "diagnostico reparar repotenciar ssd linux laptop lenta falla"
    },
    {
      view: "almacenamiento",
      title: "5. Separación y Almacenamiento Temporal Seguro",
      desc: "Protocolo de almacenamiento en casa, cuidado con baterías hinchadas y borrado seguro de datos.",
      keywords: "separar almacenar bateria hinchada litio cinta aislante borrar datos backup"
    },
    {
      view: "protocolo-donaciones",
      title: "6. Protocolo de Recepción de Donaciones, Evaluación y Destino (EPISI)",
      desc: "Qué hacemos al recibir tu donación: código RAEE-001, 5 destinos posibles, separación segura, qué no abrir, protección de datos, oro y quinta ruta en Chimbote.",
      keywords: "protocolo donaciones recepcion evaluacion separacion segura piezas no abrir fuente de poder oro chimbote quinta ruta eo-rs municipalidad provincial del santa raeecicla"
    },
    {
      view: "puntos-recoleccion",
      title: "7. Puntos de Recogida en Nuevo Chimbote y UNS",
      desc: "Punto de recepción EPISI-UNS, contenedores en Real Plaza Nuevo Chimbote y canales oficiales MINAM.",
      keywords: "puntos de recogida recoleccion nuevo chimbote uns real plaza minam"
    },
    {
      view: "calculadora",
      title: "8. Calculadora de Impacto y Peso RAEE",
      desc: "Calcula cuántos kilos de RAEE acumulas frente al promedio de Nuevo Chimbote (4,01 kg/hab/año).",
      keywords: "calculadora peso kilos impacto cobre oro agua"
    },
    {
      view: "entrega-uns",
      title: "Dejar Dispositivo en la UNS · Contacto: 992863544, 960724968, 900721790",
      desc: "Comunícate a los números 992863544, 960724968 o 900721790 y registra el dispositivo electrónico que quieres donar en la universidad.",
      keywords: "contacto numeros telefono whatsapp 992863544 960724968 900721790 dejar dispositivo universidad uns episi donar entregar"
    },
    {
      view: "fuentes",
      title: "9. Fuentes Oficiales y Marco Legal",
      desc: "Referencias verificadas: Global E-waste Monitor 2024, Campos Grijalva 2026 (UNS), MINAM y OMS.",
      keywords: "fuentes bibliografia minam oms unitar campos grijalva"
    }
  ];

  // Ampliar índice con los 6 tutoriales y los 8 dispositivos del catálogo EPISI + pre-normalizar sin tildes
  const norm = Core ? Core.normalizeSearchText : (s) => String(s || "").toLowerCase();
  const FULL_SEARCH_INDEX = [
    ...SEARCH_ITEMS,
    ...HOME_TUTORIALS.map((t) => ({
      view: "reutilizacion-casa",
      title: `Tutorial · ${t.title}`,
      desc: t.summary,
      keywords: `${t.tag} ${t.videoTitle} ${t.needs.join(" ")}`
    })),
    ...DEVICE_CATALOG.map((d) => ({
      view: "dispositivos-episi",
      title: `Catálogo EPISI · ${d.title}`,
      desc: `${d.description} Reutilización: ${d.reuseTip}`,
      keywords: `${d.category} ${d.riskBadge} ${d.valueBadge} ${d.storageTip}`
    }))
  ].map((item) => ({
    ...item,
    _haystack: norm(`${item.title} ${item.desc} ${item.keywords}`)
  }));

  const globalSearchInput = document.getElementById("globalSearchInput");
  const searchClearBtn = document.getElementById("searchClearBtn");
  const searchResultsPanel = document.getElementById("searchResultsPanel");
  const searchResultsList = document.getElementById("searchResultsList");
  const searchResultsCount = document.getElementById("searchResultsCount");
  const closeSearchPanelBtn = document.getElementById("closeSearchPanelBtn");

  function executeSearch(rawQuery) {
    const query = norm(rawQuery);
    if (!query) {
      searchResultsPanel?.classList.remove("visible");
      if (searchClearBtn) searchClearBtn.style.display = "none";
      return;
    }

    if (searchClearBtn) searchClearBtn.style.display = "block";

    const tokens = query.split(/\s+/).filter(Boolean);
    const matches = FULL_SEARCH_INDEX.filter((item) =>
      tokens.every((tk) => item._haystack.includes(tk))
    ).slice(0, 12);

    if (searchResultsCount) {
      searchResultsCount.textContent = `Resultados encontrados para "${rawQuery.trim()}": ${matches.length}`;
    }

    if (searchResultsList) {
      searchResultsList.innerHTML =
        matches.length === 0
          ? `<div style="font-size:0.86rem; color:var(--text-muted);">No se encontraron coincidencias. Prueba buscando: <strong>tutorial</strong>, <strong>Alfred</strong>, <strong>LibreELEC</strong>, <strong>camara</strong>, <strong>diagnostico</strong> o <strong>992863544</strong>.</div>`
          : matches
              .map(
                (m) => `
              <button type="button" class="search-result-item" data-goto-view="${escapeHtml(m.view)}">
                <strong>${escapeHtml(m.title)}</strong>
                <p>${escapeHtml(m.desc)}</p>
              </button>
            `
              )
              .join("");
    }

    searchResultsPanel?.classList.add("visible");
  }

  const debouncedSearch = Core ? Core.debounce(executeSearch, 180) : executeSearch;

  globalSearchInput?.addEventListener("input", (e) => {
    debouncedSearch(e.target.value);
    window.RAEEAnalytics?.trackInteraction();
  });
  searchClearBtn?.addEventListener("click", () => {
    if (globalSearchInput) globalSearchInput.value = "";
    executeSearch("");
  });
  closeSearchPanelBtn?.addEventListener("click", () =>
    searchResultsPanel?.classList.remove("visible")
  );

  /* =========================================================================
     10. RECEPCIÓN DE DONACIONES EN LA UNS, QR, CALENDARIO Y MIS DONACIONES
     ========================================================================= */
  const dropDeliveryDate = document.getElementById("dropDeliveryDate");
  const dropDeviceCategory = document.getElementById("dropDeviceCategory");
  const batterySafetyHint = document.getElementById("batterySafetyHint");

  function setNextValidCampusDate(inputEl) {
    if (!inputEl) return;
    const todayStr = Core ? Core.getPeruDateParts(new Date()).day : new Date().toISOString().split("T")[0];
    inputEl.min = todayStr;
    const d = new Date();
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0) d.setDate(d.getDate() + 1); // Evitar domingo por defecto
    inputEl.value = Core ? Core.getPeruDateParts(d).day : d.toISOString().split("T")[0];
  }
  setNextValidCampusDate(dropDeliveryDate);

  dropDeliveryDate?.addEventListener("change", () => {
    if (!dropDeliveryDate.value) return;
    const parts = dropDeliveryDate.value.split("-").map(Number);
    const chosen = new Date(parts[0], parts[1] - 1, parts[2]);
    if (chosen.getDay() === 0) {
      if (dropStatusMsg) {
        dropStatusMsg.textContent = "ℹ️ Los domingos no hay atención en el pabellón EPISI. Se ajustó al lunes siguiente.";
      }
      chosen.setDate(chosen.getDate() + 1);
      dropDeliveryDate.value = `${chosen.getFullYear()}-${String(chosen.getMonth() + 1).padStart(2, "0")}-${String(chosen.getDate()).padStart(2, "0")}`;
    }
  });

  dropDeviceCategory?.addEventListener("change", () => {
    const isBat = (dropDeviceCategory.value || "").toLowerCase().includes("bater");
    if (batterySafetyHint) batterySafetyHint.style.display = isBat ? "flex" : "none";
  });

  // Previsualización inmediata de foto con URL.createObjectURL + validación de magic bytes
  let uploadedPhotoFile = null;
  let previewObjectUrl = null;
  const dropDevicePhoto = document.getElementById("dropDevicePhoto");
  const dropPhotoPreviewBox = document.getElementById("dropPhotoPreviewBox");
  const dropPhotoPreviewImg = document.getElementById("dropPhotoPreviewImg");
  const dropPhotoPreviewName = document.getElementById("dropPhotoPreviewName");
  const btnRemoveSelectedPhoto = document.getElementById("btnRemoveSelectedPhoto");

  function clearSelectedPhoto() {
    uploadedPhotoFile = null;
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
    if (dropDevicePhoto) dropDevicePhoto.value = "";
    if (dropPhotoPreviewImg) dropPhotoPreviewImg.src = "";
    dropPhotoPreviewBox?.classList.remove("visible");
  }

  dropDevicePhoto?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) {
      clearSelectedPhoto();
      return;
    }
    if (Core) {
      const check = await Core.validateImageFile(file);
      if (!check.valid) {
        if (dropStatusMsg) dropStatusMsg.textContent = `⚠️ ${check.error}`;
        clearSelectedPhoto();
        return;
      }
    }
    if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
    uploadedPhotoFile = file;
    previewObjectUrl = URL.createObjectURL(file);
    if (dropPhotoPreviewImg) dropPhotoPreviewImg.src = previewObjectUrl;
    if (dropPhotoPreviewName) {
      dropPhotoPreviewName.textContent = `${file.name} (${Math.round(file.size / 1024)} KB)`;
    }
    dropPhotoPreviewBox?.classList.add("visible");
  });

  btnRemoveSelectedPhoto?.addEventListener("click", clearSelectedPhoto);

  let registeredDevices = [];
  let myDonations = [];
  let donationsLoadedOnce = false;
  let isSubmittingDonation = false;

  const registeredDevicesList = document.getElementById("registeredDevicesList");
  const totalRegisteredDevicesBadge = document.getElementById("totalRegisteredDevicesBadge");
  const universityDropoffForm = document.getElementById("universityDropoffForm");
  const btnSendWhatsAppDirect = document.getElementById("btnSendWhatsAppDirect");
  const dropStatusMsg = document.getElementById("dropStatusMsg");
  const generatedTicketContainer = document.getElementById("generatedTicketContainer");
  const myDonationsList = document.getElementById("myDonationsList");
  const myDonationsCountBadge = document.getElementById("myDonationsCountBadge");
  const liveImpactSummaryText = document.getElementById("liveImpactSummaryText");
  const liveCampaignStatusBadge = document.getElementById("liveCampaignStatusBadge");

  function renderTicketCard(ticketData) {
    if (!generatedTicketContainer || !Core) return;
    const {
      codigoRaee,
      name,
      phone,
      coordinator,
      category,
      brand,
      condition,
      date,
      shift,
      notes,
      photoUrl,
      statusRecepcion
    } = ticketData;

    const qrSvg = Core.generateRaeeQrSvg(codigoRaee, 108);
    const { gcalUrl, icsDataUri } = Core.buildCalendarLinks({
      codigoRaee,
      categoria: category,
      marca: brand,
      fecha: date,
      turno: shift,
      coordinador: coordinator
    });
    const waText = `Hola, registré mi donación con código *${codigoRaee}* para dejarla en la EPISI - UNS (${category}: ${brand}) el ${Core.formatPeruDate(date)} (${shift}).`;
    const waLink = `https://wa.me/51${coordinator}?text=${encodeURIComponent(waText)}`;

    generatedTicketContainer.style.display = "block";
    generatedTicketContainer.innerHTML = `
      <div class="dropoff-ticket">
        <div class="ticket-header">
          <div style="display:flex; align-items:center; gap:0.75rem;">
            <img src="assets/logo-uns.png" alt="Logo UNS" width="76" height="38" style="height:38px; width:auto; background:#fff; padding:4px; border-radius:6px;" />
            <img src="assets/logo-episi.png" alt="Logo EPISI" width="38" height="38" style="height:38px; width:auto; background:#fff; padding:4px; border-radius:6px;" />
            <div>
              <strong style="display:block; font-size:1rem;">CONSTANCIA Y FICHA DE DONACIÓN · EPISI - UNS</strong>
              <span style="font-size:0.8rem; color:var(--text-muted);">Proyecto de Gestión y Reutilización de RAEE · Estado: ${escapeHtml(statusRecepcion || "Pendiente de recepción")}</span>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
            <span class="badge badge-danger" style="font-size:0.92rem; padding:0.38rem 0.8rem;">Código: ${escapeHtml(codigoRaee)}</span>
            <button type="button" class="btn btn-secondary no-print-btn" id="btnCopyTicketCode" data-code="${escapeHtml(codigoRaee)}" style="font-size:0.76rem; padding:0.32rem 0.65rem;">📋 Copiar código</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns: 1fr auto; gap:1.1rem; align-items:start;">
          <div class="grid-2" style="font-size:0.88rem;">
            <div>
              <p><strong>👤 Donante:</strong> ${escapeHtml(name)}</p>
              <p><strong>📱 Teléfono:</strong> ${escapeHtml(phone || "Registrado en cuenta")}</p>
              <p><strong>📞 Línea Coordinación UNS:</strong> ${escapeHtml(coordinator)}</p>
              <p><strong>📅 Entrega programada:</strong> ${escapeHtml(Core.formatPeruDate(date))} · ${escapeHtml(shift)}</p>
            </div>
            <div>
              <p><strong>💻 Dispositivo:</strong> ${escapeHtml(category)}</p>
              <p><strong>🏷️ Marca / Modelo / Cant.:</strong> ${escapeHtml(brand)}</p>
              <p><strong>🔍 Estado exterior:</strong> ${escapeHtml(condition)}</p>
              <p><strong>📝 Observaciones:</strong> ${escapeHtml(notes)}</p>
            </div>
          </div>

          <div class="ticket-qr-box">
            ${qrSvg}
            <small>ESCANEAR QR<br/>${escapeHtml(codigoRaee)}</small>
          </div>
        </div>

        ${
          photoUrl
            ? `<div style="margin-top:0.9rem;"><strong style="font-size:0.82rem; display:block; margin-bottom:0.3rem;">📷 Fotografía registrada en Supabase:</strong><img src="${escapeHtml(photoUrl)}" alt="Foto del dispositivo ${escapeHtml(codigoRaee)}" style="max-height:175px; border-radius:8px; border:1px solid var(--border-color);" /></div>`
            : ""
        }

        <div style="margin-top:1rem; padding-top:0.8rem; border-top:1px solid var(--border-subtle); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.75rem;">
          <span style="font-size:0.79rem; color:var(--text-muted);">📍 Pabellón EPISI – Ciudad Universitaria UNS, Av. Pacífico 508, Nuevo Chimbote. (Donación voluntaria; sin reparación por encargo ni registro de contraseñas).</span>
          <div class="no-print-btn" style="display:flex; gap:0.45rem; flex-wrap:wrap;">
            <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="btn btn-primary" style="font-size:0.82rem; padding:0.5rem 0.85rem;">💬 WhatsApp (${escapeHtml(coordinator)})</a>
            <a href="${gcalUrl}" target="_blank" rel="noopener noreferrer" class="btn btn-secondary" style="font-size:0.82rem; padding:0.5rem 0.85rem;">📅 Google Calendar</a>
            <a href="${icsDataUri}" download="Cita_${escapeHtml(codigoRaee)}_EPISI_UNS.ics" class="btn btn-secondary" style="font-size:0.82rem; padding:0.5rem 0.85rem;">📥 Recordatorio .ICS</a>
            <button type="button" class="btn btn-uns" id="btnPrintUserTicket" style="font-size:0.82rem; padding:0.5rem 0.85rem;">🖨️ Imprimir / PDF</button>
          </div>
        </div>
      </div>
    `;

    document.getElementById("btnCopyTicketCode")?.addEventListener("click", (ev) => {
      const btn = ev.currentTarget;
      const code = btn.getAttribute("data-code") || "";
      navigator.clipboard?.writeText(code).then(() => {
        btn.textContent = "✅ ¡Copiado!";
        setTimeout(() => { btn.textContent = "📋 Copiar código"; }, 1800);
      }).catch(() => {});
    });

    document.getElementById("btnPrintUserTicket")?.addEventListener("click", () => {
      window.print();
    });

    generatedTicketContainer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderRegisteredDevices() {
    if (totalRegisteredDevicesBadge) {
      totalRegisteredDevicesBadge.textContent = `${registeredDevices.length} equipos recientes en BD`;
    }
    if (!registeredDevicesList) return;
    if (registeredDevices.length === 0) {
      registeredDevicesList.innerHTML = `<p style="font-size:0.88rem; color:var(--text-muted); grid-column: 1 / -1;">Todavía no hay dispositivos registrados en la base de datos. Sé el primero en registrar tu donación arriba.</p>`;
      return;
    }
    registeredDevicesList.innerHTML = registeredDevices
      .map((item) => {
        const imgSrc = item.thumb_url || item.foto_url || "";
        return `
        <article class="card" style="padding:1.1rem;">
          ${
            imgSrc
              ? `<div style="margin:-1.1rem -1.1rem 0.85rem -1.1rem; overflow:hidden; border-radius:12px 12px 0 0; border-bottom:1px solid var(--border-subtle); background:var(--bg-tertiary);">
                  <img src="${escapeHtml(imgSrc)}" alt="Foto de ${escapeHtml(item.marca_modelo)}" width="320" height="155" style="width:100%; height:155px; object-fit:cover; display:block;" loading="lazy" decoding="async" />
                </div>`
              : ""
          }
          <div class="device-card-meta">
            <span class="badge badge-danger">${escapeHtml(item.codigo_raee)}</span>
            <span class="badge badge-green">${escapeHtml(item.estado_recepcion || "Pendiente")}</span>
          </div>
          <h4 style="font-size:0.98rem; margin-bottom:0.25rem;">${escapeHtml(item.categoria_dispositivo)}</h4>
          <p style="font-size:0.86rem; font-weight:700; color:var(--text-primary); margin-bottom:0.3rem;">${escapeHtml(item.marca_modelo)}</p>
          <p style="font-size:0.82rem;">${escapeHtml(item.observaciones)}</p>
          <div class="device-detail-box" style="margin-top:0.75rem;">
            <p><strong>👤 Donante:</strong> ${escapeHtml(item.donante_primer_nombre || "Comunidad UNS")}</p>
            <p><strong>📅 Entrega en EPISI:</strong> ${escapeHtml(Core ? Core.formatPeruDate(item.fecha_entrega) : item.fecha_entrega)} · ${escapeHtml(item.turno_entrega)}</p>
            <p><strong>📞 Coordinación:</strong> ${escapeHtml(item.numero_coordinacion)}</p>
          </div>
        </article>
      `;
      })
      .join("");
  }

  function renderMyDonations() {
    if (myDonationsCountBadge) {
      myDonationsCountBadge.textContent = `${myDonations.length} registradas`;
    }
    if (!myDonationsList) return;
    if (!myDonations.length) {
      myDonationsList.innerHTML = `<p style="font-size:0.86rem; color:var(--text-muted); grid-column:1 / -1;">Aún no tienes donaciones vinculadas a tu cuenta. Cuando registres un dispositivo arriba aparecerá aquí con su seguimiento en tiempo real.</p>`;
      return;
    }
    myDonationsList.innerHTML = myDonations
      .map((d) => {
        const isPending = (d.estado_recepcion || "Pendiente de recepción") === "Pendiente de recepción";
        const user = window.RAEEAnalytics?.getCurrentUser();
        return `
          <div class="card" style="padding:1rem; border:1px solid var(--border-color);">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.45rem;">
              <span class="badge badge-danger">${escapeHtml(d.codigo_raee)}</span>
              <span class="badge ${isPending ? "badge-amber" : "badge-green"}">${escapeHtml(d.estado_recepcion)}</span>
            </div>
            <strong style="font-size:0.95rem;">${escapeHtml(d.categoria_dispositivo)} — ${escapeHtml(d.marca_modelo)}</strong>
            <p style="font-size:0.82rem; margin-top:0.25rem;">Entrega: <strong>${escapeHtml(Core ? Core.formatPeruDate(d.fecha_entrega) : d.fecha_entrega)}</strong> (${escapeHtml(d.turno_entrega)}) · Línea: ${escapeHtml(d.numero_coordinacion)}</p>
            <p style="font-size:0.79rem; color:var(--text-muted); margin-top:0.15rem;">Destino protocolo: ${escapeHtml(d.destino_protocolo || "En evaluación")}</p>
            <div style="display:flex; gap:0.45rem; flex-wrap:wrap; margin-top:0.75rem;">
              <button type="button" class="btn btn-secondary" style="font-size:0.76rem; padding:0.35rem 0.65rem;" data-my-print="${escapeHtml(d.id)}">🖨️ Ver Constancia QR</button>
              ${
                isPending
                  ? `<button type="button" class="btn btn-secondary" style="font-size:0.76rem; padding:0.35rem 0.65rem;" data-my-reprog="${escapeHtml(d.id)}">📅 Reprogramar</button>
                     <button type="button" class="btn btn-secondary" style="font-size:0.76rem; padding:0.35rem 0.65rem; color:var(--brand-danger);" data-my-cancel="${escapeHtml(d.id)}">✕ Cancelar</button>`
                  : ""
              }
            </div>
          </div>
        `;
      })
      .join("");

    myDonationsList.querySelectorAll("[data-my-print]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-my-print");
        const item = myDonations.find((x) => x.id === id);
        const user = window.RAEEAnalytics?.getCurrentUser();
        if (!item) return;
        renderTicketCard({
          codigoRaee: item.codigo_raee,
          name: (user && user.nombre) || "Donante UNS",
          phone: "",
          coordinator: item.numero_coordinacion,
          category: item.categoria_dispositivo,
          brand: item.marca_modelo,
          condition: item.estado_dispositivo,
          date: item.fecha_entrega,
          shift: item.turno_entrega,
          notes: item.observaciones,
          photoUrl: item.foto_url || item.thumb_url || "",
          statusRecepcion: item.estado_recepcion
        });
      });
    });

    myDonationsList.querySelectorAll("[data-my-cancel]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-my-cancel");
        const user = window.RAEEAnalytics?.getCurrentUser();
        if (!user || !id) return;
        btn.disabled = true;
        try {
          const res = await Core.rpc("usuario_gestionar_mi_donacion", {
            p_usuario_id: user.id,
            p_email: user.email,
            p_donacion_id: id,
            p_accion: "CANCELAR"
          });
          if (res && res.ok) {
            await refreshAllDonationPanels(true);
          } else if (dropStatusMsg) {
            dropStatusMsg.textContent = `⚠️ ${(res && res.error) || "No se pudo cancelar."}`;
          }
        } catch (_) {}
        btn.disabled = false;
      });
    });

    myDonationsList.querySelectorAll("[data-my-reprog]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-my-reprog");
        const item = myDonations.find((x) => x.id === id);
        const user = window.RAEEAnalytics?.getCurrentUser();
        if (!user || !item) return;
        const nuevaFecha = prompt("Nueva fecha de entrega (formato AAAA-MM-DD):", item.fecha_entrega);
        if (!nuevaFecha || !/^\d{4}-\d{2}-\d{2}$/.test(nuevaFecha.trim())) return;
        btn.disabled = true;
        try {
          const res = await Core.rpc("usuario_gestionar_mi_donacion", {
            p_usuario_id: user.id,
            p_email: user.email,
            p_donacion_id: id,
            p_accion: "REPROGRAMAR",
            p_nueva_fecha: nuevaFecha.trim(),
            p_nuevo_turno: item.turno_entrega
          });
          if (res && res.ok) {
            await refreshAllDonationPanels(true);
          } else if (dropStatusMsg) {
            dropStatusMsg.textContent = `⚠️ ${(res && res.error) || "No se pudo reprogramar."}`;
          }
        } catch (_) {}
        btn.disabled = false;
      });
    });
  }

  async function refreshAllDonationPanels(force = false) {
    if (!Core) return;
    try {
      // Caché ligera de 45 s en sessionStorage para listar_donaciones_publicas si no es forzado
      let pubRows = null;
      if (!force) {
        try {
          const cached = JSON.parse(sessionStorage.getItem("raee_pub_donations_cache_v1") || "null");
          if (cached && Date.now() - cached.ts < 45000) pubRows = cached.rows;
        } catch (_) {}
      }
      if (!pubRows) {
        pubRows = await Core.rpc("listar_donaciones_publicas", {});
        try {
          sessionStorage.setItem("raee_pub_donations_cache_v1", JSON.stringify({ ts: Date.now(), rows: pubRows }));
        } catch (_) {}
      }
      registeredDevices = Array.isArray(pubRows) ? pubRows : [];
      renderRegisteredDevices();
    } catch (_) {
      renderRegisteredDevices();
    }

    try {
      const cfg = await Core.rpc("obtener_configuracion_publica", {});
      if (cfg && liveImpactSummaryText) {
        const imp = cfg.impacto || {};
        const aviso = cfg.mensaje_aviso ? ` · 📢 ${cfg.mensaje_aviso}` : "";
        liveImpactSummaryText.textContent = `${imp.total_registrados || 0} equipos registrados · ${imp.total_recibidos || 0} recibidos/evaluados en EPISI · ${Number(imp.peso_total_kg || 0).toFixed(2)} kg gestionados${aviso}`;
      }
      if (cfg && liveCampaignStatusBadge) {
        liveCampaignStatusBadge.textContent = cfg.campana_activa ? `Campaña ${cfg.semestre_actual || "2026-II"} Activa` : "Recepción Pausada";
        liveCampaignStatusBadge.className = `badge ${cfg.campana_activa ? "badge-green" : "badge-danger"}`;
      }
    } catch (_) {}

    const user = window.RAEEAnalytics?.getCurrentUser();
    if (user && user.id && user.email) {
      try {
        const mine = await Core.rpc("usuario_mis_donaciones", {
          p_usuario_id: user.id,
          p_email: user.email
        });
        myDonations = Array.isArray(mine) ? mine : [];
        renderMyDonations();
      } catch (_) {
        renderMyDonations();
      }
    } else {
      renderMyDonations();
    }
  }

  function ensureDonationsDataLoaded() {
    if (donationsLoadedOnce) return;
    donationsLoadedOnce = true;
    if (registeredDevicesList) {
      registeredDevicesList.innerHTML = `<p style="font-size:0.86rem; color:var(--text-muted); grid-column:1 / -1;">Cargando registros desde Supabase...</p>`;
    }
    refreshAllDonationPanels(false);
  }

  window.addEventListener("raee:user-authenticated", () => {
    if (donationsLoadedOnce) refreshAllDonationPanels(true);
  });

  // Verificador público de constancias y soporte de parámetro QR ?verificar=RAEE-XXX
  const verifyCertificateForm = document.getElementById("verifyCertificateForm");
  const verifyCodeInput = document.getElementById("verifyCodeInput");
  const verifyCertificateResult = document.getElementById("verifyCertificateResult");

  async function runCertificateVerification(codeStr) {
    if (!Core || !verifyCertificateResult) return;
    const clean = String(codeStr || "").trim().toUpperCase();
    if (!clean) return;
    verifyCertificateResult.style.display = "block";
    verifyCertificateResult.innerHTML = `<span style="font-size:0.84rem; color:var(--text-muted);">Consultando código ${escapeHtml(clean)} en Supabase...</span>`;
    try {
      const res = await Core.rpc("verificar_constancia_publica", { p_codigo_raee: clean });
      if (!res || !res.ok) {
        verifyCertificateResult.innerHTML = `<div class="alert-banner alert-danger" style="margin:0;"><span>❌</span><div style="font-size:0.84rem;"><strong>Código no encontrado:</strong> ${escapeHtml((res && res.error) || "No existe constancia con ese código.")}</div></div>`;
        return;
      }
      const c = res.constancia;
      verifyCertificateResult.innerHTML = `
        <div class="alert-banner" style="margin:0; background:var(--bg-tertiary); border:1px solid var(--brand-green);">
          <span style="font-size:1.3rem;">✅</span>
          <div style="font-size:0.85rem;">
            <strong>Constancia Oficial Verificada · ${escapeHtml(c.codigo_raee)}</strong><br />
            Equipo: <strong>${escapeHtml(c.categoria_dispositivo)} (${escapeHtml(c.marca_modelo)})</strong> · Donante: ${escapeHtml(c.donante_inicial)}***<br />
            Estado en EPISI - UNS: <strong>${escapeHtml(c.estado_recepcion)}</strong> · Destino: ${escapeHtml(c.destino_protocolo || "En evaluación")} · Entrega: ${escapeHtml(Core.formatPeruDate(c.fecha_entrega))}
          </div>
        </div>
      `;
    } catch (_) {
      verifyCertificateResult.innerHTML = `<span style="font-size:0.84rem; color:var(--brand-danger);">No se pudo conectar con el verificador en este momento.</span>`;
    }
  }

  verifyCertificateForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    runCertificateVerification(verifyCodeInput?.value || "");
  });

  // Activar vista inicial desde hash o desde escaneo QR ?verificar=RAEE-001
  try {
    const params = new URLSearchParams(window.location.search);
    const qrCode = params.get("verificar");
    const initialHash = window.location.hash.replace("#", "").trim();
    if (qrCode) {
      showView("entrega-uns", "replace");
      if (verifyCodeInput) verifyCodeInput.value = qrCode.toUpperCase();
      runCertificateVerification(qrCode);
    } else if (initialHash) {
      showView(initialHash, "replace");
    }
  } catch (_) {}

  function getFormPayload() {
    const user = window.RAEEAnalytics?.getCurrentUser();
    return {
      name: document.getElementById("dropUserName")?.value.trim() || (user && user.nombre) || "Donante UNS",
      phone: document.getElementById("dropUserPhone")?.value.trim() || "",
      email: user && user.email ? user.email : null,
      coordinator: document.getElementById("dropCoordinatorNumber")?.value || "992863544",
      category: document.getElementById("dropDeviceCategory")?.value || "Dispositivo Electrónico",
      brand: document.getElementById("dropDeviceBrand")?.value.trim() || "",
      condition: document.getElementById("dropDeviceCondition")?.value || "",
      date: document.getElementById("dropDeliveryDate")?.value || "",
      shift: document.getElementById("dropDeliveryShift")?.value || "",
      notes: document.getElementById("dropDeviceNotes")?.value.trim() || ""
    };
  }

  btnSendWhatsAppDirect?.addEventListener("click", () => {
    const data = getFormPayload();
    if (!data.name || !data.brand) {
      if (dropStatusMsg) {
        dropStatusMsg.textContent = "ℹ️ Ingresa tu nombre y el dispositivo que deseas donar antes de enviar por WhatsApp.";
      }
      return;
    }
    window.RAEEAnalytics?.trackInteraction();
    const text = `Hola, soy *${data.name}* (${data.phone}). Quiero donar un dispositivo en la EPISI - UNS:\n- *Dispositivo:* ${data.category}\n- *Marca/Modelo:* ${data.brand}\n- *Estado:* ${data.condition}\n- *Fecha/Turno:* ${Core ? Core.formatPeruDate(data.date) : data.date} (${data.shift})\n- *Detalle:* ${data.notes}`;
    const waUrl = `https://wa.me/51${data.coordinator}?text=${encodeURIComponent(text)}`;
    window.open(waUrl, "_blank", "noopener,noreferrer");
  });

  universityDropoffForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmittingDonation || !Core) return;
    isSubmittingDonation = true;

    const data = getFormPayload();
    window.RAEEAnalytics?.trackInteraction();

    const submitBtn = universityDropoffForm.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.disabled = true;

    try {
      if (dropStatusMsg) {
        dropStatusMsg.textContent = "Generando código RAEE y guardando ficha en Supabase...";
      }

      const result = await Core.rpc("registrar_donacion_uns", {
        p_donante_nombre: data.name,
        p_donante_telefono: data.phone,
        p_donante_email: data.email,
        p_numero_coordinacion: data.coordinator,
        p_categoria_dispositivo: data.category,
        p_marca_modelo: data.brand,
        p_estado_dispositivo: data.condition,
        p_fecha_entrega: data.date,
        p_turno_entrega: data.shift,
        p_observaciones: data.notes,
        p_tiene_foto: Boolean(uploadedPhotoFile)
      });

      if (!result || !result.ok) {
        if (dropStatusMsg) {
          dropStatusMsg.textContent = `⚠️ ${(result && result.error) || "No se pudo guardar el registro."}`;
        }
        return;
      }

      const donacionId = result.donacion.id;
      const ticketId = result.donacion.codigo_raee;
      const carpetaStorage = result.donacion.carpeta_storage;
      let savedPhotoUrl = result.donacion.foto_url || "";

      if (uploadedPhotoFile) {
        if (dropStatusMsg) {
          dropStatusMsg.textContent = `Optimizando y subiendo foto en ${carpetaStorage}...`;
        }
        const uploaded = await Core.uploadDonationPhotoPair(uploadedPhotoFile, carpetaStorage, ticketId, "principal");
        if (uploaded.fotoUrl) {
          savedPhotoUrl = uploaded.fotoUrl;
          await Core.rpc("adjuntar_foto_donacion", {
            p_donacion_id: donacionId,
            p_foto_url: uploaded.fotoUrl,
            p_foto_path: uploaded.fotoPath,
            p_thumb_url: uploaded.thumbUrl
          });
        }
      }

      donationsLoadedOnce = true;
      await refreshAllDonationPanels(true);

      if (dropStatusMsg) {
        dropStatusMsg.textContent = `✅ ¡Ficha ${ticketId} y fotografía guardadas en Supabase!`;
      }

      renderTicketCard({
        codigoRaee: ticketId,
        name: data.name,
        phone: data.phone,
        coordinator: data.coordinator,
        category: data.category,
        brand: data.brand,
        condition: data.condition,
        date: data.date,
        shift: data.shift,
        notes: data.notes,
        photoUrl: savedPhotoUrl,
        statusRecepcion: "Pendiente de recepción"
      });

      universityDropoffForm.reset();
      clearSelectedPhoto();
      setNextValidCampusDate(dropDeliveryDate);
      const user = window.RAEEAnalytics?.getCurrentUser();
      const nameInput = document.getElementById("dropUserName");
      if (nameInput && user && user.nombre) nameInput.value = user.nombre;
    } catch (err) {
      if (dropStatusMsg) {
        dropStatusMsg.textContent = `⚠️ ${err && err.message ? err.message : "Error de conexión con Supabase. Inténtalo de nuevo."}`;
      }
    } finally {
      isSubmittingDonation = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  });
});
