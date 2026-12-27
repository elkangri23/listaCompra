import { RefreshTokens } from '../../../../../src/application/use-cases/auth/RefreshTokens';
import type { ITokenService } from '../../../../../src/application/ports/auth/ITokenService';
import type { IUsuarioRepository } from '../../../../../src/application/ports/repositories/IUsuarioRepository';
import { success, failure } from '../../../../../src/shared/result';
import { UnauthorizedError } from '../../../../../src/application/errors/UnauthorizedError';
import { Usuario, RolUsuario } from '../../../../../src/domain/entities/Usuario';
import { Email } from '../../../../../src/domain/value-objects/Email';

describe('RefreshTokens', () => {
  let refreshTokens: RefreshTokens;
  let tokenService: jest.Mocked<ITokenService>;
  let usuarioRepository: jest.Mocked<IUsuarioRepository>;
  let usuario: Usuario;

  const stalePayload = {
    userId: 'user-1',
    email: 'viejo@example.com',
    role: RolUsuario.USUARIO,
    tokenVersion: 0,
  };
  const newPair = { accessToken: 'new-access-token', refreshToken: 'new-refresh-token' };

  const buildUsuario = (emailVerificado = true): Usuario => {
    const emailResult = Email.create('actual@example.com');
    if (emailResult.isFailure) throw new Error('Email de prueba inválido');
    const userResult = Usuario.create({
      id: 'user-1',
      email: emailResult.value,
      password: 'hashed-password-123456',
      nombre: 'Ana',
      apellidos: 'Pérez',
      rol: RolUsuario.ADMIN,
      emailVerificado,
    });
    if (userResult.isFailure) throw new Error('Usuario de prueba inválido');
    return userResult.value;
  };

  beforeEach(() => {
    tokenService = {
      generateAccessToken: jest.fn(),
      generateRefreshToken: jest.fn(),
      generateTokenPair: jest.fn(),
      verifyAccessToken: jest.fn(),
      verifyRefreshToken: jest.fn(),
    } as any;

    usuarioRepository = {
      findById: jest.fn(),
    } as any;

    usuario = buildUsuario();
    usuarioRepository.findById.mockResolvedValue(success(usuario));

    refreshTokens = new RefreshTokens(tokenService, usuarioRepository);
  });

  it('renueva el par de tokens con un refresh token válido', async () => {
    tokenService.verifyRefreshToken.mockResolvedValue(success(stalePayload));
    tokenService.generateTokenPair.mockResolvedValue(success(newPair));

    const result = await refreshTokens.execute('old-refresh-token');

    expect(result.isSuccess).toBe(true);
    if (result.isSuccess) {
      expect(result.value.tokens).toEqual(newPair);
    }
    expect(tokenService.verifyRefreshToken).toHaveBeenCalledWith('old-refresh-token');
    // El par nuevo se construye desde el registro actual del usuario, no
    // desde los claims del refresh token viejo.
    expect(tokenService.generateTokenPair).toHaveBeenCalledWith({
      userId: usuario.id,
      email: 'actual@example.com',
      role: RolUsuario.ADMIN,
      tokenVersion: usuario.tokenVersion,
    });
  });

  it('rechaza un refresh token inválido con 401 genérico', async () => {
    tokenService.verifyRefreshToken.mockResolvedValue(failure(new Error('Token de refresh inválido')));

    const result = await refreshTokens.execute('token-malo');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
      expect(result.error.message).toBe('Refresh token inválido o expirado');
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });

  it('rechaza un refresh token expirado con 401 genérico', async () => {
    tokenService.verifyRefreshToken.mockResolvedValue(failure(new Error('Token de refresh expirado')));

    const result = await refreshTokens.execute('token-caducado');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });

  it('rechaza un refresh token vacío sin llamar al servicio', async () => {
    const result = await refreshTokens.execute('');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
    }
    expect(tokenService.verifyRefreshToken).not.toHaveBeenCalled();
  });

  it('propaga el error si no se puede generar el nuevo par', async () => {
    tokenService.verifyRefreshToken.mockResolvedValue(success(stalePayload));
    tokenService.generateTokenPair.mockResolvedValue(failure(new Error('Fallo al firmar')));

    const result = await refreshTokens.execute('old-refresh-token');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error.message).toBe('Fallo al firmar');
    }
  });

  it('rechaza un refresh cuya tokenVersion difiere de la del usuario (401)', async () => {
    tokenService.verifyRefreshToken.mockResolvedValue(
      success({ ...stalePayload, tokenVersion: 1 })
    );

    const result = await refreshTokens.execute('old-refresh-token');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
      expect(result.error.message).toBe('Refresh token inválido o expirado');
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });

  it('rechaza un refresh sin claim de tokenVersion (corte limpio)', async () => {
    const { tokenVersion: _sinVersion, ...payloadSinVersion } = stalePayload;
    tokenService.verifyRefreshToken.mockResolvedValue(success(payloadSinVersion as any));

    const result = await refreshTokens.execute('old-refresh-token');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
      expect(result.error.message).toBe('Refresh token inválido o expirado');
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });

  it('rechaza la renovación si el usuario no tiene el email verificado (F-04262427c9)', async () => {
    usuario = buildUsuario(false);
    usuarioRepository.findById.mockResolvedValue(success(usuario));
    tokenService.verifyRefreshToken.mockResolvedValue(success(stalePayload));

    const result = await refreshTokens.execute('old-refresh-token');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
      expect(result.error.message).toBe('Refresh token inválido o expirado');
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });

  it('rechaza la renovación si la cuenta está desactivada (GDPR)', async () => {
    usuario.desactivar();
    tokenService.verifyRefreshToken.mockResolvedValue(success(stalePayload));

    const result = await refreshTokens.execute('old-refresh-token');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
      expect(result.error.message).toBe('Refresh token inválido o expirado');
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });

  it('rechaza la renovación si el usuario ya no existe', async () => {
    tokenService.verifyRefreshToken.mockResolvedValue(success(stalePayload));
    usuarioRepository.findById.mockResolvedValue(success(null));

    const result = await refreshTokens.execute('old-refresh-token');

    expect(result.isFailure).toBe(true);
    if (result.isFailure) {
      expect(result.error).toBeInstanceOf(UnauthorizedError);
    }
    expect(tokenService.generateTokenPair).not.toHaveBeenCalled();
  });
});
