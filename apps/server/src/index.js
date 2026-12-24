import 'dotenv/config';

const { default: app } = await import('./app.js');
const { seedDatabase } = await import('./seed.js');
const { DB_PATH } = await import('./lib/db.js');

const PORT = Number(process.env.PORT || 8787);

if (process.env.AUTO_SEED !== 'false') {
  try {
    const result = seedDatabase();
    if (!result.skipped) console.log('[seed] 已初始化演示数据:', JSON.stringify(result));
  } catch (error) {
    console.error('[seed] 初始化失败:', error);
  }
}

const server = app.listen(PORT, () => {
  console.log(`\n  AI GRAVITY API  http://localhost:${PORT}`);
  console.log(`  Health          http://localhost:${PORT}/api/health`);
  console.log(`  SQLite          ${DB_PATH}`);
  console.log(`  演示账号        demo@aigravity.cn / Demo@123456`);
  console.log(`  管理员账号      admin@aigravity.cn / Admin@123456\n`);
});

function shutdown(signal) {
  console.log(`\n[${signal}] shutting down...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
