import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { CondoState } from "@shared/condo";
import { condoReceipts } from "../drizzle/schema";
import { resolveConfiguredCondo } from "./condo-config";
import { getDb } from "./db";
import { router, syndicProcedure } from "./_core/trpc";

/** Limite por arquivo. O app reduz as fotos antes de enviar. */
export const RECEIPT_MAX_BYTES = 2_500_000;
/** PDF não é reduzido pelo app, então o limite é menor. */
export const RECEIPT_MAX_PDF_BYTES = 1_000_000;

export const receiptUploadInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  dataBase64: z
    .string()
    .min(8)
    .max(Math.ceil((RECEIPT_MAX_BYTES * 4) / 3) + 8),
});

const startsWith = (buf: Buffer, bytes: number[], offset = 0) =>
  bytes.every((b, i) => buf[offset + i] === b);

/** Tipo pelo conteúdo, nunca pelo que o navegador diz. */
export function detectReceiptMime(buf: Buffer): string | null {
  if (startsWith(buf, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(buf, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return "image/png";
  if (
    startsWith(buf, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(buf, [0x57, 0x45, 0x42, 0x50], 8)
  )
    return "image/webp";
  if (startsWith(buf, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

/** Nome seguro para o cabeçalho de download. */
export const safeFileName = (name: string) =>
  name.replace(/[^\w.\- ]+/g, "_").slice(0, 120) || "nota";

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db;
}

export async function uploadReceipt(
  ownerId: number,
  input: z.infer<typeof receiptUploadInputSchema>
) {
  const buf = Buffer.from(input.dataBase64, "base64");
  if (buf.length === 0 || buf.length > RECEIPT_MAX_BYTES)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Arquivo vazio ou maior que 2,5 MB.",
    });
  const mime = detectReceiptMime(buf);
  if (!mime)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Envie uma foto (JPG, PNG, WebP) ou um PDF.",
    });
  if (mime === "application/pdf" && buf.length > RECEIPT_MAX_PDF_BYTES)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "O PDF passa de 1 MB. Envie uma foto da nota.",
    });
  const db = await requireDb();
  const [row] = await db
    .insert(condoReceipts)
    .values({
      ownerId,
      fileName: safeFileName(input.name),
      mime,
      sizeBytes: buf.length,
      data: buf,
    })
    .returning({ id: condoReceipts.id });
  return { id: row.id };
}

type Placement = { monthStatus: "open" | "closed" } | null;

/** Onde a nota está sendo usada: em que mês e se ele está fechado. */
export function receiptPlacement(state: CondoState, id: number): Placement {
  const months = state.months.filter(m =>
    m.expenses.some(e => e.receiptId === id)
  );
  if (months.length === 0) return null;
  return {
    monthStatus: months.some(m => m.status === "closed") ? "closed" : "open",
  };
}

/** Síndico vê as próprias notas; o público só vê as de mês fechado. */
export async function readReceiptForViewer(
  id: number,
  syndicOwnerId: number | null
) {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(condoReceipts)
    .where(eq(condoReceipts.id, id))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (syndicOwnerId !== null && row.ownerId === syndicOwnerId) return row;

  const resolution = await resolveConfiguredCondo();
  if (resolution.kind !== "configured" || !resolution.condo) return null;
  if (resolution.condo.ownerId !== row.ownerId) return null;
  const placement = receiptPlacement(resolution.condo.state, id);
  return placement?.monthStatus === "closed" ? row : null;
}

/** Remove a nota, exceto se ela já faz parte de um mês fechado. */
export async function removeReceipt(ownerId: number, id: number) {
  const resolution = await resolveConfiguredCondo();
  if (resolution.kind === "configured" && resolution.condo) {
    const placement = receiptPlacement(resolution.condo.state, id);
    if (placement?.monthStatus === "closed")
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "A nota faz parte de um mês fechado e não pode ser removida.",
      });
  }
  const db = await requireDb();
  await db
    .delete(condoReceipts)
    .where(and(eq(condoReceipts.id, id), eq(condoReceipts.ownerId, ownerId)));
  return { ok: true as const };
}

export const receiptRouter = router({
  upload: syndicProcedure
    .input(receiptUploadInputSchema)
    .mutation(({ ctx, input }) => uploadReceipt(ctx.syndic.ownerId, input)),
  remove: syndicProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(({ ctx, input }) => removeReceipt(ctx.syndic.ownerId, input.id)),
});
