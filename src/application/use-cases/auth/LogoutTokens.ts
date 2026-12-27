/**
 * Caso de uso: Cerrar sesión (logout)
 * Incrementa la versión de sesiones del usuario y persiste el cambio, de modo
 * que todos los access y refresh tokens emitidos con la versión anterior
 * dejan de validar en todos los dispositivos.
 */

import type { Result } from '@shared/result';
import { success, failure } from '@shared/result';
import type { IUsuarioRepository } from '@application/ports/repositories/IUsuarioRepository';
import { NotFoundError } from '@application/errors/NotFoundError';

export class LogoutTokens {
  constructor(private readonly usuarioRepository: IUsuarioRepository) {}

  async execute(usuarioId: string): Promise<Result<void, NotFoundError | Error>> {
    const usuarioResult = await this.usuarioRepository.findById(usuarioId);
    if (usuarioResult.isFailure || !usuarioResult.value) {
      return failure(new NotFoundError('Usuario', usuarioId));
    }

    const usuario = usuarioResult.value;
    usuario.invalidarSesiones();

    const updateResult = await this.usuarioRepository.update(usuario);
    if (updateResult.isFailure) {
      return failure(updateResult.error);
    }

    return success(undefined);
  }
}
