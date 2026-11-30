// Server-only entry point for the nutrition code (see nutrition-core.ts).
// Importing this from a browser component fails the build, so USDA_API_KEY
// stays on the server.
import "server-only";

export * from "./nutrition-core";
