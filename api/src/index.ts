import 'dotenv/config';
import { createApp } from './app';
import { RedisManager } from './RedisManager';

const port = Number.parseInt(process.env.PORT ?? '3000', 10);
const app = createApp();

const server = app.listen(port, () => {
  console.log(`API server running on port ${port}`);
});

const shutdown = async () => {
  server.close();
  await RedisManager.getInstance().close();
  process.exit(0);
};

process.once('SIGINT', () => {
  void shutdown();
});
process.once('SIGTERM', () => {
  void shutdown();
});
