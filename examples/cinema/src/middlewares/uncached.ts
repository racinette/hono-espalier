import { middleware } from 'hono-espalier/http';
import type { Next } from 'hono-espalier/http';

/**
 * Says how an answer is kept where its endpoint has not said it, `Cache-Control`: that of a GET is kept, and
 * asked of the API again, by its ETag, before it is given once more, and any other is never kept. What an endpoint
 * says, or a middleware inside this one, it leaves as it is, so it is the API's default, and the outermost.
 */
export const uncached = middleware({
  answers: {},
  run: async (_: object, { method }, next: Next) => {
    const answer = await next();
    return Object.keys(answer.headers).some(
      (name) => name.toLowerCase() === 'cache-control',
    )
      ? answer
      : {
          ...answer,
          headers: {
            ...answer.headers,
            'Cache-Control': method === 'GET' ? 'no-cache' : 'no-store',
          },
        };
  },
});
