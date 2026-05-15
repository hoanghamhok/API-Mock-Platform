import {
  ForbiddenException as NestForbiddenException,
  NotFoundException as NestNotFoundException,
} from '@nestjs/common';

export class AppNotFoundException extends NestNotFoundException {
  constructor(resource: string, id?: string) {
    super({
      code: 'NOT_FOUND',
      message: id ? `${resource} ${id} was not found` : `${resource} was not found`,
    });
  }
}

export class AppForbiddenException extends NestForbiddenException {
  constructor(message = 'You do not have permission to perform this action') {
    super({
      code: 'FORBIDDEN',
      message,
    });
  }
}
