import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { InvoiceSchema } from "./driven/persistence/invoice.schema";
import { InvoiceSequenceSchema } from "./driven/persistence/invoice-sequence.schema";
import { AbstractInvoicesService } from "./ports/driving/invoices.service.port";
import { InvoicesService } from "./domain/invoices.service";
import { NotificationsDomainModule } from "../notifications/notifications.module";

@Module({
  imports: [
    NotificationsDomainModule,
    MongooseModule.forFeature(
      [
        { name: "Invoice", schema: InvoiceSchema },
        { name: "InvoiceSequence", schema: InvoiceSequenceSchema },
      ],
      "billing",
    ),
  ],
  providers: [{ provide: AbstractInvoicesService, useClass: InvoicesService }],
  exports: [AbstractInvoicesService],
})
export class BillingDomainModule {}
