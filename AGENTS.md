# agents.md — legal-transparency-api

> This file is the single source of truth for any AI agent working in this repository.
> Read it fully before taking any action. For product scope, domain rules and functional
> requirements, read `PROJECT.md` first — it is the source of truth for **what** to build;
> this file is the source of truth for **how** to build it.

---

## 1. What is this service?

Backend Node.js/TypeScript de `legal-transparency-api`: una plataforma pública que permite a
cualquier persona leer iniciativas legislativas del Congreso de los Diputados (España) en
lenguaje llano y ver cómo ha votado cada diputado o grupo parlamentario. Los datos se ingieren
desde el Open Data del Congreso, se enriquecen con la API de Claude (simplificación de texto y
etiquetado por categoría) y se sirven vía una API HTTP pública, más un panel de revisión
protegido por Keycloak para el rol `editor`.

Ver `PROJECT.md` para el documento técnico completo (problema, alcance, taxonomía, fases y
requisitos funcionales/no funcionales).

---

## 2. Tech stack

| Categoría         | Tecnología                                          |
| ------------------ | ---------------------------------------------------- |
| Runtime / lenguaje  | Node.js + TypeScript                                 |
| Framework web       | Express                                               |
| Base de datos       | MongoDB (driver `mongoose`)                           |
| Auth / SSO          | Keycloak — realm `BrianValdiviesoProjects`, client `legislative-transparency`, rol `editor` |
| LLM                 | API de Claude — Haiku (etiquetado), Sonnet (simplificación) |
| Extracción de PDF   | `pdftotext -layout` (poppler-utils), `pdf-parse` como alternativa |
| Scraping / navegador | Playwright — estándar para cualquier interacción con congreso.es que requiera sesión de navegador real (cookies, fingerprint anti-bot) o vaya más allá de una simple descarga JSON |
| Testing             | Jest + ts-jest + Supertest                            |
| Logging             | Winston + Morgan (`httpLogger`)                       |
| Frontend            | React (fuera del alcance de este backend)             |

Ver `README.md` para versiones concretas y comandos de desarrollo. Ver `PROJECT.md` sección 6
para el detalle y justificación de cada elección.

---

## 3. Architecture: layers and responsibilities

This service follows **strict Clean Architecture** combined with **feature slicing**. The dependency rule is a strict linear chain:

```
domain ← application ← infrastructure ← framework
```

> Inner layers **never** import from outer layers. To invert a dependency, define an interface in `domain/` and implement it as an adapter in `infrastructure/`.

### Feature slicing within layers

Within each layer, code is organised by **feature slice** — a folder per domain scope. Each slice is self-contained within its layer.

The slices in this service map to the collections defined in `PROJECT.md` section 10:

| Slice                  | Domain scope                                                    |
| ----------------------- | ----------------------------------------------------------------- |
| `legislatures/`         | `Legislature`                                                     |
| `parliamentary-groups/` | `ParliamentaryGroup`                                               |
| `deputies/`             | `Deputy` (incl. `groupHistory`)                                    |
| `initiatives/`          | `Initiative` (incl. extracción de texto, simplificación, etiquetado) |
| `votings/`              | `Voting` and `IndividualVote`                                     |

Cross-cutting concerns that genuinely belong to no single slice (shared types, DB connection, Express setup, middlewares) live in a `shared/` folder inside the layer they belong to.

```
src/
├── domain/
│   ├── initiatives/
│   ├── deputies/
│   ├── votings/
│   ├── legislatures/
│   └── parliamentary-groups/
├── application/
│   ├── initiatives/
│   ├── deputies/
│   ├── votings/
│   ├── legislatures/
│   └── parliamentary-groups/
├── infrastructure/
│   ├── in/api/
│   │   ├── initiatives/
│   │   ├── deputies/
│   │   ├── votings/
│   │   ├── legislatures/
│   │   └── parliamentary-groups/
│   ├── out/mongo/
│   │   ├── initiatives/
│   │   ├── deputies/
│   │   ├── votings/
│   │   ├── legislatures/
│   │   └── parliamentary-groups/
│   ├── out/congress/            # repositorio Playwright contra congreso.es
│   ├── external/
│   │   └── claude-api/        # cliente de la API de Claude (FR-09 a FR-11)
│   └── framework/
│       ├── initiatives/, deputies/, votings/, ...   # {slice}.router.ts
│       ├── middlewares/   ← auth.ts, auth.role.ts, errorHandler.ts, httpLogger.ts
│       └── server.ts      ← composition root: mongo connection + adapters + controllers + rutas
└── shared/
    ├── errors/
    │   └── errorFactory.ts  ← única fuente de verdad para todos los errores
    └── interfaces/
        ├── Pagination.ts
        └── PaginatedResult.ts
```

**Rule:** When adding a new domain area, create a new slice folder in each layer simultaneously. Never add cross-slice files inside an existing slice folder.

---

### Error handling pattern

All application errors follow a **declare-in-one-place, catch-in-one-place** convention:

| File                                               | Purpose                                                                     |
| --------------------------------------------------- | ----------------------------------------------------------------------------- |
| `src/shared/errors/errorFactory.ts`                | Single source of truth for every named error in the service.                |
| `src/shared/interfaces/`                           | Common interfaces: `Pagination.ts`, `PaginatedResult.ts`, others.           |
| `src/infrastructure/framework/middlewares/errorHandler.ts` | Single capture point. Catches any `AppError`, converts it to HTTP response. |

**Error set — generic over domain-specific:**

Prefer a small, stable set of reusable error classes over many narrowly-scoped ones. Use the `message` to carry context — not a new class.

| Class                     | Status  | Code                  | When to use                                                                               |
| ------------------------- | ------- | --------------------- | ------------------------------------------------------------------------------------------- |
| `ValidationError`         | 400     | `VALIDATION_ERROR`    | Input format invalid, business rule violated (invalid category, invalid vote value, etc.) |
| `NotFoundError`           | 404     | `NOT_FOUND`           | Any resource not found                                                                      |
| `DuplicatedResourceError` | 409     | `DUPLICATED_RESOURCE` | Any uniqueness conflict (e.g. `fileNumber` + `legislatureId` already ingested)              |
| `ForbiddenError`          | 401/403 | `FORBIDDEN`           | Auth errors — missing/invalid JWT, missing `editor` role                                    |

```typescript
// Good — descriptive message, generic class
throw new NotFoundError("Initiative not found");
throw new DuplicatedResourceError("Initiative already ingested for this fileNumber and legislature");
throw new ValidationError("Category DIGITAL_X is not part of the closed taxonomy");

// Bad — overly specific class that adds no value
throw new InitiativeNotFoundError(id);
throw new DuplicateInitiativeError(fileNumber);
throw new InvalidCategoryError(category);
```

**`PaginatedResult<T>`** — no `total`:

```typescript
// src/shared/interfaces/PaginatedResult.ts
export interface PaginatedResult<T> {
    data: T[];
    // No `total` field — COUNT(*) queries have a real performance cost.
}
```

**`errorHandler`** — one check:

```typescript
if (err instanceof AppError) {
    res.status(err.statusCode).json({ code: err.code, message: err.message });
    return;
}
res.status(500).json({ code: "INTERNAL_ERROR", message: "Unexpected error" });
```

**Rules:**

- **Never create an error class outside `errorFactory.ts`**.
- **Prefer generic errors** — a new domain area does not need its own error classes.
- All layers import from `src/shared/errors/errorFactory.ts`.
- `errorHandler` uses `instanceof AppError` — never `err.name` string checks.

---

### Layer `domain/`

The core of the service. Only imports from `src/shared/`. No npm packages, no Node.js built-ins beyond type definitions. Organised by feature slice.

| Slice file                               | Purpose                                                                                                                                   |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `{slice}/{Entity}.ts`                    | Core business object with invariants. Enums alongside it as separate files (`{Entity}Status.ts`, `{Entity}Type.ts`).                      |
| `{slice}/value-objects/{ValueObject}.ts` | One file per value object. Typed, immutable, self-validating.                                                                             |
| `{slice}/I{Slice}Repository.ts`          | Repository interface — **separate file**, never embedded in the entity.                                                                   |
| `{slice}/I{DomainType}.ts`               | Any domain interface or type used by the repository or cross-slice — **its own file**. Never declared inside a repository interface file. |

**Rules:**

- Interfaces and domain types are always in their own file — never embedded in a class or repository file.
- Error classes are **not** declared in this layer. Domain code imports them from `src/shared/errors/errorFactory.ts`.
- Enums (e.g. `InitiativeStatus`, `VoteValue`, `Category`) are separate files, not inlined in the entity.
- Types used as repository parameters or return values live in their own `I{Type}.ts` file in the same slice.
- **Domain-specific invariants from `PROJECT.md` section 10 are enforced here**, not in `infrastructure/`:
  - `IndividualVote` is its own collection/entity, never embedded inside `Voting`.
  - `groupIdAtVoteTime` is a required field on every `IndividualVote` — it is set once at ingestion time and never recomputed from the deputy's current group.

---

### Layer `application/`

Use cases, DTOs and the domain→DTO mapper. Orchestrates the domain. Only depends on `domain/` and `shared/`. One file per use case, grouped by feature slice.

| Slice file                          | Purpose                                                                                              |
| ------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `{slice}/{Action}{Slice}UseCase.ts` | Single use case: receives DTO, calls domain, returns ResponseDto                                     |
| `{slice}/{Slice}Dto.ts`             | **All DTOs for the slice in one file**: `Create{Slice}Dto`, `Update{Slice}Dto`, `{Slice}ResponseDto` |
| `{slice}/{Slice}Mapper.ts`          | Maps **domain entity → `{Slice}ResponseDto`**. No DB concerns.                                       |

**Conventions:**

- All DTOs for a slice (input, output, update) live together in `{Slice}Dto.ts` — never embedded in a use case file.
- The application mapper translates from the domain object to the response DTO. It knows nothing about DB rows.
- Use case methods receive the input DTO directly and return the response DTO (or void).
- **List use cases return a plain array** (`Promise<{Slice}ResponseDto[]>`), not a paginated wrapper, unless the endpoint has genuine pagination requirements (e.g. `ListInitiatives` with filters per FR-15). Do not add pagination preemptively to endpoints that don't need it.
- Repository `findAll()` methods take no parameters unless filters are genuinely required by a spec (e.g. `InitiativeRepository.findAll` takes legislature/category/group/date-range filters per FR-15 — start from the FR, not speculative flexibility).

**Rule:** A use case receives a DTO, works with domain entities via repository interfaces, returns a response DTO — it never instantiates infrastructure directly.

---

### Layer `infrastructure/`

Adapters, mappers and **controllers**, grouped by feature slice. All external library dependencies live here.

La capa `infrastructure/` está dividida en tres sub-árboles:

```
infrastructure/
├── in/api/{slice}/{Slice}Controller.ts       ← Puerto de entrada HTTP
├── out/mongo/{slice}/                        ← Puerto de salida MongoDB
│   ├── {Slice}MongoAdapter.ts
│   └── {Slice}Mapper.ts
└── external/                                 ← Puertos de salida a servicios externos
    ├── congress-api/                         ← cliente del Open Data del Congreso
    └── claude-api/                           ← cliente de la API de Claude
```

| Archivo                                    | Propósito                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `out/mongo/{slice}/{Slice}MongoAdapter.ts` | Implementa la interfaz de repositorio del dominio usando `mongoose`. Usa `{Slice}Mapper.toDomain()` para todas las conversiones de documentos. |
| `out/mongo/{slice}/{Slice}Mapper.ts`       | Declara la interfaz/schema `{Slice}Model` (forma del documento Mongo) inline. Mapea `Model → Domain` y `Domain → Model`. Sin preocupaciones de DTO. |
| `in/api/{slice}/{Slice}Controller.ts`      | Clase con un método por operación. Recibe/devuelve DTOs de capa application. Recibe repos por constructor. Instancia use cases.        |
| `out/mongo/mongoConnection.ts`              | Clase `MongoConnection` — gestiona la conexión compartida (`mongoose.connect`)                                                          |

**Two mappers per slice — distinct responsibilities:**

| Mapper                         | Location                                  | Translates                              |
| --------------------------------- | -------------------------------------------- | ------------------------------------------ |
| Infrastructure `{Slice}Mapper` | `infrastructure/out/mongo/{slice}/{Slice}Mapper.ts` | `{Slice}Model` (Mongo document) ↔ domain entity |
| Application `{Slice}Mapper`    | `application/{slice}/{Slice}Mapper.ts`    | Domain entity → `{Slice}ResponseDto`    |

> The `{Slice}Model` interface lives **inside** the infrastructure mapper file — not in a separate file.

**Controller rules:**

- Constructor: `constructor(repo: ISliceRepository, ...)` — todos los repositorios son parámetros **requeridos**. El controller no instancia ningún adapter ni crea conexión a Mongo. La inicialización ocurre en el composition root (`server.ts`).
- Method signatures: `method(dto: InputDto): Promise<ResponseDto>` — DTOs de `application/{slice}/{Slice}Dto.ts`. Sin `Request`, `Response` ni `NextFunction`.
- El controller es un delegador puro: llama al use case, devuelve el resultado. Sin mapeo, sin lógica de negocio.

```typescript
// infrastructure/in/api/initiatives/InitiativesController.ts
export class InitiativesController {
    constructor(initiativeRepo: IInitiativeRepository) {
        this.listUseCase = new ListInitiativesUseCase(initiativeRepo);
        this.getByIdUseCase = new GetInitiativeByIdUseCase(initiativeRepo);
    }

    async list(dto: ListInitiativesDto): Promise<InitiativeResponseDto[]> {
        return this.listUseCase.execute(dto);
    }
    async getById(id: string): Promise<InitiativeResponseDto> {
        return this.getByIdUseCase.execute(id);
    }
}
```

**Adapter rule:** Database documents never leave this layer. Adapters use the infrastructure mapper to translate to/from domain entities. Never let a `mongoose` document/model leak into `application/` or `domain/`.

---

### Layer `framework/`

HTTP adapter layer. Knows about Express (`req`, `res`, `next`) but knows nothing about use cases or domain logic. One **router** per feature slice; shared concerns in `middlewares/`.

| Contents                    | Purpose                                                                                                                                            |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{slice}/{slice}.router.ts` | HTTP adapter: parses `req` → input DTO, calls `controller.method(dto)`, sends output DTO as HTTP response. Applies auth and validation middleware. |
| `server.ts`                  | Express app instantiation — composition root                                                                                                        |
| `middlewares/`                | `auth.ts` (JWT verification against Keycloak), `auth.role.ts` (`authorizeRole`), `errorHandler.ts`, `httpLogger.ts`                                  |

**Router rules:**

- Un router file exporta una **función factory** `create{Slice}Router(ctrl: {Slice}Controller): Router` que crea y devuelve el Express Router. El controller se recibe como parámetro obligatorio — no hay parámetro por defecto ni default export.
- El controller se inyecta desde fuera — esto es lo que permite inyectar mocks en tests sin wrappers adicionales.
- Cada route handler: (1) construye el DTO de entrada desde `req.body` / `req.params` / `req.query`, (2) llama `ctrl.method(dto)`, (3) envía el DTO de salida como respuesta HTTP con el status correcto.
- La autorización por rol (`authorizeRole`) se aplica en **`server.ts` o en el test app**, no dentro del router factory — los routers son role-agnostic.
- Sin instanciación de use cases, adapters ni nada de `domain/` o `application/`.

```typescript
// infrastructure/framework/initiatives/initiatives.router.ts
export function createInitiativesRouter(ctrl: InitiativesController): Router {
    const router = Router();

    router.get("/", async (req, res, next) => {
        try {
            const dto: ListInitiativesDto = {
                legislatureId: req.query["legislatureId"] as string | undefined,
                category: req.query["category"] as string | undefined,
                groupId: req.query["groupId"] as string | undefined,
            };
            res.status(200).json(await ctrl.list(dto));
        } catch (err) {
            next(err);
        }
    });

    router.get("/:id", async (req, res, next) => {
        try {
            res.status(200).json(await ctrl.getById(req.params["id"]));
        } catch (err) {
            next(err);
        }
    });

    return router;
}
```

**Server structure** (`src/infrastructure/framework/server.ts`) — composition root:

```typescript
// 1. Una única conexión compartida a MongoDB
const connection = new MongoConnection();

// 2. Adapters — un adapter por interfaz de repositorio
const legislatureRepo = new LegislatureMongoAdapter(connection);
const parliamentaryGroupRepo = new ParliamentaryGroupMongoAdapter(connection);
const deputyRepo = new DeputyMongoAdapter(connection);
const initiativeRepo = new InitiativeMongoAdapter(connection);
const votingRepo = new VotingMongoAdapter(connection);

// 3. Controllers — inyección explícita de todos los repos requeridos
const initiativesCtrl = new InitiativesController(initiativeRepo);
const deputiesCtrl    = new DeputiesController(deputyRepo);
const votingsCtrl     = new VotingsController(votingRepo);
// ... resto de controllers

// 4. Rutas montadas con app.use()
app.get('/health', ...)                       // antes de JWT — siempre accesible
app.use('/api/initiatives', createInitiativesRouter(initiativesCtrl))   // público — sin JWT (FR-14)
app.use('/api/deputies',    createDeputiesRouter(deputiesCtrl))          // público — sin JWT (FR-14)
app.use('/editor', JwtMiddleware.verifyJWT, authorizeRole([Role.EDITOR])) // solo rol editor (FR-13)
app.use('/editor/initiatives', createEditorInitiativesRouter(editorCtrl))
// ...
app.use(ErrorHandler.handle)
```

La autorización por rol (`authorizeRole`) **no** se aplica globalmente en `server.ts`. Se aplica al nivel de scope — montada explícitamente delante de las rutas `/editor/*` (FR-13), nunca delante de `/api/*` (FR-14, público). Al añadir un nuevo endpoint bajo `/editor/*`, aplicar el role guard explícitamente.

---

## 4. Repository structure

```
legal-transparency-api/
├── AGENTS.md                          # ← You are here
├── CLAUDE.md                          # Agent entrypoint pointer
├── PROJECT.md                         # Documento técnico: producto, dominio, fases (fuente de verdad)
├── README.md                          # Project setup and overview
│
├── docs/
│   └── openapi.yaml                   # REST API spec — primary contract of this service
│
└── src/
    ├── domain/
    │   ├── initiatives/, deputies/, votings/, legislatures/, parliamentary-groups/
    │
    ├── application/
    │   ├── initiatives/, deputies/, votings/, legislatures/, parliamentary-groups/
    │
    ├── infrastructure/
    │   ├── in/api/                       # Controladores HTTP (puerto de entrada), por slice
    │   ├── out/mongo/                    # Adaptadores MongoDB (puerto de salida), por slice
    │   ├── out/congress/                 # Repositorio Playwright contra congreso.es
    │   ├── external/
    │   │   └── claude-api/               # cliente de la API de Claude
    │   └── framework/                    # Capa HTTP (Express)
    │       ├── middlewares/ (auth.ts, auth.role.ts, errorHandler.ts, httpLogger.ts)
    │       └── server.ts                 # Composition root: conexión Mongo → adapters → controllers → routes
    │
    ├── shared/
    │   ├── errors/errorFactory.ts        # AppError + subclases: ValidationError, NotFoundError, etc.
    │   └── interfaces/ (Pagination.ts, PaginatedResult.ts)
    │
    └── tests/
        ├── unit/
        │   ├── application/  ← Use cases con interfaces mockeadas (por slice)
        │   └── domain/       ← Entidades y value objects
        ├── acceptance/       ← Supertest contra Express app con repos mockeados
        │   ├── helpers/buildTestApp.ts   # Test harness con makeEmptyMock
        │   └── {slice}/                  # Un fichero por endpoint
        ├── integration/      ← Adaptadores MongoDB contra DB real
        │   └── {slice}/
        └── fixtures/index.ts  # make{Entity}(), buildJwtToken(), payloads estándar
```

> Estado actual del repositorio: solo existe el esqueleto de `infrastructure/framework/` (server, middlewares de auth genéricos) y `shared/`. `domain/`, `application/`, `infrastructure/in/api/` e `infrastructure/out/mongo/` aún no existen — corresponde a Fase 0 de `PROJECT.md` sección 13.

---

## 5. Domain model

TBD en código — el modelo objetivo v1 está definido en `PROJECT.md` sección 10 (colecciones `Legislature`, `ParliamentaryGroup`, `Deputy`, `Initiative`, `Voting`, `IndividualVote`, con sus reglas de diseño obligatorias). Esta sección se actualiza con el detalle real de entidades/value objects en cuanto se implementen en `src/domain/`.

---

## 6. API surface

TBD en código — la superficie objetivo v1 está definida en `PROJECT.md` sección 11.5 (FR-15 a FR-18): listado de iniciativas con filtros, ficha de iniciativa, ficha de diputado, ficha de grupo parlamentario, todo bajo `/api/*` público; cola de revisión bajo `/editor/*` protegida con rol `editor` (FR-12, FR-13). Esta sección se actualiza con las rutas reales en cuanto se implementen y se refleje en `docs/openapi.yaml`.

---

**Hard rules:**

- `domain/` and `application/` must have zero imports from `infrastructure/` or `framework/`
- Repository interfaces are defined in `domain/` — their adapters live in `infrastructure/out/mongo/`
- MongoDB documents never leave `infrastructure/` — always map to domain entities before returning
- Controllers live in `infrastructure/in/api/` — they receive and return **DTOs only**. No `Request`, `Response`, or `NextFunction`. No HTTP concepts. No adapter instantiation — todos los repos se reciben por constructor.
- Routers live in `infrastructure/framework/` — son el **único lugar** donde aparecen `req`/`res`. Parsean `req → DTO`, llaman al controller, escriben `DTO → res`. Nunca instancian use cases, adapters ni ningún repo.
- A feature is not done until all tests pass and coverage thresholds are met
- Never add `any` — use `unknown` with a type guard if the shape is truly unknown
- Never use TypeScript path aliases (`@domain/*`, `@application/*`, `@shared/*`) in any `src/` file outside `tests/` — use relative imports only. `tsc` does not rewrite aliases in compiled output, causing runtime `Cannot find module` errors in production.
- `IndividualVote` is always its own collection, never embedded in `Voting`. `groupIdAtVoteTime` is persisted at ingestion time, never derived from the deputy's current group (`PROJECT.md` sección 10).
- No Claude API call happens synchronously inside a visitor-facing request. `simplifiedText` is read already-computed from MongoDB (`PROJECT.md` NFR-01/NFR-02).

**Done checklist:**

- [ ] All acceptance criteria understood and unambiguous
- [ ] Technical contracts read (`openapi.yaml` / `PROJECT.md`)
- [ ] Tests derived from acceptance criteria, written and failing
- [ ] Layer boundaries respected (check imports)
- [ ] All tests passing
- [ ] Corner cases covered with explicit tests
- [ ] `docs/openapi.yaml` updated if endpoints changed
- [ ] `agents.md` sections 5/6 updated if domain model or API surface changed
- [ ] Docs Agent notified

---

## 7. Ground rules

Apply to all agents without exception:

1. **The dependency rule is sacred.** `domain/` imports only from `src/shared/`. `application/` imports `domain/` and `src/shared/`. `infrastructure/` imports `domain/`, `application/`, and `src/shared/`. `framework/` imports only `infrastructure/` and `src/shared/`. Never the reverse.
2. **Specs before code.** No feature implementation starts without reading `PROJECT.md` (the FR/NFR for that phase) and the technical contracts first.
3. **Tests before implementation.** Write failing tests first, then write the code that makes them pass.
4. **Repository interfaces in `domain/`, adapters in `infrastructure/out/mongo/`.** Never the other way around.
5. **MongoDB documents never leave `infrastructure/`.** Always map to domain entities before returning.
6. **Controllers receive and return DTOs only.** A controller method signature is `method(dto: InputDTO): Promise<OutputDTO>`. No `Request`, `Response`, or `NextFunction` — ever. HTTP is unknown to the controller.
7. **`req`/`res` son exclusivos de `framework/`.** El único lugar donde aparecen `req` y `res` es dentro de los handlers de `infrastructure/framework/{slice}/{slice}.router.ts`. Los routers parsean `req → DTO`, llaman al controller, y escriben `DTO → res`. Nada más.
8. **All errors are declared in `errorFactory.ts`. Errors are generic, not domain-specific.** Use `ValidationError`, `NotFoundError`, `DuplicatedResourceError`, `ForbiddenError` with a descriptive `message`. Never create `InitiativeNotFoundError` or `InvalidCategoryError` style classes.
9. **`PaginatedResult<T>` has no `total` field.** COUNT queries are expensive. Do not add `total` to paginated responses.
10. **Interfaces are never embedded in class or repository files.** Every interface and every DTO lives in its own dedicated file. `{Slice}Dto.ts` collects all DTOs for the slice. `I{Slice}Repository.ts` is always a separate file from the entity.
11. **Two mappers per slice.** Infrastructure mapper: Mongo document (`{Slice}Model`, declared inline) ↔ domain entity. Application mapper: domain entity → ResponseDto. The `{Slice}Model` interface lives inside the infrastructure mapper — nowhere else.
12. **Routers son funciones factory con inyección explícita.** `create{Slice}Router(ctrl: {Slice}Controller): Router` crea y devuelve el Express Router. El controller es un parámetro **requerido** — no hay parámetro por defecto ni default export. Sin instanciación de use cases, adapters ni conexión Mongo en el router.
13. **No `any` in TypeScript.** Use `unknown` with a type guard if the shape is truly unknown.
14. **Fixtures over inline data.** All test data goes through `tests/fixtures/`.
15. **Specs are contracts.** If an endpoint changes, `docs/openapi.yaml` is updated in the same commit.
16. **No secrets in code.** All configuration is read from environment variables (`.env`, see `.env.sample`).
17. **TBD sections are blockers.** If a section is marked TBD and your task depends on it, stop and ask — do not infer or assume.
18. **The closed category taxonomy is immutable in v1.** The labeling model may only assign values from `PROJECT.md` sección 5 — never invent new categories.
19. **No LLM call in the request path.** Claude API calls (simplification, labeling) run only in the batch ingestion job, never synchronously from a visitor or editor HTTP request (`PROJECT.md` NFR-01/NFR-02).
20. **Never use TypeScript path aliases in source files.** Do not use `@domain/*`, `@application/*`, or `@shared/*` in any `import` statement inside `src/`. `tsc` resolves these aliases for type checking but does **not** rewrite them in the compiled output — the `dist/` JS files keep the alias as-is, causing `Cannot find module '@domain/...'` errors at runtime. Always use relative paths (e.g. `../../domain/initiatives/IInitiativeRepository`). Path aliases are permitted only inside `src/tests/` where `ts-jest` resolves them at test time.
