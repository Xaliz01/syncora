import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { MongooseModule } from "@nestjs/mongoose";
import { AbstractIntegrationsService } from "./ports/driving/integrations.service.port";
import { IntegrationsService } from "./domain/integrations.service";
import {
  BILLING_PROVIDER_ADAPTERS,
  type BillingProviderAdapter,
} from "./driven/providers/billing-provider.adapter";
import { DemoBillingAdapter } from "./driven/providers/demo.billing.adapter";
import { PennylaneBillingAdapter } from "./driven/providers/pennylane.billing.adapter";
import { QontoBillingAdapter } from "./driven/providers/qonto.billing.adapter";
import {
  IntegrationCredentialSchema,
  IntegrationSyncSchema,
} from "./driven/persistence/integration.schema";
import { CronRunSchema } from "./driven/persistence/cron-run.schema";
import { CronRunRecorder } from "./domain/cron-run.recorder";
import { AbstractCronRunRepository } from "./ports/driven/cron-run.repository.port";
import { MongoCronRunRepository } from "./driven/persistence/cron-run.mongo.repository";
import { AbstractIntegrationCredentialRepository } from "./ports/driven/integration-credential.repository.port";
import { MongoIntegrationCredentialRepository } from "./driven/persistence/integration-credential.mongo.repository";
import { AbstractIntegrationSyncRepository } from "./ports/driven/integration-sync.repository.port";
import { MongoIntegrationSyncRepository } from "./driven/persistence/integration-sync.mongo.repository";
@Module({
  imports: [
    HttpModule.register({ timeout: 30000, maxRedirects: 0 }),
    MongooseModule.forFeature(
      [
        { name: "IntegrationCredential", schema: IntegrationCredentialSchema },
        { name: "IntegrationSync", schema: IntegrationSyncSchema },
        { name: "CronRun", schema: CronRunSchema },
      ],
      "integrations",
    ),
  ],
  providers: [
    { provide: AbstractCronRunRepository, useClass: MongoCronRunRepository },
    {
      provide: AbstractIntegrationCredentialRepository,
      useClass: MongoIntegrationCredentialRepository,
    },
    { provide: AbstractIntegrationSyncRepository, useClass: MongoIntegrationSyncRepository },
    PennylaneBillingAdapter,
    QontoBillingAdapter,
    DemoBillingAdapter,
    {
      provide: BILLING_PROVIDER_ADAPTERS,
      useFactory: (
        pennylane: PennylaneBillingAdapter,
        qonto: QontoBillingAdapter,
        demo: DemoBillingAdapter,
      ) =>
        new Map<string, BillingProviderAdapter>([
          [pennylane.provider, pennylane],
          [qonto.provider, qonto],
          [demo.provider, demo],
        ]),
      inject: [PennylaneBillingAdapter, QontoBillingAdapter, DemoBillingAdapter],
    },
    { provide: AbstractIntegrationsService, useClass: IntegrationsService },
    CronRunRecorder,
  ],
  exports: [AbstractIntegrationsService, CronRunRecorder],
})
export class IntegrationsModule {}
