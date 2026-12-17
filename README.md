# Leyva & Cie — catálogo de polos

Esta edición incluye los 27 polos y sus fotos, organizados en 10 marcas. Nautica 1 y Nautica 2 son productos separados. El precio de cada producto se puede mostrar u ocultar desde el panel. Las cantidades por talla se cargan cuando se conozcan; no hay stock inventado. El WhatsApp está configurado para **+51 946 241 293**: hay un botón flotante en todas las secciones del catálogo, un enlace en el pie de página y mensajes específicos al consultar cada polo. El número se puede cambiar después desde **Panel → Ajustes**.

## Publicar fácilmente con GitHub y Railway

Necesitas cuentas en [GitHub](https://github.com) y [Railway](https://railway.com). **No subas el ZIP directamente:** descomprímelo primero. Esta carpeta contiene el código y las fotos originales del catálogo, sin cuenta ni datos privados.

1. En GitHub crea un repositorio **Private**, por ejemplo `leyva-cie-web`, sin agregar un README inicial. En la pantalla del repositorio elige **uploading an existing file**. Arrastra **el contenido** de `leyva-cie-publicar` (debe quedar `server.js` y `package.json` en la raíz del repositorio). Confirma con **Commit changes**. Nunca subas `data/store.json` ni `public/uploads` a GitHub.
2. En Railway elige **New Project → Deploy from GitHub repo** y selecciona tu repositorio. Si aparece **Add Variables**, úsalo antes de desplegar:

   | Variable | Valor |
   | --- | --- |
   | `NODE_ENV` | `production` |
   | `ADMIN_USER` | Un usuario privado de al menos 3 caracteres |
   | `ADMIN_PASSWORD` | Tu contraseña privada de al menos 10 caracteres |

   Pon los valores en Railway → **Variables**. Nunca escribas la contraseña en el repositorio ni la compartas en capturas.
3. En el canvas de Railway agrega **Volume**, conéctalo al servicio de Leyva & Cie y usa la ruta de montaje **`/data`**. Railway proporciona automáticamente `RAILWAY_VOLUME_MOUNT_PATH`; no tienes que configurarla. El volumen guarda el inventario y las fotos que subas desde el panel entre actualizaciones. **Crea el volumen antes del primer uso del panel.**
4. Pulsa **Deploy**. Cuando indique que está activo, abre tu servicio → **Settings → Networking → Public Networking → Generate Domain**. Tu catálogo tendrá una dirección similar a `https://tu-nombre.up.railway.app` y el panel estará en `https://tu-nombre.up.railway.app/admin.html`.
5. Entra al panel con `ADMIN_USER` y `ADMIN_PASSWORD`. Comprueba desde el celular que el botón verde abra WhatsApp con un mensaje preparado. En **Ajustes** puedes cambiar el número si lo necesitas.

Si Railway muestra un error de inicio, comprueba que las tres variables estén completas, el Volume esté unido al mismo servicio y su ruta sea `/data`. No configures el puerto manualmente. No uses Live Server: el panel y el inventario requieren `server.js`.

### Si ya creaste tu repositorio con Git Bash

Descomprime este ZIP y copia **el contenido** de `leyva-cie-whatsapp` dentro de la carpeta anterior que contiene `.git`, `server.js` y `package.json`, reemplazando los archivos del código. Conserva `.git`, `data` y `public/uploads` de tu computadora. Luego abre Git Bash allí y ejecuta:

```bash
git add .
git commit -m "Catalogo con WhatsApp y diseno adaptable"
git push -u origin master
```

Si tu repositorio ya tiene una rama de seguimiento, después solo necesitarás `git push`.

Railway ofrece un plan gratuito con límites y suspensión por inactividad; revisa las condiciones actuales antes de elegirlo. Para una tienda en uso constante, elige un plan que se mantenga activo y haz copias periódicas del volumen.

## Si ya cambiaste productos o stock en tu computadora

El ZIP arranca con las fotos y los polos, pero **no incluye los cambios de tu instalación local**. Conserva tu carpeta anterior. Para llevar tus datos existentes a Railway, copia `data/store.json` y, si subiste fotos desde el panel, el contenido de `public/uploads/` al volumen remoto. Consulta [MIGRAR_DATOS.md](MIGRAR_DATOS.md) antes de usar el panel online. No subas ninguno de esos datos a GitHub.

## Abrir en tu computadora

Necesitas Node.js 20 o posterior. En la carpeta que contiene `server.js` ejecuta `node server.js`; entra a `http://localhost:3000` y al panel `http://localhost:3000/admin.html`. Para usar el puerto 3001 en PowerShell:

```powershell
$env:PORT = 3001
node server.js
```

En local, los cambios se guardan en `data/store.json` y las fotos que subas desde el panel en `public/uploads`. En Railway ambos se guardan en el Volume. El botón de WhatsApp prepara una consulta: no cobra ni descuenta stock automáticamente.
