import { z } from "zod";

type WithoutDefault<Schema> = Schema extends z.ZodDefault<infer Inner>
  ? Inner
  : Schema extends z.ZodPrefault<infer Inner>
    ? Inner
    : Schema;

// Create schemas supply defaults, but partial updates only change supplied fields.
export function partialUpdateSchema<Shape extends Record<string, z.ZodType>>(schema: z.ZodObject<Shape>) {
  const shape = Object.fromEntries(Object.entries(schema.shape).map(([key, field]) => [
    key,
    field instanceof z.ZodDefault || field instanceof z.ZodPrefault ? field.unwrap() : field,
  ])) as { [Key in keyof Shape]: WithoutDefault<Shape[Key]> };
  return z.object(shape).partial();
}
