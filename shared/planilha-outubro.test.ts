import { describe, expect, it } from "vitest";
import {
  buildReports,
  calculateQuotas,
  newMonth,
  tariffFeeCents,
} from "./calc";
import { condoStateSchema, kindTotals, type CondoState } from "./condo";

/** Outubro/2026 da planilha do condomínio (revisada), para conferir o cálculo. */
const rows = [
  // apto, água ant., água atual, gás ant., gás atual, total da planilha
  ["101", 1448.958, 1464.165, 249.548, 252.6, 62446],
  ["102", 1231.922, 1248.368, 373.332, 377.559, 68487],
  ["201", 101.224, 101.224, 7.307, 7.307, 50819],
  ["202", 766.05, 774.353, 91.444, 91.891, 55752],
  ["301", 853.519, 866.352, 75.104, 75.747, 58331],
  ["302", 589.268, 594.955, 119.413, 119.741, 54250],
  ["401", 543.634, 554.281, 101.025, 101.567, 57072],
  ["402", 95.894, 100.506, 22.436, 22.931, 54142],
  ["501", 1099.163, 1109.434, 56.043, 56.106, 55764],
  ["502", 826.113, 836.097, 231.18, 234.667, 63721],
] as const;
const milli = (m3: number) => Math.round(m3 * 1000);
const expenses: [string, number, "Água" | "Gás" | "Outros"][] = [
  ["Copasa arrecadação aptos", 43893, "Água"],
  ["Copasa condomínio", 5714, "Água"],
  ["Cemig", 36558, "Outros"],
  ["Serviço zeladoria", 162100, "Outros"],
  ["Volts elevadores", 26720, "Outros"],
  ["NetClaro", 13600, "Outros"],
  ["Contabilidade", 14300, "Outros"],
  ["Taxa de adm do síndico", 24075, "Outros"],
  ["Leroy Merlin materiais", 40135, "Outros"],
  ["Theodoro gás 2/2", 47500, "Gás"],
  ["Villefort odorizador", 10580, "Outros"],
  ["Dular cola", 1290, "Outros"],
  ["Escada 5 degraus", 26500, "Outros"],
  ["Serralheiro portão", 40000, "Outros"],
  ["AC Paisagismo", 21250, "Outros"],
];

const state: CondoState = condoStateSchema.parse({
  name: "Condomínio San Gimignano",
  // Fim de setembro: condomínio −10.140,23 e fundo de reserva 11.355,81.
  openingBalanceCents: -1014023 + 1135581,
  openingReserveCents: 1135581,
  units: rows.map(([n]) => ({
    id: `apto-${n}`,
    number: n,
    resident: "",
    active: true,
    exempt: n === "101",
  })),
  months: [
    {
      id: "out",
      competence: "2026-10",
      status: "open",
      feeCents: 35662, // 22% do salário mínimo de R$ 1.621
      maintenanceBp: 1500,
      reserveBp: 2000,
      adminCents: 2675,
      waterPriceCents: 467,
      gasPriceCents: 2363,
      readings: rows.map(([n, wp, wc, gp, gc]) => ({
        unitId: `apto-${n}`,
        waterPrevious: milli(wp),
        waterCurrent: milli(wc),
        gasPrevious: milli(gp),
        gasCurrent: milli(gc),
      })),
      expenses: expenses.map(([description, amountCents, category], i) => ({
        id: `d${i}`,
        description,
        category,
        amountCents,
      })),
      extraCharges: [
        {
          id: "x1",
          unitId: "apto-101",
          description: "Reembolso fundo reserva",
          amountCents: 41000,
        },
      ],
      payments: [],
      bankBalanceCents: null,
    },
  ],
});

describe("outubro/2026 igual à planilha", () => {
  const { quotas, totals } = calculateQuotas(state.months[0], state.units);

  it("cota de cada apartamento bate centavo por centavo", () => {
    expect(quotas.map(q => [q.number, q.totalCents])).toEqual(
      rows.map(([n, , , , , total]) => [n, total])
    );
  });

  it("totais do mês batem com a planilha", () => {
    expect(totals.quotasCents).toBe(580784); // R$ 5.807,84
    expect(totals.reserveCents).toBe(71324); // fundo de reserva R$ 713,24
    expect(totals.feeCents).toBe(320958); // taxa R$ 3.209,58
    expect(totals.maintenanceCents).toBe(48144); // manutenção R$ 481,44
    expect(totals.adminCents).toBe(24075); // administração R$ 240,75
    expect(totals.waterCents).toBe(43893); // água R$ 438,93
    expect(totals.gasCents).toBe(31390); // gás R$ 313,90
    // Copasa R$ 496,07 (aptos + condomínio) menos a água dos aptos: R$ 57,14
    expect(totals.condoWaterCents).toBe(5714);
    expect(totals.expensesCents).toBe(514215); // despesas R$ 5.142,15
    expect(quotas.find(q => q.number === "101")).toMatchObject({
      exempt: true,
      feeCents: 0,
      maintenanceCents: 0,
      adminCents: 0,
      reserveCents: 7132,
      extraCents: 41000,
    });
  });

  it("caixa: condomínio e fundo de reserva como na planilha, se todos pagarem", () => {
    const paid = {
      ...state,
      months: [
        {
          ...state.months[0],
          payments: quotas.map(q => ({
            unitId: q.unitId,
            amountCents: q.totalCents,
          })),
        },
      ],
    };
    const { cash } = buildReports(paid)[0];
    expect(cash.reserveClosingCents).toBe(1206905); // R$ 12.069,05
    expect(cash.condoClosingCents).toBe(-1018778); // −R$ 10.187,78
    expect(cash.closingCents).toBe(1206905 - 1018778);
  });
});

describe("linha do condomínio na água", () => {
  it("sem despesa de água lançada, não há linha do condomínio", () => {
    const m = state.months[0];
    const semAgua = {
      ...m,
      expenses: m.expenses.filter(e => e.category !== "Água"),
    };
    expect(
      calculateQuotas(semAgua, state.units).totals.condoWaterCents
    ).toBeNull();
  });

  it("uma conta só da Copasa dá a mesma parte do condomínio", () => {
    const m = state.months[0];
    const umaConta = {
      ...m,
      expenses: [
        ...m.expenses.filter(e => e.category !== "Água"),
        {
          id: "copasa",
          description: "Copasa",
          category: "Água" as const,
          amountCents: 49607,
          fromReserve: false,
          paid: false,
          paidOn: null,
        },
      ],
    };
    expect(calculateQuotas(umaConta, state.units).totals.condoWaterCents).toBe(
      5714
    );
  });
});

describe("previsão do caixa sem pagamentos lançados", () => {
  it("dinheiro agora, a receber e previsão batem com a planilha", () => {
    const { cash } = buildReports(state)[0];
    expect(cash.closingCents).toBe(121558 - 514215); // −R$ 3.926,57
    expect(cash.toReceiveCents).toBe(580784); // R$ 5.807,84
    expect(cash.projectedCents).toBe(188127); // R$ 1.881,27
    expect(cash.reserveClosingCents).toBe(1206905); // R$ 12.069,05
    expect(cash.projectedCondoCents).toBe(-1018778); // −R$ 10.187,78
    // A conta corrente é sempre o fundo de reserva mais o condomínio.
    expect(cash.reserveClosingCents + cash.condoClosingCents).toBe(
      cash.closingCents
    );
    expect(cash.reserveClosingCents + cash.projectedCondoCents).toBe(
      cash.projectedCents
    );
  });
});

describe("tarifas vigentes no cadastro", () => {
  const tariffs = {
    minimumWageCents: 162100, // R$ 1.621,00
    feeBp: 2200, // 22% do salário mínimo
    maintenanceBp: 1500,
    reserveBp: 2000,
    adminCents: 2675,
    waterPriceCents: 467,
    gasPriceCents: 2363,
  };

  it("taxa de condomínio = 22% do salário mínimo = R$ 356,62", () => {
    expect(tariffFeeCents(tariffs)).toBe(35662);
  });

  it("mês novo copia as tarifas e guarda a cópia", () => {
    const withTariffs = { ...state, tariffs };
    const nov = newMonth(withTariffs, "2026-11", "nov");
    expect(nov).toMatchObject({
      feeCents: 35662,
      maintenanceBp: 1500,
      reserveBp: 2000,
      adminCents: 2675,
      waterPriceCents: 467,
      gasPriceCents: 2363,
    });
    // leitura anterior de novembro = atual de outubro
    expect(nov.readings[0].waterPrevious).toBe(1464165);
    // salário mínimo novo não muda o mês já criado
    const jan = newMonth(
      { ...withTariffs, tariffs: { ...tariffs, minimumWageCents: 170000 } },
      "2027-01",
      "jan"
    );
    expect(jan.feeCents).toBe(37400);
    expect(nov.feeCents).toBe(35662);
  });

  it("leitura atual do mês novo nasce vazia, conta consumo zero e impede fechar", () => {
    const nov = newMonth(state, "2026-11", "nov");
    expect(
      nov.readings.every(r => r.waterCurrent === null && r.gasCurrent === null)
    ).toBe(true);
    const aberto = { ...state, months: [...state.months, nov] };
    expect(condoStateSchema.safeParse(aberto).success).toBe(true);
    const [novReport] = buildReports(aberto).filter(
      r => r.month.competence === "2026-11"
    );
    expect(
      novReport.quotas.every(q => q.waterCents === 0 && q.gasCents === 0)
    ).toBe(true);
    const fechado = {
      ...aberto,
      months: [...state.months, { ...nov, status: "closed" as const }],
    };
    expect(condoStateSchema.safeParse(fechado).success).toBe(false);
  });

  it("sem tarifas cadastradas, o mês novo copia o mês anterior", () => {
    const nov = newMonth(state, "2026-11", "nov");
    expect(nov.feeCents).toBe(35662);
    expect(nov.gasPriceCents).toBe(2363);
  });
});

describe("saldo inicial com data e despesas pagas", () => {
  const cotas = (state: CondoState) =>
    calculateQuotas(state.months[0], state.units).quotas;

  it("despesa paga até a data do saldo inicial já está no saldo", () => {
    // Extrato: R$ 3.130,85 em 29/10, sem movimento até 31/10. As despesas de
    // outubro já tinham saído (sem data de pagamento, valem o fim do mês).
    const base: CondoState = {
      ...state,
      openingBalanceCents: 313085,
      openingReserveCents: 0,
      openingDate: "2026-10-31",
      months: [
        {
          ...state.months[0],
          payments: cotas(state)
            .filter(q => q.number !== "102" && q.number !== "201")
            .map(q => ({ unitId: q.unitId, amountCents: q.totalCents })),
        },
      ],
    };
    const { cash } = buildReports(base)[0];
    expect(cash.expensesCents).toBe(0);
    expect(cash.receivedCents).toBe(461478); // 8 cotas
    expect(cash.closingCents).toBe(313085 + 461478); // R$ 7.745,63
    expect(cash.toReceiveCents).toBe(119306); // 102 e 201
    expect(cash.toPayCents).toBe(0);
  });

  it("despesa a pagar não sai do caixa agora, mas entra na previsão", () => {
    const m = state.months[0];
    const open: CondoState = {
      ...state,
      months: [
        {
          ...m,
          expenses: m.expenses.map((e, i) =>
            i === 0 ? { ...e, paid: false } : e
          ),
        },
      ],
    };
    const before = buildReports(state)[0].cash;
    const after = buildReports(open)[0].cash;
    expect(after.toPayCents).toBe(43893);
    expect(after.closingCents).toBe(before.closingCents + 43893);
    expect(after.projectedCents).toBe(before.projectedCents);
  });

  it("despesa de outubro paga em novembro debita em outubro, e novembro abre com o mesmo saldo", () => {
    const oct = state.months[0];
    const nov = newMonth(state, "2026-11", "nov");
    const paidInNov: CondoState = {
      ...state,
      months: [
        {
          ...oct,
          expenses: oct.expenses.map((e, i) =>
            i === 0 ? { ...e, paidOn: "2026-11-05" } : e
          ),
        },
        nov,
      ],
    };
    const [r1, r2] = buildReports(paidInNov);
    // A conta paga em novembro é de outubro: sai do caixa de outubro.
    expect(r1.cash.expensesCents).toBe(514215);
    expect(r2.cash.expensesCents).toBe(0);
    // Novembro abre com o fechamento de outubro, que já inclui a despesa.
    expect(r2.cash.openingCents).toBe(r1.cash.closingCents);
    expect(r2.cash.closingCents).toBe(r1.cash.closingCents);
  });

  it("com novembro criado, a conta corrente de outubro continua batendo com o banco", () => {
    // O caso real: saldo de 31/10, cotas de outubro recebidas e despesas de
    // outubro pagas em 10/11. Nada disso pode mudar o saldo por existir novembro.
    const oct = state.months[0];
    const comPagamentos = (months: CondoState["months"]) => ({
      ...state,
      openingBalanceCents: 313964,
      openingDate: "2026-10-31",
      openingReserveCents: 0,
      months,
    });
    const octPago = {
      ...oct,
      payments: calculateQuotas(oct, state.units).quotas.map(q => ({
        unitId: q.unitId,
        amountCents: q.totalCents,
      })),
      expenses: oct.expenses.map(e => ({ ...e, paidOn: "2026-11-10" })),
    };
    const sozinho = buildReports(comPagamentos([octPago]))[0].cash;
    const [r1, r2] = buildReports(
      comPagamentos([octPago, newMonth(state, "2026-11", "nov")])
    );
    expect(r1.cash.closingCents).toBe(sozinho.closingCents);
    expect(r1.cash.closingCents).toBe(313964 + 580784 - 514215); // R$ 3.795,33
    expect(r2.cash.openingCents).toBe(r1.cash.closingCents);
    expect(r2.cash.closingCents).toBe(r1.cash.closingCents);
  });

  it("despesa paga até a data do saldo inicial não debita em nenhum mês", () => {
    const m = state.months[0];
    const jaNoSaldo: CondoState = {
      ...state,
      openingDate: "2026-10-31",
      months: [
        {
          ...m,
          expenses: m.expenses.map(e => ({ ...e, paidOn: "2026-10-15" })),
        },
        newMonth(state, "2026-11", "nov"),
      ],
    };
    const [r1, r2] = buildReports(jaNoSaldo);
    expect(r1.cash.expensesCents).toBe(0);
    expect(r2.cash.expensesCents).toBe(0);
  });

  it("despesas fixas e eventuais: tipo explícito vale; sem tipo, a categoria sugere", () => {
    const totals = kindTotals([
      { category: "Água", amountCents: 1000 },
      { category: "Manutenção", amountCents: 400 },
      { category: "Manutenção", kind: "fixa", amountCents: 300 },
      { category: "Limpeza", kind: "eventual", amountCents: 50 },
    ]);
    expect(totals).toEqual({ fixa: 1300, eventual: 450 });
  });
});
