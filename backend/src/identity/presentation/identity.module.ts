import {
  ArgumentsHost,
  BadRequestException,
  Body,
  Catch,
  Controller,
  Delete,
  ExceptionFilter,
  Get,
  Headers,
  HttpCode,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import type { Response } from 'express';
import jwt from 'jsonwebtoken';
import {
  choice,
  object,
  string,
  uuid,
  uuidPattern,
} from '../../shared/presentation/input';
import { AccessError, requireRole, Sessions } from '../application/sessions';
import { checkPassword, hashPassword } from '../infrastructure/passwords';
import { PostgresAccounts } from '../infrastructure/postgres-accounts';

const roles = ['administrator', 'evaluator', 'consultant'] as const;
const claimsScope = { issuer: 'iso-guia-29110', audience: 'iso-guia-web' };

function signingKey() {
  const key = process.env.JWT_SECRET;
  if (!key || Buffer.byteLength(key) < 32)
    throw new Error('JWT_SECRET must contain at least 32 bytes.');
  return key;
}

@Catch(AccessError)
class AccessFilter implements ExceptionFilter<AccessError> {
  catch(error: AccessError, host: ArgumentsHost) {
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(error.status)
      .json({ message: error.message });
  }
}

@Controller('api')
class IdentityController {
  constructor(
    private readonly sessions: Sessions,
    private readonly accounts: PostgresAccounts,
  ) {}

  @Post('session')
  @HttpCode(200)
  login(@Body() raw: unknown) {
    const body = object(raw);
    const email = string(body.email);
    if (typeof body.password !== 'string' || body.password.length > 256)
      throw new BadRequestException('Contraseña inválida');
    return this.sessions.login(email, body.password);
  }

  @Get('session')
  async me(@Headers('authorization') authorization?: string) {
    return (await this.sessions.authenticate(authorization)).actor;
  }

  @Delete('session')
  @HttpCode(204)
  async logout(@Headers('authorization') authorization?: string) {
    await this.sessions.logout(await this.sessions.authenticate(authorization));
  }

  @Get('users')
  async users(@Headers('authorization') authorization?: string) {
    requireRole(
      (await this.sessions.authenticate(authorization)).actor,
      'administrator',
      'evaluator',
    );
    return this.accounts.list();
  }

  @Post('users')
  async create(
    @Body() raw: unknown,
    @Headers('authorization') authorization?: string,
  ) {
    requireRole(
      (await this.sessions.authenticate(authorization)).actor,
      'administrator',
    );
    const body = object(raw);
    const email = string(body.email).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new BadRequestException('Correo inválido');
    const password = body.password;
    if (
      typeof password !== 'string' ||
      password.length < 12 ||
      password.length > 256
    )
      throw new BadRequestException(
        'La contraseña debe tener entre 12 y 256 caracteres',
      );
    return this.accounts.create(
      string(body.name),
      email,
      choice(body.role, roles),
      await hashPassword(password),
    );
  }

  @Patch('users/:id')
  async update(
    @Param('id') id: string,
    @Body() raw: unknown,
    @Headers('authorization') authorization?: string,
  ) {
    const { actor } = await this.sessions.authenticate(authorization);
    requireRole(actor, 'administrator');
    if (actor.id === id)
      throw new BadRequestException('No se puede cambiar el rol propio');
    const result = await this.accounts.changeRole(
      uuid(id),
      choice(object(raw).role, roles),
    );
    if (!result) throw new NotFoundException();
    return result;
  }

  @Delete('users/:id')
  @HttpCode(204)
  async deactivate(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    const { actor } = await this.sessions.authenticate(authorization);
    requireRole(actor, 'administrator');
    if (actor.id === id)
      throw new BadRequestException('No se puede desactivar la cuenta propia');
    await this.accounts.deactivate(uuid(id));
  }
}

@Module({
  controllers: [IdentityController],
  providers: [
    PostgresAccounts,
    { provide: APP_FILTER, useClass: AccessFilter },
    {
      provide: Sessions,
      inject: [PostgresAccounts],
      useFactory: (accounts: PostgresAccounts) =>
        new Sessions(
          accounts,
          {
            encode: (claims) =>
              jwt.sign(claims, signingKey(), {
                algorithm: 'HS256',
                ...claimsScope,
              }),
            decode: (token) => {
              const claims = jwt.verify(token, signingKey(), {
                algorithms: ['HS256'],
                ...claimsScope,
              });
              if (
                typeof claims === 'string' ||
                typeof claims.sid !== 'string' ||
                typeof claims.sub !== 'string' ||
                !uuidPattern.test(claims.sid) ||
                !uuidPattern.test(claims.sub) ||
                typeof claims.exp !== 'number'
              ) {
                throw new AccessError(401);
              }
              return { sid: claims.sid, sub: claims.sub };
            },
          },
          checkPassword,
        ),
    },
  ],
  exports: [Sessions],
})
export class IdentityModule {}
