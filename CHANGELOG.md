# Changelog

## 2026-12-08: notas das despesas no banco e prestação de contas

Cada despesa aceita uma **nota** (foto ou PDF) enviada pela tela de Despesas. A foto é reduzida no aparelho e o arquivo é guardado no banco, na nova tabela `condo_receipts` (migração `0002_notas_das_despesas`, só cria a tabela). O tipo do arquivo é conferido pelo conteúdo no servidor; limite de 2,5 MB. O síndico abre a nota pelo link **Ver nota**. No quadro dos moradores, o mês **fechado** ganhou o link **Prestação de contas**, que lista cada despesa com descrição, categoria, data de pagamento, valor e a nota. Com o mês aberto a nota só aparece para o síndico, e nota de mês fechado não pode ser removida.

## 2026-12-08: despesas fixas e eventuais

Cada despesa ganhou o **tipo** fixa ou eventual. A categoria sugere o tipo (manutenção e outros são eventuais, o resto fixa) e dá para trocar. As despesas já lançadas, sem tipo, usam a sugestão da categoria. O painel do síndico e o quadro dos moradores mostram os subtotais de fixas e eventuais. O tipo não altera cota, caixa nem previsão. Sem migração de banco.

## 2026-12-08: leitura atual nasce vazia

Ao criar um mês, a leitura **atual** de água e gás não copia mais a anterior: nasce vazia, para forçar a digitação. Enquanto vazia, o consumo conta zero, a aba Leituras avisa quais apartamentos faltam e o mês **não pode ser fechado**. Meses já criados não mudam. Sem migração de banco: a leitura atual passou a aceitar vazio no JSON.

## 2026-12-08: pontos de restauração no banco

Novo quadro **Pontos de restauração** na aba Cadastro: guarda uma cópia nomeada (a tag) do estado do condomínio na nova tabela `condo_snapshots` e permite restaurar. Antes de restaurar, o app guarda o estado atual em um ponto `antes-de-restaurar-...` para dar para desfazer. Só o síndico logado acessa. Migração `0001_pontos_de_restauracao` (só cria a tabela; não altera nada que existe).

Não haverá virada de produção: a produção segue em uso, acompanhada pela planilha, até a divulgação. Por isso o backup em arquivo `BACKUP_BANCO_2026-11-12.md` (desatualizado, perigoso de rodar) saiu do repositório e os pontos de restauração são a proteção principal.

## 2026-12-07: despesa debita no mês em que foi lançada

Com o mês de novembro criado, as contas de outubro pagas em novembro passaram a sair do caixa de novembro, e a conta corrente de outubro ficava acima do banco. Agora a despesa debita no **mês em que foi lançada**, mesmo que paga depois, e o fechamento de outubro bate com o banco. Despesa paga até a data do saldo inicial continua fora do cálculo.

A documentação e a dica da aba Pagamentos passaram a dizer a mesma regra: o dinheiro que entra paga as despesas do mês, a cota de cada mês é lançada no mês dela mesmo recebida depois, e fechar o mês congela o saldo final, que abre o mês seguinte.

O caixa do condomínio (quadro dos moradores e Painel do síndico) agora termina na **conta corrente (dinheiro agora)**, depois do fundo de reserva e do condomínio, que somam esse total. A previsão do fim do mês saiu do caixa e ganhou um quadro próprio.

## 2026-11-08 a 2026-11-15: Vercel, cálculo da planilha e produção

O app saiu do ambiente local, passou a calcular como a planilha do condomínio e foi para produção.

**Novo**

1. **Publicação na Vercel** (`vercel.json`, `pnpm build:vercel`): o site estático e a API numa função Node. Num banco novo, a primeira requisição aplica as migrações e cria o condomínio com os apartamentos de `CONDO_UNITS`.
2. **Ambientes separados:** produção (`main`, banco `condo-db`) e teste (branch `teste`, banco `condo-db-teste`, só com login da Vercel).
3. **Cobrança igual à planilha:** água e gás por consumo × preço do m³, taxa de condomínio fixa, fundo de manutenção e de reserva em % da taxa, taxa de administração, isento (síndico) e cobranças avulsas. Outubro/2026 da planilha é reproduzido nos 10 apartamentos (`shared/planilha-outubro.test.ts`).
4. **Tarifas vigentes no Cadastro:** salário mínimo, taxa em % do mínimo, fundos, administração e preços do m³. O mês novo copia as tarifas e guarda a cópia.
5. **Caixa:** conta corrente (dinheiro agora), a receber, a pagar e previsão do fim do mês, com a conta corrente dividida em fundo de reserva e condomínio.
6. **Despesa paga ou a pagar**, com a data do pagamento, e **data do saldo inicial**: despesa paga até esse dia já está no saldo e não é descontada de novo.
7. **Quadro dos moradores:** prédio desenhado com a cota de cada apartamento, linha do condomínio (água das áreas comuns) na composição da cota e situação de cada despesa (paga em tal data ou a pagar). Novo visual com as cores da fachada.
8. **Backup do banco** (`BACKUP_BANCO_*.md`): script SQL de restauração, testado em três cenários.

**Mudou**

1. O banco passou de MySQL para **Postgres (Neon, criado pela Vercel)**. O schema ficou com quatro tabelas (`users`, `condo_states`, `syndic_sessions`, `syndic_login_rate_limits`) e uma migração nova. As tabelas de convites e vínculos de moradores saíram.
2. A divisão da conta de água e gás pelo consumo foi substituída pelo cálculo da planilha. As despesas deixaram de entrar na cota: saem do caixa.
3. O saldo no banco passou a ter data, e a lista de despesas mostra a situação de cada uma.
4. Correção na lista de despesas: o botão "Paguei" aparecia nas despesas a pagar e parecia um rótulo. A situação agora é uma etiqueta, e a ação é um visto.
5. Correção nas tabelas: a classe `.grid` colidia com o utilitário do Tailwind e desalinhava as colunas (agora `.data-table`).

**Igual**

1. Login do síndico, sessão e limite de tentativas.
2. O quadro público não mostra moradores, extrato nem quem está devendo.

## 2026-11-07: simplificação

O modelo ficou do tamanho do problema: lançar despesas, ver quanto cada apartamento paga e bater com o banco.

**Mudou**

1. Água e gás: a conta do prédio é dividida pelo consumo de cada medidor (antes: tarifa por m³ digitada à mão, que não fechava com a conta).
2. Demais despesas: divididas igualmente, sem configuração de rateio, frações ou marcação "rateável".
3. Saldo do caixa encadeado entre meses e conferência com o saldo do extrato.
4. Saldo de cada apartamento encadeado: quem não paga carrega o débito; atraso é lançado no mês em que entrou.
5. Quadro público mostra quanto cada apartamento paga, as despesas e o caixa, e permite ver meses anteriores.
6. Área do síndico com 5 abas: Painel, Despesas, Leituras, Pagamentos, Cadastro.

**Saiu**

1. Cota manual, multa e "outros" por apartamento; tarifa por m³; rateio configurável e fração ideal.
2. Código legado de convites e portal de moradores.
3. Módulos do template sem uso (LLM, mapa, voz, imagem, vitrine de componentes e cerca de 50 componentes de UI).
4. Documentação em `docs/`, `plan.md` e `TODO.md`, substituídas pelo README.

**Igual**

1. Login do síndico, sessão e limite de tentativas.
2. Banco: nenhuma migração nova. O JSON antigo é convertido na leitura (`shared/upgrade.ts`).
