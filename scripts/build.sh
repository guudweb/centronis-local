#!/bin/bash
set -e

WORKSPACE_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
ELECTRON_DIR="$WORKSPACE_ROOT/centronis-local"

echo "============================================"
echo "  Centronis Server - Build"
echo "============================================"
echo ""

# 1. Build frontend
echo "[1/4] Building frontend..."
cd "$WORKSPACE_ROOT/school-frontend-v2"
npm ci
npm run build
echo "  Frontend built successfully."
echo ""

# 2. Install backend production dependencies
echo "[2/4] Preparing backend (production deps only)..."
cd "$WORKSPACE_ROOT/school-api"
# Clean dev deps and install only production
rm -rf node_modules
npm ci --omit=dev
echo "  Backend dependencies installed."
echo ""

# 3. Generate icon if missing
echo "[3/4] Preparing assets..."
cd "$ELECTRON_DIR"
if [ ! -f assets/icon.png ]; then
  # Try to convert SVG to PNG
  if command -v convert &> /dev/null; then
    convert -background none -resize 512x512 assets/icon.svg assets/icon.png
    echo "  Icon generated from SVG (ImageMagick)."
  elif command -v inkscape &> /dev/null; then
    inkscape -w 512 -h 512 assets/icon.svg -o assets/icon.png
    echo "  Icon generated from SVG (Inkscape)."
  elif command -v rsvg-convert &> /dev/null; then
    rsvg-convert -w 512 -h 512 assets/icon.svg > assets/icon.png
    echo "  Icon generated from SVG (rsvg-convert)."
  else
    echo "  WARNING: No tool found to convert SVG to PNG."
    echo "  Install one of: imagemagick, inkscape, librsvg2-tools"
    echo "  Or place a 512x512 assets/icon.png manually."
    echo ""
    echo "  Continuing without icon (electron-builder may use default)..."
  fi
else
  echo "  Icon already exists."
fi
echo ""

# 4. Install Electron deps and package
echo "[4/4] Packaging application..."
cd "$ELECTRON_DIR"
npm ci

TARGET="${1:---linux}"
case "$TARGET" in
  --win)     npx electron-builder --win ;;
  --linux)   npx electron-builder --linux ;;
  --mac)     npx electron-builder --mac ;;
  --all)     npx electron-builder --linux --win ;;
  *)         npx electron-builder --linux --win ;;
esac

echo ""
echo "============================================"
echo "  Build complete!"
echo "============================================"
echo ""
echo "Installers:"
ls -lh "$ELECTRON_DIR/release/"*.{AppImage,deb,exe,dmg} 2>/dev/null || echo "  (check release/ directory)"
echo ""

# Restore school-api dev deps for development
echo "Restoring school-api dev dependencies..."
cd "$WORKSPACE_ROOT/school-api"
npm install
echo "Done."
