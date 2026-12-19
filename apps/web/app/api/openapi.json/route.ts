/** OpenAPI 3.1 document of the public API (docs/specs/002-openapi). No DB; built once. */
import { openApiDocument } from "@/entities/price";

export const dynamic = "force-static";

export const GET = () => Response.json(openApiDocument());
