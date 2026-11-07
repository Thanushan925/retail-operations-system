import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        role: string;
        store_id: number | null;
      };
    }
  }
}

export function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      status: "error",
      message: "Authentication required.",
    });
  }

  const token = authHeader.split(" ")[1];
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    console.error("JWT_SECRET is not configured.");

    return res.status(500).json({
      status: "error",
      message: "Authentication service unavailable.",
    });
  }

  try {
    const decoded = jwt.verify(token, secret, {
      algorithms: ["HS256"],
    });

    if (
      typeof decoded === "string" ||
      typeof decoded.id !== "number" ||
      typeof decoded.role !== "string" ||
      (typeof decoded.store_id !== "number" &&
        decoded.store_id !== null)
    ) {
      return res.status(401).json({
        status: "error",
        message: "Invalid authentication token.",
      });
    }

    req.user = {
      id: decoded.id,
      role: decoded.role,
      store_id: decoded.store_id,
    };

    next();
  } catch {
    return res.status(401).json({
      status: "error",
      message: "Invalid or expired token.",
    });
  }
}