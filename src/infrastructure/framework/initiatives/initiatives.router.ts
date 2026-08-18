import { Router } from "express";
import { IngestInitiativesByDateRangeDto } from "../../../application/initiatives/InitiativesDto";
import { ValidationError } from "../../../shared/errors/errorFactory";
import { InitiativesController } from "../../in/api/initiatives/InitiativesController";

export function createInitiativesRouter(ctrl: InitiativesController): Router {
    const router = Router();

    router.post("/ingest", async (req, res, next) => {
        try {
            const { from, to, legislature } = req.body as { from?: string; to?: string; legislature?: string };
            if (!from || !to) {
                throw new ValidationError("`from` and `to` are required (format: YYYY-MM-DD)");
            }

            const dto: IngestInitiativesByDateRangeDto = {
                from: new Date(from),
                to: new Date(to),
                legislature,
            };
            res.status(200).json(await ctrl.ingestByDateRange(dto));
        } catch (err) {
            next(err);
        }
    });

    return router;
}
