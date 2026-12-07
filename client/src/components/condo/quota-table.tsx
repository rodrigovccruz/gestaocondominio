import {
  formatM3,
  formatMoney,
  type MonthTotals,
  type UnitQuota,
} from "@shared/calc";
import type { PublicCash } from "@shared/public-dashboard";

type QuotaRow = Omit<UnitQuota, "unitId">;

const COLUMNS: { key: keyof QuotaRow; label: string }[] = [
  { key: "feeCents", label: "Taxa" },
  { key: "maintenanceCents", label: "Manutenção" },
  { key: "reserveCents", label: "Reserva" },
  { key: "adminCents", label: "Adm." },
  { key: "extraCents", label: "Avulsos" },
];

/** Quanto cada apartamento paga no mês, aberto em consumo, taxa e fundos. */
export function QuotaTable({
  quotas,
  totals,
}: {
  quotas: QuotaRow[];
  totals: MonthTotals;
}) {
  if (!quotas.length)
    return <p className="muted">Nenhum apartamento neste mês.</p>;
  const sum = (pick: (q: QuotaRow) => number) =>
    quotas.reduce((total, q) => total + pick(q), 0);
  const columns = COLUMNS.filter(c => sum(q => Number(q[c.key])) !== 0);

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Apto</th>
            <th className="num">Total</th>
            <th className="num">Água</th>
            <th className="num">Gás</th>
            {columns.map(c => (
              <th key={c.key} className="num">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {totals.condoWaterCents !== null ? (
            <tr className="condo-row">
              <td>
                <strong>Condomínio</strong>
                <small>áreas comuns</small>
              </td>
              <td className="num">
                <strong>{formatMoney(totals.condoWaterCents)}</strong>
              </td>
              <td className="num">{formatMoney(totals.condoWaterCents)}</td>
              <td className="num">–</td>
              {columns.map(c => (
                <td key={c.key} className="num">
                  –
                </td>
              ))}
            </tr>
          ) : null}
          {quotas.map(q => (
            <tr key={q.number}>
              <td>
                <strong>{q.number}</strong>
                {q.exempt ? <small>isento</small> : null}
              </td>
              <td className="num">
                <strong>{formatMoney(q.totalCents)}</strong>
              </td>
              <td className="num">
                {formatMoney(q.waterCents)}
                <small>{formatM3(q.waterMilli)} m³</small>
              </td>
              <td className="num">
                {formatMoney(q.gasCents)}
                <small>{formatM3(q.gasMilli)} m³</small>
              </td>
              {columns.map(c => (
                <td key={c.key} className="num">
                  {formatMoney(Number(q[c.key]))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>{totals.condoWaterCents !== null ? "Total aptos" : "Total"}</td>
            <td className="num">{formatMoney(totals.quotasCents)}</td>
            <td className="num">
              {formatMoney(totals.waterCents)}
              <small>{formatM3(sum(q => q.waterMilli))} m³</small>
            </td>
            <td className="num">
              {formatMoney(totals.gasCents)}
              <small>{formatM3(sum(q => q.gasMilli))} m³</small>
            </td>
            {columns.map(c => (
              <td key={c.key} className="num">
                {formatMoney(
                  c.key in totals
                    ? Number(totals[c.key as keyof MonthTotals])
                    : sum(q => Number(q[c.key]))
                )}
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/**
 * Caixa do mês, na ordem de uma conta: como o saldo chegou até aqui e onde está
 * o dinheiro. A última linha é a conta corrente (dinheiro agora), que é a soma
 * do fundo de reserva e do condomínio.
 */
export function CashLines({ cash }: { cash: PublicCash }) {
  const money = (cents: number) => (
    <dd className={cents < 0 ? "bad" : undefined}>{formatMoney(cents)}</dd>
  );
  return (
    <dl className="lines">
      <div>
        <dt>Saldo anterior</dt>
        <dd>{formatMoney(cash.openingCents)}</dd>
      </div>
      <div>
        <dt>Recebido dos apartamentos</dt>
        <dd className="good">+ {formatMoney(cash.receivedCents)}</dd>
      </div>
      <div>
        <dt>Despesas pagas</dt>
        <dd className="bad">− {formatMoney(cash.expensesCents)}</dd>
      </div>
      <div className="gap">
        <dt>
          Fundo de reserva
          <small>
            {" "}
            (+ {formatMoney(cash.reserveInCents)}
            {cash.reserveOutCents
              ? ` − ${formatMoney(cash.reserveOutCents)}`
              : ""}{" "}
            no mês)
          </small>
        </dt>
        {money(cash.reserveClosingCents)}
      </div>
      <div>
        <dt>Condomínio</dt>
        {money(cash.condoClosingCents)}
      </div>
      <div className="lines-total">
        <dt>Conta corrente (dinheiro agora)</dt>
        {money(cash.closingCents)}
      </div>
    </dl>
  );
}

/** Previsão do fim do mês: o que falta receber e pagar, e como fica o saldo. */
export function ForecastLines({ cash }: { cash: PublicCash }) {
  const money = (cents: number) => (
    <dd className={cents < 0 ? "bad" : undefined}>{formatMoney(cents)}</dd>
  );
  return (
    <dl className="lines">
      <div>
        <dt>Conta corrente (dinheiro agora)</dt>
        {money(cash.closingCents)}
      </div>
      <div>
        <dt>A receber dos apartamentos</dt>
        <dd className="good">+ {formatMoney(cash.toReceiveCents)}</dd>
      </div>
      <div>
        <dt>A pagar (despesas ainda não pagas)</dt>
        <dd className="bad">− {formatMoney(cash.toPayCents)}</dd>
      </div>
      <div className="lines-total">
        <dt>Previsão ao fim do mês (se todos pagarem)</dt>
        {money(cash.projectedCents)}
      </div>
      <div className="sub">
        <dt>Fundo de reserva</dt>
        {money(cash.reserveClosingCents)}
      </div>
      <div className="sub">
        <dt>Condomínio</dt>
        {money(cash.projectedCondoCents)}
      </div>
    </dl>
  );
}

export function ChargeRule({ condoWater = false }: { condoWater?: boolean }) {
  return (
    <p className="muted small">
      Água e gás: consumo × preço do m³. Taxa de condomínio e administração:
      valor fixo. Manutenção e reserva: percentual da taxa. Isento paga só
      consumo, fundo de reserva e avulsos.
      {condoWater
        ? " A linha do condomínio é a parte da conta de água que os apartamentos não pagam: sai do caixa e não entra no total dos apartamentos."
        : ""}
    </p>
  );
}
