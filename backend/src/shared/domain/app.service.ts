import { Injectable } from "@nestjs/common";
import { buildHealthPayload } from "@planwise/shared";
import { AbstractAppService } from "../ports/driving/app.service.port";
import { processServiceName } from "../../process-role";

@Injectable()
export class AppService extends AbstractAppService {
  getHealth() {
    return buildHealthPayload(processServiceName());
  }
}
