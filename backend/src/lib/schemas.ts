import { z } from 'zod';

/** Bentuk error seragam semua endpoint. */
export const ErrorResponse = z.object({
  error: z.object({
    code: z.string().describe('Kode stabil untuk klien, mis. VALIDATION_ERROR, NOT_FOUND, SLOT_TAKEN'),
    message: z.string(),
    details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
    requestId: z.string(),
  }),
});

/** Pasang di `schema.response` agar dokumentasi OpenAPI memuat error umum. */
export const commonErrors = {
  400: ErrorResponse,
  401: ErrorResponse,
  403: ErrorResponse,
  404: ErrorResponse,
  409: ErrorResponse,
  500: ErrorResponse,
};

export const PaginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof PaginationQuery>;

export const pageMeta = (q: PaginationQuery, total: number) => ({
  page: q.page,
  pageSize: q.pageSize,
  total,
  totalPages: Math.max(1, Math.ceil(total / q.pageSize)),
});
export const paginated = <T extends z.ZodType>(item: T) =>
  z.object({
    data: z.array(item),
    meta: z.object({ page: z.number(), pageSize: z.number(), total: z.number(), totalPages: z.number() }),
  });
export const skipTake = (q: PaginationQuery) => ({ skip: (q.page - 1) * q.pageSize, take: q.pageSize });
