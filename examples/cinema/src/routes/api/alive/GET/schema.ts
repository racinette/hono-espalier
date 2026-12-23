import { z } from 'zod';
import type { JsonSchema } from 'hono-espalier/schema';

export const answerSchema = z
  .object({
    alive: z.literal(true).describe('That the program answers.'),
  })
  .readonly()
  .describe('The API runs.') satisfies JsonSchema;
