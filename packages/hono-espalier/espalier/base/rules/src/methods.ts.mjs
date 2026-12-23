export const description =
  'what an endpoint is declared with, and what its requests go through first';
export const guidance = `
\`GET\`, \`POST\`, \`PUT\`, \`PATCH\` and \`DELETE\`, made by \`methods\` of \`hono-espalier/http\` for this API's context. A route
imports the one of its folder's name.

What every request goes through before its endpoint is a middleware of \`middlewares/\`, and the methods are
behind those named here, in their order: \`methods().through(limited).through(signedIn)\`. Their handlers
have what the middlewares add to the context, and their endpoints declare what the middlewares answer by
themselves. \`open\` is the set behind none, which is for what says whether the API is there; a set behind others
has a name of its own here, and a route is declared with it: \`open.GET({ ... })\`.
`;
