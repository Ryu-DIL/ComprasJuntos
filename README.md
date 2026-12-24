# ComprasJuntos

Lista de la compra compartida que se rellena hablando. Uno dice «del Consum vino y queso, del Mercadona dos litros de leche» y cada producto aparece en su supermercado, en todos los móviles.

- **Entiende la voz** con Gemini (reconoce mejor los acentos) o, si no pones clave, con el dictado del propio móvil.
- **Se revisa al momento:** tras hablar se ve lo apuntado y se corrige lo que esté mal. Aprende los productos habituales.
- **Funciona sin cobertura:** se puede tachar y escribir dentro del súper, y se envía al recuperar la conexión.
- **Avisa a la otra persona** cuando se añade algo (espera 20 segundos para juntar productos y recoger las correcciones).
- **Sin cuentas:** un código compartido que se pone una sola vez en cada móvil.

## Instalación

Cada paso indica en qué máquina se hace.

### 1. Clave de Gemini (portátil, opcional pero recomendable)

1. Entra en <https://aistudio.google.com/apikey> con tu cuenta de Google.
2. Crea una clave y cópiala. No la compartas ni la subas a GitHub.

Con el nivel gratuito, Google puede usar los audios para mejorar sus productos; con el de pago, no.

### 2. Instalar y publicar

El servidor necesita Docker con «docker compose» y Tailscale. **Los móviles no necesitan Tailscale**: la app se publica con Tailscale Funnel.

**Opción A, todo desde el portátil.** Copia el código por SSH, lo instala y lo publica. En una terminal del portátil, dentro de esta carpeta:

```bash
bash desplegar.sh usuario@servidor
```

**Opción B, desde el servidor (por SSH):**

```bash
git clone https://github.com/Ryu-DIL/ComprasJuntos.git
cd ComprasJuntos
./instalar.sh
./publicar.sh
```

En los dos casos:

- Pregunta el código compartido y la clave de Gemini (se puede dejar vacía), y busca un puerto libre a partir del 8095.
- Publica en el puerto 8443 de Tailscale, o en el 10000 si está ocupado. **No toca el 443**, donde puede haber otras webs privadas.
- La primera vez puede salir un enlace para activar Funnel. Ábrelo y acepta.
- Al terminar enseña la dirección, del tipo `https://servidor.algo.ts.net:8443`. Puede tardar unos 10 minutos en funcionar desde fuera.
- Se mantiene al reiniciar. Para dejar de publicarla: `sudo tailscale funnel --https=8443 off`.

> No publiques con `tailscale funnel --bg PUERTO` a secas: usa el 443 y sustituye a lo que hubiera ahí, haciéndolo público.

El código compartido y la clave de Gemini se guardan solo en el archivo `.env` del servidor, nunca en GitHub.

### 3. En cada móvil

1. Abre la dirección **en Chrome** (no en Samsung Internet).
2. Pon el código compartido y toca «Papá» o «Mamá».
3. Toca «Instalar». Si no sale: menú de Chrome (tres puntos), «Añadir a pantalla de inicio», «Instalar».
4. Abre ComprasJuntos desde su icono y toca «Activar avisos».
5. Toca la etiqueta amarilla y acepta el permiso del micrófono.
6. En Ajustes, toca «Probar aviso» para comprobar que llegan.

**Abrirla con la voz:** en Ajustes de la app activa «Escuchar nada más abrir» y di «Hey Google, abre ComprasJuntos». También puedes dejar pulsado el icono y arrastrar «Añadir hablando» a la pantalla de inicio: ese acceso se abre ya escuchando.

**Si los avisos llegan tarde (Samsung):** Ajustes del móvil, Aplicaciones, Chrome, Batería, «Sin restricciones».

## Día a día (servidor, por SSH, dentro de la carpeta)

| Para | Orden |
|---|---|
| Actualizar | `git pull && ./instalar.sh` (o, desde el portátil, `bash desplegar.sh usuario@servidor`) |
| Añadir o cambiar la clave de Gemini | `nano .env` y luego `./instalar.sh` |
| Ver qué pasa | `docker compose logs -f` |
| Ver el código compartido | `docker compose exec compras-juntos npm run codigo` |
| Cambiar el código | `docker compose exec compras-juntos npm run codigo -- nuevocodigo` |
| Copia de seguridad | `docker compose stop && docker compose cp compras-juntos:/datos ./copia && docker compose start` |

La lista se guarda en un volumen de Docker y no se pierde al actualizar. `docker compose down -v` sí la borra.

## Probarla en el portátil

Con Node 22.13 o posterior:

```bash
npm install
CODIGO=prueba123 npm start   # abre http://localhost:8095 en Chrome
npm test
```

También sirve para instalarla en un servidor sin Docker.

## Opciones de `.env`

| Nombre | Qué hace | Por defecto |
|---|---|---|
| `CODIGO` | Código inicial. Después se cambia desde la app | Se inventa uno y sale en los registros |
| `GEMINI_API_KEY` | Clave de Gemini | Vacía: dictado del móvil |
| `GEMINI_MODELOS` | Modelos, por orden; el segundo entra si el primero falla | `gemini-3.8-flash,gemini-3.5-flash-lite` |
| `PUERTO` | Puerto en el servidor | El primero libre desde el `8095` |
| `ESPERA_AVISO_MS` | Milisegundos que espera antes de avisar | `20000` |

## Cómo está hecho

- `servidor/`: Node sin framework. `base.js` guarda en SQLite, `ia.js` habla con Gemini, `avisos.js` manda las notificaciones.
- `public/`: la app, sin compilar. `js/interprete.js` separa supermercados, productos y cantidades sin IA; `js/almacen.js` gestiona el modo sin conexión; `js/voz.js` escucha.
- `pruebas/`: `npm test`.

Seguridad: la dirección es pública, pero sin el código no se ve nada. Tras 8 intentos fallidos hay que esperar 15 minutos. Los audios no se guardan en el servidor.

Letras: Atkinson Hyperlegible Next y Sofia Sans Extra Condensed (licencia OFL, en `public/fuentes/LICENCIAS.txt`).
