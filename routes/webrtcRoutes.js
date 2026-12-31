import { createHmac } from "node:crypto";
import { Router } from "express";
import { requireMeetingAccess } from "../middleware/meetingAccess.js";

const router = Router();
const TURN_CREDENTIAL_TTL_SECONDS = 60 * 60;

// TURN_URL may hold a provider's full endpoint list (e.g. Metered:
// UDP, TCP and TLS variants, plus a STUN endpoint). Split leniently and
// partition by scheme instead of rejecting the whole configuration
// when a non-TURN entry is present.
function parseIceUrls(environment) {
  const entries = (environment.TURN_URL || "")
    .split(/[,\s;]+/)
    .map((url) => url.trim())
    .filter(Boolean);
  return {
    stunUrls: entries.filter((url) => /^stuns?:/i.test(url)),
    turnUrls: entries.filter((url) => /^turns?:/i.test(url)),
  };
}

function hasTurnCredentials(environment) {
  return Boolean(
    environment.TURN_SHARED_SECRET ||
      (environment.TURN_USERNAME && environment.TURN_CREDENTIAL)
  );
}

export function isTurnConfigured(environment = process.env) {
  const { turnUrls } = parseIceUrls(environment);
  return turnUrls.length > 0 && hasTurnCredentials(environment);
}

export function getIceServerConfiguration(environment = process.env) {
  const { stunUrls, turnUrls } = parseIceUrls(environment);
  const iceServers = [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" },
    ...stunUrls
      .filter((url) => url !== "stun:stun.l.google.com:19302")
      .map((urls) => ({ urls })),
  ];
  const hasSharedSecret = Boolean(environment.TURN_SHARED_SECRET);
  const hasStaticCredentials = Boolean(
    environment.TURN_USERNAME && environment.TURN_CREDENTIAL
  );
  const turnConfigured = turnUrls.length > 0 && (hasSharedSecret || hasStaticCredentials);

  if (!turnConfigured) return { iceServers, turnConfigured: false };

  let username = environment.TURN_USERNAME;
  let credential = environment.TURN_CREDENTIAL;

  if (hasSharedSecret) {
    username = `${Math.floor(Date.now() / 1000) + TURN_CREDENTIAL_TTL_SECONDS}:${username || "videomeet"}`;
    credential = createHmac("sha1", environment.TURN_SHARED_SECRET)
      .update(username)
      .digest("base64");
  }

  iceServers.push({ urls: turnUrls, username, credential });
  return { iceServers, turnConfigured: true };
}

/**
 * GET /api/webrtc/ice-servers
 *
 * Returns the ICE server configuration the client needs
 * to create RTCPeerConnection instances.
 *
 * Always includes a public Google STUN server. Configure TURN_URL,
 * TURN_USERNAME, and TURN_CREDENTIAL for reliable connections across
 * restrictive NATs and firewalls.
 */
router.get("/ice-servers", requireMeetingAccess, (req, res, next) => {
  if (!["active", "scheduled"].includes(req.meeting.status)) {
    return res.status(409).json({
      success: false,
      message: "New WebRTC activities are unavailable after the host ends the meeting",
    });
  }
  try {
    const configuration = getIceServerConfiguration();
    // TURN credentials must never sit in a shared/browser cache.
    res.set("Cache-Control", "no-store");
    return res.json({ success: true, data: configuration });
  } catch (error) {
    return next(error);
  }
});

export default router;
