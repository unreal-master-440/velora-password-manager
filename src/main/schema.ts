import { z } from 'zod'
import { categoryMaxLength, defaultCategories, intervals, type Change, type Vault } from '../shared/types'

export const idSchema = z.uuid()
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\r\n\0]+$/)
const category = text(categoryMaxLength)
  .transform((name) => name.normalize().replace(/\s+/gu, ' '))
  .pipe(z.string().max(categoryMaxLength))
export function uniqueCategories(names: string[]) {
  const labels = [...names, 'Без категории', 'Все категории']
  return new Set(labels.map((name) => name.toLowerCase())).size === labels.length
}
const service = z.strictObject({
  name: text(80),
  category: category.nullable(),
  favorite: z.boolean(),
})
const account = z.strictObject({
  label: text(100),
  email: text(512),
  password: z
    .string()
    .min(1)
    .max(4096)
    .regex(/^[^\r\n\0]+$/),
  notes: z.string().max(10000),
})
const minutes = z.literal(intervals)
export const changeSchema: z.ZodType<Change> = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('addCategory'), name: category }),
  z.strictObject({ type: z.literal('service'), id: idSchema.optional(), fields: service }),
  z.strictObject({ type: z.literal('account'), service: idSchema, id: idSchema.optional(), fields: account }),
  z.strictObject({ type: z.literal('deleteService'), id: idSchema }),
  z.strictObject({ type: z.literal('deleteAccount'), service: idSchema, id: idSchema }),
  z.strictObject({ type: z.literal('minutes'), minutes }),
])
export const vaultSchema: z.ZodType<Vault> = z
  .strictObject({
    minutes,
    categories: z
      .array(category)
      .refine(uniqueCategories)
      .default(() => [...defaultCategories]),
    services: z.array(
      service.extend({
        id: idSchema,
        accounts: z.array(
          account.extend({ id: idSchema, createdAt: z.iso.datetime(), updatedAt: z.iso.datetime() }),
        ),
      }),
    ),
  })
  .refine((v) => {
    const known = new Set(v.categories)
    if (v.services.some((s) => s.category !== null && !known.has(s.category))) return false
    const ids = v.services.flatMap((s) => [s.id, ...s.accounts.map((a) => a.id)])
    return ids.length === new Set(ids).size
  })
