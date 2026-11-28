import 'reflect-metadata';
import { METHOD_METADATA } from '@nestjs/common/constants';
import { ApplicationsController } from './applications/applications.controller';
import { AuthController } from './auth/auth.controller';
import { ProjectsController } from './projects/projects.controller';
import { ServersController } from './servers/servers.controller';
import { TeamsController } from './teams/teams.controller';
import { UsersController } from './users/users.controller';

describe('REST API route coverage', () => {
  it('exposes at least the 20 routes required by the project brief', () => {
    const controllers = [
      ApplicationsController,
      AuthController,
      ProjectsController,
      ServersController,
      TeamsController,
      UsersController,
    ];

    const routeCount = controllers.reduce((count, controller) => {
      const prototype = controller.prototype as object;
      return (
        count +
        Object.getOwnPropertyNames(prototype).filter((methodName) => {
          const handler = Reflect.get(prototype, methodName);
          return (
            methodName !== 'constructor' &&
            typeof handler === 'function' &&
            Reflect.getMetadata(METHOD_METADATA, handler) !== undefined
          );
        }).length
      );
    }, 0);

    expect(routeCount).toBeGreaterThanOrEqual(20);
  });
});
