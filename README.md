# Centronis Server - Instalacion On-Premise

Aplicacion de escritorio que ejecuta el servidor Centronis localmente con base de datos SQLite.
No requiere internet. Funciona en la red local (LAN).

## Requisitos del sistema

- **OS**: Windows 10+ / Ubuntu 20.04+ / Debian 11+
- **RAM**: 2 GB minimo (4 GB recomendado)
- **Disco**: 500 MB libres
- **Red**: Conexion LAN (para acceso desde otros equipos)

## Instalacion

### Linux (AppImage)
```bash
chmod +x Centronis-Server-1.0.0.AppImage
./Centronis-Server-1.0.0.AppImage
```

### Linux (deb)
```bash
sudo dpkg -i centronis-server_1.0.0_amd64.deb
```

### Windows (NSIS)
Ejecutar `Centronis-Server-Setup-1.0.0.exe` y seguir el asistente.

## Primer uso

1. Al abrir por primera vez, aparece el **asistente de configuracion**
2. Ingresa el nombre de la institucion, email y contrasena del administrador
3. El sistema crea la base de datos, roles y periodo academico automaticamente
4. Se abre el panel de control con la URL de acceso

## Acceso desde otros equipos

El panel de control muestra las IPs locales del servidor:
```
http://192.168.x.x:3000
```
Otros equipos en la misma red pueden acceder a esa URL desde su navegador.

## Datos y respaldo

- **Base de datos**: `~/.config/centronis-server/centronis.db` (Linux) o `%APPDATA%/centronis-server/centronis.db` (Windows)
- **Configuracion**: `~/.config/centronis-server/centronis-config.json`

Para respaldar, copiar el archivo `centronis.db`.
Para restaurar, reemplazar el archivo y reiniciar la aplicacion.

## Reinstalacion limpia

Para empezar desde cero:
1. Cerrar Centronis Server
2. Eliminar la carpeta de datos:
   - Linux: `rm -rf ~/.config/centronis-server/`
   - Windows: Eliminar `%APPDATA%/centronis-server/`
3. Abrir de nuevo la aplicacion

## Compilacion desde codigo fuente

### Requisitos
- Node.js 20+
- npm 9+

### Compilar
```bash
cd centronis-local
./scripts/build.sh --linux    # Solo Linux (AppImage + deb)
./scripts/build.sh --win      # Solo Windows (NSIS)
./scripts/build.sh --all      # Linux + Windows
```

Los instaladores se generan en `centronis-local/release/`.

### Desarrollo
```bash
# Desde la raiz del monorepo
cd school-frontend-v2 && npm run build   # Compilar frontend
cd ../centronis-local && npm run dev     # Ejecutar Electron en modo dev
```

## Arquitectura

```
centronis-local/
  src/
    main.cjs              # Proceso principal Electron
    backend-manager.cjs   # Gestiona el servidor Express
    preload.cjs           # Bridge IPC seguro
    network.cjs           # Deteccion de IPs locales
    ui/
      setup.html          # Asistente de configuracion inicial
      dashboard.html      # Panel de control del servidor
  assets/
    icon.png              # Icono de la aplicacion (512x512)
  scripts/
    build.sh              # Script de compilacion
```

Al empaquetar, electron-builder incluye:
- `school-api/` como `resources/backend/` (servidor Express + Drizzle ORM + SQLite)
- `school-frontend-v2/dist/` como `resources/frontend/` (Vue 3 SPA compilada)
