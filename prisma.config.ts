import { defineConfig } from "prisma/config";

// DATABASE_URL is supplied via environment variables.
// Schema datasource handles the connection string directly via env("DATABASE_URL").
export default defineConfig({
  schema: "prisma/schema.prisma",
});
