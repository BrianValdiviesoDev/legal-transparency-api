# BACKLOG.md

Backlog de desarrollo de `legal-transparency-api`, en ausencia de un tablero tipo Jira. Cada
tarea es una sección independiente que un desarrollador puede coger sin más contexto que este
fichero + `PROJECT.md` (el qué) + `AGENTS.md` (el cómo).

## Convención

- **ID**: `BL-NN`, correlativo, no se reutiliza aunque una tarea se cancele.
- **Fase**: referencia a `PROJECT.md` sección 13.
- **Estado**: `Pendiente` · `Detallada` (lista para picksla, pero sin empezar) · `En curso` · `Bloqueada` · `Hecha`.
- Toda tarea que dependa de una decisión de producto no tomada en `PROJECT.md` se marca
  `Bloqueada` y no se empieza sin resolver esa decisión primero (ver `AGENTS.md` regla 17).
- Solo `BL-01` está desarrollada en profundidad por ahora — el resto son placeholders con el
  objetivo y las referencias a FR/NFR, a detallar antes de empezarlas.

---

## Índice

| ID    | Título                                                              | Fase | Estado    |
| ----- | -------------------------------------------------------------------- | ---- | --------- |
| BL-01 | Ingeniería inversa del Open Data del Congreso                       | 0    | Detallada |
| BL-02 | Esqueleto Clean Architecture                                         | 0    | En curso  |
| BL-03 | `docker-compose.yml`: añadir Mongo y Keycloak                        | 0    | Pendiente |
| BL-04 | Configuración manual de Keycloak (realm, client, rol `editor`)       | 0    | Pendiente |
| BL-05 | Entidades de dominio + repos Mongo: Legislature, ParliamentaryGroup, Deputy | 0 | Bloqueada (depende de BL-01) |
| BL-06 | Job de ingesta: Iniciativas y Diputados                              | 0    | En curso (POC) |
| BL-07 | Job de ingesta: Votaciones                                           | 0    | Bloqueada (depende de BL-01b) |
| BL-08 | Extracción de texto de PDFs                                          | 1    | Pendiente |
| BL-09 | Simplificación de texto con Claude Sonnet                            | 2    | Pendiente |
| BL-10 | Etiquetado por categoría con Claude Haiku                            | 2    | Pendiente |
| BL-11 | Cola de revisión de baja confianza                                   | 2    | Pendiente |
| BL-12 | Endpoint: listado de iniciativas con filtros                         | 3    | Pendiente |
| BL-13 | Endpoint: detalle de iniciativa                                      | 3    | Pendiente |
| BL-14 | Endpoint: detalle de diputado                                        | 3    | Pendiente |
| BL-15 | Endpoint: detalle de grupo parlamentario                             | 3    | Pendiente |
| BL-16 | Middleware `requireEditorRole` y protección de `/editor/*`           | 3    | Pendiente |
| BL-17 | Frontend: listado de iniciativas con filtros                         | 4    | Pendiente |
| BL-18 | Frontend: ficha de iniciativa                                        | 4    | Pendiente |
| BL-19 | Frontend: ficha de diputado                                          | 4    | Pendiente |
| BL-20 | Frontend: aviso de texto generado automáticamente                    | 4    | Pendiente |
| BL-21 | Panel de editor: cola de revisión                                    | 5    | Pendiente |

---

## BL-01 — Ingeniería inversa del Open Data del Congreso

**Fase:** 0 — Cimientos · **Estado:** Detallada · **Referencias:** `PROJECT.md` secciones 4, 10, 11.1 (FR-01 a FR-05)

### Objetivo

Antes de escribir el job de ingesta hay que saber exactamente qué URLs, formatos y campos expone
el Open Data del Congreso, para poder definir el contrato del cliente
(`infrastructure/external/congress-api/`) sin sorpresas a mitad de implementación. Esta tarea
es pura investigación + documentación — no produce código de producción.

### Método de trabajo

Se ha hecho ingeniería inversa real contra `congreso.es` (no es una descripción de memoria):
descarga de las páginas índice `/es/opendata/{iniciativas,diputados,votaciones}` y llamadas
`curl` directas a los ficheros JSON reales, verificado el **18/08/2026**. Los hallazgos de abajo
son observaciones directas, no la documentación oficial (no existe una documentación oficial de
API — es un portal de descarga de ficheros estáticos regenerados periódicamente).

### Hallazgo transversal importante

El servidor devuelve **403 Forbidden** a peticiones sin `User-Agent` de navegador (confirmado
con `curl` plano vs. `curl -A "Mozilla/5.0 ..."`). El cliente HTTP de ingesta debe fijar
explícitamente un `User-Agent` tipo navegador en todas las peticiones a `congreso.es`.

### 1. Iniciativas

No hay endpoint REST — son 4 ficheros JSON estáticos, regenerados cada noche con un timestamp
variable en el nombre de fichero, enlazados desde la página `/es/opendata/iniciativas`:

```
/webpublica/opendata/iniciativas/IniciativasLegislativasAprobadas__{timestamp}.json
/webpublica/opendata/iniciativas/ProyectosDeLey__{timestamp}.json
/webpublica/opendata/iniciativas/PropuestasDeReforma__{timestamp}.json
/webpublica/opendata/iniciativas/ProposicionesDeLey__{timestamp}.json
```

**Confirmado que no existe alias estable**: `ProposicionesDeLey.json` (sin timestamp) devuelve
`404`; solo la URL con el timestamp exacto del día devuelve `200`. El timestamp solo se puede
obtener leyendo el `href` real en el HTML de la página índice — de ahí la necesidad de un
scraper ligero (ver sección "¿Hace falta un scraper?").

Estructura real (array JSON, un objeto por iniciativa), verificada con un registro real:

```json
{
  "LEGISLATURA": "Leg.15",
  "SUPERTIPO": "Función legislativa",
  "AGRUPACION": "Función legislativa",
  "TIPO": "Proposición de ley de Grupos Parlamentarios del Congreso",
  "OBJETO": "Proposición de Ley de reforma de la Ley Orgánica 6/1985...",
  "NUMEXPEDIENTE": "122/000001/0000",
  "FECHAPRESENTACION": "29/08/2023",
  "FECHACALIFICACION": "05/09/2023",
  "AUTOR": "Grupo Parlamentario Vasco (EAJ-PNV)",
  "SITUACIONACTUAL": "Pleno \nToma en consideración",
  "PLAZOS": "Hasta: 14/10/2023 (14:00) Criterio del Gobierno...",
  "TRAMITACIONSEGUIDA": "Boletín Oficial de las Cortes Generales...",
  "ENLACESBOCG": "https://www.congreso.es/public_oficiales/L15/CONG/BOCG/B/BOCG-15-B-1-1.PDF#page=1"
}
```

Mapeo directo a `PROJECT.md` sección 10: `NUMEXPEDIENTE` → `fileNumber`, `TIPO` → `type`,
`OBJETO` → `title`, `LEGISLATURA` → resolver a `legislatureId`, `SITUACIONACTUAL` → `status`,
`FECHAPRESENTACION` → `submissionDate`, `ENLACESBOCG` → `originalTextUrl` (el PDF referenciado
en `ENLACESBOCG` es el texto original — coincide con FR-03, guardar la URL sin modificarla).

### 2. Diputados

Mismo patrón de ficheros estáticos con timestamp variable, sin alias estable, desde
`/es/opendata/diputados`:

```
/webpublica/opendata/diputados/DiputadosActivos__{timestamp}.json      (350 registros verificado)
/webpublica/opendata/diputados/DiputadosDeBaja__{timestamp}.json
/webpublica/opendata/diputados/Diputadas__{timestamp}.json
/webpublica/opendata/diputados/odsDiputados00__{timestamp}.json  ...  odsDiputados14__{timestamp}.json  (histórico por legislatura)
```

Estructura real (array JSON), verificada:

```json
{
  "NOMBRE": "Abades Martínez, Cristina",
  "CIRCUNSCRIPCION": "Lugo",
  "FORMACIONELECTORAL": "PP",
  "FECHACONDICIONPLENA": "17/08/2023",
  "FECHAALTA": "08/08/2023",
  "GRUPOPARLAMENTARIO": "Grupo Parlamentario Popular en el Congreso",
  "FECHAALTAENGRUPOPARLAMENTARIO": "18/08/2023",
  "BIOGRAFIA": "Licenciada en Derecho..."
}
```

**Hallazgo crítico:** no hay ningún campo de identificador único (`NOMBRE` es la única clave
disponible). Ver "Riesgos y huecos" — `PROJECT.md` sección 10 asume un `congressId`, que no
existe en la fuente.

### 3. Votaciones

Confirma lo que ya apuntaba `PROJECT.md` sección 4.3: no hay listado, hay que navegar. Patrón de
URL real, verificado:

```
/webpublica/opendata/votaciones/Leg{legislatura}/Sesion{nºSesión}/{YYYYMMDD}/Votacion{nºVotación}/VOT_{timestamp}.json
```

Ejemplo real: `/webpublica/opendata/votaciones/Leg15/Sesion193/20260723/Votacion001/VOT_20260723211929.json`

También existen, junto a cada JSON: el mismo dato en `.xml` y `.pdf`, y un `.zip` **por sesión**
que agrupa todas las votaciones de ese día (`VOT_{timestamp}.zip`) — puede ser más eficiente
descargar un único ZIP por sesión que N peticiones individuales.

Estructura real (verificada con `curl`, no resumen de IA):

```json
{
  "informacion": {
    "sesion": 193,
    "numeroVotacion": 1,
    "fecha": "23/7/2026",
    "titulo": "Dictámenes de Comisiones sobre iniciativas de reforma del Reglamento del Congreso.",
    "textoExpediente": "Proposición de reforma del Reglamento del Congreso.",
    "tituloSubGrupo": "Enmiendas presentadas por el Grupo Parlamentario VOX.",
    "textoSubGrupo": "Enmienda 13.",
    "votacionesConjuntas": []
  },
  "totales": {
    "asentimiento": "No",
    "presentes": 348,
    "afavor": 33,
    "enContra": 315,
    "abstenciones": 0,
    "noVotan": 2
  },
  "votaciones": [
    { "asiento": "3603", "diputado": "Palencia Rubio, Héctor", "grupo": "GP", "voto": "No" },
    { "asiento": "1414", "diputado": "Ramírez Moreno, María de las Nieves", "grupo": "GS", "voto": "No" }
  ]
}
```

Mapeo a `PROJECT.md` sección 10: `totales` → `Voting.result` (`afavor`→`yes`, `enContra`→`no`,
`abstenciones`→`abstentions`, `noVotan`→`absent`); cada entrada de `votaciones[]` → un
`IndividualVote`.

**El propio JSON no trae `NUMEXPEDIENTE`** — solo `informacion.textoExpediente`, un texto libre
("Proposición de reforma del Reglamento del Congreso."), no el número de expediente estructurado.
Vincular `Voting` con su `Initiative` va a requerir un matching por texto o por fecha/orden del
día, no por clave directa — a resolver antes de implementar BL-07.

### Riesgos y huecos detectados (bloquean BL-05/BL-06/BL-07 hasta cerrarse)

1. **No existe `congressId` en la fuente.** `PROJECT.md` sección 10 define
   `Deputy.congressId`, pero `DiputadosActivos` solo aporta `NOMBRE` como clave. Hay que decidir
   entre (a) usar `NOMBRE` normalizado como clave de reconciliación entre snapshots y
   legislaturas, o (b) generar un id sintético propio (`slug` del nombre) — riesgo real de
   colisión/desajuste con homónimos o variaciones de grafía (tildes, "De la"/"de la"). **Decisión
   de producto pendiente, no solo técnica — actualizar `PROJECT.md` sección 10 con lo que se
   decida.**
2. **`grupo` en `IndividualVote` (sigla: `GP`, `GS`, `GVOX`, `GMx`...) no coincide con
   `GRUPOPARLAMENTARIO` en Diputados (nombre completo: "Grupo Parlamentario Popular en el
   Congreso").** No se ha encontrado ningún dataset JSON oficial de siglas↔nombre↔color. Con
   ~10-12 grupos por legislatura y cambios poco frecuentes, probablemente sea más razonable
   curar esa tabla a mano (seed de `ParliamentaryGroup`) que intentar scrapearla.
3. **`asiento` no es un identificador de diputado.** Es el número de escaño físico en el
   hemiciclo — puede reasignarse a personas distintas entre sesiones/legislaturas. No usar como
   clave de reconciliación, solo `diputado` (nombre) sirve, con el riesgo del punto 1.
4. **Vínculo `Voting` ↔ `Initiative` no es directo.** `informacion.textoExpediente` es texto
   libre, no `NUMEXPEDIENTE`. Pendiente de definir estrategia de matching antes de BL-07.
5. **Mecanismo real de navegación por fecha/sesión de Votaciones no cerrado.** La página es un
   portlet Liferay (`calendarManager.js`, `<select id="_votaciones_legislatura">` con
   `onChange="onChangeLegislatura()"`) que aparenta cargar sesiones vía AJAX; no se ha podido
   confirmar la URL/parámetros de esa llamada solo con `curl` porque depende de JavaScript en
   ejecución. Requiere inspección de red en un navegador real (DevTools) — ver BL-01b.
6. **Solo se han confirmado 4 datasets de Iniciativas** (aprobadas, proyectos de ley, propuestas
   de reforma de estatutos, proposiciones de ley). `PROJECT.md` sección 4.1 menciona también
   "proposición no de ley, moción, etc." como tipos de iniciativa — no está claro si están
   dentro del campo `TIPO` de estos 4 ficheros o si falta un dataset adicional no visto en esta
   pasada. Pendiente de confirmar antes de dar FR-01/FR-02 por cerrados en su totalidad.
7. **`IniciativasLegislativasAprobadas` NO comparte schema con los otros 3** (confirmado
   implementando BL-06 en modo POC, 18/08/2026): sus campos son
   `TIPO, NUMERO_LEY, TITULO_LEY, NUMERO_BOLETIN, FECHA_BOLETIN, FECHA_LEY, PDF` — es el listado
   de leyes ya publicadas, sin `NUMEXPEDIENTE` ni `FECHAPRESENTACION`. Conceptualmente es el
   resultado de una iniciativa aprobada, no una `Initiative` en sí misma. El cliente de
   ingesta debe excluir este dataset y consumir solo `ProyectosDeLey`, `PropuestasDeReforma` y
   `ProposicionesDeLey`, que sí comparten el schema `RawInitiativeRecord`.

### Decisión: ¿hace falta un scraper?

**Sí, pero limitado y sin motor de JavaScript** — no hace falta Puppeteer/Playwright para
Iniciativas ni Diputados:

- Para **Iniciativas** y **Diputados**: basta un *parseo de HTML estático* (regex o `cheerio`)
  sobre las páginas índice (`/es/opendata/iniciativas`, `/es/opendata/diputados`) para extraer
  el `href` del día — confirmado que el link ya viene en el HTML servido por el backend, sin
  necesidad de ejecutar JavaScript. No es scraping de datos (el dato en sí se sigue consumiendo
  como JSON, cumpliendo la restricción de `PROJECT.md` sección 1), es solo *resolución de URL*.
- Para **Votaciones**: la resolución de URL del día funciona igual (regex sobre HTML), pero la
  **enumeración de fechas de sesión** dentro del rango de una legislatura (FR-04) queda
  pendiente de una segunda pasada de investigación con navegador real (BL-01b) antes de decidir
  si hace falta headless browser ahí también o si existe una llamada AJAX reproducible con un
  cliente HTTP normal.

### Contrato del cliente `congress-api` (`infrastructure/external/congress-api/`)

```typescript
// --- Tipos de los datos crudos, tal cual llegan de la fuente (nombres de campo verbatim) ---

interface RawInitiativeRecord {
    LEGISLATURA: string;             // "Leg.15"
    SUPERTIPO: string;
    AGRUPACION: string;
    TIPO: string;
    OBJETO: string;                  // título / descripción
    NUMEXPEDIENTE: string;           // "122/000001/0000"
    FECHAPRESENTACION: string;       // "DD/MM/YYYY"
    FECHACALIFICACION: string;       // "DD/MM/YYYY"
    AUTOR: string;
    SITUACIONACTUAL: string;
    PLAZOS: string;
    TRAMITACIONSEGUIDA: string;
    ENLACESBOCG: string;             // URL del PDF en el BOCG
}

interface RawDeputyRecord {
    NOMBRE: string;                          // única "clave" disponible, sin id numérico
    CIRCUNSCRIPCION: string;
    FORMACIONELECTORAL: string;              // sigla del partido, ej. "PP", "VOX"
    FECHACONDICIONPLENA: string;
    FECHAALTA: string;
    GRUPOPARLAMENTARIO: string;              // nombre completo, no sigla
    FECHAALTAENGRUPOPARLAMENTARIO: string;
    BIOGRAFIA: string;
}

interface RawVotingRecord {
    informacion: {
        sesion: number;
        numeroVotacion: number;
        fecha: string;                       // "D/M/YYYY", sin cero a la izquierda
        titulo: string;
        textoExpediente: string;              // texto libre, no NUMEXPEDIENTE
        tituloSubGrupo: string;
        textoSubGrupo: string;
        votacionesConjuntas: unknown[];
    };
    totales: {
        asentimiento: string;                 // "Sí" | "No"
        presentes: number;
        afavor: number;
        enContra: number;
        abstenciones: number;
        noVotan: number;
    };
    votaciones: Array<{
        asiento: string;                      // nº de escaño físico — NO usar como id de diputado
        diputado: string;                     // "Apellidos, Nombre" — debe casar con RawDeputyRecord.NOMBRE
        grupo: string;                        // sigla corta, no coincide con GRUPOPARLAMENTARIO
        voto: string;                         // "Sí" | "No" | "No vota" (confirmar valor exacto de abstención)
    }>;
}

// --- Puerto de salida ---

interface ICongressOpenDataClient {
    // Iniciativas — scraping de índice HTML para resolver el nombre de fichero del día
    resolveInitiativesDatasetUrls(): Promise<{
        approvedInitiatives: string;   // IniciativasLegislativasAprobadas__*.json
        bills: string;                 // ProyectosDeLey__*.json
        statuteReforms: string;        // PropuestasDeReforma__*.json
        lawPropositions: string;       // ProposicionesDeLey__*.json
    }>;
    fetchInitiatives(datasetUrl: string): Promise<RawInitiativeRecord[]>;

    // Diputados — mismo mecanismo de resolución de URL
    resolveDeputiesDatasetUrls(): Promise<{
        active: string;                         // DiputadosActivos__*.json
        inactive: string;                       // DiputadosDeBaja__*.json
        byLegislatureCode: Record<string, string>; // odsDiputados00..14__*.json (histórico)
    }>;
    fetchDeputies(datasetUrl: string): Promise<RawDeputyRecord[]>;

    // Votaciones — mecanismo de enumeración de fechas pendiente de cerrar (BL-01b)
    listPlenarySessionDates(legislatureCode: string, from: Date, to: Date): Promise<Date[]>;
    listVotingsForSession(legislatureCode: string, date: Date): Promise<
        Array<{ sessionNumber: number; votingNumber: number; jsonUrl: string }>
    >;
    fetchVoting(votingJsonUrl: string): Promise<RawVotingRecord>;
}
```

Todas las peticiones HTTP de esta interfaz deben fijar un `User-Agent` de navegador (ver
"Hallazgo transversal importante" arriba) o el servidor responde `403`.

### Criterios de aceptación / DoD

- [x] Verificado manualmente (18/08/2026) al menos un fichero real de cada bloque (iniciativas,
      diputados, votaciones) descargado y parseado como JSON válido.
- [x] Contrato de `ICongressOpenDataClient` documentado en este fichero.
- [x] Decisión sobre necesidad de scraper documentada.
- [ ] Los huecos 1, 2 y 4 de "Riesgos y huecos" tienen decisión tomada y reflejada en
      `PROJECT.md` sección 10 (no solo en este backlog).
- [ ] BL-01b (navegación por fecha en Votaciones) resuelta o formalmente delegada.

### BL-01f — Buscador AJAX de iniciativas (sustituye al mecanismo de ficheros estáticos)

Añadido el 18/08/2026, a raíz de una petición `curl` real capturada por Brian contra
`/es/busqueda-de-iniciativas` (recurso Liferay `p_p_resource_id=filtrarListado`). Verificado con
Playwright contra el sitio real — es un mecanismo **muy superior** al de los 4 JSON estáticos
descrito arriba y pasa a ser el mecanismo recomendado para listar iniciativas:

- **Filtrado por fecha nativo en servidor** (`_iniciativas_fechaDesde` / `_iniciativas_fechaHasta`,
  formato `DD/MM/YYYY`) y **paginación nativa** (`_iniciativas_paginaActual`, 25 resultados por
  página) — ya no hace falta descargar todo y filtrar en cliente.
- **Cubre todo el universo de "Iniciativas"** de `PROJECT.md` sección 4.1, no solo los 4 tipos de
  los ficheros estáticos: confirmado que incluye "Pregunta al Gobierno con respuesta escrita",
  y el menú de navegación de la propia web confirma que también cubre Proposiciones no de ley,
  Mociones consecuencia de interpelación urgente y Elección de miembros de otros órganos — cierra
  la duda abierta en BL-01c.
- **Da la URL de detalle de cada iniciativa**, algo que los JSON estáticos no traían. Patrón
  verificado navegando de verdad a la página resultante:
  `https://www.congreso.es/es/busqueda-de-iniciativas?p_p_id=iniciativas&p_p_lifecycle=0&p_p_state=normal&p_p_mode=view&_iniciativas_mode=mostrarDetalle&_iniciativas_legislatura={legislaturaRomana}&_iniciativas_id={id_iniciativa}`
  — importante: `legislatura` va en **número romano** (`"XV"`, tal como lo devuelve la propia
  respuesta), no en el número arábigo (`"15"`) que se usa como filtro de búsqueda.
- **Requiere sesión de navegador real**, no un `curl` suelto: hay una cookie de fingerprint
  anti-bot (`FGMDA...`) que se genera por JavaScript al cargar la página la primera vez. Con
  Playwright basta cargar `/es/busqueda-de-iniciativas` una vez y reutilizar ese mismo contexto
  de navegador para todas las llamadas AJAX de paginación siguientes — no hace falta copiar
  cookies a mano (las del `curl` capturado por Brian habrían caducado).
- **Escala real**: sin filtro de fecha, la legislatura XV por sí sola tiene **62.829**
  iniciativas (2.514 páginas). Un scrape completo de todas las legislaturas es una operación
  larga — para las primeras ejecuciones conviene acotar por rango de fechas.
- **Quirk de datos**: el campo `tipo` (y `atis`/`atip`) viene vacío en el JSON cuando coincide
  con el de la iniciativa anterior en el listado completo (no solo dentro de una página) — hay
  que arrastrar el último valor visto para reconstruir el tipo real de cada fila.

**Implementado (18/08/2026):**
- Puerto en dominio: `src/domain/initiatives/ICongressInitiativesRepository.ts`
  (`search(filters, page)`).
- Adaptador Playwright: `src/infrastructure/out/congress/CongressInitiativesRepository.ts` +
  `CongressInitiativesMapper.ts`.
- Caso de uso: `src/application/initiatives/SearchAllCongressInitiativesUseCase.ts` — pagina
  hasta agotar resultados y arrastra el `type` que falte.
- Exportador CSV: `src/infrastructure/out/csv/InitiativesCsvWriter.ts`.
- Script ejecutable: `npm run export:initiatives -- --from=DD/MM/YYYY --to=DD/MM/YYYY
  [--legislature=15] [--out=ruta.csv]` (`src/scripts/exportCongressInitiativesCsv.ts`).
- Probado de extremo a extremo contra el sitio real: rango de un día (01/07/2026) → 259
  iniciativas en 11 páginas, CSV correcto, sin huecos de `type` ni de `detailUrl`.
- Bug encontrado y corregido durante la prueba: `tsconfig.json` tenía `target: "es2016"` (sin
  async/await nativo), lo que rompía `page.evaluate()` de Playwright (`__awaiter is not
  defined` — la función se serializa y corre en el navegador, donde ese helper no existe).
  Subido a `es2022`.

**Decisión (18/08/2026):** se deprecia el mecanismo de ficheros JSON estáticos. BL-06 pasa a
implementarse íntegramente sobre este buscador AJAX — `infrastructure/external/congress-api/`
(el cliente de ficheros estáticos) se ha eliminado del repositorio, igual que el script CLI de
exportación a CSV (`src/scripts/`, `infrastructure/out/csv/`): la vía soportada para probar y
usar esto es siempre `POST /api/initiatives/ingest` contra el servidor real, no un script aparte.

### Tareas derivadas

- **BL-01b**: Inspeccionar en un navegador real (DevTools → Network) el mecanismo de navegación
  por fecha/legislatura del portlet de Votaciones, para poder implementar
  `listPlenarySessionDates` sin adivinar la URL del AJAX.
- **BL-01c**: Confirmar si "proposición no de ley" y "moción" están cubiertas por los 4 datasets
  ya identificados o si falta un dataset adicional.
- **BL-01d**: Curar a mano la tabla sigla↔nombre↔color de grupos parlamentarios por legislatura
  (seed inicial de `ParliamentaryGroup`).
- **BL-01e**: Decidir y documentar en `PROJECT.md` la estrategia de identidad de `Deputy`
  (`congressId` sintético vs. nombre normalizado) — bloquea BL-05.

---

## BL-02 — Esqueleto Clean Architecture

**Fase:** 0 · **Estado:** En curso · **Referencias:** `PROJECT.md` sección 8, `AGENTS.md` sección 3

Ya existe `src/infrastructure/framework/` (server, middlewares de auth genéricos) y `src/shared/`.
Falta crear `src/domain/`, `src/application/`, `src/infrastructure/in/api/` e
`src/infrastructure/out/mongo/` con al menos un slice de referencia.

## BL-03 — `docker-compose.yml`: añadir Mongo y Keycloak

**Fase:** 0 · **Estado:** Pendiente · **Referencias:** `PROJECT.md` sección 7

El compose actual solo construye y arranca el contenedor de la app. Falta añadir los servicios
`mongo` (imagen `mongo:7`) y `keycloak` (`start-dev`) descritos en `PROJECT.md` sección 7.

## BL-04 — Configuración manual de Keycloak

**Fase:** 0 · **Estado:** Pendiente · **Referencias:** `PROJECT.md` sección 9

Crear a mano el realm `BrianValdiviesoProjects`, el client `legislative-transparency` y el rol
`editor` a nivel de client. Depende de BL-03.

## BL-05 — Entidades de dominio + repos Mongo: Legislature, ParliamentaryGroup, Deputy

**Fase:** 0 · **Estado:** Bloqueada (depende de BL-01e) · **Referencias:** `PROJECT.md` sección 10

## BL-06 — Job de ingesta: Iniciativas y Diputados

**Fase:** 0 · **Estado:** En curso (POC) · **Referencias:** FR-01, FR-02, FR-03, FR-05

**Hecho (POC, 18/08/2026):** `POST /api/initiatives/ingest` (`{ from, to, legislature? }`,
formato `YYYY-MM-DD`) usa el buscador AJAX de congreso.es vía Playwright (BL-01f), pagina hasta
agotar resultados, arrastra el `type` que la fuente omite por repetición y guarda (upsert por
`fileNumber` + `legislature`) en MongoDB sin transcribir ni procesar con LLM. Probado de extremo
a extremo levantando el servidor real y llamando al endpoint por REST — ver
`src/application/initiatives/IngestInitiativesByDateRangeUseCase.ts` y
`src/infrastructure/out/congress/CongressInitiativesRepository.ts`. Sin autenticación todavía
(POC previo a Keycloak, ver BL-04) y sin job programado (se dispara a mano vía HTTP).

**Pendiente para dar FR-01/FR-02/FR-03/FR-05 por cerrados:**
- Diputados (aún no implementado).
- `legislature` se guarda en número romano (`"XV"`), no como `legislatureId` referenciando una
  colección `Legislature` real (bloqueado por BL-05 / BL-01e).
- Job programado (cron nocturno, NFR-01) en vez de disparo manual por HTTP.
- `detailUrl` apunta a la ficha HTML de la iniciativa, no al PDF original (FR-03 pide la URL del
  PDF) — pendiente de extraerla de la ficha de detalle.

## BL-07 — Job de ingesta: Votaciones

**Fase:** 0 · **Estado:** Bloqueada (depende de BL-01b) · **Referencias:** FR-04

## BL-08 — Extracción de texto de PDFs

**Fase:** 1 · **Estado:** Pendiente · **Referencias:** FR-06, FR-07, FR-08

## BL-09 — Simplificación de texto con Claude Sonnet

**Fase:** 2 · **Estado:** Pendiente · **Referencias:** FR-09, FR-11, NFR-01, NFR-02

## BL-10 — Etiquetado por categoría con Claude Haiku

**Fase:** 2 · **Estado:** Pendiente · **Referencias:** FR-10, FR-11, taxonomía sección 5

## BL-11 — Cola de revisión de baja confianza

**Fase:** 2 · **Estado:** Pendiente · **Referencias:** FR-12

## BL-12 — Endpoint: listado de iniciativas con filtros

**Fase:** 3 · **Estado:** Pendiente · **Referencias:** FR-15

## BL-13 — Endpoint: detalle de iniciativa

**Fase:** 3 · **Estado:** Pendiente · **Referencias:** FR-16

## BL-14 — Endpoint: detalle de diputado

**Fase:** 3 · **Estado:** Pendiente · **Referencias:** FR-17

## BL-15 — Endpoint: detalle de grupo parlamentario

**Fase:** 3 · **Estado:** Pendiente · **Referencias:** FR-18

## BL-16 — Middleware `requireEditorRole` y protección de `/editor/*`

**Fase:** 3 · **Estado:** Pendiente · **Referencias:** FR-13, FR-14

## BL-17 — Frontend: listado de iniciativas con filtros

**Fase:** 4 · **Estado:** Pendiente · **Referencias:** FR-19

## BL-18 — Frontend: ficha de iniciativa

**Fase:** 4 · **Estado:** Pendiente · **Referencias:** FR-20

## BL-19 — Frontend: ficha de diputado

**Fase:** 4 · **Estado:** Pendiente · **Referencias:** FR-21

## BL-20 — Frontend: aviso de texto generado automáticamente

**Fase:** 4 · **Estado:** Pendiente · **Referencias:** FR-22

## BL-21 — Panel de editor: cola de revisión

**Fase:** 5 · **Estado:** Pendiente · **Referencias:** `PROJECT.md` sección 13, Fase 5
