import { Router, Request, Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { apiKeyService } from '../services/apiKeyService';
import { rateLimited } from '../middleware/apiKey';
import { buildMcpServer } from '../mcp/server';

export const mcpRouter = Router();

function headerKey(req: Request): string | null {
  const h = req.header('x-api-key');
  if (h && h.trim()) return h.trim();
  const auth = req.header('authorization');
  const m = auth ? /^Bearer\s+(.+)$/i.exec(auth.trim()) : null;
  return m ? m[1].trim() : null;
}

function rpcError(res: Response, status: number, code: number, message: string) {
  return res.status(status).json({ jsonrpc: '2.0', error: { code, message }, id: null });
}

async function handle(req: Request, res: Response) {
  try {
    const key = (req.params.key as string | undefined) || headerKey(req);
    const auth = key ? await apiKeyService.authenticate(key) : null;
    if (!key || !auth) return rpcError(res, 401, -32001, 'Clave de API no válida');
    if (rateLimited(auth.keyId)) return rpcError(res, 429, -32002, 'Límite de peticiones superado');

    const server = buildMcpServer(auth.userId);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
    res.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[mcp] error:', err);
    if (!res.headersSent) rpcError(res, 500, -32603, 'Error interno');
  }
}

const notAllowed = (_req: Request, res: Response) => {
  res.set('Allow', 'POST');
  rpcError(res, 405, -32000, 'Method not allowed (servidor sin estado: usa POST)');
};

mcpRouter.post('/', handle);
mcpRouter.post('/:key', handle);
mcpRouter.all('/', notAllowed);
mcpRouter.all('/:key', notAllowed);
