/** Origins that may use the management API and the WebSockets. */
export function corsOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  return (env.CORS_ORIGINS || env.FRONTEND_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/** For `@WebSocketGateway`. A decorator runs before .env is loaded, so the list is read later. */
export const gatewayCors = {
  origin: (_origin: unknown, callback: (error: Error | null, origins: string[]) => void) =>
    callback(null, corsOrigins()),
  credentials: true,
};
