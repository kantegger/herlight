import { z } from 'zod';

export const createMaterialRequestSchema = z.object({
  materialType: z.enum(['SANITARY_PAD', 'TISSUE', 'MEDICINE', 'POWER_BANK', 'OTHER']),
  materialNote: z.string().max(200).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().optional(),
});

export const acceptRequestSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export type CreateMaterialRequestInput = z.infer<typeof createMaterialRequestSchema>;
