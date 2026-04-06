import { z } from 'zod';

export const createCompanionRequestSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  address: z.string().optional(),
  destinationLatitude: z.number().min(-90).max(90),
  destinationLongitude: z.number().min(-180).max(180),
  destinationAddress: z.string().optional(),
  departureTime: z.string().datetime().optional(),
  companionScene: z.string().max(100).optional(),
});

export const confirmArrivalSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export type CreateCompanionRequestInput = z.infer<typeof createCompanionRequestSchema>;
