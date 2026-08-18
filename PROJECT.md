# Documento Técnico: Plataforma de Transparencia Legislativa

**Versión:** 2.0
**Estado:** Draft
**Alcance temporal:** Congreso de los Diputados (España) — únicamente
**Convención:** todo el código, nombres de colecciones, campos y roles se define en inglés. El documento se redacta en español para facilitar la lectura del equipo.

---

## 1. Problema y objetivo

**Problema:** las leyes se publican en lenguaje técnico-jurídico difícil de entender para un ciudadano medio, y no existe una forma sencilla de ver cómo ha votado cada diputado o partido a lo largo del tiempo.

**Objetivo v1:** construir una plataforma web donde cualquier persona pueda:

1. Leer el contenido de una iniciativa legislativa en lenguaje llano.
2. Ver cómo votó cada diputado/partido en esa iniciativa.
3. Filtrar iniciativas por categoría, legislatura o partido.

**Fuente de datos única en v1:** Portal de Datos Abiertos del Congreso de los Diputados (`congreso.es/es/opendata`), consumido siempre en formato **JSON** (nunca XML, aunque el portal lo ofrezca), más los PDFs del BOE para el texto de la ley cuando aplique.

---

## 2. Fuera de alcance en v1 (explícitamente excluido)

No implementar nada de lo siguiente en esta fase:

- **RAG / chat semántico** sobre el corpus de leyes.
- **Senado** — solo Congreso de los Diputados.
- **Multi-idioma / lenguas co-oficiales.**
- **Vinculación automática entre promesas electorales y leyes votadas**, y por tanto todo el módulo de `ElectionProgram` / `ElectoralPromise` queda fuera de v1 (no crear esas colecciones todavía).
- Generación de embeddings (no hace falta si no hay RAG en v1).
- Panel de analítica avanzada, notificaciones, alertas.
- Despliegue en infraestructura real (ver sección 7).

---

## 3. Usuarios (v1)

| Rol     | Descripción                  | Qué necesita                                                                         | Autenticación            |
| ------- | ---------------------------- | ------------------------------------------------------------------------------------ | ------------------------ |
| Visitor | Cualquier persona sin cuenta | Buscar, filtrar y leer iniciativas y votaciones                                      | Ninguna — acceso público |
| Editor  | Persona del equipo           | Revisar y corregir etiquetas/simplificaciones de baja confianza antes de publicarlas | Keycloak (rol `editor`)  |

---

## 4. Producto: cómo está estructurado el Open Data del Congreso

Antes de diseñar el modelo de datos propio hay que entender cómo se organiza la información en origen. El portal `congreso.es/es/opendata` publica cinco bloques, cada uno con sus propias particularidades — es importante conocerlas porque van a condicionar cómo se escribe el job de ingesta.

### 4.1 Los cinco bloques de origen

1. **Iniciativas** — el bloque principal para este proyecto. Cada iniciativa es un proyecto o proposición de ley, con un número de expediente, tipo (proyecto de ley, proposición de ley, proposición no de ley, moción, etc.), título, legislatura a la que pertenece y estado de tramitación. Es la entidad "padre": una ley nace como iniciativa y, si se aprueba, termina publicada en el BOE.
2. **Votaciones** — cada iniciativa puede tener una o varias votaciones asociadas (votación final, votación de una enmienda concreta, etc.). Cada votación tiene un resultado agregado (a favor / en contra / abstenciones / ausentes) y, dentro de ella, el detalle de cómo votó cada diputado individualmente.
3. **Diputados y Diputadas** — el listado de miembros del Congreso, publicado como un fichero por legislatura. Incluye datos biográficos, circunscripción y el grupo parlamentario al que pertenece en cada momento.
4. **Intervenciones** — transcripciones de discursos en el pleno. **No se usa en v1.**
5. **Órganos del Congreso** — composición de comisiones y órganos internos. **No se usa en v1.**

### 4.2 Relación entre entidades

```
Legislature (1) ── tiene muchas ──> Initiative (N)
Initiative  (1) ── tiene muchas ──> Voting (N)
Voting      (1) ── tiene muchas ──> IndividualVote (N)
Deputy      (1) ── emite muchos ──> IndividualVote (N)
ParliamentaryGroup (1) ── agrupa muchos ──> Deputy (N), pero esta relación cambia con el tiempo
```

El punto más importante para el diseño: **un diputado no pertenece de forma fija a un grupo parlamentario**. Puede cambiar de grupo dentro de la misma legislatura (tránsfuga, escisión de un grupo, expulsión). Por eso el grupo no se guarda en la ficha del diputado como dato fijo, sino en cada voto individual, reflejando a qué grupo pertenecía **en el momento exacto de esa votación**.

### 4.3 Particularidades a tener en cuenta al construir el job de ingesta

- **Votaciones no tiene un endpoint directo de "dame todas las votaciones"**: hay que navegar por fecha para encontrar cada votación individual. El job de ingesta debe iterar día a día dentro del rango de la legislatura, no esperar un listado único.
- **El fichero de diputados cambia de nombre según la legislatura activa** y se publica como una foto del estado actual, no como histórico. Para reconstruir el `groupHistory` de cada diputado hay que ir comparando snapshots sucesivos en el tiempo, no asumir que un único fichero trae el histórico completo.
- Los campos disponibles en el JSON no siempre son consistentes entre bloques (p. ej. datos biográficos del diputado difieren entre el listado y la ficha individual). Ante cualquier duda, el dato que se persiste es el del bloque **Diputados y Diputadas** en JSON, nunca el HTML de la ficha pública.

---

## 5. Categorías (taxonomía cerrada v1)

Taxonomía fija de 20 categorías. El modelo de etiquetado (LLM) solo puede asignar valores de esta lista — nunca inventar categorías nuevas. Una iniciativa puede tener más de una categoría.

| Código                  | Nombre (label mostrado)        |
| ----------------------- | ------------------------------ |
| `ECONOMY`               | Economía y Hacienda            |
| `HEALTH`                | Sanidad                        |
| `HOUSING`               | Vivienda                       |
| `EDUCATION`             | Educación                      |
| `JUSTICE`               | Justicia                       |
| `ENVIRONMENT`           | Medio Ambiente y Clima         |
| `LABOR`                 | Empleo y Trabajo               |
| `SOCIAL_RIGHTS`         | Derechos Sociales              |
| `FOREIGN_AFFAIRS`       | Asuntos Exteriores             |
| `DEFENSE`               | Defensa                        |
| `SECURITY`              | Interior y Seguridad           |
| `INFRASTRUCTURE`        | Infraestructuras y Transporte  |
| `DIGITAL`               | Digitalización y Tecnología    |
| `CULTURE`               | Cultura                        |
| `AGRICULTURE`           | Agricultura, Ganadería y Pesca |
| `TAXATION`              | Fiscalidad                     |
| `ENERGY`                | Energía                        |
| `IMMIGRATION`           | Inmigración y Asilo            |
| `PUBLIC_ADMINISTRATION` | Administración Pública         |
| `EQUALITY`              | Igualdad y Género              |

---

## 6. Stack técnico

- **Frontend:** React
- **Backend:** Node.js, un único servicio (monolito en v1), organizado con **Clean Architecture** (ver sección 8)
- **Base de datos:** MongoDB (Docker Compose en desarrollo; ver sección 9)
- **Autenticación / SSO:** Keycloak (ver sección 10)
- **LLM:** API de Claude — Haiku para etiquetado, Sonnet para simplificación de texto
- **Extracción de PDF:** `pdftotext -layout` (poppler-utils) como método principal, `pdf-parse` como alternativa

---

## 7. Entorno de desarrollo (Docker Compose)

En esta fase **no se despliega nada en infraestructura real**. Todo corre en local vía `docker-compose.yml` con, como mínimo, estos servicios:

```yaml
services:
    mongo:
        image: mongo:7
        ports: ["27017:27017"]
        volumes: ["mongo-data:/data/db"]

    keycloak:
        image: quay.io/keycloak/keycloak:latest
        command: start-dev
        ports: ["8080:8080"]
        environment:
            KEYCLOAK_ADMIN: admin
            KEYCLOAK_ADMIN_PASSWORD: admin

volumes:
    mongo-data:
```

El backend Node y el frontend React corren fuera de Docker (`npm run dev`) apuntando a estos servicios locales. La decisión de cómo desplegar en producción (Atlas, EC2, contenedor gestionado, etc.) se toma en una fase posterior, cuando haya algo funcional — no bloquea el desarrollo.

---

## 8. Arquitectura del backend (Clean Architecture)

El backend se organiza en capas con una regla de dependencia única: **las capas externas dependen de las internas, nunca al revés**. El dominio no sabe que existe Express, ni Mongo, ni Keycloak. Dentro de cada capa, el código se organiza por **slice de dominio** (`initiatives/`, `deputies/`, `votings/`, `legislatures/`, `parliamentary-groups/`).

```
src/
  domain/
    {slice}/
      {Entity}.ts               # Initiative, Deputy, Voting, IndividualVote... (clases planas, sin dependencias externas)
      I{Slice}Repository.ts     # interfaz del repositorio (puerto)
  application/
    {slice}/
      {Action}{Slice}UseCase.ts  # ListInitiatives, GetInitiativeById, GetDeputyVotingHistory,
                                  # ReviewLowConfidenceInitiative...
      {Slice}Dto.ts
      {Slice}Mapper.ts           # domain entity -> ResponseDto
  infrastructure/
    in/api/{slice}/{Slice}Controller.ts   # traduce DTOs <-> llamadas a use-cases
    out/mongo/{slice}/                    # implementación concreta de los repositorios sobre MongoDB
    external/
      congress-api/      # cliente del Open Data del Congreso
      claude-api/         # cliente de la API de Claude (simplificación y etiquetado)
    framework/
      auth.interface.ts / auth.mapper.ts   # validación de tokens JWT emitidos por Keycloak
      middlewares/         # p. ej. authorizeRole(), errorHandler
      {slice}/{slice}.router.ts
      server.ts             # composition root
  shared/
    errors/errorFactory.ts
    interfaces/
```

**Regla práctica para el desarrollador junior:** si una clase dentro de `domain/` o `application/` necesita hacer un `import` de Express, Mongoose/driver de Mongo, o del SDK de Keycloak, está mal ubicada — ese código pertenece a `infrastructure/`.

> El detalle completo de convenciones por capa, patrón de errores y reglas de implementación vive en `AGENTS.md` — este documento describe el **qué** del producto, `AGENTS.md` describe el **cómo** del código.

---

## 9. Autenticación y SSO (Keycloak)

El objetivo es un SSO propio reutilizable entre proyectos futuros, similar al que ofrece Atlassian entre Jira/Confluence/etc.: una única identidad de usuario, con permisos independientes por aplicación.

- **Realm:** `BrianValdiviesoProjects` — raíz compartida de identidad para todos los proyectos, presentes y futuros. No se crea un realm por proyecto.
- **Client (app) dentro del realm:** `legislative-transparency` — representa esta aplicación concreta.
- **Roles:** definidos a nivel de **client**, no de realm, para que cada aplicación tenga sus propios permisos sin mezclarse con las demás. En v1 solo existe el rol `editor` en el client `legislative-transparency`.
- **Usuarios:** se crean a nivel de realm (identidad única) y se les asigna el rol `editor` del client que corresponda. El mismo usuario podrá tener roles en otros clients/proyectos en el futuro sin crear una cuenta nueva.
- **Flujo:** Authorization Code Flow con PKCE desde el frontend React. El panel de Editor redirige al login hospedado por Keycloak; al volver, el backend valida el JWT (audience = `legislative-transparency`, rol `editor`) en el middleware `requireEditorRole()` antes de permitir el acceso a los endpoints de revisión.
- **Visitor** no requiere ningún flujo de autenticación — el resto de la API es pública.

---

## 10. Modelo de datos (v1)

Colecciones a implementar, en este orden de prioridad. `simplifiedText` **no es una caché**: es un campo más dentro del propio documento `Initiative`, escrito una única vez cuando se genera.

```
Legislature
  _id, number, startDate, endDate, active

ParliamentaryGroup
  _id, name, acronym, color

Deputy
  _id, congressId, name, constituency,
  groupHistory: [{ groupId, legislatureId, startDate, endDate }]

Initiative
  _id, fileNumber, type, title, legislatureId,
  status, submissionDate,
  originalTextUrl,
  extractedText, extractionMethod, extractionStatus, extractionDate,
  simplifiedText, simplifiedTextGeneratedAt, modelUsed,
  categories: [String]   // valores de la taxonomía cerrada, sección 5

Voting
  _id, initiativeId, date, description,
  result: { yes, no, abstentions, absent }

IndividualVote
  _id, votingId, deputyId, groupIdAtVoteTime, vote
```

**Reglas de diseño obligatorias:**

- `IndividualVote` es colección propia, nunca embebida dentro de `Voting`.
- Índices obligatorios: `{deputyId, votingId}` y `{votingId}` en `IndividualVote`.
- `groupIdAtVoteTime` se guarda en cada voto, nunca se infiere del grupo actual del diputado.

---

## 11. Requisitos funcionales

### 11.1 Ingesta de datos

- **FR-01:** El sistema debe descargar periódicamente (job programado, frecuencia diaria) las iniciativas, votaciones y diputados desde el Open Data del Congreso, **siempre en formato JSON**.
- **FR-02:** El sistema debe detectar iniciativas nuevas o actualizadas y evitar duplicados (clave: `fileNumber` + `legislatureId`).
- **FR-03:** El sistema debe almacenar la URL del PDF original de cada iniciativa sin modificarla.
- **FR-04:** El job de ingesta de votaciones debe iterar por fecha dentro del rango de la legislatura activa (no existe un listado único, ver sección 4.3).
- **FR-05:** El job de ingesta de diputados debe comparar el snapshot descargado con el anterior para detectar cambios de grupo parlamentario y actualizar `groupHistory` en consecuencia.

### 11.2 Extracción de texto

- **FR-06:** El sistema debe descargar el PDF de cada iniciativa y extraer su texto con `pdftotext -layout`.
- **FR-07:** Si el texto extraído tiene menos caracteres de los esperados para el número de páginas (heurística: menos de 200 caracteres/página), marcar `extractionStatus = "low_confidence"`. **No implementar OCR en v1.**
- **FR-08:** Guardar `extractionMethod`, `extractionStatus` y `extractionDate` en cada iniciativa.

### 11.3 Simplificación y etiquetado

- **FR-09:** El sistema debe generar un resumen en lenguaje llano del `extractedText` usando la API de Claude (modelo Sonnet), y guardarlo en `simplifiedText`.
- **FR-10:** El sistema debe clasificar cada iniciativa en 1 o más categorías de la taxonomía cerrada (sección 5).
- **FR-11:** Toda iniciativa procesada por LLM debe guardar `modelUsed` y `simplifiedTextGeneratedAt`.
- **FR-12:** Debe existir una cola/vista de iniciativas con etiquetado de baja confianza o extracción fallida, accesible solo con rol `editor`.

### 11.4 Autenticación

- **FR-13:** Todos los endpoints bajo `/editor/*` deben validar un JWT de Keycloak con rol `editor` en el client `legislative-transparency` antes de responder.
- **FR-14:** El resto de endpoints (`/api/*`) es público y no requiere token.

### 11.5 Backend / API

- **FR-15:** Endpoint para listar iniciativas con filtros por: legislatura, categoría, grupo parlamentario, rango de fechas.
- **FR-16:** Endpoint de detalle de iniciativa: texto simplificado, enlace al PDF original, resultado de la votación.
- **FR-17:** Endpoint de detalle de diputado: listado completo de sus votos con la ley y el sentido del voto.
- **FR-18:** Endpoint de detalle de grupo parlamentario: listado de votaciones donde participó, con resultado agregado.

### 11.6 Frontend

- **FR-19:** Página de listado de iniciativas con filtros (categoría, legislatura, grupo).
- **FR-20:** Página de ficha de iniciativa: texto simplificado, enlace al PDF, tabla de resultado de la votación.
- **FR-21:** Página de ficha de diputado: historial de votos, buscable/filtrable.
- **FR-22:** Aviso visible en cada texto simplificado: "Este es un resumen generado automáticamente, no un documento legal. Consulta el texto original para cualquier uso oficial."

---

## 12. Requisitos no funcionales

- **NFR-01:** El proceso de ingesta y procesado LLM debe ejecutarse como job en batch (nocturno), no en el hilo de peticiones del usuario.
- **NFR-02:** Ninguna llamada a la API de Claude debe hacerse en tiempo real desde una petición del visitante — `simplifiedText` se lee ya calculado desde Mongo.
- **NFR-03:** El sistema debe seguir funcionando (mostrando datos ya cargados) si el job de ingesta o el de LLM fallan un día.
- **NFR-04:** El backend debe respetar la regla de dependencia de Clean Architecture (sección 8) desde el primer commit, aunque todo corra en un solo proceso.

---

## 13. Fases e hitos

Sin fecha objetivo fija — ritmo de media jornada. Cada fase tiene un DoD comprobable; no se avanza a la siguiente sin cumplirlo.

### Fase 0 — Cimientos

**Qué se hace:**

- Repositorio + esqueleto del backend con la estructura de Clean Architecture (sección 8), aunque las capas estén casi vacías.
- `docker-compose.yml` con Mongo y Keycloak locales (sección 7).
- Configuración manual del realm `BrianValdiviesoProjects`, el client `legislative-transparency` y el rol `editor` en Keycloak.
- Implementar `Legislature`, `ParliamentaryGroup`, `Deputy` (entidades de dominio + repositorios Mongo).
- Job de ingesta JSON (FR-01 a FR-05) rellenando `Initiative`, `Voting`, `IndividualVote` con datos crudos (sin simplificar ni etiquetar todavía).

**DoD:**

- Se puede consultar en Mongo el historial completo de votos de un diputado real de una legislatura, verificable contra la web del Congreso.
- Un login contra Keycloak devuelve un JWT válido con el rol `editor`, y un endpoint de prueba protegido por `requireEditorRole()` lo acepta correctamente y rechaza peticiones sin token.

### Fase 1 — Extracción de texto

**Qué se hace:** FR-06 a FR-08.

**DoD:** el 100% de las iniciativas de una legislatura tienen `extractionStatus` poblado, y se puede consultar qué porcentaje cayó en cada estado.

### Fase 2 — Simplificación y etiquetado

**Qué se hace:** FR-09 a FR-12, usando la taxonomía ya cerrada en la sección 5.

**DoD:** una iniciativa de prueba tiene `simplifiedText` legible y coherente, con al menos una categoría correcta, verificado a mano.

### Fase 3 — API pública

**Qué se hace:** FR-13 a FR-18, implementados como use-cases + controllers siguiendo Clean Architecture.

**DoD:** las 4 consultas (listado filtrado, ficha de iniciativa, ficha de diputado, ficha de grupo) responden correctamente contra datos reales en menos de 1 segundo.

### Fase 4 — Frontend público

**Qué se hace:** FR-19 a FR-22.

**DoD:** una persona sin conocimiento previo del proyecto puede entrar, filtrar iniciativas por categoría, abrir una y entender de qué trata sin leer el PDF original.

### Fase 5 — Panel de Editor

**Qué se hace:** vista de cola de revisión protegida con Keycloak (FR-13), con capacidad de corregir manualmente extracción/etiquetado.

**DoD:** un usuario sin el rol `editor` no puede acceder al panel; un usuario con el rol puede corregir una categoría y el cambio se refleja en la API pública.

---

## 14. Backlog futuro (v2+, no detallar todavía)

- Vector Search + RAG para búsqueda semántica / chat.
- Senado.
- Módulo de programas electorales y vinculación (manual primero, semi-automática con embeddings después, revisión humana siempre).
- Multi-idioma / lenguas co-oficiales.
- OCR para PDFs escaneados de legislaturas antiguas.
- Estrategia de despliegue en infraestructura real (elección de hosting, migración de Docker Compose a un entorno gestionado).
