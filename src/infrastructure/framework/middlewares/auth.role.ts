import { NextFunction, Request, Response } from "express";
import { ForbiddenError } from "../../../shared/errors/errorFactory";
import { Role } from "../../auth.interface";

export const authorizeRole = (allowedRoles: Role[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const userRoles: Role[] | undefined = req.user?.roles;
        if (!userRoles || userRoles.length === 0) throw new ForbiddenError("Role not found");

        const hasRole = userRoles.some((r) => allowedRoles.includes(r));
        if (!hasRole) throw new ForbiddenError("Your role is not allowed");

        next();
    };
};
