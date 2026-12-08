# Job Acquisition System

Aplicación local que lleva la búsqueda de empleo como un pipeline de ventas B2B: cada oportunidad avanza por 8 etapas (Descubierta, Calificada, Preparación, Postulada, Screening, Entrevistas, Oferta, Contratado) y siempre tiene una próxima tarea. La idea de fondo es «el agente prepara, tú envías».

La fase A (esta versión) es el núcleo y se usa a mano: no hay IA ni llamadas a servicios externos. Todo corre en tu máquina, con la interfaz en español.

## Requisitos

- Node 22.
- macOS es el destino; en Linux funciona para desarrollo.

## Instalación

```bash
npm install
```

## Uso diario

```bash
npm run dev                       # http://localhost:3210
# o, más estable para el día a día:
npm run build && npm start        # http://localhost:3210
```

## Datos de ejemplo

```bash
npm run seed            # crea datos ficticios (si la base ya tiene datos, se niega)
npm run seed -- --reset # reemplaza la base; antes la copia a jas-antes-de-reset-<fecha>.db
```

`--reset` guarda la copia junto a la base. Es una herramienta de desarrollo: no existe en la interfaz.

## Dónde viven tus datos

- La base es `data/jas.db` (SQLite). Puedes cambiar la ruta con la variable `JAS_DB_PATH`:

  ```bash
  JAS_DB_PATH=/ruta/mi-base.db npm run dev
  ```

- Los respaldos van a la carpeta de iCloud Drive (`JobAcquisitionSystem/respaldos`) si tu Mac tiene iCloud Drive; si no, a `data/respaldos`. Puedes elegir otra carpeta en Ajustes.
- El respaldo diario (`jas-AAAA-MM-DD.db`) se hace al arrancar el servidor y se vuelve a revisar cada hora, así que un servidor que queda encendido días también respalda. Se conservan los últimos 30.
- En Ajustes puedes pulsar «Respaldar ahora» y restaurar cualquier respaldo. Antes de restaurar se guarda una copia de tus datos actuales en la misma carpeta (`jas-antes-de-restaurar-<fecha>.db`) y no se borra sola.

`/data/` está en `.gitignore`.

## Cómo se usa

- **Hoy** (`/`): lo que toca hacer: tus tareas (atrasadas, de hoy y de los próximos 7 días), lo que necesita tu decisión, lo que hizo el agente y las oportunidades estancadas. Desde «+ Oportunidad» capturas una nueva en segundos (empresa y título; el resto puede esperar).
- **Pipeline** (`/pipeline`): tablero por etapas. Arrastra una tarjeta o usa el menú «Mover a…» (también por teclado). Puedes cerrar una oportunidad con motivo y feedback; las cerradas se ven en la pestaña Archivo (`/pipeline?archivo=1`) y se pueden reactivar.
- **Detalle de una oportunidad** (`/oportunidades/[id]`): datos con vista previa en vivo de las reglas, bloqueos («Falta dato», etc.), tareas, postulaciones (envío, acuse, respuesta, seguimientos), contactos, documentos y bitácora.
- **Estrategias** (`/estrategias`, editor en `/estrategias/[id]`): objetivo, empresas y reglas con la forma «Si … → …». Las reglas solo cierran una oportunidad en Descubierta o Calificada; en Preparación piden tu confirmación; desde Postulada solo se registran. Editar una estrategia reevalúa las oportunidades activas en Descubierta y Calificada, y nunca cierra una por sí sola.
- **Empresas** y **Contactos**: listas con búsqueda y edición.
- **Perfil**: tu CV maestro y sus versiones (cada una permitida o prohibida), habilidades, salario, modalidades, casos y frases prohibidas.
- **Ajustes**: responsable por etapa, metas, dinero, seguimiento, estancamiento, respaldo y restauración.
- **Dashboard** (`/dashboard`) con cuatro vistas: Recorrido, Embudo, Qué funciona y Por qué se detienen. Con pocos casos, lo que muestra son asociaciones, no causas, y la pantalla lo recuerda («compara grupos con al menos 5 casos»).

## Reglas de la casa

- Nunca se borra una oportunidad: no existe función, acción ni ruta de borrado; solo se cierra o se archiva.
- Toda oportunidad activa tiene siempre al menos una tarea abierta.
- Los correos de contacto se guardan solo si son públicos, con su fuente.
- Un CV marcado como prohibido nunca se usa.

## Desarrollo

```bash
npm test             # vitest
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm run db:generate  # genera la migración de Drizzle tras cambiar el esquema
```

Las versiones de las dependencias están fijadas (sin `^` ni `~`).

## Próximas fases

- **C. Google, Bandeja e IA:** worker y programador, instalación en macOS, Llavero, importación desde Google Sheets, capa de IA y Bandeja de Gmail.
- **B. Agentes:** buscador, calificador, explorador, preparador y seguimiento, con borradores que tú apruebas y envías.
- **D. Conocimiento y Mercado:** búsqueda sobre tus datos, análisis de mercado y habilidades, coach y analista semanal.
