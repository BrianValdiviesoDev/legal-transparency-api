// Fallback values for unit tests that spin up server() but never hit the DB.
// Uses ??= so Docker / CI env vars (e.g. POSTGRES_HOST=postgres) are never overridden.
