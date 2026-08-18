import { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/errorFactory";
import { logger } from "../winston";

export class ErrorHandler {
    static handle(err: unknown, req: Request, res: Response, next: NextFunction): void {
        if (err instanceof AppError) {
            res.status(err.statusCode).json({ code: err.code, message: err.message });
            logger.debug(
                `ErrorHandler: Responding with status ${err.statusCode} and message: ${err.message}`
            );
            return;
        }
        const message = err instanceof Error ? err.message : "Unexpected error";
        res.status(500).json({ code: "INTERNAL_ERROR", message });
    }
}
