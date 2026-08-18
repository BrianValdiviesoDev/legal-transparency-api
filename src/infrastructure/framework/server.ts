import express, { Express, Request, Response } from "express";
import { ErrorHandler } from "./middlewares/errorHandler";
import { JwtMiddleware } from "./middlewares/auth";
import { registerHttpLogger } from "./middlewares/httpLogger";

const app = async (): Promise<Express> => {
    const app = express();
    app.use(express.json());

    registerHttpLogger(app);

    app.get("/health", (req: Request, res: Response) => {
        const healthCheck = {
            status: "ok",
            uptime: process.uptime(),
            timestamp: new Date().toISOString(),
        };
        res.status(200).send(healthCheck);
    });

    app.use(JwtMiddleware.verifyJWT);

    app.get("/me", (req: Request, res: Response) => {
        const user = req.user;
        res.status(200).send({ user });
    });

    app.use(ErrorHandler.handle);

    return app;
};
export default app;
