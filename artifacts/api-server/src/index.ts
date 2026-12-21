import app from "./app.js";
import { logger } from "./lib/logger.js";
import { ensureDefaultAdmin } from "./lib/auth.js";
import { ensureDemoShipment } from "./lib/seed.js";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function start() {
  await ensureDefaultAdmin();
  await ensureDemoShipment();
  app.listen(port, (err) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }

    logger.info({ port }, "Server listening");
  });
}

start().catch((error) => {
  logger.error({ err: error }, "Unable to initialize API server");
  process.exit(1);
});
