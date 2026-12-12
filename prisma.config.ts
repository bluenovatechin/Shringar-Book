import { defineConfig } from "prisma/config";

// DATABASE_URL is supplied via environment variables (.env.local locally, Vercel env in production).
// Schema changes (`prisma db push`) use the direct (unpooled) connection when available.
export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || "",
  },
});
