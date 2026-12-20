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
import { AbstractCustomerRepository } from "./ports/driven/customer.repository.port";
import { AbstractOrderGiverRepository } from "./ports/driven/order-giver.repository.port";
import { MongoCustomerRepository } from "./driven/persistence/customer.mongo.repository";
import { MongoOrderGiverRepository } from "./driven/persistence/order-giver.mongo.repository";
import { AbstractCustomersGatewayService } from "./ports/driving/customers.gateway.service.port";
import { CustomersGatewayService } from "./domain/customers.gateway.service";
import { AbstractOrderGiversGatewayService } from "./ports/driving/order-givers.gateway.service.port";
import { OrderGiversGatewayService } from "./domain/order-givers.gateway.service";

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
    { provide: AbstractCustomerRepository, useClass: MongoCustomerRepository },
    { provide: AbstractOrderGiverRepository, useClass: MongoOrderGiverRepository },
    { provide: AbstractCustomersService, useClass: CustomersService },
    { provide: AbstractOrderGiversService, useClass: OrderGiversService },
    { provide: AbstractCustomersDataImportService, useClass: CustomersDataImportService },
    { provide: AbstractCustomersGatewayService, useClass: CustomersGatewayService },
    { provide: AbstractOrderGiversGatewayService, useClass: OrderGiversGatewayService },
  ],
  exports: [
    AbstractCustomersService,
    AbstractOrderGiversService,
    AbstractCustomersDataImportService,
    AbstractCustomersGatewayService,
    AbstractOrderGiversGatewayService,
  ],
})
export class CustomersModule {}
