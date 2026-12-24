#!/usr/bin/env bash
# Publica ComprasJuntos en internet con su propia dirección de Tailscale (Funnel).
# Funciona en un contenedor aparte: no cambia nada del Tailscale del servidor ni de sus otras webs.
#   ./publicar.sh            → https://comprasjuntos.TU-RED.ts.net
#   ./publicar.sh otronombre → https://otronombre.TU-RED.ts.net
set -euo pipefail
cd "$(dirname "$0")"
nombre=${1:-comprasjuntos}

puerto=$(sed -n 's/^PUERTO=//p' .env 2>/dev/null || true); puerto=${puerto:-8095}
curl -fs "http://127.0.0.1:$puerto/salud" 2>/dev/null | grep -q version || { echo "ComprasJuntos no responde en el puerto $puerto. Ejecuta antes ./instalar.sh"; exit 1; }

dc() { docker compose --profile publicar "$@"; }
ts() { dc exec -T tailscale tailscale --socket=/tmp/tailscaled.sock "$@" </dev/null; }
dato() { ts status --json --peers=false 2>/dev/null | sed -n "s/^ *\"$1\": *\"\([^\"]*\)\".*/\1/p" | head -1 || true; }

dc up -d tailscale
estado=
for _ in $(seq 20); do
  estado=$(dato BackendState)
  case "$estado" in Running|NeedsLogin|NeedsMachineAuth|Stopped) break;; esac
  sleep 1
done
[ -n "$estado" ] || { echo "Tailscale no ha arrancado:"; dc logs --tail 20 tailscale; exit 1; }

if [ "$estado" != Running ]; then
  echo
  echo "Ahora saldrá un enlace. Ábrelo en un navegador con tu cuenta de Tailscale y acepta el equipo «$nombre»."
  modo=(); [ -t 0 ] || modo=(-T)
  dc exec "${modo[@]}" tailscale tailscale --socket=/tmp/tailscaled.sock up --hostname="$nombre" --accept-dns=false
fi

ts funnel --bg --yes http://compras-juntos:8095
grep -q '^COMPOSE_PROFILES=' .env || echo 'COMPOSE_PROFILES=publicar' >> .env   # para que las actualizaciones lo incluyan

direccion="https://$(dato DNSName | sed 's/\.$//')"
echo; echo "Dirección para los móviles:  $direccion"; echo
echo "Importante: en https://login.tailscale.com/admin/machines abre el menú de «$nombre» y elige"
echo "«Disable key expiry». Si no, dejará de funcionar dentro de unos meses."
echo; echo "Comprobando (la primera vez puede tardar unos 10 minutos en verse desde fuera)..."
for _ in $(seq 12); do
  curl -fs --max-time 8 "$direccion/salud" >/dev/null 2>&1 && { echo "Funciona."; exit 0; }
  sleep 5
done
echo "Todavía no responde. Abre la dirección dentro de unos minutos."
