import { spawn } from "node:child_process";

const npmCli = process.env.npm_execpath;
if (!npmCli) {
  throw new Error("Run the development servers with `npm run dev`.");
}

const children = [
  spawn(process.execPath, [npmCli, "run", "dev:api"], {
    stdio: "inherit",
    env: process.env,
  }),
  spawn(process.execPath, [npmCli, "run", "dev:web"], {
    stdio: "inherit",
    env: { ...process.env, PORT: process.env.WEB_PORT ?? "5173", BASE_PATH: "/" },
  }),
];

let stopping = false;
function stop(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null) child.kill(signal);
  }
}

process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));

for (const child of children) {
  child.on("error", (error) => {
    console.error("Unable to start a development process:", error);
    stop();
  });
  child.on("exit", (code) => {
    if (!stopping) {
      stop();
      process.exitCode = code ?? 1;
    }
  });
}
