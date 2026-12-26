/**
 * Whether a module of the espalier asks for approval, of rules or of files. One that says it in a way that is not
 * read here is taken to ask, so that a wording never opens what was closed.
 */
export function asksForApproval(text) {
  if (/^\s*export\s*\*/m.test(text)) return true;
  const said = [
    ...text.matchAll(
      /^\s*export\s+const\s+needsApproval\s*=\s*\{([^{}]*)\}\s*(?:;|$)/gm,
    ),
  ];
  const mentions = text.match(/needsApproval/g) ?? [];
  if (mentions.length !== said.length) return true;
  return said.some(([, keys]) =>
    keys
      .replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')
      .split(',')
      .map((key) => key.trim())
      .some(
        (key) =>
          key !== '' && !/^(['"]?)(?:rules|files)\1\s*:\s*false$/.test(key),
      ),
  );
}
