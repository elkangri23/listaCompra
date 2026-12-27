/**
 * Tests del caso de uso LogoutTokens (Fase 1: revocación de refresh tokens).
 * El logout incrementa tokenVersion del usuario; a partir de ahí el refresh
 * token anterior (misma versión vieja) deja de renovar.
 */

import { LogoutTokens } from '../../../../../src/application/use-cases/auth/LogoutTokens';
import { RefreshTokens } from '../../../../../src/application/use-cases/auth/RefreshTokens';
import type { ITokenService } from '../../../../../src/application/ports/auth/ITokenService';
import type { IUsuarioRepository } from '../../../../../src/application/ports/repositories/IUsuarioRepository';
import { Usuario } from '../../../../../src/domain/entities/Usuario';
import { Email } from '../../../../../src/domain/value-objects/Email';
import { success, failure } from '../../../../../src/shared/result';
import { UnauthorizedError } from '../../../../../src/application/errors/UnauthorizedError';
import { NotFoundError } from '../../../../../src/application/errors/NotFoundError';

describe('LogoutTokens', () => {
  let logoutTokens: LogoutTokens;
  let usuarioRepository: jest.Mocked<IUsuarioRepository>;
  let usuario: Usuario;

  const buildUsuario = (): Usuario => {
    const emailResult = Email.create('ana@example.com');
    if (emailResult.isFailure) throw new Error('Email de prueba inválido');
    const userResult = Usuario.create({
      id: 'user-1',
      email: emailResult.value,
      password: 'hashed-password-123456',
      nombre: 'Ana',
      apellidos: 'Pérez',
      emailVerificado: true,
    });
    if (userResult.isFailure) throw new Error('Usuario de prueba inválido');
    return userResult.value;
  };

  beforeEach(() => {
    usuarioRepository = {
      findById: jest.fn(),
      update: jest.fn(),
    } as any;
    usuario = buildUsuario();
    usuarioRepository.findById.mockResolvedValue(success(usuario));
    usuarioRepository.update.mockImplementation(async (u: Usuario) => success(u));
    logoutTokens = new LogoutTokens(usuarioRepository);
  });

  it('incrementa tokenVersion y persiste el usuario', async () => {
    const result = await logoutTokens.execute(usuario.id);

    expect(result.isSuccess).toBe(true);
    expect(usuario.tokenVersion).toBe(1);
    expect(usuarioRepository.update).toHaveBeenCalledTimes(1);
    expect(usuarioRepository.update.mock.calls[0]?.[0].tokenVersion).toBe(1);
  });

  it('rechaza la operación si el usuario no existe', async () => {
    usuarioRepository.findById.mockResolvedValue(success(null));

    const result = await logoutTokens.execute('no-existe');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(NotFoundError);
    }
    expect(usuarioRepository.update).not.toHaveBeenCalled();
  });

  it('propaga el fallo de persistencia', async () => {
    usuarioRepository.update.mockResolvedValue(failure(new Error('DB caída')));

    const result = await logoutTokens.execute(usuario.id);

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error.message).toBe('DB caída');
    }
  });

  it('tras el logout, un refresh antes válido es rechazado con 401', async () => {
    const tokenService = {
      verifyRefreshToken: jest.fn().mockResolvedValue(
        success({
          userId: usuario.id,
          email: 'ana@example.com',
          role: 'USUARIO',
          tokenVersion: 0,
        })
      ),
      generateTokenPair: jest.fn().mockResolvedValue(
        success({ accessToken: 'nuevo-access', refreshToken: 'nuevo-refresh' })
      ),
    } as unknown as jest.Mocked<ITokenService>;
    const refreshTokens = new RefreshTokens(tokenService, usuarioRepository);

    // Antes del logout el refresh viejo (versión 0) renueva.
    const before = await refreshTokens.execute('viejo-refresh-token');
    expect(before.isSuccess).toBe(true);
    tokenService.generateTokenPair.mockClear();

    await logoutTokens.execute(usuario.id);

    // Después del logout el usuario queda en versión 1 y el refresh viejo no.
    const after = await refreshTokens.execute('viejo-refresh-token');
    expect(after.isFailure).toBe(true);
    if (after.isFailure) {
      expect(after.error).toBeInstanceOf(UnauthorizedError);
      expect(after.error.message).toBe('Refresh token inválido o expirado');
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });
});
