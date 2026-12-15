import type { RequestHandler } from 'express';

const os: typeof import('node:os') = require('node:os');

function snapshot() {
  const cores = os.cpus();
  let idle = 0;
  let total = 0;
  for (const { times } of cores) {
    idle += times.idle;
    total += times.user + times.nice + times.sys + times.irq + times.idle;
  }
  return { idle, total, count: cores.length };
}

async function measureCpu() {
  const start = snapshot();
  await new Promise(resolve => setTimeout(resolve, 250));
  const end = snapshot();
  const total = end.total - start.total;
  const idle = end.idle - start.idle;
  if (end.count !== start.count || total <= 0 || idle < 0 || idle > total) return null;
  return Math.round(1000 * (total - idle) / total) / 10;
}

// Concurrent requests share a sample without a background timer.
let sample: Promise<number | null> | undefined;

const health: RequestHandler = async (req, res) => {
  const name = typeof req.query.name === 'string' && req.query.name.length <= 80
    ? req.query.name.trim() : '';
  sample ??= measureCpu().finally(() => { sample = undefined; });
  const usagePercent = await sample;
  res.set('Cache-Control', 'no-store').json({
    message: `Hello, ${name || 'Guest'}!`,
    status: 'ok',
    cpu: {
      usagePercent,
      status: usagePercent === null ? 'unavailable' : usagePercent >= 90 ? 'high' : 'normal'
    },
    uptimeSeconds: {
      process: Math.floor(process.uptime()),
      system: Math.floor(os.uptime())
    }
  });
};

module.exports = { health };
