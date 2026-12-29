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
  namespace: '/ai',
})
export class AiGateway extends ProjectRoomGateway {
  constructor(jwt: JwtService, access: ProjectAccessService) {
    super(jwt, access);
  }

  @SubscribeMessage('project.join')
  async joinProject(
    @ConnectedSocket() socket: Socket,
    @MessageBody('projectId') projectId: string,
  ) {
    const joined = await this.joinRoom(socket, projectId);
    return { event: joined ? 'project.joined' : 'project.denied', data: { projectId } };
  }

  emitTestsGenerated(projectId: string, payload: Record<string, unknown>) {
    this.emitToProject(projectId, 'tests-generated', payload);
  }
}
