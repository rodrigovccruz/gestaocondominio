import { describe, expect, it, vi } from "vitest";
import { condoStateSchema } from "../shared/condo";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import {
  RECEIPT_MAX_BYTES,
  RECEIPT_MAX_PDF_BYTES,
  detectReceiptMime,
  receiptPlacement,
  receiptUploadInputSchema,
  safeFileName,
} from "./receipts";

const { getDbMock } = vi.hoisted(() => ({ getDbMock: vi.fn() }));
vi.mock("./db", () => ({ getDb: getDbMock }));

const semLogin = { user: null, syndic: null } as unknown as TrpcContext;

describe("nota da despesa", () => {
  it("reconhece o tipo pelo conteúdo, não pelo nome", () => {
    expect(detectReceiptMime(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      "image/jpeg"
    );
    expect(
      detectReceiptMime(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      )
    ).toBe("image/png");
    expect(detectReceiptMime(Buffer.from("%PDF-1.7"))).toBe("application/pdf");
    expect(detectReceiptMime(Buffer.from("RIFF\0\0\0\0WEBPVP8 "))).toBe(
      "image/webp"
    );
    expect(
      detectReceiptMime(Buffer.from("<script>alert(1)</script>"))
    ).toBeNull();
    expect(detectReceiptMime(Buffer.from("MZ executavel"))).toBeNull();
  });

  it("o limite do PDF é menor que o da foto", () => {
    expect(RECEIPT_MAX_PDF_BYTES).toBeLessThan(RECEIPT_MAX_BYTES);
  });

  it("limpa o nome do arquivo", () => {
    expect(safeFileName('a"b\r\nc/../d.pdf')).not.toMatch(/["\r\n/]/);
    expect(safeFileName("")).toBe("nota");
  });

  it("recusa envio grande demais antes de decodificar", () => {
    const grande = "A".repeat(4_000_000);
    expect(
      receiptUploadInputSchema.safeParse({ name: "x.jpg", dataBase64: grande })
        .success
    ).toBe(false);
  });

  it("sabe se a nota está em mês fechado", () => {
    const base = {
      name: "C",
      openingBalanceCents: 0,
      units: [],
      months: [
        {
          id: "m1",
          competence: "2026-10",
          status: "closed" as const,
          readings: [],
          payments: [],
          bankBalanceCents: null,
          expenses: [
            {
              id: "e1",
              description: "Conta",
              category: "Água" as const,
              amountCents: 100,
              receiptId: 5,
            },
          ],
        },
        {
          id: "m2",
          competence: "2026-11",
          status: "open" as const,
          readings: [],
          payments: [],
          bankBalanceCents: null,
          expenses: [
            {
              id: "e2",
              description: "Outra",
              category: "Água" as const,
              amountCents: 100,
              receiptId: 6,
            },
          ],
        },
      ],
    };
    const state = condoStateSchema.parse(base);
    expect(receiptPlacement(state, 5)).toEqual({ monthStatus: "closed" });
    expect(receiptPlacement(state, 6)).toEqual({ monthStatus: "open" });
    expect(receiptPlacement(state, 99)).toBeNull();
  });

  it("sem login, enviar e remover são recusados e nada toca o banco", async () => {
    getDbMock.mockReset();
    const caller = appRouter.createCaller(semLogin);
    await expect(
      caller.receipt.upload({ name: "a.jpg", dataBase64: "/9j/4AAQ" })
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(caller.receipt.remove({ id: 1 })).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(getDbMock).not.toHaveBeenCalled();
  });
});
