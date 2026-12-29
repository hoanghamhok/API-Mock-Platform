import { JwtService } from '@nestjs/jwt';
import { OnGatewayInit, WebSocketServer } from '@nestjs/websockets';
import { Namespace, Socket } from 'socket.io';
import { ProjectAccessService } from './project-access.service';

/** A Socket.IO namespace where signed-in members join the room of a project they belong to. */
export abstract class ProjectRoomGateway implements OnGatewayInit {
  @WebSocketServer()
  private namespace: Namespace;

  constructor(
    private readonly jwt: JwtService,
    private readonly access: ProjectAccessService,
  ) {}

  afterInit(namespace: Namespace) {
    namespace.use((socket, next) => {
      try {
        const token = String(socket.handshake.auth?.token);
        const { sub, exp } = this.jwt.verify<{ sub: string; exp: number }>(token);
        socket.data.userId = sub;
        // The browser reconnects with a new token and joins again, which checks the membership
        // again. Without this, someone removed from a workspace would go on receiving its logs.
        const timer = setTimeout(() => socket.conn.close(), exp * 1000 - Date.now());
        socket.once('disconnect', () => clearTimeout(timer));
        next();
      } catch {
        next(new Error('unauthorized'));
      }
    });
  }

  protected async joinRoom(socket: Socket, projectId: unknown): Promise<boolean> {
    try {
      await this.access.requireRole(socket.data.userId, projectId);
    } catch {
      return false;
    }
    await socket.join(this.roomOf(String(projectId)));
    return true;
  }

  protected emitToProject(projectId: string, event: string, payload: Record<string, unknown>) {
    this.namespace.to(this.roomOf(projectId)).emit(event, payload);
  }

  private roomOf(projectId: string) {
    return `project:${projectId}`;
  }
}
