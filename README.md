# Granada – Abu Dabi – Granada (2–8 Dic 2026) · PWA Offline-First

Aplicación web progresiva (PWA) offline-first y bilingüe (**ES / EN**) para gestionar el viaje y evento F1 Abu Dabi 2026 (20 asistentes, Paddock Club Mercedes, TAG Heuer, conciertos y servicios de habitación).

## Arranque en local

```bash
# Desde la carpeta del proyecto (cualquier servidor estático sirve)
npx serve .
# o con Python:
python -m http.server 8080
```

Abre `http://localhost:8080` en el navegador.

- **PIN de editor por defecto**: `2026` (hash SHA-256 en `data/trip-state.json` -> `meta.editorPinHash`).
- Para cambiar el PIN, genera el hash SHA-256 de tu nuevo PIN y sustitúyelo en `meta.editorPinHash`.

## Despliegue en GitHub Pages y flujo seguro para los 2 editores

1. Sube este repositorio a GitHub y activa **Settings → Pages → Deploy from a branch (`main` / `/root`)**.
2. Añade a los 2 editores como colaboradores del repositorio (sin compartir tokens en el navegador).
3. Para publicar cambios a los 20 invitados:
   - El editor desbloquea **Modo Editor** en la app, edita eventos/pases/habitaciones y pulsa **Copiar JSON** (o **Descargar `trip-state.json`**).
   - En GitHub → **Actions → Update Trip State (Zero-Token Editor Publish) → Run workflow**, pega el JSON y ejecuta.
   - GitHub Actions valida el esquema y hace commit a `data/trip-state.json` usando su `GITHUB_TOKEN` efímero de servidor.
4. Los 20 invitados pulsan **Comprobar actualizaciones** cuando tengan cobertura y la app guarda la nueva versión en IndexedDB + localStorage para funcionar sin conexión.
