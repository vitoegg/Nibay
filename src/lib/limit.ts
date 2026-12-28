const BATCH_LIMIT = 4

/**
 * Queue for a batch of requests: a few run at a time, in order.
 * Browsers open 6 connections per host, and requests waiting for one already burn their timeout.
 */
export function createLimiter() {
  const waiting: (() => void)[] = []
  let running = 0
  return async <T>(job: () => Promise<T>): Promise<T> => {
    if (running < BATCH_LIMIT) running++
    else await new Promise<void>((resolve) => waiting.push(resolve))
    try {
      return await job()
    } finally {
      const next = waiting.shift()
      if (next) next()
      else running--
    }
  }
}
