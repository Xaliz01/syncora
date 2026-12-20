import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { DocumentSchema } from "./driven/persistence/document.schema";
import { AbstractDocumentsService } from "./ports/driving/documents.service.port";
import { DocumentsService } from "./domain/documents.service";
import { AbstractStorageProvider } from "../../shared/driven/storage/storage.port";
import { LocalStorageProvider } from "../../shared/driven/storage/local-storage.provider";
import { S3StorageProvider } from "../../shared/driven/storage/s3-storage.provider";
import { AbstractDocumentRepository } from "./ports/driven/document.repository.port";
import { MongoDocumentRepository } from "./driven/persistence/document.mongo.repository";

const useS3 = process.env.STORAGE_PROVIDER === "s3";

@Module({
  imports: [
    MongooseModule.forFeature([{ name: "DocumentRecord", schema: DocumentSchema }], "documents"),
  ],
  providers: [
    {
      provide: AbstractStorageProvider,
      useClass: useS3 ? S3StorageProvider : LocalStorageProvider,
    },
    { provide: AbstractDocumentRepository, useClass: MongoDocumentRepository },
    { provide: AbstractDocumentsService, useClass: DocumentsService },
  ],
  exports: [AbstractDocumentsService, AbstractStorageProvider],
})
export class DocumentsModule {}
