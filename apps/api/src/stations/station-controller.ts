import type { Station, StationPosition, StationSnapshot } from "@beets/common";
import type { Response } from "express";
import { ApiRoutes } from "@beets/common";
import {
    Body,
    Controller,
    Get,
    Header,
    Inject,
    Param,
    Put,
    Res,
} from "@nestjs/common";
import type { ErrorResponses } from "../controllers/controller-result.js";
import type {
    IStationService,
    CreateStationError,
    GetStationError,
    ListStationsError,
} from "./station-service.js";
import { AuthoringDocument } from "../content-authoring/authoring-document.js";
import { ControllerResult } from "../controllers/controller-result.js";
import { StationService } from "./station-service.js";

const READ_ERRORS = {
    "invalid-station": { message: "Invalid station ID", status: 400 },
    "invalid-station-content": { message: "Station unavailable", status: 503 },
    "not-found": { message: "Station not found", status: 404 },
    rejected: { message: "Station unavailable", status: 503 },
    "storage-unavailable": { message: "Station unavailable", status: 503 },
} satisfies ErrorResponses<GetStationError>;

const LIST_STATIONS_ERRORS = {
    "not-found": { message: "Stations unavailable", status: 503 },
    rejected: { message: "Stations unavailable", status: 503 },
    "storage-unavailable": { message: "Stations unavailable", status: 503 },
} satisfies ErrorResponses<ListStationsError>;

const CREATE_STATION_ERRORS = {
    "invalid-station": { message: "Invalid station", status: 400 },
    "not-found": { message: "Station not found", status: 404 },
    rejected: {
        message:
            "Could not save Station. Check references and use a unique station slug.",
        status: 400,
    },
    "storage-unavailable": { message: "Station unavailable", status: 503 },
} satisfies ErrorResponses<CreateStationError>;

@Controller()
class StationController {
    constructor(@Inject(StationService) readonly service: IStationService) {}

    @Get(ApiRoutes.Station)
    @Header("Cache-Control", "no-store")
    async get(@Param("stationId") stationId: string): Promise<StationSnapshot> {
        return ControllerResult.unwrap(
            await this.service.get(stationId),
            READ_ERRORS
        );
    }

    @Get(ApiRoutes.StationPosition)
    @Header("Cache-Control", "no-store")
    async getPosition(
        @Param("stationId") stationId: string
    ): Promise<StationPosition> {
        return ControllerResult.unwrap(
            await this.service.getPosition(stationId),
            READ_ERRORS
        );
    }

    @Get(ApiRoutes.Stations)
    @Header("Cache-Control", "no-store")
    async list(): Promise<Station[]> {
        return ControllerResult.unwrap(
            await this.service.list(),
            LIST_STATIONS_ERRORS
        );
    }

    @Put(ApiRoutes.SaveStation)
    @Header("Cache-Control", "no-store")
    @AuthoringDocument({
        invalidJson: "Invalid authoring JSON",
        limit: "1mb",
        tooLarge: "Authoring document exceeds 1 MB",
    })
    async upsert(
        @Param("stationId") stationId: string,
        @Body() body: unknown,
        @Res({ passthrough: true }) response: Response
    ): Promise<Station> {
        const result = ControllerResult.unwrap(
            await this.service.upsert(stationId, body),
            CREATE_STATION_ERRORS
        );

        response.status(result.created ? 201 : 200);

        return result.station;
    }
}

export { StationController };
