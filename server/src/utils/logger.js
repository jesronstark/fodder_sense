'use strict';

/**
 * Tiny structured logger — keeps console output readable while including
 * contextual metadata. Swap for pino/winston in a larger deployment.
 */
const levels = { debug: 10, info: 20, warn: 30, error: 40 };
const threshold = levels[process.env.LOG_LEVEL] || levels.info;

function write(level, message, meta) {
  if (levels[level] < threshold) return;
  const line = {
    time: new Date().toISOString(),
    level,
    message,
    ...(meta && Object.keys(meta).length ? meta : {}),
  };
  const text = `[${line.time}] ${level.toUpperCase()} ${message}${
    meta && Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : ''
  }`;
  if (level === 'error') console.error(text);
  else if (level === 'warn') console.warn(text);
  else console.log(text);
}

module.exports = {
  debug: (m, meta) => write('debug', m, meta),
  info: (m, meta) => write('info', m, meta),
  warn: (m, meta) => write('warn', m, meta),
  error: (m, meta) => write('error', m, meta),
};
