-- Fase 1: revocación de refresh tokens y access tokens mediante tokenVersion.
-- Corte limpio: los usuarios existentes pasan a tokenVersion = 1; los tokens
-- emitidos antes del despliegue no llevan el claim y dejan de validar.
ALTER TABLE "usuarios" ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 0;

UPDATE "usuarios" SET "tokenVersion" = 1;
