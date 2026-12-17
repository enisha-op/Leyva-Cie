# Llevar tus datos actuales a la web

Si ya editaste marcas, precios, tallas o cantidades en la versión que corre en tu computadora, **conserva una copia de esa carpeta**. No metas `data/store.json` ni `public/uploads/` en GitHub: el primero contiene los datos del catálogo y el hash de acceso al panel.

El volumen de Railway debe estar conectado a tu servicio y montado en `/data`. Antes de empezar, detén la edición en tu computadora y evita editar el panel online hasta terminar. Identifica en tu carpeta antigua:

- `data/store.json`: cuenta, marcas, productos, precios e inventario.
- `public/uploads/`: solo las fotos que agregaste manualmente desde el panel. Las 27 fotos que venían con el ZIP ya están incluidas en el código.

Con [Railway CLI](https://docs.railway.com/cli) instalada, inicia sesión con `railway login` y enlaza el proyecto con `railway link`. Luego, en PowerShell, desde la carpeta **antigua** que contiene `server.js`, ejecuta:

```powershell
railway volume files upload .\data\store.json /store.json --overwrite
railway volume files upload .\public\uploads /uploads --overwrite
```

Si no existe `public/uploads` o está vacía, omite el segundo comando. La CLI puede pedirte escoger el volumen. Después, en Railway vuelve a desplegar o reinicia el servicio para cargar el archivo nuevo. Entra a tu dominio `/admin.html` con el **usuario y contraseña de la instalación antigua** y comprueba una cantidad por talla y las fotos nuevas. Una vez comprobado, continúa editando solamente la versión online.

Para respaldar después, usa **Panel → Ajustes → Descargar respaldo** para los datos del catálogo; guarda también las fotos del volumen. La exportación JSON del panel no trae dentro los archivos de imagen.
