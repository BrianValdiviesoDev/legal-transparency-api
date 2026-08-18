import { NextFunction, Request, Response } from "express";
import { ForbiddenError } from "../../../shared/errors/errorFactory";
import { IAuth } from "../../auth.interface";
import { AuthMapper } from "../../auth.mapper";
import { logger } from "../winston";

declare global {
    namespace Express {
        interface Request {
            user?: IAuth;
        }
    }
}

export class JwtMiddleware {
    static verifyJWT = (req: Request, res: Response, next: NextFunction) => {
        const token = req.headers.authorization?.split(" ")[1];
        if (!token || token.length === 0) throw new ForbiddenError("Missing token");

        try {
            const decodedPayload = this.decode(token);
            const now = Math.floor(Date.now() / 1000);
            if (decodedPayload.exp < now) throw new ForbiddenError("Token expired");

            const auth = new AuthMapper(
                decodedPayload.email,
                decodedPayload.realm_access?.roles || [],
                decodedPayload.name
            ).toAuth();
            req.user = auth;
            next();
        } catch (e) {
            logger.error(`Error verifying JWT: ${e}`);
            throw new ForbiddenError("Invalid token");
        }
    };

    static decode = (token: string): Record<string, any> => {
        const parts = token.split(".");
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        const payload = Buffer.from(base64, "base64").toString("utf-8");
        let decoded = JSON.parse(payload);
        return decoded;
    };
}
