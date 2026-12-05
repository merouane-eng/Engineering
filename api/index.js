import { app, initDatabase } from "../server/server.js";

let databaseReady;

export default async function handler(req, res) {
  try {
    databaseReady ||= initDatabase();
    await databaseReady;
  } catch (error) {
    console.error("[API] Database initialization failed:", error);
    return res.status(503).json({
      error: "Base de données Engineering temporairement indisponible.",
      code: "ENGINEERING_DATABASE_UNAVAILABLE"
    });
  }
  return app(req, res);
}
