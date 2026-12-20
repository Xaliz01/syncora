import { MODULE_METADATA } from "@nestjs/common/constants";
import { GatewayHttpModule } from "../shared.module";
import { UsersModule } from "../../modules/users/users.module";

describe("GatewayHttpModule", () => {
  it("re-exports users so JwtAuthGuard can resolve sessions in every controller module", () => {
    const exported = Reflect.getMetadata(MODULE_METADATA.EXPORTS, GatewayHttpModule) as unknown[];
    expect(exported).toContain(UsersModule);
  });
});
