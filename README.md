# Condomínio San Gimignano

App web para a gestão financeira de um condomínio pequeno (10 apartamentos). O síndico lança as despesas e as leituras, o app calcula quanto cada apartamento paga e confere o saldo com o extrato do banco.

## Como funciona

**Quadro (`/`)**: página aberta, sem login. Mostra o mês mais recente (ou outro escolhido): o prédio desenhado com a cota de cada apartamento, a composição da cota (com a linha do condomínio), as despesas com a situação de cada uma (paga em tal data ou a pagar) e o caixa: conta corrente, fundo de reserva, condomínio e a previsão do fim do mês. Não mostra nomes de moradores nem quem está devendo.

**Área do síndico (`/sindico`)**: usuário `admin` e a senha definida em `CONDO_ADMIN_PASSWORD`.

O mês do síndico:

0. **Cadastro** (uma vez, e quando mudar): apartamentos e isentos, o **saldo no banco com a data a que ele se refere** (e quanto dele é do fundo de reserva) e as **tarifas vigentes**: salário mínimo, taxa de condomínio em % do mínimo, fundo de manutenção e de reserva em % da taxa, taxa de administração e preços do m³ de água e gás.
1. **Novo mês**: as leituras anteriores vêm do mês passado; taxa, percentuais e preços vêm das tarifas vigentes. O mês guarda a cópia, então mudar o salário mínimo não altera meses já criados.
2. **Leituras**: digita a leitura atual de água e gás de cada apartamento.
3. **Cobrança**: confere a taxa, os percentuais e os preços do m³ (a água pode ser calculada pela conta da Copasa dos aptos) e lança cobranças avulsas (multa, reembolso).
4. **Despesas**: lança cada conta com a situação **Paga** (e a data em que saiu do banco) ou **A pagar**, e marca as que saem do fundo de reserva. O visto na lista marca como paga hoje; para uma conta paga em outra data, edite com o lápis.
5. **Pagamentos**: registra quanto cada apartamento pagou da cota **deste mês**, mesmo que o dinheiro entre no banco depois.
6. **Painel**: digita o saldo do extrato e vê se bateu. Fecha o mês: o saldo final fica nele e vira a abertura do mês seguinte.

## Regras de cálculo

São as mesmas da planilha do condomínio (conferido com outubro/2026 em `shared/planilha-outubro.test.ts`).

| Item                  | Quanto cada apartamento paga                 |
| --------------------- | -------------------------------------------- |
| Água                  | Consumo do hidrômetro × preço do m³ do mês   |
| Gás                   | Consumo do medidor × preço do m³ do mês      |
| Taxa de condomínio    | Valor fixo por apartamento                   |
| Fundo de manutenção   | % da taxa de condomínio                      |
| Fundo de reserva      | % da taxa de condomínio (vai para o fundo)   |
| Taxa de administração | Valor fixo por apartamento                   |
| Cobrança avulsa       | Só no apartamento lançado (multa, reembolso) |

**Isento** (ex.: síndico, marcado no Cadastro): não paga taxa de condomínio, manutenção nem administração; paga consumo, fundo de reserva e avulsos.

As partes são somadas sem arredondar e só o total de cada apartamento é arredondado para centavos, como na planilha. As despesas não entram na cota: saem do caixa.

**Preço do m³ da água:** é digitado em cada mês, na aba Cobrança. O Cadastro guarda um preço padrão que o mês novo copia (pode ficar zerado, já que a água muda todo mês). O botão Calcular divide o valor digitado pelos m³ lidos no mês, para achar o preço.

**Linha do condomínio:** primeira linha da composição da cota, com a parte da conta de água que os apartamentos não pagam (áreas comuns): despesas da categoria **Água** menos a água cobrada dos apartamentos. Só aparece quando o mês tem despesa de Água lançada, e não entra no total dos apartamentos.

**Saldo de cada apartamento:** a pagar no mês = saldo anterior + cota do mês. O que não for pago passa para o mês seguinte; pagamento a mais vira crédito. A cota de cada mês é lançada na aba Pagamentos **desse mês**, mesmo que o dinheiro entre no banco depois: o dinheiro que entra paga as despesas daquele mês, e o saldo final fica nele (por exemplo, as cotas de outubro recebidas em novembro são lançadas em outubro, e outubro fecha com o saldo do banco). Isso vale enquanto o mês está aberto. Depois de fechado, o que faltar receber passa para o mês seguinte como saldo do apartamento, e o pagamento é lançado no mês em que entrar.

**Caixa:** saldo do mês = saldo anterior + recebido − despesas. O primeiro saldo anterior é o "Saldo no banco" com a sua data (aba Cadastro); depois, o fechamento de um mês é a abertura do seguinte. Ao informar o extrato, o painel mostra a diferença.

**Despesa paga ou a pagar:** cada despesa tem uma situação. A despesa só sai do dinheiro quando está **paga**, e sai do caixa do **mês em que foi lançada**, mesmo que tenha sido paga depois: a conta de outubro paga em novembro debita em outubro, e novembro abre com o saldo que outubro fechou. A **a pagar** não sai do dinheiro, mas entra na previsão do fim do mês.

**Data do saldo inicial:** o saldo inicial vale para um dia (o saldo do dia no extrato). Despesa paga até esse dia já está dentro do saldo e não é descontada de novo (sem data de pagamento, vale o último dia do mês da despesa). Assim o app começa a contar no meio da história do condomínio sem precisar refazer os meses antigos.

**Dinheiro agora e previsão:** dinheiro agora = saldo inicial + recebido − despesas pagas. Previsão do fim do mês = dinheiro agora + a receber dos apartamentos − despesas a pagar.

**Fundo de reserva:** saldo anterior + fundo de reserva cobrado no mês − despesas pagas pelo fundo. A reserva entra no fundo quando é cobrada, e não quando o apartamento paga.

**Conta corrente = fundo de reserva + condomínio.** O único saldo real é o da conta corrente (o que se compara com o extrato). O condomínio é a conta corrente menos o fundo e pode ficar negativo. A previsão do fim do mês tem a mesma divisão.

**Mês fechado** não aceita alteração. Para corrigir, reabra, corrija e feche de novo.

## Rodar

Requisitos: Node.js 22, pnpm 10.18 e Postgres.

```bash
pnpm install --frozen-lockfile
pnpm db:migrate   # migrações versionadas
pnpm dev          # http://localhost:3000
pnpm test         # testes (não tocam o banco)
pnpm check        # TypeScript
pnpm build && pnpm start
```

Variáveis (fora do Git): `DATABASE_URL` (ou `POSTGRES_URL`) e `CONDO_ADMIN_PASSWORD`. Sem a senha configurada, o login fica desativado. Para criar o condomínio num banco novo: `CONDO_UNITS` e, opcional, `CONDO_NAME`.

O login só funciona se já existir o registro do condomínio na tabela `condo_states`. Num banco novo, defina `CONDO_UNITS` (ex.: `101,102,201,202,301,302,401,402,501,502`) e, opcional, `CONDO_NAME`: na Vercel, a primeira requisição aplica as migrações e cria o condomínio com esses apartamentos. Banco que já tem condomínio não é alterado.

## Publicar na Vercel

O banco é um Postgres criado dentro da própria Vercel (Neon).

1. No projeto da Vercel, aba **Storage**, crie um banco **Neon** e conecte ao projeto. A Vercel preenche `DATABASE_URL` sozinha.
2. Em Settings > Environment Variables, cadastre `CONDO_ADMIN_PASSWORD` e `CONDO_UNITS`.
3. Faça o deploy (ou Redeploy) e abra o endereço. O quadro aparece vazio; entre em `/sindico` com `admin` e a senha.

### Ambiente de teste

1. Produção (`main`) usa o banco `condo-db`; Preview e Development usam o `condo-db-teste`.
2. A branch `teste` publica em `gestaocondominio-git-teste-rvcc.vercel.app`, que só abre para quem está logado na Vercel.
3. Para zerar o teste, apague as linhas de `condo_states` no `condo-db-teste` (ou o banco inteiro). O próximo acesso recria o condomínio com `CONDO_UNITS`.

O build (`pnpm build:vercel`, definido no `vercel.json`) gera `.vercel/output`: o site em `static/` e a API numa função Node em `functions/api.func`.

## Pontos de restauração (tags no banco)

Na aba **Cadastro**, o quadro **Pontos de restauração** guarda uma cópia nomeada do estado do condomínio (cadastro, tarifas e todos os meses) na tabela `condo_snapshots`, no mesmo banco.

1. **Criar ponto:** dê um nome sem espaços (ex.: `2026-12-08-outubro-fechado`). Nome repetido é recusado; um ponto nunca é sobrescrito.
2. **Restaurar:** volta o condomínio ao estado do ponto. Antes, o app guarda o estado de agora em um ponto novo, `antes-de-restaurar-AAAAMMDD-HHMMSS-mmm`, então dá para desfazer restaurando esse. A revisão sobe em 1, e uma aba aberta do síndico precisa recarregar antes de gravar.
3. Só o síndico logado lista, cria ou restaura. Os pontos não guardam a senha nem as sessões.
4. Pontos criados com um formato antigo do estado são lidos com os valores padrão (`shared/upgrade.ts` e os defaults do modelo).

Se o app não abrir, dá para restaurar pelo SQL Editor do Neon:

```sql
SELECT tag, revision, "createdAt" FROM condo_snapshots ORDER BY "createdAt" DESC;

UPDATE condo_states
SET state = (SELECT state FROM condo_snapshots WHERE tag = 'NOME_DO_PONTO'),
    revision = revision + 1,
    "updatedAt" = now();
```

O ponto fica **no mesmo banco**: não protege se o banco inteiro for perdido. Para isso, guarde também um backup em arquivo (abaixo).

## Backup e virada de produção

`BACKUP_BANCO_AAAA-MM-DD.md` guarda o estado do condomínio de um dia como **script SQL de restauração**, com a conferência para rodar depois. O script **substitui todo o estado do condomínio** (cadastro, tarifas e meses) pelo do arquivo e sobe a revisão, para uma aba aberta do síndico não gravar por cima. Não restaura a senha nem as sessões. Rode só no banco de produção, pelo SQL Editor do Neon (Vercel, aba Storage) ou pelo `psql`.

Para tirar um backup novo: no SQL Editor, `SELECT revision, state FROM condo_states;`, e troque a revisão e o JSON no script do arquivo.

Checklist da virada:

1. Tire um backup novo antes de restaurar, se houver lançamentos que valha guardar.
2. Rode o script no banco de produção e a conferência do arquivo.
3. Peça para quem estiver com `/sindico` aberto recarregar a página.
4. Confira o quadro público e compare a conta corrente com o extrato do banco.
5. Troque a senha do síndico na Vercel (Production e Preview) e faça um Redeploy.

## Código

| Arquivo                                | O que faz                                       |
| -------------------------------------- | ----------------------------------------------- |
| `shared/condo.ts`                      | Modelo de dados e validação (Zod)               |
| `shared/calc.ts`                       | Todo o cálculo: cotas, saldos, caixa            |
| `shared/planilha-outubro.test.ts`      | Confere o cálculo com outubro/2026 da planilha  |
| `shared/upgrade.ts`                    | Converte o formato antigo salvo no banco        |
| `server/condo.ts`                      | Ler e salvar o estado (com controle de revisão) |
| `server/publicDashboard.ts`            | O que o quadro público pode mostrar             |
| `server/syndic-auth.ts`                | Login, sessão e limite de tentativas do síndico |
| `server/snapshots.ts`                  | Pontos de restauração: criar, listar, restaurar |
| `server/bootstrap.ts`                  | Migrações e criação do condomínio em banco novo |
| `server/vercel.ts`                     | Função da Vercel (API)                          |
| `client/src/pages/PublicDashboard.tsx` | Quadro dos moradores                            |
| `client/src/components/condo/*`        | Prédio, tabela da cota e caixa                  |
| `scripts/build-vercel.mjs`             | Monta o site e a função no formato da Vercel    |
| `client/src/pages/Home.tsx`            | Área do síndico                                 |

O estado inteiro do condomínio é um JSON numa linha de `condo_states`. Dinheiro em centavos inteiros, leituras em milésimos de m³.

O banco tem cinco tabelas: `users` (o síndico), `condo_states`, `condo_snapshots` (os pontos de restauração), `syndic_sessions` e `syndic_login_rate_limits`. As migrações estão em `drizzle/`.
