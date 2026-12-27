/**
 * Contenedor de inyección de dependencias
 * Compone e inyecta todas las dependencias de la aplicación
 */

import type express from 'express';
import { PrismaClient } from '@prisma/client';
import { success } from '@shared/result';

// Application Use Cases
import { RegisterUser } from '@application/use-cases/auth/RegisterUser';
import { UpdateProfile } from '@application/use-cases/auth/UpdateProfile';
import { ChangePassword } from '@application/use-cases/auth/ChangePassword';
import { AuthenticateUser } from '@application/use-cases/auth/AuthenticateUser';
import { RefreshTokens } from '@application/use-cases/auth/RefreshTokens';
import { LogoutTokens } from '@application/use-cases/auth/LogoutTokens';
import { RequestEmailVerificationCode } from '@application/use-cases/auth/RequestEmailVerificationCode';
import { VerifyEmailCode } from '@application/use-cases/auth/VerifyEmailCode';
import { RequestPasswordResetCode } from '@application/use-cases/auth/RequestPasswordResetCode';
import { ResetPasswordWithCode } from '@application/use-cases/auth/ResetPasswordWithCode';
import { CreateList } from '@application/use-cases/lists/CreateList';
import { GetUserLists } from '@application/use-cases/lists/GetUserLists';
import { UpdateList } from '@application/use-cases/lists/UpdateList';
import { DeleteList } from '@application/use-cases/lists/DeleteList';
import { GetListById } from '@application/use-cases/lists/GetListById';
import { AddProduct } from '@application/use-cases/products/AddProduct';
import { UpdateProduct } from '@application/use-cases/products/UpdateProduct';
import { MarkProductAsPurchased } from '@application/use-cases/products/MarkProductAsPurchased';
import { DeleteProduct } from '@application/use-cases/products/DeleteProduct';
import { GetProducts } from '@application/use-cases/products/GetProducts';
import { ReorderProducts } from '@application/use-cases/products/ReorderProducts';
import { GetProductRecommendations } from '@application/use-cases/products/GetProductRecommendations';
import { CreateCategory } from '@application/use-cases/categories/CreateCategory';
import { GetCategoriesByStore } from '@application/use-cases/categories/GetCategoriesByStore';
import { UpdateCategory } from '@application/use-cases/categories/UpdateCategory';
import { DeleteCategory } from '@application/use-cases/categories/DeleteCategory';
import { CreateStore } from '@application/use-cases/stores/CreateStore';
import { GetStores } from '@application/use-cases/stores/GetStores';
import { UpdateStore } from '@application/use-cases/stores/UpdateStore';
import { DeleteStore } from '@application/use-cases/stores/DeleteStore';
import { ShareList } from '@application/use-cases/invitations/ShareList';
import { AccessSharedList } from '@application/use-cases/invitations/AccessSharedList';
import { ManagePermissions } from '@application/use-cases/invitations/ManagePermissions';
import { CancelInvitation } from '@application/use-cases/invitations/CancelInvitation';
import { DeclineInvitation } from '@application/use-cases/invitations/DeclineInvitation';
import { ImpersonateUser } from '@application/use-cases/admin/ImpersonateUser';
import { EndImpersonation } from '@application/use-cases/admin/EndImpersonation';
import { GetAdminUsers } from '@application/use-cases/admin/GetAdminUsers';
import { UpdateUserStatus } from '@application/use-cases/admin/UpdateUserStatus';
import { GetSecurityOverview } from '@application/use-cases/admin/GetSecurityOverview';
import { GetLoginAttempts } from '@application/use-cases/admin/GetLoginAttempts';
import { GetSecurityAlerts } from '@application/use-cases/admin/GetSecurityAlerts';
import { GetBackups } from '@application/use-cases/admin/GetBackups';
import { RequestBackup } from '@application/use-cases/admin/RequestBackup';
import { DownloadBackup } from '@application/use-cases/admin/DownloadBackup';
import { RequestRestore } from '@application/use-cases/admin/RequestRestore';
import { GetAdminMetricsOverview } from '@application/use-cases/admin/GetAdminMetricsOverview';
import { BulkCategorizeProducts } from '@application/use-cases/ai/BulkCategorizeProducts';
import { GetAuditHistoryForList } from '@application/use-cases/audit/GetAuditHistoryForList';
import { GetAuditHistoryForProduct } from '@application/use-cases/audit/GetAuditHistoryForProduct';
import { GetGlobalAuditHistory } from '@application/use-cases/audit/GetGlobalAuditHistory';
import { GetCollaborativeDashboard } from '@application/use-cases/analytics/GetCollaborativeDashboard';
import { GetCategorySuggestionsUseCase } from '@application/use-cases/ai/GetCategorySuggestions';
import { AnalyzePurchaseHabitsUseCase } from '@application/use-cases/ai/AnalyzePurchaseHabits';
import { RequestAccountDeletion } from '@application/use-cases/gdpr/RequestAccountDeletion';
import { ExportMyData } from '@application/use-cases/gdpr/ExportMyData';

// Infrastructure Adapters
import { PrismaUsuarioRepository } from '@infrastructure/persistence/repositories/PrismaUsuarioRepository';
import { PrismaListaRepository } from '@infrastructure/persistence/repositories/PrismaListaRepository';
import { PrismaProductoRepository } from '@infrastructure/persistence/repositories/PrismaProductoRepository';
import { PrismaCategoriaRepository } from '@infrastructure/persistence/repositories/PrismaCategoriaRepository';
import { PrismaTiendaRepository } from '@infrastructure/persistence/repositories/PrismaTiendaRepository';
import { PrismaInvitacionRepository } from '@infrastructure/persistence/repositories/PrismaInvitacionRepository';
import { PrismaPermisoRepository } from '@infrastructure/persistence/repositories/PrismaPermisoRepository';
import { PrismaAuditRepository } from '@infrastructure/persistence/prisma/repositories/PrismaAuditRepository';
import { PrismaAnalyticsRepository } from '@infrastructure/persistence/repositories/PrismaAnalyticsRepository';
import { SecurityScheduler } from '@infrastructure/scheduling/SecurityScheduler';
import { InMemoryUsuarioRepository } from '@infrastructure/persistence/in-memory/InMemoryUsuarioRepository';
import { InMemoryListaRepository } from '@infrastructure/persistence/in-memory/InMemoryListaRepository';
import { InMemoryProductoRepository } from '@infrastructure/persistence/in-memory/InMemoryProductoRepository';
import { InMemoryCategoriaRepository } from '@infrastructure/persistence/in-memory/InMemoryCategoriaRepository';
import { InMemoryTiendaRepository } from '@infrastructure/persistence/in-memory/InMemoryTiendaRepository';
import { InMemoryInvitacionRepository } from '@infrastructure/persistence/in-memory/InMemoryInvitacionRepository';
import { InMemoryPermisoRepository } from '@infrastructure/persistence/in-memory/InMemoryPermisoRepository';
import { InMemoryEmailVerificationCodeRepository } from '@infrastructure/persistence/in-memory/InMemoryEmailVerificationCodeRepository';
import { InMemoryPasswordResetCodeRepository } from '@infrastructure/persistence/in-memory/InMemoryPasswordResetCodeRepository';
import { InMemoryAIUsageEventRepository } from '@infrastructure/persistence/in-memory/InMemoryAIUsageEventRepository';
import { PrismaAIUsageEventRepository } from '@infrastructure/persistence/repositories/PrismaAIUsageEventRepository';
import { InMemoryLoginAttemptRepository } from '@infrastructure/persistence/in-memory/InMemoryLoginAttemptRepository';
import { PrismaLoginAttemptRepository } from '@infrastructure/persistence/repositories/PrismaLoginAttemptRepository';
import { PrismaBackupRepository } from '@infrastructure/persistence/repositories/PrismaBackupRepository';
import { InMemoryBackupRepository } from '@infrastructure/persistence/in-memory/InMemoryBackupRepository';
import { PrismaAdminMetricsRepository } from '@infrastructure/persistence/repositories/PrismaAdminMetricsRepository';
import { InMemoryAdminMetricsRepository } from '@infrastructure/persistence/in-memory/InMemoryAdminMetricsRepository';
import type { IAdminMetricsRepository } from '@application/ports/repositories/IAdminMetricsRepository';
import type { IBackupRepository } from '@application/ports/repositories/IBackupRepository';
import { LocalBackupFileStore } from '@infrastructure/external-services/backup/LocalBackupFileStore';
import type { IBackupFileStore } from '@application/ports/external/IBackupFileStore';
import type { ILoginAttemptRepository } from '@application/ports/repositories/ILoginAttemptRepository';
import type { ILoginAttemptRecorder } from '@application/ports/external/ILoginAttemptRecorder';
import { LoginAttemptRecorder } from '@infrastructure/security/LoginAttemptRecorder';
import type { IAIUsageEventRepository } from '@application/ports/repositories/IAIUsageEventRepository';
import type { IAIUsageRecorder } from '@application/ports/external/IAIUsageRecorder';
import { AIUsageRecorder } from '@infrastructure/external-services/ai/AIUsageRecorder';
import { AIHealthChecker } from '@infrastructure/external-services/ai/AIHealthChecker';
import { GetAIUsage } from '@application/use-cases/ai/GetAIUsage';
import { BcryptPasswordHasher } from '@infrastructure/external-services/auth/BcryptPasswordHasher';
import { JWTTokenService } from '@infrastructure/external-services/auth/JWTTokenService';
import { TurnstileService } from '@infrastructure/external-services/auth/TurnstileService';
import { RabbitMQEventPublisher } from '@infrastructure/messaging/RabbitMQEventPublisher';
import { PrismaOutboxService } from '@infrastructure/messaging/outbox/PrismaOutboxService';
import { OutboxWorker, DEFAULT_WORKER_CONFIG } from '@infrastructure/messaging/outbox/OutboxWorker';
import { InvitationHashGenerator } from '@domain/services/InvitationHashGenerator';
import { NodemailerService } from '@infrastructure/external-services/email/NodemailerService';
import { PerplexityService } from '@infrastructure/external-services/ai/PerplexityService';
import type { PerplexityConfig} from '@infrastructure/config/ai.config';
import { getAIProviderMeta } from '@infrastructure/config/ai.config';
import { WorkerService } from '@infrastructure/messaging/WorkerService';
import { InMemoryOutboxService } from '@infrastructure/messaging/outbox/InMemoryOutboxService';

// HTTP Layer
import { AuthController } from '@infrastructure/http/controllers/AuthController';
import { ListController } from '@infrastructure/http/controllers/ListController';
import { ProductController } from '@infrastructure/http/controllers/ProductController';
import { CategoryController } from '@infrastructure/http/controllers/CategoryController';
import { StoreController } from '@infrastructure/http/controllers/StoreController';
import { InvitationController } from '@infrastructure/http/controllers/InvitationController';
import { AdminController } from '@infrastructure/http/controllers/AdminController';
import { RecommendationsController } from '@infrastructure/http/controllers/RecommendationsController';
import { AIController } from '@infrastructure/http/controllers/AIController';
import { AIConfigController } from '@infrastructure/http/controllers/AIConfigController';
import { AIConfigService } from '@infrastructure/config/AIConfigService';
import { AuditController } from '@infrastructure/http/controllers/AuditController';
import { DashboardController } from '@infrastructure/http/controllers/DashboardController';
import { OccasionListController } from '@infrastructure/http/controllers/OccasionListController';
import { CacheIntegrityController } from '@infrastructure/http/controllers/CacheIntegrityController';
import { createAuthMiddleware } from '@infrastructure/http/middlewares/authMiddleware';
import { RealTimeGateway } from '@infrastructure/realtime/RealTimeGateway';
import { Logger } from '@infrastructure/observability/logger/Logger';
import { MetricsCollector } from '@infrastructure/observability/metrics/MetricsCollector';
import { CachedAIService } from '@infrastructure/external-services/ai/CachedAIService';
import { PrismaBlueprintRepository } from '@infrastructure/persistence/repositories/PrismaBlueprintRepository';
import type { IBlueprintRepository } from '@application/ports/repositories/IBlueprintRepository';
import { CreateOccasionListUseCase } from '@application/use-cases/lists/CreateOccasionList';
import { CacheIntegrityService } from '@infrastructure/cache/CacheIntegrityService';
import { SecurityAuditService, InMemoryAuditRepository } from '@infrastructure/observability/audit/SecurityAuditService';
import getRedisConfig, { type RedisConfig } from '@infrastructure/config/redis.config';

// Interfaces
import type { IUsuarioRepository } from '@application/ports/repositories/IUsuarioRepository';
import type { IListaRepository } from '@application/ports/repositories/IListaRepository';
import type { IProductoRepository } from '@application/ports/repositories/IProductoRepository';
import type { ICategoriaRepository } from '@application/ports/repositories/ICategoriaRepository';
import type { ITiendaRepository } from '@application/ports/repositories/ITiendaRepository';
import type { IInvitacionRepository } from '@application/ports/repositories/IInvitacionRepository';
import type { IPermisoRepository } from '@application/ports/repositories/IPermisoRepository';
import type { IAuditRepository } from '@application/ports/repositories/IAuditRepository';
import type { IAnalyticsRepository } from '@application/ports/repositories/IAnalyticsRepository';
import type { IPasswordHasher } from '@application/ports/auth/IPasswordHasher';
import type { ITokenService } from '@application/ports/auth/ITokenService';
import type { ITurnstileVerifier } from '@application/ports/auth/ITurnstileVerifier';
import type { IEventPublisher } from '@application/ports/messaging/IEventPublisher';
import type { IOutboxService } from '@application/ports/messaging/IOutboxService';
import type { IInvitationHashGenerator } from '@domain/services/InvitationHashGenerator';
import type { IEmailService } from '@application/ports/external/IEmailService';
import type { IMfaRepository } from '@application/ports/repositories/IMfaRepository';
import type { IEmailVerificationCodeRepository } from '@application/ports/repositories/IEmailVerificationCodeRepository';
import type { IPasswordResetCodeRepository } from '@application/ports/repositories/IPasswordResetCodeRepository';
import type { IPasskeyRepository } from '@application/ports/repositories/IPasskeyRepository';
import { PrismaMfaRepository } from '@infrastructure/persistence/repositories/PrismaMfaRepository';
import { PrismaEmailVerificationCodeRepository } from '@infrastructure/persistence/repositories/PrismaEmailVerificationCodeRepository';
import { PrismaPasswordResetCodeRepository } from '@infrastructure/persistence/repositories/PrismaPasswordResetCodeRepository';
import { PrismaPasskeyRepository } from '@infrastructure/persistence/repositories/PrismaPasskeyRepository';
import { GetMfaStatus } from '@application/use-cases/auth/GetMfaStatus';
import { SetupTotp } from '@application/use-cases/auth/SetupTotp';
import { VerifyEnableTotp } from '@application/use-cases/auth/VerifyEnableTotp';
import { DisableTotp } from '@application/use-cases/auth/DisableTotp';
import { MfaLogin } from '@application/use-cases/auth/MfaLogin';
import { StepUpPasswordVerifier } from '@application/use-cases/auth/StepUpPasswordVerifier';
import { RegisterPasskeyOptions } from '@application/use-cases/auth/RegisterPasskeyOptions';
import { RegisterPasskeyVerify } from '@application/use-cases/auth/RegisterPasskeyVerify';
import { PasskeyLoginOptions, PasskeyLoginVerify } from '@application/use-cases/auth/PasskeyLogin';
import { ListPasskeys, RenamePasskey, DeletePasskey } from '@application/use-cases/auth/PasskeyCrud';
import { MfaController } from '@infrastructure/http/controllers/MfaController';
import type { IAIService } from '@application/ports/external/IAIService';

export class Container {
  private static instance: Container;
  private _prisma!: PrismaClient;
  private readonly isTestEnv: boolean;

  // Repositories
  private _usuarioRepository!: IUsuarioRepository;
  private _listaRepository!: IListaRepository;
  private _productoRepository!: IProductoRepository;
  private _categoriaRepository!: ICategoriaRepository;
  private _tiendaRepository!: ITiendaRepository;
  private _invitacionRepository!: IInvitacionRepository;
  private _permisoRepository!: IPermisoRepository;
  private _auditRepository!: IAuditRepository;
  private _analyticsRepository!: IAnalyticsRepository;
  private _blueprintRepository!: IBlueprintRepository;

  // External Services
  private _passwordHasher!: IPasswordHasher;
  private _tokenService!: ITokenService;
  private _turnstileVerifier!: ITurnstileVerifier;
  private _emailService!: IEmailService;
  private _aiService!: IAIService;
  private _eventPublisher!: IEventPublisher;
  private _outboxService!: IOutboxService;
  private _outboxWorker!: OutboxWorker;
  private _hashGenerator!: IInvitationHashGenerator;
  private _workerService!: WorkerService;
  private _realTimeGateway!: RealTimeGateway;
  private _metricsCollector!: MetricsCollector;
  private _cachedAIService!: CachedAIService;
  private _securityScheduler!: SecurityScheduler;

  // Use Cases
  private _registerUser!: RegisterUser;
  private _authenticateUser!: AuthenticateUser;
  private _refreshTokens!: RefreshTokens;
  private _logoutTokens!: LogoutTokens;
  private _updateProfile!: UpdateProfile;
  private _changePassword!: ChangePassword;
  private _requestAccountDeletion!: RequestAccountDeletion;
  private _exportMyData!: ExportMyData;
  private _requestEmailVerificationCode!: RequestEmailVerificationCode;
  private _verifyEmailCode!: VerifyEmailCode;
  private _requestPasswordResetCode!: RequestPasswordResetCode;
  private _resetPasswordWithCode!: ResetPasswordWithCode;
  private _mfaRepository!: IMfaRepository;
  private _emailVerificationCodeRepository!: IEmailVerificationCodeRepository;
  private _passwordResetCodeRepository!: IPasswordResetCodeRepository;
  private _passkeyRepository!: IPasskeyRepository;
  private _stepUpPasswordVerifier!: StepUpPasswordVerifier;
  private _registerPasskeyOptions!: RegisterPasskeyOptions;
  private _registerPasskeyVerify!: RegisterPasskeyVerify;
  private _passkeyLoginOptions!: PasskeyLoginOptions;
  private _passkeyLoginVerify!: PasskeyLoginVerify;
  private _listPasskeys!: ListPasskeys;
  private _renamePasskey!: RenamePasskey;
  private _deletePasskey!: DeletePasskey;
  private _getMfaStatus!: GetMfaStatus;
  private _setupTotp!: SetupTotp;
  private _verifyEnableTotp!: VerifyEnableTotp;
  private _disableTotp!: DisableTotp;
  private _mfaLogin!: MfaLogin;
  private _mfaController!: MfaController;
  private _createList!: CreateList;
  private _getUserLists!: GetUserLists;
  private _updateList!: UpdateList;
  private _deleteList!: DeleteList;
  private _getListById!: GetListById;
  private _addProduct!: AddProduct;
  private _updateProduct!: UpdateProduct;
  private _markProductAsPurchased!: MarkProductAsPurchased;
  private _deleteProduct!: DeleteProduct;
  private _getProducts!: GetProducts;
  private _reorderProducts!: ReorderProducts;
  private _getProductRecommendations!: GetProductRecommendations;
  private _createCategory!: CreateCategory;
  private _getCategoriesByStore!: GetCategoriesByStore;
  private _updateCategory!: UpdateCategory;
  private _deleteCategory!: DeleteCategory;
  private _createStore!: CreateStore;
  private _getStores!: GetStores;
  private _updateStore!: UpdateStore;
  private _deleteStore!: DeleteStore;
  private _shareList!: ShareList;
  private _accessSharedList!: AccessSharedList;
  private _managePermissions!: ManagePermissions;
  private _cancelInvitation!: CancelInvitation;
  private _declineInvitation!: DeclineInvitation;
  private _impersonateUser!: ImpersonateUser;
  private _endImpersonation!: EndImpersonation;
  private _getAdminUsers!: GetAdminUsers;
  private _updateUserStatus!: UpdateUserStatus;
  private _getSecurityOverview!: GetSecurityOverview;
  private _getLoginAttempts!: GetLoginAttempts;
  private _getSecurityAlerts!: GetSecurityAlerts;
  private _getAdminMetricsOverview!: GetAdminMetricsOverview;
  private _getBackups!: GetBackups;
  private _requestBackup!: RequestBackup;
  private _downloadBackup!: DownloadBackup;
  private _requestRestore!: RequestRestore;
  private _bulkCategorizeProducts!: BulkCategorizeProducts;
  private _getAuditHistoryForList!: GetAuditHistoryForList;
  private _getAuditHistoryForProduct!: GetAuditHistoryForProduct;
  private _getGlobalAuditHistory!: GetGlobalAuditHistory;
  private _getCollaborativeDashboard!: GetCollaborativeDashboard;
  private _getCategorySuggestions!: GetCategorySuggestionsUseCase;

  // Controllers
  private _authController!: AuthController;
  private _listController!: ListController;
  private _productController!: ProductController;
  private _categoryController!: CategoryController;
  private _storeController!: StoreController;
  private _invitationController!: InvitationController;
  private _adminController!: AdminController;
  private _recommendationsController!: RecommendationsController;
  private _aiController!: AIController;
  private _aiConfigService!: AIConfigService;
  private _aiConfigController!: AIConfigController;
  private _aiUsageEventRepository!: IAIUsageEventRepository;
  private _aiUsageRecorder!: IAIUsageRecorder;
  private _loginAttemptRepository!: ILoginAttemptRepository;
  private _backupRepository!: IBackupRepository;
  private _adminMetricsRepository!: IAdminMetricsRepository;
  private _backupFileStore!: IBackupFileStore;
  private _loginAttemptRecorder!: ILoginAttemptRecorder;
  private _aiHealthChecker!: AIHealthChecker;
  private _getAIUsage!: GetAIUsage;
  private _auditController!: AuditController;
  private _dashboardController!: DashboardController;
  private _occasionListController!: OccasionListController;
  private _cacheIntegrityController!: CacheIntegrityController;

  // Middlewares
  private _authMiddleware!: express.RequestHandler;

  private constructor() {
    this.isTestEnv = process.env['NODE_ENV'] === 'test';
    this.initializeInfrastructure();
    this.initializeRepositories();
    this.initializeExternalServices();
    this.initializeUseCases();
    this.initializeRealtime();
    this.initializeControllers();
    this.initializeScheduler();
  }

  public static getInstance(): Container {
    if (!Container.instance) {
      Container.instance = new Container();
    }
    return Container.instance;
  }

  /**
   * Inicializa la conexión RabbitMQ si está habilitado
   */
  public async initializeRabbitMQ(): Promise<void> {
    if (this.isTestEnv) {
      return;
    }
    const rabbitmqEnabled = process.env['RABBITMQ_ENABLED'] === 'true';
    
    if (rabbitmqEnabled && this._eventPublisher instanceof RabbitMQEventPublisher) {
      try {
        await this._eventPublisher.initialize();
        console.log('✅ RabbitMQ inicializado correctamente');
        
        // Inicializar OutboxWorker (procesador de eventos)
        await this._outboxWorker.start();
        console.log('✅ OutboxWorker iniciado correctamente');
        
        // Inicializar WorkerService (consumers)
        await this._workerService.start();
        console.log('✅ Workers de notificaciones iniciados correctamente');
      } catch (error) {
        console.error('❌ Error al inicializar RabbitMQ:', error);
        // Fallback a un publisher que no haga nada
        this._eventPublisher = {
          publish: async (event: any) => {
            console.log(`📝 EventPublisher fallback - ${event.eventType} (${event.eventId})`);
            return success(undefined);
          }
        };
        console.log('🔄 Usando EventPublisher fallback por error de conexión');
      }
    }
  }

  /**
   * Cierra las conexiones del container
   */
  public async close(): Promise<void> {
    // Detener OutboxWorker primero
    await this._outboxWorker.stop();
    console.log('✅ OutboxWorker detenido correctamente');
    
    // Detener workers
    await this._workerService.stop();
    console.log('✅ Workers detenidos correctamente');
    
    if (this._eventPublisher instanceof RabbitMQEventPublisher) {
      await this._eventPublisher.close();
    }
    
    if (!this.isTestEnv && this._prisma && typeof this._prisma.$disconnect === 'function') {
      await this._prisma.$disconnect();
      console.log('✅ Container cerrado correctamente');
    }
  }

  private initializeInfrastructure(): void {
    this._metricsCollector = new MetricsCollector();
    if (this.isTestEnv) {
      this._prisma = {} as PrismaClient;
      return;
    }

    this._prisma = new PrismaClient({
      log: process.env['NODE_ENV'] === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
    });
  }

  private initializeRepositories(): void {
    if (this.isTestEnv) {
      this._usuarioRepository = new InMemoryUsuarioRepository();
      this._listaRepository = new InMemoryListaRepository();
      this._productoRepository = new InMemoryProductoRepository();
      this._categoriaRepository = new InMemoryCategoriaRepository();
      this._tiendaRepository = new InMemoryTiendaRepository();
      this._invitacionRepository = new InMemoryInvitacionRepository();
      this._permisoRepository = new InMemoryPermisoRepository();
      this._emailVerificationCodeRepository = new InMemoryEmailVerificationCodeRepository();
      this._passwordResetCodeRepository = new InMemoryPasswordResetCodeRepository();
      this._aiUsageEventRepository = new InMemoryAIUsageEventRepository();
      this._loginAttemptRepository = new InMemoryLoginAttemptRepository();
      this._backupRepository = new InMemoryBackupRepository();
      this._adminMetricsRepository = new InMemoryAdminMetricsRepository(
        this._usuarioRepository,
        this._listaRepository,
        this._productoRepository,
        this._invitacionRepository,
        this._permisoRepository
      );
      this._backupFileStore = new LocalBackupFileStore();
      this._auditRepository = { save: async () => success({} as any), findById: async () => success(null), find: async () => success([]), count: async () => success(0) };
      this._blueprintRepository = {
        save: async (bp: any) => success(bp),
        findById: async () => success(null),
        findByUsuarioId: async () => success([]),
        findActiveByUsuarioId: async () => success([]),
        findByNombre: async () => success([]),
        deleteById: async () => success(undefined),
        existsById: async () => success(false),
        existsByNombreAndUsuario: async () => success(false),
        countByUsuarioId: async () => success(0),
        findAll: async () => success({ items: [], total: 0, page: 1, limit: 10, totalPages: 0, hasNext: false, hasPrevious: false }),
        deactivateAllByUsuarioId: async () => success(undefined)
      } as unknown as IBlueprintRepository;
      this._analyticsRepository = {        getCollaborativeDashboard: async () => success({
        summary: {
          totalLists: 0,
          activeLists: 0,
          sharedLists: 0,
          totalCollaborators: 0,
          totalProducts: 0,
          purchasedProducts: 0,
          pendingProducts: 0,
          urgentProducts: 0,
          completionRate: 0,
          averagePurchaseTimeHours: null
        },
        collaboration: {
          activeCollaborators: 0,
          leaderboard: [],
          sharedLists: []
        },
        patterns: {
          topCategories: [],
          weeklyActivity: []
        }
      })
      } as IAnalyticsRepository;
      return;
    }

    this._usuarioRepository = new PrismaUsuarioRepository(this._prisma);
    this._mfaRepository = new PrismaMfaRepository(this._prisma);
    this._emailVerificationCodeRepository = new PrismaEmailVerificationCodeRepository(this._prisma);
    this._passwordResetCodeRepository = new PrismaPasswordResetCodeRepository(this._prisma);
    this._aiUsageEventRepository = new PrismaAIUsageEventRepository(this._prisma);
    this._loginAttemptRepository = new PrismaLoginAttemptRepository(this._prisma);
    this._backupRepository = new PrismaBackupRepository(this._prisma);
    this._adminMetricsRepository = new PrismaAdminMetricsRepository(this._prisma);
    this._backupFileStore = new LocalBackupFileStore();
    this._passkeyRepository = new PrismaPasskeyRepository(this._prisma);
    this._listaRepository = new PrismaListaRepository(this._prisma);
    this._productoRepository = new PrismaProductoRepository(this._prisma);
    this._categoriaRepository = new PrismaCategoriaRepository(this._prisma);
    this._tiendaRepository = new PrismaTiendaRepository(this._prisma);
    this._invitacionRepository = new PrismaInvitacionRepository(this._prisma);
    this._permisoRepository = new PrismaPermisoRepository(this._prisma);
    this._auditRepository = new PrismaAuditRepository(this._prisma);
    this._analyticsRepository = new PrismaAnalyticsRepository(this._prisma);
    this._blueprintRepository = new PrismaBlueprintRepository(this._prisma);
  }

  private initializeExternalServices(): void {
    this._passwordHasher = new BcryptPasswordHasher();
    this._tokenService = new JWTTokenService();
    this._turnstileVerifier = new TurnstileService();
    this._hashGenerator = new InvitationHashGenerator();
    this._outboxService = this.isTestEnv
      ? new InMemoryOutboxService()
      : new PrismaOutboxService(this._prisma);
    
    // Configurar EmailService usando Resend
    const emailConfig = {
      apiKey: process.env['RESEND_API_KEY'] || '',
      from: {
        name: process.env['EMAIL_FROM_NAME'] || 'Lista de Compra',
        email: process.env['EMAIL_FROM'] || 'onboarding@resend.dev'
      },
      maxRetries: parseInt(process.env['EMAIL_MAX_RETRIES'] || '3'),
      retryDelay: parseInt(process.env['EMAIL_RETRY_DELAY'] || '1000')
    };
    
    if (!emailConfig.apiKey) {
      console.warn('⚠️  RESEND_API_KEY no está configurada en .env - El servicio de email no funcionará');
    }
    
    this._emailService = new NodemailerService(emailConfig);
    
    // Configurar IA Service (proveedor LLM configurable, por defecto FreeLLMAPI)
    const aiConfig: PerplexityConfig = AIConfigService.fromEnvironment();
    if (!aiConfig.apiKey) {
      console.warn(`⚠️  ${getAIProviderMeta(aiConfig.provider)?.apiKeyEnv ?? 'API key del proveedor IA'} no está configurada en .env - El servicio de IA no funcionará (proveedor por defecto: freellmapi)`);
    }
    // Seguimiento real de uso de IA (panel admin, fase 3): el recorder
    // es best-effort y se inyecta en el PerplexityService SIN cache, que
    // es el que ven los casos de uso de categorización en producción.
    this._aiUsageRecorder = new AIUsageRecorder(this._aiUsageEventRepository);
    // Registro de intentos de login (panel admin, fase 5): best-effort,
    // se inyecta en AuthenticateUser y MfaLogin.
    this._loginAttemptRecorder = new LoginAttemptRecorder(this._loginAttemptRepository);
    this._aiService = new PerplexityService(aiConfig, undefined, this._aiUsageRecorder);
    this._aiConfigService = new AIConfigService(aiConfig);
    this._aiHealthChecker = new AIHealthChecker(this._aiConfigService);
    this._getAIUsage = new GetAIUsage(this._aiUsageEventRepository, () => {
      const c = this._aiConfigService.get();
      return { provider: c.provider, model: c.model };
    });
    this._aiConfigController = new AIConfigController(
      this._aiConfigService,
      this._aiService as PerplexityService,
      this._aiUsageRecorder
    );

    const redisConfig: RedisConfig = getRedisConfig();

    this._cachedAIService = new CachedAIService({
      aiConfig,
      redisConfig,
      usageRecorder: this._aiUsageRecorder,
    });
    
    // Configurar EventPublisher según variables de entorno
    const rabbitmqEnabled = process.env['RABBITMQ_ENABLED'] === 'true';
    const rabbitmqUrl = process.env['RABBITMQ_URL'] || 'amqp://guest:guest@localhost:5672';
    
    if (this.isTestEnv) {
      this._eventPublisher = {
        publish: async () => success(undefined),
      };
    } else if (rabbitmqEnabled) {
      this._eventPublisher = new RabbitMQEventPublisher(rabbitmqUrl);
      console.log('📡 Usando RabbitMQEventPublisher - RabbitMQ habilitado');
    } else {
      // Crear un EventPublisher que no haga nada si está deshabilitado
      this._eventPublisher = {
        publish: async (event: any) => {
          console.log(`📝 EventPublisher deshabilitado - ${event.eventType} (${event.eventId})`);
          return success(undefined);
        }
      };
      console.log('🔄 EventPublisher deshabilitado');
    }

    // Configurar WorkerService (consumers de RabbitMQ)
    if (this.isTestEnv) {
      this._workerService = {
        start: async () => success(undefined),
        stop: async () => success(undefined),
      } as unknown as WorkerService;
    } else {
      this._workerService = new WorkerService({
        rabbitmqUrl,
        enabled: rabbitmqEnabled,
        emailService: this._emailService,
        usuarioRepository: this._usuarioRepository,
        listaRepository: this._listaRepository,
        permisoRepository: this._permisoRepository,
        auditRepository: this._auditRepository,
        logger: new Logger('WorkerService'),
      });
    }

    // Configurar OutboxWorker (procesador de eventos outbox)
    if (this.isTestEnv) {
      this._outboxWorker = {
        start: async () => success(undefined),
        stop: async () => success(undefined),
      } as unknown as OutboxWorker;
    } else {
      this._outboxWorker = new OutboxWorker(
        this._outboxService,
        this._eventPublisher,
        DEFAULT_WORKER_CONFIG
      );
    }
  }

  private initializeUseCases(): void {
    // Verificación de email por código (item 3)
    this._requestEmailVerificationCode = new RequestEmailVerificationCode(
      this._usuarioRepository,
      this._emailVerificationCodeRepository,
      this._emailService
    );
    this._verifyEmailCode = new VerifyEmailCode(
      this._usuarioRepository,
      this._emailVerificationCodeRepository
    );

    // Restablecimiento de contraseña por código (item 9c)
    this._requestPasswordResetCode = new RequestPasswordResetCode(
      this._usuarioRepository,
      this._passwordResetCodeRepository,
      this._emailService
    );
    this._resetPasswordWithCode = new ResetPasswordWithCode(
      this._usuarioRepository,
      this._passwordResetCodeRepository,
      this._passwordHasher
    );

    this._registerUser = new RegisterUser(
      this._usuarioRepository,
      this._passwordHasher,
      this._turnstileVerifier,
      this._requestEmailVerificationCode
    );

    this._authenticateUser = new AuthenticateUser(
      this._usuarioRepository,
      this._passwordHasher,
      this._tokenService,
      this._mfaRepository,
      this._loginAttemptRecorder
    );

    // Renovación de sesión (POST /auth/refresh)
    this._refreshTokens = new RefreshTokens(this._tokenService, this._usuarioRepository);
    // Cierre de sesión (POST /auth/logout)
    this._logoutTokens = new LogoutTokens(this._usuarioRepository);

    // GDPR (item 15): exportar datos y solicitar eliminación de cuenta
    this._requestAccountDeletion = new RequestAccountDeletion(
      this._usuarioRepository,
      this._passwordHasher
    );
    this._exportMyData = new ExportMyData(
      this._usuarioRepository,
      this._listaRepository,
      this._productoRepository,
      this._categoriaRepository,
      this._tiendaRepository,
      this._blueprintRepository,
      this._permisoRepository,
      this._invitacionRepository
    );

    // Perfil del usuario (13A)
    this._updateProfile = new UpdateProfile(this._usuarioRepository);
    this._changePassword = new ChangePassword(this._usuarioRepository, this._passwordHasher);

    // MFA (TOTP) use cases
    this._getMfaStatus = new GetMfaStatus(this._usuarioRepository, this._mfaRepository, this._passkeyRepository);
    this._setupTotp = new SetupTotp(this._usuarioRepository, this._passwordHasher);
    this._verifyEnableTotp = new VerifyEnableTotp(
      this._usuarioRepository,
      this._mfaRepository,
      this._passwordHasher,
      this._emailService
    );
    this._disableTotp = new DisableTotp(
      this._usuarioRepository,
      this._mfaRepository,
      this._passwordHasher,
      this._emailService
    );
    this._mfaLogin = new MfaLogin(this._usuarioRepository, this._mfaRepository, this._tokenService, this._loginAttemptRecorder);

    // Passkeys (fase 2)
    this._stepUpPasswordVerifier = new StepUpPasswordVerifier(this._usuarioRepository, this._passwordHasher);
    this._registerPasskeyOptions = new RegisterPasskeyOptions(
      this._stepUpPasswordVerifier,
      this._mfaRepository,
      this._passkeyRepository
    );
    this._registerPasskeyVerify = new RegisterPasskeyVerify(
      this._stepUpPasswordVerifier,
      this._mfaRepository,
      this._passkeyRepository
    );
    this._passkeyLoginOptions = new PasskeyLoginOptions(this._mfaRepository);
    this._passkeyLoginVerify = new PasskeyLoginVerify(
      this._mfaRepository,
      this._passkeyRepository,
      this._usuarioRepository,
      this._tokenService
    );
    this._listPasskeys = new ListPasskeys(this._passkeyRepository);
    this._renamePasskey = new RenamePasskey(this._passkeyRepository);
    this._deletePasskey = new DeletePasskey(this._stepUpPasswordVerifier, this._passkeyRepository);

    // Lista use cases
    this._createList = new CreateList(this._listaRepository);

    this._getUserLists = new GetUserLists(
      this._listaRepository
    );

    this._updateList = new UpdateList(
      this._listaRepository,
      this._outboxService
    );

    this._deleteList = new DeleteList(
      this._listaRepository,
      this._outboxService
    );

    this._getListById = new GetListById(
      this._listaRepository,
      this._permisoRepository
    );

    // Product use cases
    this._addProduct = new AddProduct({
      productoRepository: this._productoRepository,
      listaRepository: this._listaRepository,
      categoriaRepository: this._categoriaRepository,
      tiendaRepository: this._tiendaRepository,
      permisoRepository: this._permisoRepository,
      aiService: this._aiService,
      outboxService: this._outboxService // Opcional
    });

    this._updateProduct = new UpdateProduct(
      this._productoRepository,
      this._outboxService
    );

    this._markProductAsPurchased = new MarkProductAsPurchased(
      this._productoRepository,
      this._outboxService
    );

    this._deleteProduct = new DeleteProduct(
      this._productoRepository,
      this._outboxService
    );

    this._getProducts = new GetProducts(
      this._productoRepository,
      this._listaRepository,
      this._permisoRepository
    );

    this._reorderProducts = new ReorderProducts(
      this._productoRepository,
      this._listaRepository,
      this._permisoRepository
    );

    this._getProductRecommendations = new GetProductRecommendations(
      this._listaRepository,
      this._productoRepository,
      this._categoriaRepository,
      this._aiService
    );

    // Category use cases
    this._createCategory = new CreateCategory(
      this._categoriaRepository,
      this._tiendaRepository
    );

    this._getCategoriesByStore = new GetCategoriesByStore(
      this._categoriaRepository,
      this._tiendaRepository
    );

    this._updateCategory = new UpdateCategory(
      this._categoriaRepository,
      this._tiendaRepository
    );

    this._deleteCategory = new DeleteCategory(
      this._categoriaRepository,
      this._productoRepository
    );

    // Store use cases
    this._createStore = new CreateStore(
      this._tiendaRepository
    );

    this._getStores = new GetStores(
      this._tiendaRepository
    );

    this._updateStore = new UpdateStore(
      this._tiendaRepository
    );

    this._deleteStore = new DeleteStore(
      this._tiendaRepository
    );

    // Invitation Use Cases
    this._shareList = new ShareList(
      this._listaRepository,
      this._usuarioRepository,
      this._invitacionRepository,
      this._permisoRepository,
      this._hashGenerator,
      this._outboxService
    );

    this._accessSharedList = new AccessSharedList(
      this._listaRepository,
      this._usuarioRepository,
      this._invitacionRepository,
      this._permisoRepository
    );

    this._managePermissions = new ManagePermissions(
      this._listaRepository,
      this._usuarioRepository,
      this._permisoRepository
    );

    this._cancelInvitation = new CancelInvitation(
      this._listaRepository,
      this._usuarioRepository,
      this._invitacionRepository,
      this._permisoRepository
    );

    this._declineInvitation = new DeclineInvitation(
      this._usuarioRepository,
      this._invitacionRepository
    );

    this._impersonateUser = new ImpersonateUser(
      this._usuarioRepository,
      this._tokenService,
      this._auditRepository
    );

    this._endImpersonation = new EndImpersonation(
      this._usuarioRepository,
      this._tokenService,
      this._auditRepository
    );

    this._getAdminUsers = new GetAdminUsers(
      this._usuarioRepository,
      this._listaRepository,
      this._productoRepository
    );

    this._updateUserStatus = new UpdateUserStatus(
      this._usuarioRepository
    );

    this._getSecurityOverview = new GetSecurityOverview(
      this._loginAttemptRepository,
      this._usuarioRepository,
      this._turnstileVerifier
    );

    this._getLoginAttempts = new GetLoginAttempts(this._loginAttemptRepository);

    this._getSecurityAlerts = new GetSecurityAlerts(
      this._loginAttemptRepository,
      this._usuarioRepository
    );

    this._getAdminMetricsOverview = new GetAdminMetricsOverview(
      this._adminMetricsRepository,
      this._loginAttemptRepository,
      this._backupRepository,
      this._aiUsageEventRepository
    );

    this._getBackups = new GetBackups(this._backupRepository);

    this._requestBackup = new RequestBackup(this._backupRepository);

    this._downloadBackup = new DownloadBackup(
      this._backupRepository,
      this._backupFileStore
    );

    this._requestRestore = new RequestRestore(this._backupRepository);

    this._bulkCategorizeProducts = new BulkCategorizeProducts(
      this._aiService,
      this._usuarioRepository,
      this._categoriaRepository
    );

    // Analytics
    this._getCollaborativeDashboard = new GetCollaborativeDashboard(
      this._analyticsRepository
    );

    this._getCategorySuggestions = new GetCategorySuggestionsUseCase({
      aiService: this._aiService,
      productoRepository: this._productoRepository,
      categoriaRepository: this._categoriaRepository,
    });

    this._getAuditHistoryForList = new GetAuditHistoryForList(this._auditRepository);
    this._getAuditHistoryForProduct = new GetAuditHistoryForProduct(this._auditRepository);
    this._getGlobalAuditHistory = new GetGlobalAuditHistory(this._auditRepository);
  }

  private initializeRealtime(): void {
    this._realTimeGateway = new RealTimeGateway();
  }

  /**
   * Jobs programados (GDPR, item 15): el scheduler estaba definido pero nunca
   * se instanciaba, así que ningún job corría en producción. Se inicializa
   * aquí; main.ts arranca los jobs tras conectar a la base de datos.
   */
  private initializeScheduler(): void {
    this._securityScheduler = new SecurityScheduler(this._prisma, new Logger('SecurityScheduler'));
  }

  private initializeControllers(): void {
    this._authController = new AuthController({
      registerUser: this._registerUser,
      authenticateUser: this._authenticateUser,
      refreshTokens: this._refreshTokens,
      logoutTokens: this._logoutTokens,
      updateProfile: this._updateProfile,
      changePassword: this._changePassword,
      requestAccountDeletion: this._requestAccountDeletion,
      exportMyData: this._exportMyData,
      requestEmailVerificationCode: this._requestEmailVerificationCode,
      verifyEmailCode: this._verifyEmailCode,
      requestPasswordResetCode: this._requestPasswordResetCode,
      resetPasswordWithCode: this._resetPasswordWithCode,
      usuarioRepository: this._usuarioRepository,
    });

    this._mfaController = new MfaController({
      getMfaStatus: this._getMfaStatus,
      setupTotp: this._setupTotp,
      verifyEnableTotp: this._verifyEnableTotp,
      disableTotp: this._disableTotp,
      mfaLogin: this._mfaLogin,
      registerPasskeyOptions: this._registerPasskeyOptions,
      registerPasskeyVerify: this._registerPasskeyVerify,
      passkeyLoginOptions: this._passkeyLoginOptions,
      passkeyLoginVerify: this._passkeyLoginVerify,
      listPasskeys: this._listPasskeys,
      renamePasskey: this._renamePasskey,
      deletePasskey: this._deletePasskey,
    });

    this._listController = new ListController(
      this._createList,
      this._getUserLists,
      this._updateList,
      this._deleteList,
      this._getListById,
      this._realTimeGateway
    );

    this._productController = new ProductController(
      this._addProduct,
      this._updateProduct,
      this._markProductAsPurchased,
      this._deleteProduct,
      this._getProducts,
      this._reorderProducts,
      this._realTimeGateway
    );

    this._categoryController = new CategoryController(
      this._createCategory,
      this._getCategoriesByStore,
      this._updateCategory,
      this._deleteCategory
    );

    this._storeController = new StoreController(
      this._createStore,
      this._getStores,
      this._updateStore,
      this._deleteStore
    );

    this._invitationController = new InvitationController(
      this._shareList,
      this._accessSharedList,
      this._managePermissions,
      this._cancelInvitation,
      this._invitacionRepository,
      this._permisoRepository,
      this._declineInvitation,
      this._usuarioRepository,
      this._listaRepository
    );

    this._adminController = new AdminController(
      this._impersonateUser,
      this._endImpersonation,
      this._auditRepository,
      this._getAdminUsers,
      this._updateUserStatus,
      this._getSecurityOverview,
      this._getLoginAttempts,
      this._getSecurityAlerts,
      this._getBackups,
      this._requestBackup,
      this._downloadBackup,
      this._requestRestore,
      this._getAdminMetricsOverview
    );

    this._recommendationsController = new RecommendationsController(
      this._getProductRecommendations
    );

    this._aiController = new AIController(
      this._getCategorySuggestions,
      this._bulkCategorizeProducts,
      new AnalyzePurchaseHabitsUseCase(
        this._usuarioRepository,
        this._listaRepository,
        this._productoRepository,
        this._categoriaRepository,
        this._tiendaRepository,
        this._cachedAIService
      ),
      this._getAIUsage,
      this._aiHealthChecker
    );

    this._auditController = new AuditController(
      this._getAuditHistoryForList,
      this._getAuditHistoryForProduct,
      this._getGlobalAuditHistory
    );

    this._dashboardController = new DashboardController(
      this._metricsCollector,
      this._cachedAIService,
      this._getCollaborativeDashboard
    );

    // CU-32: Listas inteligentes por ocasión
    const createOccasionListUseCase = new CreateOccasionListUseCase({
      aiService: this._cachedAIService,
      listaRepository: this._listaRepository,
      productoRepository: this._productoRepository,
      tiendaRepository: this._tiendaRepository,
      categoriaRepository: this._categoriaRepository
    });
    this._occasionListController = new OccasionListController(createOccasionListUseCase);

    // Integridad de cache (auditoría de seguridad en memoria, independiente de la BD)
    const integritySecurityAudit = new SecurityAuditService(
      new InMemoryAuditRepository(),
      new Logger('CacheIntegrityAudit')
    );
    const cacheIntegrityService = new CacheIntegrityService(
      new Logger('CacheIntegrityService'),
      integritySecurityAudit
    );
    this._cacheIntegrityController = new CacheIntegrityController(
      cacheIntegrityService,
      this._cachedAIService.cacheClient,
      new Logger('CacheIntegrityController')
    );

    // Inicializar middleware de autenticación
    this._authMiddleware = createAuthMiddleware({
      tokenService: this._tokenService,
      usuarioRepository: this._usuarioRepository,
    });
  }

  // Getters para acceder a las dependencias

  public get prisma(): PrismaClient {
    return this._prisma;
  }

  public get securityScheduler(): SecurityScheduler {
    return this._securityScheduler;
  }

  public get usuarioRepository(): IUsuarioRepository {
    return this._usuarioRepository;
  }

  public get emailVerificationCodeRepository(): IEmailVerificationCodeRepository {
    return this._emailVerificationCodeRepository;
  }

  public get passwordResetCodeRepository(): IPasswordResetCodeRepository {
    return this._passwordResetCodeRepository;
  }

  public get listaRepository(): IListaRepository {
    return this._listaRepository;
  }

  public get productoRepository(): IProductoRepository {
    return this._productoRepository;
  }

  public get passwordHasher(): IPasswordHasher {
    return this._passwordHasher;
  }

  public get tokenService(): ITokenService {
    return this._tokenService;
  }

  public get eventPublisher(): IEventPublisher {
    return this._eventPublisher;
  }

  public get outboxService(): IOutboxService {
    return this._outboxService;
  }

  public get outboxWorker(): OutboxWorker {
    return this._outboxWorker;
  }

  public get emailService(): IEmailService {
    return this._emailService;
  }

  public get aiService(): IAIService {
    return this._aiService;
  }

  public get workerService(): WorkerService {
    return this._workerService;
  }

  public get hashGenerator(): IInvitationHashGenerator {
    return this._hashGenerator;
  }

  public get invitacionRepository(): IInvitacionRepository {
    return this._invitacionRepository;
  }

  public get permisoRepository(): IPermisoRepository {
    return this._permisoRepository;
  }

  public get registerUser(): RegisterUser {
    return this._registerUser;
  }

  public get authenticateUser(): AuthenticateUser {
    return this._authenticateUser;
  }

  public get mfaController(): MfaController {
    return this._mfaController;
  }

  public get createList(): CreateList {
    return this._createList;
  }

  public get getUserLists(): GetUserLists {
    return this._getUserLists;
  }

  public get updateList(): UpdateList {
    return this._updateList;
  }

  public get deleteList(): DeleteList {
    return this._deleteList;
  }

  public get addProduct(): AddProduct {
    return this._addProduct;
  }

  public get updateProduct(): UpdateProduct {
    return this._updateProduct;
  }

  public get markProductAsPurchased(): MarkProductAsPurchased {
    return this._markProductAsPurchased;
  }

  public get deleteProduct(): DeleteProduct {
    return this._deleteProduct;
  }

  public get getProducts(): GetProducts {
    return this._getProducts;
  }

  public get reorderProducts(): ReorderProducts {
    return this._reorderProducts;
  }

  public get authController(): AuthController {
    return this._authController;
  }

  public get listController(): ListController {
    return this._listController;
  }

  public get productController(): ProductController {
    return this._productController;
  }

  public get categoriaRepository(): ICategoriaRepository {
    return this._categoriaRepository;
  }

  public get tiendaRepository(): ITiendaRepository {
    return this._tiendaRepository;
  }

  public get createCategory(): CreateCategory {
    return this._createCategory;
  }

  public get getCategoriesByStore(): GetCategoriesByStore {
    return this._getCategoriesByStore;
  }

  public get updateCategory(): UpdateCategory {
    return this._updateCategory;
  }

  public get deleteCategory(): DeleteCategory {
    return this._deleteCategory;
  }

  public get createStore(): CreateStore {
    return this._createStore;
  }

  public get getStores(): GetStores {
    return this._getStores;
  }

  public get updateStore(): UpdateStore {
    return this._updateStore;
  }

  public get deleteStore(): DeleteStore {
    return this._deleteStore;
  }

  public get categoryController(): CategoryController {
    return this._categoryController;
  }

  public get storeController(): StoreController {
    return this._storeController;
  }

  public get shareList(): ShareList {
    return this._shareList;
  }

  public get accessSharedList(): AccessSharedList {
    return this._accessSharedList;
  }

  public get managePermissions(): ManagePermissions {
    return this._managePermissions;
  }

  public get cancelInvitation(): CancelInvitation {
    return this._cancelInvitation;
  }

  public get invitationController(): InvitationController {
    return this._invitationController;
  }

  public get adminController(): AdminController {
    return this._adminController;
  }

  public get recommendationsController(): RecommendationsController {
    return this._recommendationsController;
  }

  public get aiController(): AIController {
    return this._aiController;
  }

  public get aiConfigService(): AIConfigService {
    return this._aiConfigService;
  }

  public get aiConfigController(): AIConfigController {
    return this._aiConfigController;
  }

  public get auditController(): AuditController {
    return this._auditController;
  }

  public get dashboardController(): DashboardController {
    return this._dashboardController;
  }

  public get metricsCollector(): MetricsCollector {
    return this._metricsCollector;
  }

  public get blueprintRepository(): IBlueprintRepository {
    return this._blueprintRepository;
  }

  public get occasionListController(): OccasionListController {
    return this._occasionListController;
  }

  public get cacheIntegrityController(): CacheIntegrityController {
    return this._cacheIntegrityController;
  }

  public get cachedAIService(): CachedAIService {
    return this._cachedAIService;
  }

  public get authMiddleware(): express.RequestHandler {
    return this._authMiddleware;
  }

  public get realTimeGateway(): RealTimeGateway {
    return this._realTimeGateway;
  }

  /**
   * Conecta a la base de datos
   */
  public async connect(): Promise<void> {
    try {
      if (this.isTestEnv) {
        return;
      }
      await this._prisma.$connect();
      console.log('✅ Base de datos conectada');
    } catch (error) {
      console.error('❌ Error conectando a la base de datos:', error);
      throw error;
    }
  }

  /**
   * Desconecta de la base de datos
   */
  public async disconnect(): Promise<void> {
    try {
      if (this.isTestEnv) {
        return;
      }
      await this._prisma.$disconnect();
      console.log('✅ Base de datos desconectada');
    } catch (error) {
      console.error('❌ Error desconectando de la base de datos:', error);
      throw error;
    }
  }

  /**
   * Comprueba el estado de la conexión a la base de datos
   */
  public async healthCheck(): Promise<boolean> {
    try {
      if (this.isTestEnv) {
        return true;
      }
      await this._prisma.$queryRaw`SELECT 1`;
      return true;
    } catch (error) {
      console.error('❌ Health check de base de datos falló:', error);
      return false;
    }
  }
}
