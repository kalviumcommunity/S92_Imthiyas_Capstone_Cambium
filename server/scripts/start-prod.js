const runMigrations = require('./run-migrations');

async function startProd() {
  if (process.env.SKIP_STARTUP_MIGRATIONS !== 'true') {
    await runMigrations();
    // Prevent main.ts bootstrap() from running migrations a second time
    process.env.SKIP_STARTUP_MIGRATIONS = 'true';
  }

  require('../dist/src/main.js');
}

startProd().catch((err) => {
  console.error('❌ Production startup failed:', err?.message || err);
  process.exit(1);
});
