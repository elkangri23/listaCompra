/**
 * Tests unitarios para authMiddleware (Fase 1):
 * - createAuthMiddleware carga al usuario y rechaza si no existe, está inactivo
 *   o su tokenVersion no coincide con la del token.
 * - Puebla req.user con activo/emailVerificado (que roleMiddleware consume).
 * - createOptionalAuthMiddleware trata un token revocado como no autenticado.
 */

import type { Request, Response, NextFunction } from 'express';
import {
  createAuthMiddleware,
  createOptionalAuthMiddleware,
} from '../../../../../src/infrastructure/http/middlewares/authMiddleware';
import { requireAdmin, requireRole } from '../../../../../src/infrastructure/http/middlewares/roleMiddleware';
import type { ITokenService, TokenPayload } from '../../../../../src/application/ports/auth/ITokenService';
import type { IUsuarioRepository } from '../../../../../src/application/ports/repositories/IUsuarioRepository';
import { Usuario, RolUsuario } from '../../../../../src/domain/entities/Usuario';
import { Email } from '../../../../../src/domain/value-objects/Email';
import { success, failure } from '../../../../../src/shared/result';

const makeUsuario = (overrides: Partial<{
  id: string;
  emailVerificado: boolean;
  activo: boolean;
  tokenVersion: number;
  rol: RolUsuario;
}> = {}): Usuario => {
  const emailResult = Email.create('ana@example.com');
  if (emailResult.isFailure) throw new Error('Email de prueba inválido');
  return Usuario.reconstruct({
    id: overrides.id ?? 'u1',
    email: emailResult.value,
    password: 'hashed-password-123456',
    nombre: 'Ana',
    apellidos: 'Pérez',
    rol: overrides.rol ?? RolUsuario.USUARIO,
    activo: overrides.activo ?? true,
    emailVerificado: overrides.emailVerificado ?? true,
    tokenVersion: overrides.tokenVersion ?? 2,
  });
};

const basePayload: TokenPayload = {
  userId: 'u1',
  email: 'ana@example.com',
  role: RolUsuario.USUARIO,
  tokenVersion: 2,
  iat: 100,
  exp: 200,
};

const makeReq = (authorization?: string) =>
  ({
    headers: authorization ? { authorization } : {},
    path: '/test',
    method: 'GET',
    ip: '127.0.0.1',
    get: jest.fn().mockReturnValue('UA'),
    params: {},
    body: {},
  }) as unknown as Request;

const makeRes = () => {
  const res: any = { statusCode: 0, body: undefined };
  res.status = jest.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((body: unknown) => {
    res.body = body;
    return res;
  });
  return res as Response & { statusCode: number; body: any };
};

function setup() {
  const tokenService = {
    extractTokenFromHeader: jest.fn((header: string) => {
      const parts = header.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer' && parts[1]) {
        return success(parts[1]);
      }
      return failure(new Error('Formato de header de autorización inválido'));
    }),
    verifyAccessToken: jest.fn(),
  } as unknown as jest.Mocked<ITokenService>;

  const usuarioRepository = {
    findById: jest.fn(),
  } as unknown as jest.Mocked<IUsuarioRepository>;

  return { tokenService, usuarioRepository };
}

describe('createAuthMiddleware', () => {
  const run = async (deps: ReturnType<typeof setup>, req: Request) => {
    const middleware = createAuthMiddleware({
      tokenService: deps.tokenService,
      usuarioRepository: deps.usuarioRepository,
    });
    const res = makeRes();
    const next = jest.fn() as jest.MockedFunction<NextFunction>;
    await middleware(req, res, next);
    return { res, next };
  };

  it('devuelve 401 sin header Authorization', async () => {
    const deps = setup();
    const { res, next } = await run(deps, makeReq());

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('devuelve 401 si el header no tiene el formato Bearer', async () => {
    const deps = setup();
    const { res, next } = await run(deps, makeReq('Token sin-bearer'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(deps.tokenService.verifyAccessToken).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('devuelve 401 si verifyAccessToken falla', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(failure(new Error('Token de acceso expirado')));

    const { res, next } = await run(deps, makeReq('Bearer token-malo'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(deps.usuarioRepository.findById).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it('devuelve 401 si el usuario no existe', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success(basePayload));
    deps.usuarioRepository.findById.mockResolvedValue(success(null));

    const { res, next } = await run(deps, makeReq('Bearer token-valido'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('devuelve 401 si la búsqueda del usuario falla', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success(basePayload));
    deps.usuarioRepository.findById.mockResolvedValue(failure(new Error('DB caída')));

    const { res, next } = await run(deps, makeReq('Bearer token-valido'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('devuelve 401 si la cuenta está desactivada', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success(basePayload));
    deps.usuarioRepository.findById.mockResolvedValue(success(makeUsuario({ activo: false })));

    const { res, next } = await run(deps, makeReq('Bearer token-valido'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('devuelve 401 si tokenVersion del token no coincide con la del usuario', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success({ ...basePayload, tokenVersion: 1 }));
    deps.usuarioRepository.findById.mockResolvedValue(success(makeUsuario({ tokenVersion: 2 })));

    const { res, next } = await run(deps, makeReq('Bearer token-valido'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('devuelve 401 si el payload no trae tokenVersion', async () => {
    const deps = setup();
    const { tokenVersion: _v, ...sinVersion } = basePayload;
    deps.tokenService.verifyAccessToken.mockResolvedValue(success(sinVersion as TokenPayload));
    deps.usuarioRepository.findById.mockResolvedValue(success(makeUsuario({ tokenVersion: 0 })));

    const { res, next } = await run(deps, makeReq('Bearer token-viejo'));

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it('token válido con usuario activo y versión coincidente puebla req.user y llama next', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success(basePayload));
    deps.usuarioRepository.findById.mockResolvedValue(
      success(makeUsuario({ emailVerificado: true, tokenVersion: 2 }))
    );
    const req = makeReq('Bearer token-valido');

    const { next } = await run(deps, req);

    expect(deps.usuarioRepository.findById).toHaveBeenCalledWith('u1');
    expect(next).toHaveBeenCalledTimes(1);
    expect((req as any).user).toMatchObject({
      id: 'u1',
      userId: 'u1',
      email: 'ana@example.com',
      rol: RolUsuario.USUARIO,
      role: RolUsuario.USUARIO,
      activo: true,
      emailVerificado: true,
      tokenIssuedAt: 100,
      tokenExpiry: 200,
    });
  });

  it('los campos activo/emailVerificado que puebla authMiddleware hacen reaccionar a roleMiddleware', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success({ ...basePayload, role: RolUsuario.ADMIN }));
    deps.usuarioRepository.findById.mockResolvedValue(
      success(makeUsuario({ rol: RolUsuario.ADMIN, emailVerificado: false, tokenVersion: 2 }))
    );
    const req = makeReq('Bearer token-admin');
    const { res: resAuth, next: nextAuth } = await run(deps, req);
    expect(nextAuth).toHaveBeenCalledTimes(1);

    // requireAdmin debe rechazar por emailVerificado=false (antes nunca se poblaba)
    const resAdmin = makeRes();
    const nextAdmin = jest.fn();
    requireAdmin(req, resAdmin, nextAdmin);
    expect(resAdmin.status).toHaveBeenCalledWith(403);
    expect(resAdmin.body).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
    expect(nextAdmin).not.toHaveBeenCalled();
    expect(resAuth.status).not.toHaveBeenCalledWith(403);
  });

  it('requireRole rechaza con 403 si req.user.activo es false (defensa en profundidad)', () => {
    const req = makeReq() as any;
    req.user = {
      id: 'u1',
      email: 'ana@example.com',
      rol: RolUsuario.USUARIO,
      activo: false,
      emailVerificado: true,
    };
    const res = makeRes();
    const next = jest.fn();
    requireRole([RolUsuario.USUARIO])(req, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.body).toMatchObject({ code: 'INACTIVE_USER' });
    expect(next).not.toHaveBeenCalled();
  });
});

describe('createOptionalAuthMiddleware', () => {
  const run = async (deps: ReturnType<typeof setup>, req: Request) => {
    const middleware = createOptionalAuthMiddleware({
      tokenService: deps.tokenService,
      usuarioRepository: deps.usuarioRepository,
    });
    const res = makeRes();
    const next = jest.fn() as jest.MockedFunction<NextFunction>;
    await middleware(req, res, next);
    return { res, next };
  };

  it('sin header continúa sin usuario', async () => {
    const deps = setup();
    const req = makeReq();

    const { next } = await run(deps, req);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as any).user).toBeUndefined();
    expect(deps.usuarioRepository.findById).not.toHaveBeenCalled();
  });

  it('token válido con usuario coincidente puebla req.user', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success(basePayload));
    deps.usuarioRepository.findById.mockResolvedValue(
      success(makeUsuario({ emailVerificado: true, tokenVersion: 2 }))
    );
    const req = makeReq('Bearer token-valido');

    const { next } = await run(deps, req);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as any).user).toMatchObject({
      id: 'u1',
      userId: 'u1',
      email: 'ana@example.com',
      rol: RolUsuario.USUARIO,
      activo: true,
      emailVerificado: true,
    });
  });

  it('token revocado (versión distinta) continúa sin req.user', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success({ ...basePayload, tokenVersion: 1 }));
    deps.usuarioRepository.findById.mockResolvedValue(
      success(makeUsuario({ tokenVersion: 2 }))
    );
    const req = makeReq('Bearer token-revocado');

    const { next } = await run(deps, req);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as any).user).toBeUndefined();
  });

  it('usuario desactivado o inexistente continúa sin req.user', async () => {
    const deps = setup();
    deps.tokenService.verifyAccessToken.mockResolvedValue(success(basePayload));
    deps.usuarioRepository.findById.mockResolvedValue(
      success(makeUsuario({ activo: false, tokenVersion: 2 }))
    );
    const req = makeReq('Bearer token-inactivo');

    const { next } = await run(deps, req);

    expect(next).toHaveBeenCalledTimes(1);
    expect((req as any).user).toBeUndefined();
  });
});
