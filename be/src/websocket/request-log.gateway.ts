import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

@WebSocketGateway({
  cors: {
    origin: process.env.FRONTEND_URL ?? 'http://localhost:5173',
    credentials: true,
  },
  namespace: 'request-logs',
})
export class RequestLogGateway {
  @WebSocketServer()
  private server: Server;

  emitRequestLog(projectId: string, payload: Record<string, unknown>) {
    this.server.to(`project:${projectId}`).emit('request.log.created', payload);
  }

  @SubscribeMessage('project.join')
  async joinProject(
    @ConnectedSocket() socket: Socket,
    @MessageBody('projectId') projectId: string,
  ) {
    await socket.join(`project:${projectId}`);
    return { event: 'project.joined', data: { projectId } };
  }
}
