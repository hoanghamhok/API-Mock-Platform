import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Socket } from 'socket.io';
import { gatewayCors } from '../../config/cors-origins';
import { ProjectAccessService } from '../access/project-access.service';
import { ProjectRoomGateway } from '../access/project-room.gateway';

@WebSocketGateway({
  cors: gatewayCors,
  namespace: '/logs',
})
export class EventsGateway extends ProjectRoomGateway {
  constructor(jwt: JwtService, access: ProjectAccessService) {
    super(jwt, access);
  }

  @SubscribeMessage('join-project')
  async joinProject(
    @ConnectedSocket() socket: Socket,
    @MessageBody('projectId') projectId: string,
  ) {
    const joined = await this.joinRoom(socket, projectId);
    return { event: joined ? 'project-joined' : 'join-denied', data: { projectId } };
  }

  pushLog(projectId: string, log: Record<string, unknown>) {
    this.emitToProject(projectId, 'request-log', log);
  }
}
