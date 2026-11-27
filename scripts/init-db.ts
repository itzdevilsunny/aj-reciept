import { initializeDatabase } from '../src/lib/init-db';

console.log('Initializing Ananya Jewellers Database Schema...');
initializeDatabase()
  .then(() => {
    console.log('✅ Database initialized successfully.');
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Database initialization failed:', err);
    process.exit(1);
  });
