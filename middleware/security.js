import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

// ── Security headers (helmet) ────────────────────────────────────────
// This backend serves a JSON API only (no HTML), so the CSP can be as
// strict as "nothing loads from anywhere". Socket.IO polling/WebSocket
// traffic is handled by Socket.IO itself and is not affected by this.
export const securityHeaders = helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'none'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'none'"],
      formAction: ["'none'"],
    },
  },
  // API responses are intentionally consumed cross-origin by the
  // frontend (gated by CORS), so CORP must allow cross-origin reads;
  // the helmet default ("same-origin") is for same-origin documents.
  crossOriginResourcePolicy: { policy: "cross-origin" },
  referrerPolicy: { policy: "no-referrer" },
});

// Helmet does not set Permissions-Policy. This API never captures media
// itself, so deny every device feature by default. (The frontend sends
// its own Permissions-Policy allowing camera/mic on its own origin.)
export function permissionsPolicy(req, res, next) {
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), display-capture=(), geolocation=(), payment=(), usb=()"
  );
  next();
}

// ── Rate limiting (express-rate-limit) ───────────────────────────────
// Limits are per IP (req.ip, via the single trusted proxy hop set in
// server.js). The default store is in-memory per process: with the PM2
// multi-instance setup each process keeps its own counters, so use a
// shared store (e.g. Redis) if limits must be exact across instances.
// Adjust the maxima for legitimate traffic — many users behind one NAT
// share a single IP bucket.
const WINDOW_MS = 15 * 60 * 1000;

function limiter({ max, message }) {
  return rateLimit({
    windowMs: WINDOW_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      const resetTime = req.rateLimit?.resetTime;
      if (resetTime) {
        res.setHeader(
          "Retry-After",
          String(Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000)))
        );
      }
      // Same { success, message } shape as every other API response, so
      // the frontend's api() helper can surface this message directly.
      res.status(429).json({ success: false, message });
    },
  });
}

// Generous catch-all for /api/*: stops scraping/hammering without
// affecting normal use (the client makes a handful of REST calls per
// page load; realtime traffic goes over Socket.IO, not REST).
export const apiLimiter = limiter({
  max: 1000,
  message: "Too many requests. Please try again later.",
});

// Credential endpoints: strict limits slow down password guessing and
// bulk account creation.
export const loginLimiter = limiter({
  max: 5,
  message: "Too many login attempts. Please try again later.",
});

export const registerLimiter = limiter({
  max: 10,
  message: "Too many registration attempts. Please try again later.",
});

export const passwordChangeLimiter = limiter({
  max: 5,
  message: "Too many password change attempts. Please try again later.",
});

// Each hit mints a real (billable) Gemini Live token; cap how often a
// single IP can request one. Normal use is one token per translation
// session (plus an hourly refresh), far below this limit.
export const geminiTokenLimiter = limiter({
  max: 20,
  message: "Too many translation session requests. Please try again later.",
});
