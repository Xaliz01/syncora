import { Module } from "@nestjs/common";
import { HttpModule } from "@nestjs/axios";
import { MongooseModule } from "@nestjs/mongoose";
import { InvoiceSchema } from "./driven/persistence/invoice.schema";
import { InvoiceSequenceSchema } from "./driven/persistence/invoice-sequence.schema";
import { AbstractInvoicesService } from "./ports/driving/invoices.service.port";
import { InvoicesService } from "./domain/invoices.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { AbstractInvoiceSequenceRepository } from "./ports/driven/invoice-sequence.repository.port";
import { MongoInvoiceSequenceRepository } from "./driven/persistence/invoice-sequence.mongo.repository";
import { AbstractInvoiceRepository } from "./ports/driven/invoice.repository.port";
import { MongoInvoiceRepository } from "./driven/persistence/invoice.mongo.repository";
import { AbstractBillingGatewayService } from "./ports/driving/billing.gateway.service.port";
import { BillingGatewayService } from "./domain/billing.gateway.service";
import { CasesModule } from "../cases/cases.module";
import { CustomersModule } from "../customers/customers.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { DocumentsModule } from "../documents/documents.module";

@Module({
  imports: [
    HttpModule.register({ timeout: 60000, maxRedirects: 0 }),
    NotificationsModule,
    CasesModule,
    CustomersModule,
    OrganizationsModule,
    DocumentsModule,
    MongooseModule.forFeature(
      [
        { name: "Invoice", schema: InvoiceSchema },
        { name: "InvoiceSequence", schema: InvoiceSequenceSchema },
      ],
      "billing",
    ),
  ],
  providers: [
    { provide: AbstractInvoiceSequenceRepository, useClass: MongoInvoiceSequenceRepository },
    { provide: AbstractInvoiceRepository, useClass: MongoInvoiceRepository },
    { provide: AbstractInvoicesService, useClass: InvoicesService },
    { provide: AbstractBillingGatewayService, useClass: BillingGatewayService },
  ],
  exports: [AbstractInvoicesService, AbstractBillingGatewayService],
})
export class BillingModule {}
