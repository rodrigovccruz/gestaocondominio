import { describe, expect, it, vi } from "vitest";
import { initialState } from "../shared/condo";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { autoTag, snapshotTagSchema, summarizeMonths } from "./snapshots";

const { getDbMock } = vi.hoisted(() => ({ getDbMock: vi.fn() }));
vi.mock("./db", () => ({ getDb: getDbMock }));

const semLogin = { user: null, syndic: null } as unknown as TrpcContext;

describe("nome do ponto de restauração", () => {
  it("aceita nomes sem espaços, com letras, números, ponto, hífen e sublinhado", () => {
    for (const ok of [
      "2026-12-08-outubro-fechado",
      "antes_da_virada",
      "v1.0",
      "abc",
    ])
      expect(snapshotTagSchema.safeParse(ok).success).toBe(true);
  });

  it("recusa espaço, nome curto, nome longo e começo com símbolo", () => {
    for (const bad of [
      "com espaço",
      "ab",
      "-comeca-com-hifen",
      ".oculto",
      "a".repeat(81),
      "acentuação",
      "",
    ])
      expect(snapshotTagSchema.safeParse(bad).success).toBe(false);
  });

  it("tira os espaços das pontas antes de validar", () => {
    expect(snapshotTagSchema.parse("  ponto-1  ")).toBe("ponto-1");
  });
});

describe("resumo e nome automático", () => {
  it("lista os meses do mais antigo ao mais novo, com a situação", () => {
    const month = (competence: string, status: "open" | "closed") => ({
      id: competence,
      competence,
      status,
      feeCents: 0,
      maintenanceBp: 0,
      reserveBp: 0,
      adminCents: 0,
      waterPriceCents: 0,
      gasPriceCents: 0,
      readings: [],
      expenses: [],
      payments: [],
      extraCharges: [],
      bankBalanceCents: null,
    });
    const state = {
      ...initialState,
      months: [month("2026-11", "open"), month("2026-10", "closed")],
    };
    expect(summarizeMonths(state)).toEqual([
      { competence: "2026-10", status: "closed" },
      { competence: "2026-11", status: "open" },
    ]);
  });

  it("estado inválido vira lista vazia, sem quebrar a tela", () => {
    expect(summarizeMonths({ qualquer: "coisa" })).toEqual([]);
    expect(summarizeMonths(null)).toEqual([]);
  });

  it("o nome automático cabe no limite e não repete nem no mesmo segundo", () => {
    const a = autoTag(new Date("2026-12-08T12:00:00.000Z"));
    const b = autoTag(new Date("2026-12-08T12:00:00.001Z"));
    expect(a).toBe("antes-de-restaurar-20261208-120000-000");
    expect(a).not.toBe(b);
    expect(snapshotTagSchema.safeParse(a).success).toBe(true);
    expect(`${a}-5`.length).toBeLessThanOrEqual(80);
  });
});

describe("só o síndico mexe nos pontos", () => {
  it("sem login, listar, criar e restaurar são recusados e nada toca o banco", async () => {
    getDbMock.mockReset();
    const caller = appRouter.createCaller(semLogin);
    await expect(caller.snapshot.list()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    await expect(
      caller.snapshot.create({ tag: "ponto-1" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(
      caller.snapshot.restore({ tag: "ponto-1" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(getDbMock).not.toHaveBeenCalled();
  });
});
