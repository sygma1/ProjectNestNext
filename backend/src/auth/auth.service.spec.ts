import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Role, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let usersService: { findByEmail: jest.Mock; create: jest.Mock };
  let jwtService: { signAsync: jest.Mock };

  beforeEach(() => {
    usersService = {
      findByEmail: jest.fn(),
      create: jest.fn(),
    };
    jwtService = { signAsync: jest.fn().mockResolvedValue('signed-token') };
    service = new AuthService(
      usersService as unknown as UsersService,
      jwtService as unknown as JwtService,
    );
  });

  it('registers new accounts with the Viewer role', async () => {
    const user: User = {
      id: 'user-1',
      email: 'viewer@example.com',
      password: 'hashed-password',
      role: Role.Viewer,
      displayName: null,
      teamId: null,
    };
    usersService.findByEmail.mockResolvedValue(null);
    usersService.create.mockResolvedValue(user);

    await expect(
      service.register('viewer@example.com', 'long-password'),
    ).resolves.toEqual({
      id: user.id,
      email: user.email,
      role: Role.Viewer,
      teamId: null,
    });
    expect(usersService.create).toHaveBeenCalledWith(
      'viewer@example.com',
      'long-password',
      Role.Viewer,
    );
  });

  it('issues a JWT only for a matching password', async () => {
    const user: User = {
      id: 'user-1',
      email: 'viewer@example.com',
      password: await bcrypt.hash('correct-password', 4),
      role: Role.Viewer,
      displayName: null,
      teamId: null,
    };
    usersService.findByEmail.mockResolvedValue(user);

    await expect(
      service.login(user.email, 'correct-password'),
    ).resolves.toEqual({
      accessToken: 'signed-token',
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        teamId: user.teamId,
      },
    });
    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: user.id,
      email: user.email,
      role: user.role,
    });

    await expect(
      service.login(user.email, 'wrong-password'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
