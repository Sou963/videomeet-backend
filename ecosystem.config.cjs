// PM2 multi-instance config for the VideoMeet backend.
//
// Runs one backend process per port behind the load balancer
// (load-balancer/nginx.conf). SOCKET_MONGO_ADAPTER=true makes Socket.IO
// sync rooms and signaling across instances via MongoDB, and the
// balancer's ip_hash policy keeps each client on one instance for
// Socket.IO polling sessions.
//
// Usage:
//   npm install -g pm2
//   pm2 start ecosystem.config.cjs
//   pm2 save && pm2 startup   (optional: start on boot)
//
// To scale further, add more app entries with the next PORT and add the
// matching upstream server line in load-balancer/nginx.conf.

function backendInstance(name, port) {
  return {
    name,
    script: "server.js",
    instances: 1,
    exec_mode: "fork",
    autorestart: true,
    watch: false,
    max_memory_restart: "512M",
    env: {
      NODE_ENV: "production",
      PORT: String(port),
      SOCKET_MONGO_ADAPTER: "true",
    },
  };
}

module.exports = {
  apps: [backendInstance("videomeet-backend-1", 5000), backendInstance("videomeet-backend-2", 5001)],
};
