#!/usr/bin/env bash
# Publica ComprasJuntos en internet con Tailscale Funnel, sin tocar lo que ya haya publicado.
# Usa el puerto 8443 (o el 10000). Nunca el 443: ahí suele haber otras cosas que deben seguir siendo privadas.
set -euo pipefail
cd "$(dirname "$0")"

command -v tailscale >/dev/null || { echo "Este equipo no tiene Tailscale."; exit 1; }
puerto=$(sed -n 's/^PUERTO=//p' .env 2>/dev/null || true); puerto=${puerto:-8095}
curl -fs "http://127.0.0.1:$puerto/salud" 2>/dev/null | grep -q version || { echo "ComprasJuntos no responde en el puerto $puerto. Ejecuta antes ./instalar.sh"; exit 1; }

estado() { tailscale serve status --json 2>/dev/null | tr -d ' \n\t' || true; }
# Qué hay detrás de un puerto público: vacío, «nuestro» u «otro»
quien() {
  local e; e=$(estado)
  if ! grep -qE "\"$1\":\{|:$1\":" <<<"$e"; then echo libre
  elif grep -oE "\"[^\"]*:$1\":\{\"Handlers\":\{[^}]*\}" <<<"$e" | grep -qE "(127\.0\.0\.1|localhost):$puerto\""; then echo nuestro
  else echo otro; fi
}
abierto() { estado | grep -oE '"AllowFunnel":\{[^}]*\}' | grep -oE '"[^"]*:443":true' || true; }

publico=
for p in 8443 10000; do
  [ "$(quien "$p")" != otro ] && { publico=$p; break; }
done
[ -n "$publico" ] || { echo "Los puertos 8443 y 10000 ya están ocupados. No cambio nada. Esto es lo que hay:"; tailscale serve status; exit 1; }

antes=$(abierto)
echo "Publicando el puerto local $puerto en el $publico. Si aparece un enlace, ábrelo para activar Funnel."
sudo tailscale funnel --bg --https="$publico" "http://127.0.0.1:$puerto"
if [ "$(abierto)" != "$antes" ]; then
  echo "AVISO: ha cambiado lo que hay en el puerto 443. Revísalo con: tailscale serve status"
fi

nombre=$(tailscale status --self --peers=false --json | grep -m1 '"DNSName"' | sed 's/.*: *"\(.*\)\.".*/\1/')
direccion="https://$nombre:$publico"
echo; echo "Dirección para los móviles:  $direccion"
echo "Comprobando (la primera vez puede tardar unos 10 minutos en verse desde fuera)..."
for _ in $(seq 12); do
  curl -fs --max-time 8 "$direccion/salud" >/dev/null 2>&1 && { echo "Funciona."; exit 0; }
  sleep 5
done
echo "Todavía no responde. Abre la dirección dentro de unos minutos."
