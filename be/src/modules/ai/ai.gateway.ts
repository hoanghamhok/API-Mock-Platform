import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

const corsOrigins = (process.env.CORS_ORIGINS ?? process.env.FRONTEND_URL ?? 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

@WebSocketGateway({
  cors: {
    origin: corsOrigins,
    credentials: true,
  },
  namespace: '/ai',
})
export class AiGateway {
  @WebSocketServer()
  private server: Server;

  @SubscribeMessage('project.join')
  async joinProject(
    @ConnectedSocket() socket: Socket,
    @MessageBody('projectId') projectId: string,
  ) {
    await socket.join(this.getProjectRoom(projectId));
    return { event: 'project.joined', data: { projectId } };
  }

  emitTestsGenerated(projectId: string, payload: Record<string, unknown>) {
    this.server.to(this.getProjectRoom(projectId)).emit('tests-generated', payload);
  }

  private getProjectRoom(projectId: string) {
    return `project:${projectId}`;
  }
}
