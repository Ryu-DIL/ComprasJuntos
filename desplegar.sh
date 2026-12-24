#!/usr/bin/env bash
# Se ejecuta en el PORTÁTIL: copia el código al servidor por SSH, lo instala y lo publica.
#   bash desplegar.sh usuario@servidor
set -euo pipefail
cd "$(dirname "$0")"

destino=${1:-}
if [ -z "$destino" ]; then
  echo "Equipos de tu red Tailscale:"; tailscale status 2>/dev/null | awk 'NF>3 {print "  " $2 "  (" $1 ")"}' || true
  read -rp "Usuario y servidor, por ejemplo jere@servidor: " destino
fi

via=$(mktemp -u "${TMPDIR:-/tmp}/cj-XXXXXX")
trap 'ssh -S "$via" -O exit "$destino" >/dev/null 2>&1 || true' EXIT
echo "Conectando con $destino (si pide contraseña, es la del servidor)..."
ssh -M -S "$via" -o ControlPersist=20m "$destino" true

echo "Copiando el código a ~/ComprasJuntos..."
tar -c --exclude=.git --exclude=node_modules --exclude=.env --exclude=datos . | ssh -S "$via" "$destino" 'mkdir -p ~/ComprasJuntos && tar -x -C ~/ComprasJuntos'
ssh -t -S "$via" "$destino" 'cd ~/ComprasJuntos && bash instalar.sh && bash publicar.sh'
