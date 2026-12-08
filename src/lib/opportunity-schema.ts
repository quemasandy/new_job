import { z } from 'zod'
import { httpUrl } from './url-schema'

/** Quick capture of a lead. */
export const createOpportunitySchema = z.object({
  companyName: z.string().trim().min(1, 'Escribe la empresa'),
  title: z.string().trim().min(1, 'Escribe el título'),
  url: httpUrl('El enlace de la oportunidad'),
  description: z.string().trim().optional(),
  strategyId: z.number().int().positive().optional(),
})
