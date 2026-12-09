import { z } from "zod";

export const spendingSearchSchema = z.object({
  mes: z.string().optional(),
  dia: z.string().optional(),
  busca: z.string().optional(),
  forma: z.string().optional(),
});
export type SpendingSearch = z.infer<typeof spendingSearchSchema>;
