export const abstract = true;
export const description = 'an endpoint: a method of a path';
export const referenceImplementation = 'src/routes/api/alive/GET/';
export const guidance = `
A method's folder holds \`schema.ts\` and \`route.ts\`, and \`types.ts\` where one of its types is used
(plus any persistence files added by an extended layer); the folders above it are its path. An endpoint
never imports another, the other methods of its path included: what two need is in \`src/shared/\`.

Every endpoint is declared, with a line that says what it is for, so the API's URLs are read in one
place and none appears without being announced.
`;
