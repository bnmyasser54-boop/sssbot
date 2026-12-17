import { Server } from './server.js';

const port = Number(process.env.ENGINE_PORT || 4789);
new Server(port).start();
