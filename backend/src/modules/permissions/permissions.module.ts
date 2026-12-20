import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AbstractPermissionsService } from "./ports/driving/permissions.service.port";
import { PermissionsService } from "./domain/permissions.service";
import { PermissionProfileSchema } from "./driven/persistence/permission-profile.schema";
import { UserPermissionAssignmentSchema } from "./driven/persistence/user-permission-assignment.schema";
import { InvitationSchema } from "./driven/persistence/invitation.schema";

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
  providers: [{ provide: AbstractPermissionsService, useClass: PermissionsService }],
  exports: [AbstractPermissionsService],
})
export class PermissionsModule {}
