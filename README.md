# legal-transparency-api

## Índice de contenidos

1. [Overview](#overview)
2. [Stack tecnológico](#stack-tecnológico)
3. [Arquitectura](#arquitectura)
4. [Áreas de dominio](#áreas-de-dominio)
5. [Superficie de API](#superficie-de-api)
6. [Configuración local](#configuración-local)
7. [Variables de entorno](#variables-de-entorno)
8. [Tests](#tests)
9. [Base de datos](#base-de-datos)

---

## Overview

Backend de la Plataforma de Transparencia Legislativa: una API que permite a cualquier persona
leer iniciativas legislativas del Congreso de los Diputados (España) en lenguaje llano y ver
cómo ha votado cada diputado o grupo parlamentario en cada una de ellas.

Los datos se ingieren periódicamente desde el Open Data del Congreso (`congreso.es/es/opendata`),
se enriquecen con la API de Claude (simplificación de texto y etiquetado por categoría) y se
sirven vía una API pública. Un panel de revisión, protegido con Keycloak, permite al equipo
corregir etiquetados o extracciones de baja confianza antes de publicarlas.

Documento técnico completo (problema, alcance, taxonomía, fases y requisitos): [`PROJECT.md`](./PROJECT.md).
Convenciones de código y arquitectura para agentes: [`AGENTS.md`](./AGENTS.md).

---

## Stack tecnológico

| Categoría        | Tecnología                  | Versión                                  |
| ------------------ | ------------------------------ | ------------------------------------------- |
| Runtime          | Node.js                     | 20                                        |
| Lenguaje         | TypeScript                  | 5.7.3                                    |
| Framework web    | Express                     | 4.21.2                                   |
| Base de datos    | MongoDB (driver `mongoose`) | —                                        |
| Auth / SSO       | Keycloak                    | —                                         |
| LLM              | API de Claude (Haiku / Sonnet) | —                                      |
| Logging          | Winston + Morgan            | 3.17.0 / 1.10.1                          |
| Testing          | Jest + ts-jest              | 29.7.0                                   |
| Testing HTTP     | Supertest                   | 7.0.0                                    |
| Desarrollo       | nodemon + ts-node           | 3.1.9 / 10.9.2                           |
| Linting          | ESLint + typescript-eslint  | 9.22.0 / 8.26.0                          |
| Containerización | Docker multi-stage          | node:20 (build) / node:20-slim (runtime) |

> `mongoose`, el SDK de Keycloak y el SDK de Claude aún no están en `package.json` — el proyecto
> está en Fase 0 (ver `PROJECT.md` sección 13); solo el esqueleto HTTP (Express, Winston, Morgan)
> está instalado.

---

## Arquitectura

El servicio sigue **Clean Architecture estricta** combinada con **feature slicing**. La regla de dependencia es una cadena lineal en una sola dirección:

```
domain ← application ← infrastructure ← framework
```

Las capas internas nunca importan de capas externas. Dentro de cada capa, el código se organiza por **slice de dominio** (`initiatives/`, `deputies/`, `votings/`, `legislatures/`, `parliamentary-groups/`). Las preocupaciones transversales viven en `shared/` dentro de la capa correspondiente.

Para el detalle completo de la arquitectura, convenciones por capa y reglas de implementación, consultar `AGENTS.md`.

---

## Áreas de dominio

Modelo de datos v1 (detalle completo y reglas de diseño en `PROJECT.md` sección 10):

| Colección            | Descripción                                                                                     |
| ---------------------- | --------------------------------------------------------------------------------------------------- |
| `Legislature`         | Legislatura del Congreso (número, fechas, si está activa).                                          |
| `ParliamentaryGroup`  | Grupo parlamentario (nombre, siglas, color).                                                        |
| `Deputy`              | Diputado/a, con `groupHistory` — el grupo al que pertenece cambia con el tiempo dentro de una misma legislatura. |
| `Initiative`          | Proyecto/proposición de ley: texto original, texto extraído del PDF, texto simplificado (Claude Sonnet), categorías (taxonomía cerrada, Claude Haiku). |
| `Voting`              | Votación asociada a una iniciativa, con resultado agregado (a favor/en contra/abstenciones/ausentes). |
| `IndividualVote`      | Voto de cada diputado en una votación concreta, con el grupo al que pertenecía **en ese momento** (`groupIdAtVoteTime`). Colección propia, nunca embebida en `Voting`. |

---

## Superficie de API

### Rutas públicas — `/api/*` (acceso libre, sin JWT)

- Listado de iniciativas con filtros por legislatura, categoría, grupo parlamentario y rango de fechas.
- Detalle de iniciativa: texto simplificado, enlace al PDF original, resultado de la votación.
- Detalle de diputado: historial completo de votos.
- Detalle de grupo parlamentario: votaciones en las que participó, con resultado agregado.

### Rutas de editor — `/editor/*` (backoffice)

Requieren `Authorization: Bearer <JWT>` de Keycloak con el rol **`editor`**, definido a nivel del
**client** `legislative-transparency` (realm `BrianValdiviesoProjects`) — no a nivel de realm. Ver
`PROJECT.md` sección 9 para el detalle del modelo de auth.

- Cola de iniciativas con etiquetado de baja confianza o extracción fallida.
- Corrección manual de categorías/simplificación.

> Superficie objetivo v1 completa: `PROJECT.md` sección 11.5 (FR-15 a FR-18). Contrato detallado
> de endpoints: `docs/openapi.yaml` (a completar a medida que se implementan).

---

## Configuración local

### Requisitos

- Node.js >= 20
- npm >= 10
- Docker >= 24 (solo para containerización)

### Instalar dependencias

```bash
npm install
```

### Configurar variables de entorno

```bash
cp .env.sample .env
# Editar .env con los valores correspondientes
```

### Arrancar en modo desarrollo

```bash
npm run start:dev
```

Usa `nodemon` con `ts-node`. Recarga automáticamente al detectar cambios en `src/`.

### Compilar y arrancar en producción

```bash
npm run build
npm run start:prod
```

### Containerización

```bash
docker compose up -d
```

`docker-compose.yml` levanta actualmente el contenedor de la app (`node:20`, montado en modo
desarrollo con `sleep infinity` + `docker exec`). Los servicios de `mongo` y `keycloak` descritos
en `PROJECT.md` sección 7 forman parte de Fase 0 y aún no están añadidos a este compose.

### Linting

```bash
# Revisar
npm run lint

# Corregir automáticamente
npm run lint:fix
```

---

## Variables de entorno

| Variable | Requerida | Valor por defecto | Descripción                                  |
| ---------- | ----------- | -------------------- | ----------------------------------------------- |
| `PORT`   | Sí        | —                 | Puerto en el que escucha el servidor Express |

> Pendientes de añadir a medida que se implementen las capas correspondientes (Fase 0 en adelante,
> `PROJECT.md` sección 13): conexión a MongoDB, realm/client de Keycloak, API key de Claude.

---

## Tests

### Comandos

```bash
# Suite completa
npm test

# Solo unitarios
npm run test:unit

# Solo integración
npm run test:integration

# Solo aceptación
npm run test:acceptance

# Con informe de cobertura (genera coverage/)
npm run test:coverage
```

El informe HTML con detalle de cada test se genera en `html-report/report.html` tras cualquier ejecución.

---

### Estructura

```
src/tests/
├── fixtures/
│   └── index.ts                  # Factories de dominio (makeInitiative, makeDeputy, …)
├── unit/
│   ├── domain/                   # Entidades y value objects
│   └── application/              # Use cases con repositorios mockeados
├── acceptance/
│   ├── helpers/
│   │   └── buildTestApp.ts       # Construye la app Express con mocks de repositorio
│   └── <slice>/                  # Tests HTTP por endpoint (GET-initiatives.test.ts, …)
└── integration/
    ├── helpers/
    │   └── createConnection.ts   # Conexión a MongoDB para tests de integración
    └── <slice>/                  # Tests de adaptadores contra BD real
```

---

### Tests unitarios

Cubren la capa de **dominio** (entidades, value objects, invariantes) y la capa de **aplicación** (use cases). No tienen dependencias externas: los repositorios se inyectan como mocks de Jest.

```
unit/domain/initiatives/Initiative.test.ts
unit/domain/deputies/Deputy.test.ts
unit/application/initiatives/ListInitiativesUseCase.test.ts
…
```

---

### Tests de aceptación

Validan los **endpoints HTTP** de extremo a extremo usando Supertest contra una instancia de Express levantada en memoria. Los repositorios se sustituyen por dobles en `buildTestApp.ts`, por lo que no requieren base de datos.

Cada fichero cubre un único endpoint y sigue la convención de nombre `<MÉTODO>-<ruta>.test.ts`:

```
acceptance/initiatives/GET-initiatives.test.ts
acceptance/deputies/GET-deputies-id.test.ts
acceptance/editor/PATCH-editor-initiatives-id.test.ts
…
```

---

### Tests de integración

Validan los **adaptadores de MongoDB** contra una base de datos real (levantada vía `docker-compose.yml`).

TBD — pendiente de escribir en cuanto exista al menos un adaptador Mongo real (Fase 0).

---

### Fixtures

El módulo `src/tests/fixtures/index.ts` exporta factories con valores por defecto sobrescribibles.

TBD — pendiente de escribir en cuanto exista al menos una entidad de dominio real (Fase 0).

---

## Base de datos

MongoDB. Colecciones v1 (detalle y reglas de diseño obligatorias en `PROJECT.md` sección 10):

`Legislature`, `ParliamentaryGroup`, `Deputy`, `Initiative`, `Voting`, `IndividualVote`.

Índices obligatorios en `IndividualVote`: `{deputyId, votingId}` y `{votingId}`.
