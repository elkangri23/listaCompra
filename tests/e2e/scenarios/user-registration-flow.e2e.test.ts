/**
 * @fileoverview Tests E2E para el flujo completo de registro de usuario
 * Incluye registro, verificación de email, login y acceso a funcionalidades
 */

import request from 'supertest';
import type { Application } from 'express';
import { createServer } from '../../../src/infrastructure/http/server';
import { Container } from '../../../src/composition/container';
import { Email } from '../../../src/domain/value-objects/Email';
import { hmacVerificationCode } from '../../../src/infrastructure/security/email-verification-crypto';
import type { InMemoryEmailVerificationCodeRepository } from '../../../src/infrastructure/persistence/in-memory/InMemoryEmailVerificationCodeRepository';

describe('E2E: User Registration Flow', () => {
  let app: Application;
  let container: Container;
  const testUser = {
    email: `test-${Date.now()}@example.com`,
    password: 'TestPassword123!',
    nombre: 'Usuario',
    apellidos: 'Test',
    aceptoTerminos: true
  };

  beforeAll(async () => {
    // Crear servidor con dependencias reales
    container = Container.getInstance();
    const dependencies = {
      authController: container.authController,
      invitationController: container.invitationController,
      adminController: container.adminController,
      aiController: container.aiController,
      authMiddleware: container.authMiddleware,
      listController: container.listController,
      productController: container.productController,
      categoryController: container.categoryController,
      auditController: container.auditController,
      blueprintRepository: container.blueprintRepository,
      listaRepository: container.listaRepository,
      productoRepository: container.productoRepository,
      tokenService: container.tokenService,
      usuarioRepository: container.usuarioRepository,
      storeController: container.storeController,
      occasionListController: container.occasionListController,
      cacheIntegrityController: container.cacheIntegrityController,
      cachedAIService: container.cachedAIService,
    };
    app = await createServer(dependencies);
  });

  afterAll(async () => {
    // Cleanup de datos de test
  });

  describe('Flujo completo de registro de usuario', () => {
    let authToken: string;

    it('1. Debe registrar un nuevo usuario exitosamente', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send(testUser)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Usuario registrado exitosamente');
      expect(response.body.data.user).toHaveProperty('id');
      expect(response.body.data.user.email).toBe(testUser.email);
      expect(response.body.data.user.nombre).toBe(testUser.nombre);
      expect(response.body.data.user.emailVerificado).toBe(false); // Inicialmente no verificado
    });

    it('1b. Debe rechazar el registro sin aceptar los Términos de Servicio', async () => {
      const sinTerminos = {
        email: `test-${Date.now()}-sin-terminos@example.com`,
        password: 'TestPassword123!',
        nombre: 'Usuario',
        apellidos: 'Test'
      };
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send(sinTerminos)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('VALIDATION_ERROR');
      expect(response.body.message).toContain('Términos');
    });

    it('2. Debe fallar al registrar el mismo email dos veces', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send(testUser)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('VALIDATION_ERROR');
      expect(response.body.message).toContain('Ya existe un usuario registrado');
    });

    it('3. El login sin verificar devuelve emailNotVerified sin tokens (item 3)', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.emailNotVerified).toBe(true);
      expect(response.body.data.email).toBe(testUser.email);
      expect(response.body.data.tokens).toBeUndefined();
    });

    it('3a. Verificar con un código incorrecto devuelve 401', async () => {
      const response = await request(app)
        .post('/api/v1/auth/verify-email')
        .send({
          email: testUser.email,
          codigo: '111111'
        })
        .expect(401);

      expect(response.body.success).toBe(false);
    });

    it('3b. Verificar con el código correcto activa la cuenta', async () => {
      // El código real se envió por correo (o quedó guardado si el envío
      // falló en CI): se fija un código conocido en la fila pendiente para
      // ejercer el endpoint real con el HMAC real.
      const emailResult = Email.create(testUser.email);
      if (!emailResult.isSuccess) throw new Error('Email inválido');
      const userResult = await container.usuarioRepository.findByEmail(emailResult.value);
      if (userResult.isFailure || !userResult.value) throw new Error('Usuario no encontrado');
      const pendingResult = await container.emailVerificationCodeRepository.findLatestPendingByUsuarioId(userResult.value.id);
      if (pendingResult.isFailure || !pendingResult.value) throw new Error('No hay código pendiente tras el registro');
      // Costura de test: el repo en memoria permite fijar un código conocido
      (container.emailVerificationCodeRepository as InMemoryEmailVerificationCodeRepository)
        .setCodeHashForTest(pendingResult.value.id, hmacVerificationCode('482913'));

      const response = await request(app)
        .post('/api/v1/auth/verify-email')
        .send({
          email: testUser.email,
          codigo: '482913'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.emailVerificado).toBe(true);
    });

    it('3c. Reenviar el código con la cuenta ya verificada no envía nada', async () => {
      const response = await request(app)
        .post('/api/v1/auth/resend-verification-code')
        .send({ email: testUser.email })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.emailSent).toBe(false);
      expect(response.body.data.mensaje).toContain('ya está verificado');
    });

    it('3d. Debe hacer login exitosamente con credenciales correctas', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUser.email,
          password: testUser.password
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.tokens).toHaveProperty('accessToken');
      expect(response.body.data.tokens).toHaveProperty('refreshToken');
      expect(response.body.data).toHaveProperty('user');
      expect(response.body.data.user.email).toBe(testUser.email);

      authToken = response.body.data.tokens.accessToken;
    });

    it('4. Debe acceder a endpoints protegidos con token válido', async () => {
      const response = await request(app)
        .get('/api/v1/lists')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      const data = response.body.data;
      if (Array.isArray(data)) {
        expect(data.length).toBe(0);
      } else {
        expect(Array.isArray(data.items)).toBe(true);
        expect(data.items.length).toBe(0);
        expect(data.total).toBeDefined();
      }
    });

    it('5. Debe rechazar acceso sin token de autenticación', async () => {
      const response = await request(app)
        .get('/api/v1/lists')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('Token de autorización requerido');
    });

    it('6. Debe rechazar acceso con token inválido', async () => {
      const response = await request(app)
        .get('/api/v1/lists')
        .set('Authorization', 'Bearer invalid-token')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('UNAUTHORIZED');
    });
  });

  describe('Validaciones de datos de entrada', () => {
    it('Debe rechazar registro con email inválido', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({
          ...testUser,
          email: 'email-invalido'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('VALIDATION_ERROR');
      expect(response.body.message.toLowerCase()).toContain('email');
    });

    it('Debe rechazar registro con contraseña débil', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({
          ...testUser,
          email: `weak-${Date.now()}@example.com`,
          password: '123'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('VALIDATION_ERROR');
      expect(response.body.message.toLowerCase()).toContain('contraseña');
    });

    it('Debe rechazar registro con nombre muy corto', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({
          ...testUser,
          email: `short-${Date.now()}@example.com`,
          nombre: 'A'
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('VALIDATION_ERROR');
      expect(response.body.message.toLowerCase()).toContain('nombre');
    });
  });

  describe('Casos límite de autenticación', () => {
    it('Debe manejar login con email inexistente', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: 'inexistente@example.com',
          password: 'FakePass123!'
        })
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('UNAUTHORIZED');
      expect(response.body.message).toContain('Credenciales inválidas');
    });

    it('Debe manejar login con contraseña incorrecta', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .send({
          email: testUser.email,
          password: 'WrongPass123!'
        })
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('UNAUTHORIZED');
      expect(response.body.message).toContain('Credenciales inválidas');
    });
  });
});
