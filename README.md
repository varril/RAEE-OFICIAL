# Gestión y Reutilización de RAEE · E.A.P.I.S.I. - UNS (2026-II)

Plataforma web educativa, de analítica de permanencia y de trazabilidad de donaciones de **Residuos de Aparatos Eléctricos y Electrónicos (RAEE)** desarrollada en la **Escuela Profesional de Ingeniería de Sistemas e Informática (EPISI)** de la **Universidad Nacional del Santa (UNS)** — Nuevo Chimbote, Perú.

- **Producción (Vercel):** https://gestion-raee-nc-oficial.vercel.app
- **Panel de Control Administrativo:** https://gestion-raee-nc-oficial.vercel.app/admin
- **Curso:** Medio Ambiente y Desarrollo Sostenible · **Docente:** Mg. Jose David Medina Moreno

## Autores del Proyecto
- Córdova Ramírez Luis Danilo
- Ramírez Espada Jesús Sebastián
- Silva Llaure Patrick Christoper
- Vásquez Flores Gerardo Raphael
- Vargas Cárdenas Roberto José Sebastián
- Ventura Ávila Jaime Fabrizio

## Arquitectura Técnica
- **Frontend & PWA:** HTML5 semántico, CSS3 con variables de tema (Claro/Oscuro), JavaScript modular sin dependencias pesadas, Service Worker offline (`sw.js`) y `manifest.webmanifest`.
- **Base de Datos & Backend (Supabase PostgreSQL):** Autenticación cifrada con `pgcrypto` (`bcrypt`), sesiones administrativas por token con expiración por inactividad, bloqueo anti-fuerza bruta, analítica inteligente de permanencia activa, trazabilidad de los 5 destinos RAEE, sub-inventario de piezas recuperadas, lotes de derivación (Quinta Ruta) y auditoría administrativa.
- **Almacenamiento Multimedia (Supabase Storage):** Bucket `donaciones-fotos` con estructura jerárquica automática `usuarios/<usuario>/<RAEE-XXX>/` (imagen optimizada WebP/JPEG + miniatura).
- **CI/CD & Hosting:** GitHub (`varril/RAEE-OFICIAL`) + GitHub Actions (validación JS/JSON + keepalive automático de Supabase cada 3 días) + Vercel Edge Network con cabeceras CSP/seguridad.

## Herramientas Complementarias Soportadas (Configuración Opcional en `supabase-config.js`)
1. **Supabase Auth & CLI** (esquema versionado en `/supabase/migrations/`).
2. **Resend** (hook listo para envío automático de constancias por correo).
3. **Metabase / Google Looker Studio** (vistas SQL `vw_resumen_diario_plataforma`, `vw_resumen_donaciones_por_usuario`, `vw_inventario_componentes_episi`, `vw_metricas_retencion_semanal`).
4. **Sentry** (monitoreo opcional de errores JS en dispositivos móviles).
5. **Cloudflare Turnstile** (widget anti-bots opcional sin CAPTCHAs intrusivos).
