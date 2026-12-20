import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { UserSchema } from "./driven/persistence/user.schema";
import { UserSessionSchema } from "./driven/persistence/user-session.schema";
import { UserPreferencesSchema } from "./driven/persistence/user-preferences.schema";
import { OrganizationMembershipSchema } from "./driven/persistence/organization-membership.schema";
import { EmailTemplateSchema } from "./driven/persistence/email-template.schema";
import { ProspectOutreachSchema } from "./driven/persistence/prospect-outreach.schema";
import { SupportImpersonationAuditSchema } from "./driven/persistence/support-impersonation-audit.schema";

import { AbstractUsersService } from "./ports/driving/users.service.port";
import { UsersService } from "./domain/users.service";
import { AbstractUserSessionsService } from "./ports/driving/user-sessions.service.port";
import { UserSessionsService } from "./domain/user-sessions.service";
import { AbstractUserPreferencesService } from "./ports/driving/user-preferences.service.port";
import { UserPreferencesService } from "./domain/user-preferences.service";
import { AbstractProspectOutreachService } from "./ports/driving/prospect-outreach.service.port";
import { ProspectOutreachService } from "./domain/prospect-outreach.service";
import { AbstractImpersonationAuditService } from "./ports/driving/impersonation-audit.service.port";
import { ImpersonationAuditService } from "./domain/impersonation-audit.service";
import { AbstractEmailTemplatesService } from "./ports/driving/email-templates.service.port";
import { EmailTemplatesService } from "./domain/email-templates.service";

@Module({
  imports: [
    MongooseModule.forFeature(
      [
        { name: "User", schema: UserSchema },
        { name: "UserSession", schema: UserSessionSchema },
        { name: "UserPreferences", schema: UserPreferencesSchema },
        { name: "OrganizationMembership", schema: OrganizationMembershipSchema },
        { name: "EmailTemplate", schema: EmailTemplateSchema },
        { name: "ProspectOutreach", schema: ProspectOutreachSchema },
        { name: "SupportImpersonationAudit", schema: SupportImpersonationAuditSchema },
      ],
      "users",
    ),
  ],
  providers: [
    { provide: AbstractUsersService, useClass: UsersService },
    { provide: AbstractUserSessionsService, useClass: UserSessionsService },
    { provide: AbstractUserPreferencesService, useClass: UserPreferencesService },
    { provide: AbstractProspectOutreachService, useClass: ProspectOutreachService },
    { provide: AbstractImpersonationAuditService, useClass: ImpersonationAuditService },
    { provide: AbstractEmailTemplatesService, useClass: EmailTemplatesService },
  ],
  exports: [
    AbstractUsersService,
    AbstractUserSessionsService,
    AbstractUserPreferencesService,
    AbstractProspectOutreachService,
    AbstractImpersonationAuditService,
    AbstractEmailTemplatesService,
  ],
})
export class UsersModule {}
