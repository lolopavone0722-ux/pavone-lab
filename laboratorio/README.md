# Estación Pavone — Laboratorio virtual (v2: base en el medio del mar)

Una base de investigación sobre el mar (estilo taller de alta tecnología) donde vive el proyecto "Segundo cerebro VIVO": módulos con lo que se midió de verdad, cinco científicos ficticios que caminan y trabajan en sus puestos, Claude como holograma que arma pedidos con todo el contexto, y herramientas para laburar (tareas, experimentos con criterio fijado antes, notas, bitácora, búsqueda Ctrl K, modo cine). Es una PWA: se instala como app de escritorio desde Edge o Chrome y se actualiza sola.

**Abrir:** https://lolopavone0722-ux.github.io/pavone-lab/laboratorio/
**Instalar en el escritorio (Edge):** abrir el link → menú `…` → *Aplicaciones* → *Instalar este sitio como aplicación* (o el botón "Instalar app" de arriba a la derecha).

## Estructura

```
laboratorio/
  index.html            interfaz (paneles, dock, recorrido) + importmap de three.js
  js/data.js            TODO el contenido: salas, científicos, glosario, recorrido, base de respuestas (KB)
  js/world.js           mar, cielo según la hora, plataforma, faro, lancha, módulos y utilería de cada sala
  js/stark.js           edificio vidriado, piso pulido, hologramas, racks, centrífuga, brazo robótico, cerebros holográficos
  js/rig.js             esqueleto vivo de los personajes (mismo motor que la Oficina de Fichazo: IK de piernas, manos al teclado)
  js/crew.js            rutinas de la tripulación: caminan esquivando muebles (A*), se sientan, teclean, visitan colegas
  js/work.js            tareas, experimentos, notas, bitácora, armado de pedidos para Claude, búsqueda
  js/chat.js            charla con los científicos: motor local o Gemini
  js/main.js            cámara, paneles, recorrido, minimapa, modo cine, sonido, instalación
  avatars/*.glb         los 5 científicos (MakeHuman CC0 + ropa generada), con su textura de iris
  herramientas/build_lab_cast.py   genera los .glb (ver abajo)
  vendor/               three.js 0.170 (MIT) y addons
  sw.js, manifest.webmanifest, icons/   lo que la hace instalable y usable sin internet
```

## Cómo editar (para personas y para otras IAs)

- **Cambiar textos o números:** solo `js/data.js`. Cada número tiene que salir de la bitácora del proyecto, con su fuente. Si algo no se midió, se dice "no lo medimos todavía". Nunca inventar.
- **Estados de una sala:** `ok` (confirmado), `dudoso`, `no` (no sirvió), `curso` (en curso).
- **Después de cualquier cambio** subí la constante `VERSION` en `sw.js` (ej. `lab-v2-2026-12-20`) para que las apps instaladas se actualicen.
- Probar local: `cd laboratorio && python3 -m http.server 8765` y abrir `http://localhost:8765`.

## Regenerar los científicos

`herramientas/build_lab_cast.py` arma cada personaje igual que la Oficina de Fichazo: cuerpo base MakeHuman (CC0) con sus targets, esqueleto `game_engine` de MPFB2, ropa/pelo/anteojos generados encima y materiales por color de vértice. Necesita:

1. Datos de MakeHuman: `git clone --filter=blob:none --sparse https://github.com/makehumancommunity/makehuman` y `sparse-checkout` de `makehuman/makehuman/data/{3dobjs,targets,eyes,eyebrows,eyelashes,teeth,tongue,skins}`.
2. Rig de MPFB2: `https://github.com/makehumancommunity/mpfb2` → `src/mpfb/data/rigs/standard`.
3. Ajustar las rutas al principio del script y correr `python3 build_lab_cast.py`. El reparto está en el diccionario `CAST`.

## Gemini

En *Configuración* se pega una clave gratis de Google AI Studio. Se guarda **solo en el navegador** (localStorage) y nunca se sube al repo. Si falla o se acaba el cupo, los científicos responden con el motor local.

## Reglas que no se rompen

- **FinalSpark:** sus datos son confidenciales y de uso no comercial. Acá solo van resúmenes en palabras y números agregados ya publicados en la bitácora. Nunca matrices, archivos, links de descarga ni credenciales.
- **SEEG:** uso no comercial.
- **Claves de API:** nunca en el código.
- Los científicos son **personajes ficticios**.

Créditos de datos: DANDI 001603 (Van der Molen et al. 2025; Sharf et al. 2022; Alam El Din et al. 2025), DANDI 002020, DANDI 001611 (CC-BY-4.0); FinalSpark (datos cedidos, uso no comercial). Avatares: MakeHuman (CC0), MPFB2 rig. three.js (MIT).
