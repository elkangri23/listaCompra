/**
 * Caso de uso: Renovar tokens con un refresh token válido
 * Implementa POST /auth/refresh (antes devolvía 501 NOT_IMPLEMENTED).
 * Sin este caso de uso, el access token (1h) caducaba y la app dejaba de
 * funcionar hasta volver a iniciar sesión: el frontend no tenía cómo
 * renovarlo y el callback jwt de NextAuth tenía el refresh comentado.
 */

import type { Result } from '@shared/result';
import { success, failure } from '@shared/result';
import type { ITokenService } from '@application/ports/auth/ITokenService';
import type { IUsuarioRepository } from '@application/ports/repositories/IUsuarioRepository';
import { UnauthorizedError } from '@application/errors/UnauthorizedError';

export interface RefreshTokensResult {
  tokens: {
    accessToken: string;
    refreshToken: string;
  };
}

export class RefreshTokens {
  constructor(
    private readonly tokenService: ITokenService,
    private readonly usuarioRepository: IUsuarioRepository
  ) {}

  async execute(refreshToken: string): Promise<Result<RefreshTokensResult, Error>> {
    if (!refreshToken || typeof refreshToken !== 'string') {
      return failure(new UnauthorizedError('Refresh token es requerido'));
    }

    const verified = await this.tokenService.verifyRefreshToken(refreshToken);
    if (verified.isFailure) {
      // No filtrar el motivo exacto (caducado o inválido): 401 genérico
      return failure(new UnauthorizedError('Refresh token inválido o expirado'));
    }

    const payload = verified.value;

    // Una cuenta desactivada (p. ej. eliminación solicitada, GDPR), sin email
    // verificado o con una versión de sesiones distinta (logout, cambio o
    // reseteo de contraseña) no puede renovar sesión.
    const usuarioResult = await this.usuarioRepository.findById(payload.userId);
    if (usuarioResult.isFailure) {
      return failure(new UnauthorizedError('Refresh token inválido o expirado'));
    }
    const usuario = usuarioResult.value;
    if (
      !usuario ||
      !usuario.activo ||
      !usuario.emailVerificado ||
      payload.tokenVersion !== usuario.tokenVersion
    ) {
      return failure(new UnauthorizedError('Refresh token inválido o expirado'));
    }

    // El par nuevo se construye desde el registro actual del usuario, nunca
    // desde los claims del token viejo (F-04262427c9).
    const tokensResult = await this.tokenService.generateTokenPair({
      userId: usuario.id,
      email: usuario.email.value,
      role: usuario.rol,
      tokenVersion: usuario.tokenVersion,
    });
    if (tokensResult.isFailure) {
      return failure(tokensResult.error);
    }

    return success({ tokens: tokensResult.value });
  }
}
