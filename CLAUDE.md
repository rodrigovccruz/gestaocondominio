# Contexto do projeto

App web de gestão financeira do Condomínio San Gimignano (10 apartamentos). O síndico lança despesas e leituras, o app calcula a cota de cada apartamento e o caixa, e os moradores veem um quadro público. Comunicação com o usuário em português, direta e prática.

Leia nesta ordem: `README.md` (regras e mapa do código), `CHANGELOG.md`, `SECURITY.md`, `shared/calc.ts`, `shared/condo.ts`, `shared/planilha-outubro.test.ts` (o cálculo conferido com a planilha, serve de especificação).

## Ambientes

- **Produção**: `sangimignano.vercel.app`, branch `main`, banco `condo-db`. Está em uso real, acompanhada pela planilha até a divulgação. Não haverá "virada" nem restauração de backup em arquivo.
- **Teste**: branch `teste`, banco `condo-db-teste`, só com login Vercel. Mudanças vão primeiro para cá.
- O projeto Vercel `gestaocondominio-99tj` é antigo e redundante.
- Publicar em produção (merge na `main`) só com pedido explícito do usuário ("publicar"). Nunca rodar seed ou teste destrutivo contra produção.
- Sem senha, token ou dado financeiro real no repositório (ele é público).

## Regras de negócio que não estão óbvias no código

- Dinheiro em centavos, leituras em milésimos de m³, percentuais em pontos-base. Somas sem arredondar; só o total do apartamento é arredondado.
- O dinheiro que entra no mês paga as despesas do mês. A despesa debita no caixa do **mês em que foi lançada**, mesmo paga depois. O saldo final do mês fechado abre o mês seguinte. Outubro/2026 fechado = R$ 4.965,38 (bate com o banco).
- Conta corrente (dinheiro agora) = fundo de reserva + condomínio. Previsão = dinheiro agora + a receber − a pagar.
- Despesa com `paid: false` é "a pagar". Despesa paga até `openingDate` já está no saldo inicial e fica fora do cálculo.
- Ao criar um mês, a leitura **atual** de água e gás nasce vazia (`null`) para forçar a digitação: consumo conta zero e o mês não fecha.
- Mês fechado é imutável. Taxa e tarifas são copiadas para o mês na criação; mudar a tarifa depois não altera meses existentes.
- Pontos de restauração (tabela `condo_snapshots`, aba Cadastro) são a proteção do banco: criar um antes de fechar mês ou de mexer em cadastro e tarifas. O app não guarda autoria por campo.

## Pendências abertas

- Regra do preço do m³ da água (como se chega a R$ 4,49 ou R$ 4,67).
- Reserva paga adiantada por um proprietário (falta definir apto, data, período, valor e visibilidade).
- Trocar a senha do síndico (circulou no chat).
- Registro de alterações (data, ação, revisão a cada gravação), oferecido e não decidido.
- Aba própria "Pontos" para os pontos de restauração (hoje ficam no fim do Cadastro).

## Comandos

`pnpm install`, `pnpm check`, `pnpm test`, `pnpm build`. Rodar os três últimos antes de enviar.
