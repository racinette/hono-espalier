export const instanceOf = null;
export const description = 'stored values as JSON has them (codecs)';
export const guidance = `
A codec for each value JSON has no form of: a \`bigint\`, a \`Date\` or a domain's type on the side a route
gives, its JSON on the other. What a schema of it describes is the JSON. It has no description: the field that
is one says what it means there.

Its JSON is \`stored.wire.ts\`, which a client is given in its place: each codec is made of the schema there of
its name, \`z.codec(wire.momentSchema, z.date(), { ... })\`, so the two say it once.
`;
