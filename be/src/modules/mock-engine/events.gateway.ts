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
  namespace: '/logs',
})
export class EventsGateway {
  @WebSocketServer()
  private server: Server;

  @SubscribeMessage('join-project')
  async joinProject(
    @ConnectedSocket() socket: Socket,
    @MessageBody('projectId') projectId: string,
  ) {
    await socket.join(this.getProjectRoom(projectId));
    return { event: 'project-joined', data: { projectId } };
  }

  pushLog(projectId: string, log: Record<string, unknown>) {
    this.server.to(this.getProjectRoom(projectId)).emit('request-log', log);
  }

  private getProjectRoom(projectId: string) {
    return `project:${projectId}`;
  }
}
