import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { rejectUnservableMcpRequest } from "./requestGuard.js";
import type { Request, Response } from "express";
import { registerEstimateTools } from "./tools/estimates.js";
import { registerPresentationTools } from "./tools/presentations.js";
import { registerSettingsTools } from "./tools/settings.js";
import { registerVCardTools } from "./tools/vcards.js";
import { registerDeckTools } from "./tools/decks.js";
import { createAuditLog } from "../lib/mcp-storage.js";

function buildMcpServer(tokenId: string, tokenPrefix: string, ip: string): McpServer {
  const server = new McpServer({
    name: "skale-club",
    version: "1.0.0",
  });

  const audit = createAuditLog;
  registerEstimateTools(server, audit, tokenId, tokenPrefix, ip);
  registerPresentationTools(server, audit, tokenId, tokenPrefix, ip);
  registerSettingsTools(server, audit, tokenId, tokenPrefix, ip);
  registerVCardTools(server, audit, tokenId, tokenPrefix, ip);
  registerDeckTools(server, audit, tokenId, tokenPrefix, ip);

  return server;
}

export async function handleMcpRequest(req: Request, res: Response, tokenId: string, tokenPrefix: string) {
  const rejected = rejectUnservableMcpRequest(req.method, req.headers.accept);
  if (rejected) {
    res.status(rejected.status).set(rejected.headers).json(rejected.body);
    return;
  }

  // `req.ip` honours the configured trust-proxy depth; the leftmost
  // X-Forwarded-For entry is caller-supplied (see server/lib/turnstile.ts).
  const ip = req.ip ?? req.socket.remoteAddress ?? "";

  const mcpServer = buildMcpServer(tokenId, tokenPrefix, ip);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });

  res.on("close", () => {
    transport.close();
    mcpServer.close();
  });

  await mcpServer.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
