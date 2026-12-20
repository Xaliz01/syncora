import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AbstractPermissionsService } from "./ports/driving/permissions.service.port";
import { PermissionsService } from "./domain/permissions.service";
import { PermissionProfileSchema } from "./driven/persistence/permission-profile.schema";
import { UserPermissionAssignmentSchema } from "./driven/persistence/user-permission-assignment.schema";
import { InvitationSchema } from "./driven/persistence/invitation.schema";
import { AbstractInvitationRepository } from "./ports/driven/invitation.repository.port";
import { MongoInvitationRepository } from "./driven/persistence/invitation.mongo.repository";
import { AbstractPermissionProfileRepository } from "./ports/driven/permission-profile.repository.port";
import { MongoPermissionProfileRepository } from "./driven/persistence/permission-profile.mongo.repository";
import { AbstractUserPermissionAssignmentRepository } from "./ports/driven/user-permission-assignment.repository.port";
import { MongoUserPermissionAssignmentRepository } from "./driven/persistence/user-permission-assignment.mongo.repository";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "PermissionProfile", schema: PermissionProfileSchema },
        { name: "UserPermissionAssignment", schema: UserPermissionAssignmentSchema },
        { name: "Invitation", schema: InvitationSchema },
      ],
      "permissions",
    ),
  ],
  providers: [
    { provide: AbstractInvitationRepository, useClass: MongoInvitationRepository },
    { provide: AbstractPermissionProfileRepository, useClass: MongoPermissionProfileRepository },
    {
      provide: AbstractUserPermissionAssignmentRepository,
      useClass: MongoUserPermissionAssignmentRepository,
    },
    { provide: AbstractPermissionsService, useClass: PermissionsService },
  ],
  exports: [AbstractPermissionsService],
})
export class PermissionsModule {}
