# Mi día

Tareas de cada día: fijas, sueltas y sin fecha. Una página web sin servidor ni IA.

- **Aquí solo está la app.** Las tareas viven en `datos.json`, en un repositorio privado aparte (`mi-dia-datos`).
- Cada dispositivo se conecta una vez con una clave de GitHub que solo puede leer y escribir en ese repositorio.
- Funciona sin conexión: guarda los cambios y los mezcla con los de otros dispositivos al volver.
- El historial de `mi-dia-datos` sirve de copia de seguridad.

Archivos: `index.html`, `estilo.css`, `app.js` (todo el programa), `sw.js` (abrir sin conexión).
