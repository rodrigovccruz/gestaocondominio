import { TRPCError } from "@trpc/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { condoStateSchema, type CondoState } from "@shared/condo";
import { condoSnapshots, condoStates } from "../drizzle/schema";
import { getDb } from "./db";
import { router, syndicProcedure } from "./_core/trpc";

/** Nome do ponto de restauração: 3 a 80 caracteres, sem espaços. */
export const snapshotTagSchema = z
  .string()
  .trim()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9._-]{2,79}$/,
    "Use de 3 a 80 caracteres, sem espaços: letras, números, ponto, hífen e sublinhado, começando por letra ou número."
  );

export const NOT_CONFIGURED_MESSAGE =
  "Condomínio não configurado para esta sessão.";

/** Meses do estado, do mais antigo ao mais novo, para mostrar na lista. */
export function summarizeMonths(state: unknown) {
  const parsed = condoStateSchema.safeParse(state);
  if (!parsed.success) return [];
  return [...parsed.data.months]
    .sort((a, b) => a.competence.localeCompare(b.competence))
    .map(m => ({ competence: m.competence, status: m.status }));
}

/** Nome do ponto que o app cria sozinho antes de restaurar outro. */
export function autoTag(now: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp =
    `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
    `-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}` +
    `-${String(now.getUTCMilliseconds()).padStart(3, "0")}`;
  return `antes-de-restaurar-${stamp}`;
}

async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  return db;
}

export async function listSnapshots(ownerId: number) {
  const db = await requireDb();
  const rows = await db
    .select()
    .from(condoSnapshots)
    .where(eq(condoSnapshots.ownerId, ownerId))
    .orderBy(desc(condoSnapshots.createdAt), desc(condoSnapshots.id));
  return rows.map(row => ({
    tag: row.tag,
    revision: row.revision,
    createdAt: row.createdAt,
    months: summarizeMonths(row.state),
  }));
}

/** Guarda uma cópia do estado de agora com o nome dado. Não sobrescreve. */
export async function createSnapshot(ownerId: number, tag: string) {
  const db = await requireDb();
  return db.transaction(async tx => {
    const [current] = await tx
      .select()
      .from(condoStates)
      .where(eq(condoStates.ownerId, ownerId))
      .limit(1);
    if (!current)
      throw new TRPCError({
        code: "FORBIDDEN",
        message: NOT_CONFIGURED_MESSAGE,
      });
    const inserted = await tx
      .insert(condoSnapshots)
      .values({
        ownerId,
        tag,
        revision: current.revision,
        state: current.state,
      })
      .onConflictDoNothing()
      .returning({ id: condoSnapshots.id });
    if (!inserted.length)
      throw new TRPCError({
        code: "CONFLICT",
        message: `Já existe um ponto de restauração chamado "${tag}". Escolha outro nome.`,
      });
    return { tag, revision: current.revision };
  });
}

/**
 * Volta o condomínio ao estado do ponto. Antes, guarda o estado atual em um
 * ponto novo (antes-de-restaurar-...), para dar para desfazer. A revisão sobe
 * em 1, então uma aba aberta do síndico não grava por cima sem recarregar.
 */
export async function restoreSnapshot(ownerId: number, tag: string) {
  const db = await requireDb();
  return db.transaction(async tx => {
    const [snapshot] = await tx
      .select()
      .from(condoSnapshots)
      .where(
        and(eq(condoSnapshots.ownerId, ownerId), eq(condoSnapshots.tag, tag))
      )
      .limit(1);
    if (!snapshot)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: `Não existe o ponto de restauração "${tag}".`,
      });
    const parsed = condoStateSchema.safeParse(snapshot.state);
    if (!parsed.success)
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message:
          "O estado guardado neste ponto é inválido e não foi restaurado.",
      });

    const [current] = await tx
      .select()
      .from(condoStates)
      .where(eq(condoStates.ownerId, ownerId))
      .for("update")
      .limit(1);
    if (!current)
      throw new TRPCError({
        code: "FORBIDDEN",
        message: NOT_CONFIGURED_MESSAGE,
      });

    // Nome com milissegundos; se mesmo assim já existir, acrescenta -2, -3...
    const base = autoTag(new Date());
    let backupTag = "";
    for (let attempt = 1; attempt <= 5 && !backupTag; attempt++) {
      const candidate = attempt === 1 ? base : `${base}-${attempt}`;
      const stored = await tx
        .insert(condoSnapshots)
        .values({
          ownerId,
          tag: candidate,
          revision: current.revision,
          state: current.state,
        })
        .onConflictDoNothing()
        .returning({ id: condoSnapshots.id });
      if (stored.length) backupTag = candidate;
    }
    if (!backupTag)
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "Não foi possível guardar o estado atual antes de restaurar. Tente de novo.",
      });
    const [updated] = await tx
      .update(condoStates)
      .set({
        state: parsed.data,
        revision: sql`${condoStates.revision} + 1`,
      })
      .where(eq(condoStates.ownerId, ownerId))
      .returning({ revision: condoStates.revision });
    return {
      state: parsed.data as CondoState,
      revision: updated.revision,
      backupTag,
    };
  });
}

const tagInput = z.object({ tag: snapshotTagSchema });

export const snapshotRouter = router({
  list: syndicProcedure.query(({ ctx }) => listSnapshots(ctx.syndic.ownerId)),
  create: syndicProcedure
    .input(tagInput)
    .mutation(({ ctx, input }) =>
      createSnapshot(ctx.syndic.ownerId, input.tag)
    ),
  restore: syndicProcedure
    .input(tagInput)
    .mutation(({ ctx, input }) =>
      restoreSnapshot(ctx.syndic.ownerId, input.tag)
    ),
});
