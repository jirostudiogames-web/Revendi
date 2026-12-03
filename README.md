# Revendi

Aplicación de reventa en React, Vite y Supabase.

## Desarrollo

Instala las dependencias con npm ci y arranca con npm run dev. Sin las variables de Supabase, la app usa la cuenta de demostración y guarda sus datos en el navegador. Para conectar un proyecto, copia .env.example a .env.local y usa la URL y una clave pública de Supabase.

## Estructura

- src/app contiene el router, la navegación y el estado de trabajo aislado por cuenta.
- src/features agrupa los componentes, servicios y estilos por funcionalidad.
- src/shared guarda la conexión a Supabase, la PWA, los estilos globales y los componentes reutilizables.
- src/assets guarda el arte y el audio de la aplicación.
- supabase/migrations contiene las tablas, políticas y funciones de PostgreSQL.
- supabase/functions contiene la función de notificaciones y el despacho diario.

## Publicación

Aplica primero la migración de Supabase y luego despliega la Edge Function revendi-push. La función usa las nuevas RPC para registrar dispositivos y limitar notificaciones de prueba. Para aceptar la función desde un dominio propio adicional, configura REVENDI_ALLOWED_ORIGINS con orígenes HTTPS separados por comas.

Genera el frontend con npm run build y publica dist en Cloudflare Pages. Vite genera la política CSP y la lista de archivos que la PWA guarda por versión. Comprueba el inicio de sesión, una venta, Amigos, una notificación de prueba y el botón de actualización después del despliegue.
