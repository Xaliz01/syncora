import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { CustomerSchema } from "./driven/persistence/customer.schema";
import { OrderGiverSchema } from "./driven/persistence/order-giver.schema";
import { AbstractCustomersService } from "./ports/driving/customers.service.port";
import { CustomersService } from "./domain/customers.service";
import { AbstractOrderGiversService } from "./ports/driving/order-givers.service.port";
import { OrderGiversService } from "./domain/order-givers.service";
import { AbstractCustomersDataImportService } from "./ports/driving/customers-data-import.service.port";
import { CustomersDataImportService } from "./domain/customers-data-import.service";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "Customer", schema: CustomerSchema },
        { name: "OrderGiver", schema: OrderGiverSchema },
      ],
      "customers",
    ),
  ],
  providers: [
    { provide: AbstractCustomersService, useClass: CustomersService },
    { provide: AbstractOrderGiversService, useClass: OrderGiversService },
    { provide: AbstractCustomersDataImportService, useClass: CustomersDataImportService },
  ],
  exports: [
    AbstractCustomersService,
    AbstractOrderGiversService,
    AbstractCustomersDataImportService,
  ],
})
export class CustomersDomainModule {}
