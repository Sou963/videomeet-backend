import mongoose from "mongoose";
import { createAdapter } from "@socket.io/mongo-adapter";

/**
 * Multi-instance Socket.IO adapter backed by MongoDB.
 *
 * When several backend processes sit behind the load balancer
 * (see load-balancer/nginx.conf and ecosystem.config.cjs), each process
 * has its own in-memory Socket.IO adapter by default — rooms, broadcasts
 * and signaling would not cross instances, so meeting participants could
 * land on different backends and never see each other. This adapter
 * publishes adapter operations through a MongoDB collection (change
 * streams), reusing the database the app already connects to, so no
 * extra infrastructure (e.g. Redis) is needed.
 *
 * Requires a replica-set-backed MongoDB (MongoDB Atlas qualifies; a
 * standalone local mongod does not support change streams). Must be
 * called AFTER connectDatabase() so the mongoose connection is ready.
 *
 * @param {import("socket.io").Server} io
 */
export async function setupMongoAdapter(io) {
  const collection = mongoose.connection.db.collection("socket.io-adapter");
  io.adapter(createAdapter(collection));
  console.log("[Socket] MongoDB adapter attached (multi-instance mode)");
}
