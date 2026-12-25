import { createFiredogServer } from './app.mjs';

const port = Number(process.env.PORT) || 2567;

const server = createFiredogServer();
await server.listen(port);
console.log(`Firedog server listening on port ${port}`);
