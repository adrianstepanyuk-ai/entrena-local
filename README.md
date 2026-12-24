# Ritmo

PWA en español para planificar y registrar sesiones de gimnasio. No tiene cuentas ni backend: perfil, datos de salud, biblioteca, sesiones y preferencias se guardan en IndexedDB en el navegador de cada dispositivo.

## Usar

Publica el directorio raíz con HTTPS. En Android, abre el sitio en Chrome y elige **Instalar aplicación** o **Añadir a pantalla de inicio**. Tras la primera carga, el service worker guarda los archivos necesarios para abrir la app sin conexión.

## Desarrollo local

Sirve la carpeta desde un servidor HTTP local (IndexedDB y service workers requieren un origen seguro):

```sh
python3 -m http.server 8000
```

Visita `http://localhost:8000`.

## Privacidad

Los datos de entrenamiento y salud permanecen en el almacenamiento local del navegador. La app no los envía a un servidor. La exportación crea un archivo JSON que puede contener datos sensibles: guárdalo de forma segura. Borrar los datos del navegador o desinstalar la app puede eliminarlos; usa exportar/importar para conservar una copia.

Las sugerencias y alertas son orientativas. Ritmo no diagnostica ni sustituye a un profesional médico.
