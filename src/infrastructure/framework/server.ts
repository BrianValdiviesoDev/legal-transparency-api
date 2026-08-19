import express, { Express, Request, Response } from "express";
import { ErrorHandler } from "./middlewares/errorHandler";
import { JwtMiddleware } from "./middlewares/auth";
import { registerHttpLogger } from "./middlewares/httpLogger";
import { createInitiativesRouter } from "./initiatives/initiatives.router";
import { MongoConnection } from "../out/mongo/mongoConnection";
import { InitiativeMongoAdapter } from "../out/mongo/initiatives/InitiativeMongoAdapter";
import { CongressInitiativesRepository } from "../out/congress/CongressInitiativesRepository";
import { InitiativesController } from "../in/api/initiatives/InitiativesController";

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

    if (!process.env.MONGO_URI) {
        throw new Error("MONGO_URI environment variable is not set.");
    }

    await MongoConnection.connect(process.env.MONGO_URI);

    const initiativeRepo = new InitiativeMongoAdapter();
    const congressRepo = new CongressInitiativesRepository();
    const initiativesCtrl = new InitiativesController(congressRepo, initiativeRepo);

    app.use("/api/initiatives", createInitiativesRouter(initiativesCtrl));

    app.use(JwtMiddleware.verifyJWT);

    app.get("/me", (req: Request, res: Response) => {
        const user = req.user;
        res.status(200).send({ user });
    });

    app.use(ErrorHandler.handle);

    return app;
};
export default app;
