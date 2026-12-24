#!/usr/bin/env bash
# Instala o actualiza ComprasJuntos en el servidor. Se puede repetir sin perder nada.
set -euo pipefail
cd "$(dirname "$0")"

command -v docker >/dev/null || { echo "Falta Docker. Instálalo primero: https://docs.docker.com/engine/install/"; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Falta el complemento «docker compose»."; exit 1; }
docker info >/dev/null 2>&1 || { echo "Tu usuario no puede usar Docker. Prueba con: sudo ./instalar.sh"; exit 1; }

ocupado() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }

if [ ! -f .env ]; then
  echo "Primera instalación."
  while :; do
    read -rp "Código compartido (mínimo 6 letras o números): " codigo
    limpio=$(printf %s "$codigo" | tr -cd '[:alnum:]')
    [ "${#limpio}" -ge 6 ] && break
    echo "Es demasiado corto."
  done
  echo "Clave de Gemini: pégala y pulsa Intro (no se verá), o pulsa solo Intro para dejarla para luego."
  read -rsp "> " clave; echo
  # Busca un puerto libre: el servidor puede tener ya otras cosas funcionando.
  puerto=8095
  while ocupado "$puerto"; do puerto=$((puerto + 1)); done
  ( umask 077; printf 'CODIGO=%s\nGEMINI_API_KEY=%s\nPUERTO=%s\n' "$limpio" "$clave" "$puerto" > .env )
  echo "Usará el puerto $puerto."
fi

docker compose up -d --build
puerto=$(sed -n 's/^PUERTO=//p' .env); puerto=${puerto:-8095}
for _ in $(seq 20); do
  if curl -fs "http://127.0.0.1:$puerto/salud" 2>/dev/null | grep -q version; then
    echo; docker compose logs --tail 5 compras-juntos; echo
    echo "En marcha en el servidor. Para publicarla en internet (solo la primera vez): ./publicar.sh"
    exit 0
  fi
  sleep 1
done
echo "No ha arrancado. Mira qué dice:"; docker compose logs --tail 30 compras-juntos; exit 1
