import 'server-only';
import { isEvent, type EventName } from './events';
import { sanitize, type Metadata } from './sanitize';

const levels = ['debug', 'info', 'warn', 'error'] as const;
type Level = typeof levels[number];

export function log(level: Level, event: EventName, metadata: Metadata = {}) {
  try {
    const minimum = levels.find(value => value === process.env.LOG_LEVEL)
      ?? (process.env.NODE_ENV === 'development' ? 'debug' : 'info');
    if (levels.indexOf(level) < levels.indexOf(minimum) || !isEvent(event)) return;
    console[level](JSON.stringify({
      timestamp: new Date().toISOString(), level, event, ...sanitize(metadata),
    }));
  } catch {
    // A broken output stream must not change the operation's outcome.
  }
}
