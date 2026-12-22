import 'dotenv/config';
import app from './src/app.js';

const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, '0.0.0.0', () => {
  console.log(`Rajshahi-Mart server running on port ${PORT}`);
});

server.on('error', (error) => {
  console.error('Server startup error:', error.message);
  process.exit(1);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM received. Closing server...');
  server.close(() => {
    console.log('Server closed.');
    process.exit(0);
  });
});
