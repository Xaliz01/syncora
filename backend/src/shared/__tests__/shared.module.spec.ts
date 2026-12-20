import { MODULE_METADATA } from "@nestjs/common/constants";
import { SharedModule } from "../shared.module";
import { UsersModule } from "../../modules/users/users.module";
import { PermissionsModule } from "../../modules/permissions/permissions.module";
import { DatabaseModule } from "../driven/mongo/database.module";

describe("SharedModule", () => {
  it("re-exports users so JwtAuthGuard can resolve sessions in every controller module", () => {
    const exported = Reflect.getMetadata(MODULE_METADATA.EXPORTS, SharedModule) as unknown[];
    expect(exported).toContain(UsersModule);
  });

  it("re-exports permissions used by organization controllers", () => {
    const exported = Reflect.getMetadata(MODULE_METADATA.EXPORTS, SharedModule) as unknown[];
    expect(exported).toContain(PermissionsModule);
  });

  it("exposes named Mongo connections to feature modules", () => {
    const exported = Reflect.getMetadata(MODULE_METADATA.EXPORTS, SharedModule) as unknown[];
    expect(exported).toContain(DatabaseModule);
  });
});
