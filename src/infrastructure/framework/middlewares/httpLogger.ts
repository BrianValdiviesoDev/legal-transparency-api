import { Express } from "express";
import morgan from "morgan";
import { logger } from "../winston";

const morganFormat = ":method :url :status (:response-time ms)";

export const registerHttpLogger = (app: Express): void => {
    app.use(
        morgan(morganFormat, {
            skip: (_, res) => res.statusCode >= 400,
            stream: { write: (msg) => logger.info(msg.trim()) },
        })
    );
    app.use(
        morgan(morganFormat, {
            skip: (_, res) => res.statusCode < 400 || res.statusCode >= 500,
            stream: { write: (msg) => logger.warn(msg.trim()) },
        })
    );
    app.use(
        morgan(morganFormat, {
            skip: (_, res) => res.statusCode < 500,
            stream: { write: (msg) => logger.error(msg.trim()) },
        })
    );
};
