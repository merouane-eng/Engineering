// Point d'entrée Cloudflare Workers (essai d'hébergement en parallèle de Vercel).
// Réutilise exactement le même handler que la fonction Vercel (api/index.js).
import { createServer } from "node:http";
import { httpServerHandler } from "cloudflare:node";
import handler from "../api/index.js";

const PORT = 8787;
createServer((req, res) => handler(req, res)).listen(PORT);

export default httpServerHandler({ port: PORT });
