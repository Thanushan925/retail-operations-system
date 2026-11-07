import { Request, Response, NextFunction } from "express";
import { hasPermission } from "../authorization";

export function authorize(permission: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({
        status: "error",
        message: "Authentication required.",
      });
    }

    const allowed = hasPermission(req.user.role, permission);

    if (!allowed) {
      return res.status(403).json({
        status: "error",
        message: "You do not have permission to perform this action.",
      });
    }

    next();
  };
}