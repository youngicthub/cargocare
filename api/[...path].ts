import app from "../artifacts/api-server/src/app";

// Vercel invokes this function for /api/*; Express keeps the existing API
// routes and middleware while each request runs as a short lived function.
export default app;
