/**
 * Caso de uso: Solicitar el código de restablecimiento de contraseña
 * Genera un código de 6 dígitos, guarda solo su HMAC y lo envía por correo.
 * No revela si el correo existe. A diferencia de la verificación (item 3),
 * aquí NO se exige que el correo esté verificado: recuperar la cuenta es
 * justo para quien no puede entrar.
 */

import type { Result } from '@shared/result';
import { success, failure } from '@shared/result';
import type { IUsuarioRepository } from '@application/ports/repositories/IUsuarioRepository';
import type { IPasswordResetCodeRepository } from '@application/ports/repositories/IPasswordResetCodeRepository';
import type { IEmailService } from '@application/ports/external/IEmailService';
import type {
  RequestPasswordResetDto,
  RequestPasswordResetResponseDto,
} from '@application/dto/auth/PasswordResetDto';
import { Email } from '@domain/value-objects/Email';
import { ValidationError } from '@application/errors/ValidationError';
import {
  generateResetCode,
  hmacResetCode,
} from '@infrastructure/security/password-reset-crypto';

/** Vida del código: 15 minutos */
export const CODIGO_RESET_TTL_SEGUNDOS = 15 * 60;
/** Intentos de restablecimiento por código (límite per-code) */
export const CODIGO_RESET_MAX_INTENTOS_POR_CODIGO = 5;
/** Intentos de restablecimiento acumulados por cuenta (no se resetea con nuevo código) */
export const CODIGO_RESET_MAX_INTENTOS_POR_CUENTA = 5;
/** Bloqueo de cuenta después de exceder intentos (segundos) */
export const CODIGO_RESET_BLOQUEO_SEGUNDOS = 24 * 60 * 60; // 24 h
/** Alias para compatibilidad: máximo de intentos por código */
export const CODIGO_RESET_MAX_INTENTOS = CODIGO_RESET_MAX_INTENTOS_POR_CODIGO;

export class RequestPasswordResetCode {
  constructor(
    private readonly usuarioRepository: IUsuarioRepository,
    private readonly codigoRepository: IPasswordResetCodeRepository,
    private readonly emailService: IEmailService
  ) {}

  async execute(
    dto: RequestPasswordResetDto
  ): Promise<Result<RequestPasswordResetResponseDto, ValidationError | Error>> {
    const emailResult = Email.create(dto.email);
    if (emailResult.isFailure) {
      return failure(ValidationError.create(emailResult.error.message, 'email', dto.email));
    }
    const email = emailResult.value;

    const userResult = await this.usuarioRepository.findByEmail(email);
    if (userResult.isFailure) {
      return failure(userResult.error);
    }
    const usuario = userResult.value;
    if (!usuario || !usuario.activo) {
      // No revelar si el correo existe ni si la cuenta está activa
      return success({
        emailSent: false,
        mensaje: 'Si el correo existe, recibirás un código para restablecer tu contraseña.',
      });
    }
    // F-99c8fe46c2: verificar si la cuenta está bloqueada por exceso de intentos fallidos
    if (usuario.resetCodeBlockedUntil && Date.now() < usuario.resetCodeBlockedUntil) {
      const bloqueoSegundosRestantes = Math.ceil((usuario.resetCodeBlockedUntil - Date.now()) / 1000);
      return success({
        emailSent: false,
        mensaje: `Demasiados intentos fallidos. Inténtalo de nuevo en ${bloqueoSegundosRestantes} segundos.`,
      });
    }
    // F-99c8fe46c2: verificar si el usuario ha excedido el límite de intentos acumulados
    if (usuario.resetCodeFailedAttempts >= CODIGO_RESET_MAX_INTENTOS_POR_CUENTA) {
      // Bloquear la cuenta por 24 horas
      const bloqueadoHasta = Date.now() + CODIGO_RESET_BLOQUEO_SEGUNDOS * 1000;
      // Actualizar el usuario con el bloqueo y el contador
      const updateResult = await this.usuarioRepository.update({
        ...usuario,
        resetCodeBlockedUntil: bloqueadoHasta,
        resetCodeFailedAttempts: CODIGO_RESET_MAX_INTENTOS_POR_CUENTA, // mantener máximo
      });
      if (updateResult.isFailure) {
        return failure(updateResult.error);
      }
      return success({
        emailSent: false,
        mensaje: 'Demasiados intentos fallidos. La cuenta estará bloqueada por 24 h.',
      });
    }

    // Enfriamiento de reenvío: 60 s desde el último código creado
    const latestResult = await this.codigoRepository.findLatestByUsuarioId(usuario.id);
    if (latestResult.isFailure) {
      return failure(latestResult.error);
    }
    const latest = latestResult.value;
    if (
      latest &&
      !latest.usado &&
      Date.now() - latest.createdAt.getTime() <
        CODIGO_RESET_REENVIO_ESPERA_SEGUNDOS * 1000
    ) {
      return success({
        emailSent: false,
        mensaje: 'Espera un minuto antes de pedir otro código.',
      });
    }

    const codigo = generateResetCode();
    const createResult = await this.codigoRepository.create({
      usuarioId: usuario.id,
      codeHash: hmacResetCode(codigo),
      ttlSeconds: CODIGO_RESET_TTL_SEGUNDOS,
    });
    if (createResult.isFailure) {
      return failure(createResult.error);
    }

    const sendResult = await this.emailService.sendPasswordResetCodeEmail(
      email.value,
      usuario.nombre,
      codigo
    );
    if (!sendResult.success) {
      // F-99c8fe46c2: incrementar contador de intentos fallidos acumulados por cuenta
      const bloqueadoHasta = usuario.resetCodeBlockedUntil
        ? Math.max(usuario.resetCodeBlockedUntil, Date.now() + CODIGO_RESET_BLOQUEO_SEGUNDOS * 1000)
        : Date.now() + CODIGO_RESET_BLOQUEO_SEGUNDOS * 1000;
      await this.usuarioRepository.update({
        ...usuario,
        resetCodeFailedAttempts: (usuario.resetCodeFailedAttempts ?? 0) + 1,
        resetCodeBlockedUntil: bloqueadoHasta,
      });
      // El código queda guardado y vigente: se puede reenviar o usar si llega tarde
      return success({
        emailSent: false,
        mensaje: 'No se pudo enviar el correo con el código. Inténtalo de nuevo.',
      });
    }

    // F-99c8fe46c2: resetear contador de intentos fallidos cuando el código se envía exitosamente
    await this.usuarioRepository.update({
      ...usuario,
      resetCodeFailedAttempts: 0,
      resetCodeBlockedUntil: undefined,
    });

    return success({
      emailSent: true,
      mensaje: 'Te hemos enviado un código de 6 dígitos a tu correo.',
    });
  }
}
