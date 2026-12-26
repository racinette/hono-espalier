/**
 * Generic unit-test helpers for HTTP handlers and middlewares: `asked`, `arrived`, `decoded`, `withClients`,
 * and `captureLog`.
 */
import { pino } from 'pino';
import type { Logger } from 'pino';
import type { Arrived, Asked, Decoded } from '../http/types.js';

export type LogLine = {
  readonly level: number;
  readonly msg: string;
  readonly err?: { readonly message: string };
};

/** A logger that records warnings and errors into a list for test assertions. */
export function captureLog(level = 'warn'): {
  readonly log: Logger;
  readonly logged: readonly LogLine[];
} {
  const logged: LogLine[] = [];
  const log = pino(
    { level },
    {
      write: (line: string) => {
        logged.push(JSON.parse(line) as LogLine);
      },
    },
  );
  return { log, logged };
}

/** A client the test has none of: whatever is asked of it throws. */
const none = (name: string): object =>
  new Proxy(
    {},
    {
      get: (_, method) => (): never => {
        throw new Error(
          `The handler asked ${name}.${String(method)}(), and the test gave context() no ${name}.`,
        );
      },
    },
  );

/** What is given, and for any other name what is not there: a client, or a method of one. */
export const withClients = <Given extends object>(given: Given): Given =>
  new Proxy(given, {
    get: (target, name, receiver) => {
      if (typeof name === 'symbol') return Reflect.get(target, name, receiver);
      if (!(name in target)) return none(name);
      const own = Reflect.get(target, name, receiver) as unknown;
      // A client is a plain object of the test's: the database and the log are of classes.
      return typeof own === 'object' &&
        own !== null &&
        Object.getPrototypeOf(own) === Object.prototype
        ? new Proxy(own, {
            get: (client, method, self) =>
              typeof method === 'symbol' || method in client
                ? (Reflect.get(client, method, self) as unknown)
                : (Reflect.get(none(name), method) as unknown),
          })
        : own;
    },
  });

const whole: Asked<Record<string, never>, Record<string, never>, null> = {
  url: new URL('http://localhost/'),
  headers: new Headers(),
  path: '/',
  params: {},
  query: {},
  body: null,
  // Whoever asked waits for the answer, unless the test says they have gone.
  signal: new AbortController().signal,
};

/**
 * A request as a handler is given it, read already: the parts the test says, each as the handler takes it, and
 * of the others none, so a part the handler reads and the test leaves out does not compile.
 */
export function asked(): Asked<
  Record<string, never>,
  Record<string, never>,
  null
>;
export function asked<const Parts extends object>(
  parts: Parts,
): Omit<
  Asked<Record<string, never>, Record<string, never>, null>,
  keyof Parts
> &
  Parts;
export function asked(parts: object = {}) {
  return { ...whole, ...parts };
}

const there: Arrived = {
  method: 'GET',
  url: new URL('http://localhost/'),
  headers: new Headers(),
  path: '/',
  params: {},
  address: '192.0.2.1',
  body: () => Promise.resolve(new Uint8Array()),
};

/** A request as a middleware is given it, as it arrived: the parts the test says, and of the others none. */
export const arrived = (
  parts: Partial<Omit<Arrived, 'headers'>> & {
    readonly headers?: Readonly<Record<string, string>>;
  } = {},
): Arrived => ({ ...there, ...parts, headers: new Headers(parts.headers) });

/**
 * A request as a `decoded: true` middleware is given it, with its path and query parameters read already:
 * the parts the test says, and of the others none.
 */
export function decoded<
  const Params extends object = object,
  const Query extends object = object,
>(
  parts: Partial<Omit<Arrived, 'headers' | 'params'>> & {
    readonly headers?: Readonly<Record<string, string>>;
    readonly params?: Params;
    readonly query?: Query;
  } = {},
): Decoded<Params, Query> {
  const { params = {} as Params, query = {} as Query, ...rest } = parts;
  return { ...arrived(rest), params, query };
}
