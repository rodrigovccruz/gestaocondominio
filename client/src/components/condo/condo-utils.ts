/** Entrada de valores em português (1.234,56) e utilidades da tela. */

export function safeNumber(value: string) {
  const raw = value.trim().replace(/\s/g, "");
  if (!/^-?(?:\d+(?:[.,]\d+)?|\d{1,3}(?:\.\d{3})+,\d+)$/.test(raw)) return null;
  const normalized = raw.includes(",")
    ? raw.replace(/\./g, "").replace(",", ".")
    : raw;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parseMoneyInput(value: string) {
  const parsed = safeNumber(value);
  if (parsed === null || parsed < 0) return null;
  const cents = Math.round(parsed * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function parseSignedMoneyInput(value: string) {
  const parsed = safeNumber(value);
  if (parsed === null) return null;
  const cents = Math.round(parsed * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

export function parseReadingInput(value: string) {
  const parsed = safeNumber(value);
  if (parsed === null || parsed < 0) return null;
  const milli = Math.round(parsed * 1000);
  return Number.isSafeInteger(milli) ? milli : null;
}

export const moneyInput = (cents: number) =>
  (cents / 100).toFixed(2).replace(".", ",");

export const readingInput = (milli: number) =>
  (milli / 1000).toFixed(3).replace(".", ",");

export function createId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto)
    return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Mês seguinte no formato AAAA-MM. */
export function nextCompetence(competence: string) {
  const [year, month] = competence.split("-").map(Number);
  const next = new Date(Date.UTC(year, month, 1, 12));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Mês atual no fuso de Brasília. */
export function currentCompetence(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find(p => p.type === "year")?.value;
  const month = parts.find(p => p.type === "month")?.value;
  return `${year}-${month}`;
}

/** Hoje no fuso de Brasília, como AAAA-MM-DD. */
export function todayDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** "2026-10-31" → "31/10/2026". */
export function formatDate(iso: string) {
  const [year, month, day] = iso.split("-");
  return `${day}/${month}/${year}`;
}

export function isConflictError(error: unknown) {
  const maybe = error as { data?: { code?: string } } | null;
  return maybe?.data?.code === "CONFLICT";
}

export function parseApiError(error: unknown) {
  const maybe = error as {
    message?: string;
    data?: { code?: string };
  } | null;
  const code = maybe?.data?.code;
  if (code === "UNAUTHORIZED")
    return "Sua sessão expirou. Entre novamente para continuar.";
  const raw = maybe?.message ?? "";
  if (code === "BAD_REQUEST" && raw.startsWith("[")) {
    try {
      const issues = JSON.parse(raw) as { code?: string; message?: string }[];
      const custom = issues.find(i => i.code === "custom" && i.message);
      if (custom?.message) return custom.message;
    } catch {
      // segue para a mensagem genérica
    }
  }
  if (
    code === "BAD_REQUEST" &&
    raw &&
    raw.length <= 200 &&
    !raw.startsWith("[")
  )
    return raw;
  if (code === "CONFLICT") return raw || "Os dados mudaram. Recarregue.";
  if (code === "BAD_REQUEST") return "Revise os valores informados.";
  return "Não foi possível salvar agora. Tente de novo.";
}

const RECEIPT_MAX_BYTES = 2_500_000;
const RECEIPT_MAX_PDF_BYTES = 1_000_000;
const RECEIPT_MAX_SIDE = 1600;

const toBase64 = (bytes: Uint8Array) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/**
 * Prepara a nota para enviar: foto é reduzida (lado maior 1600 px, JPEG) para
 * ocupar pouco espaço no banco; PDF vai como está, até 1 MB.
 */
export async function prepareReceipt(
  file: File
): Promise<{ name: string; dataBase64: string }> {
  if (file.type === "application/pdf") {
    if (file.size > RECEIPT_MAX_PDF_BYTES)
      throw new Error("O PDF passa de 1 MB. Envie uma foto da nota.");
    return {
      name: file.name,
      dataBase64: toBase64(new Uint8Array(await file.arrayBuffer())),
    };
  }
  if (!file.type.startsWith("image/"))
    throw new Error("Envie uma foto ou um PDF.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(
    1,
    RECEIPT_MAX_SIDE / Math.max(bitmap.width, bitmap.height)
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Não foi possível preparar a foto.");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>(resolve =>
    canvas.toBlob(resolve, "image/jpeg", 0.78)
  );
  if (!blob || blob.size > RECEIPT_MAX_BYTES)
    throw new Error("A foto ficou grande demais. Tente de novo com outra.");
  return {
    name: file.name.replace(/\.[^.]+$/, "") + ".jpg",
    dataBase64: toBase64(new Uint8Array(await blob.arrayBuffer())),
  };
}

export const receiptHref = (id: number) => `/api/receipt/${id}`;
