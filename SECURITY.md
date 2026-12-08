# Segurança

1. A única área privada é `/sindico`. Login `admin` + `CONDO_ADMIN_PASSWORD` (segredo do ambiente, nunca no Git). Sem a variável, o login fica desativado.
2. A senha é comparada com scrypt em tempo constante. A sessão é um token aleatório de 256 bits; o banco guarda só o hash; expira em 8 horas e é revogada no logout.
3. Após 5 tentativas erradas em 15 minutos, o login bloqueia por IP e também globalmente.
4. Toda leitura e gravação privada é validada no servidor pela sessão. Nada que venha do navegador define permissão.
5. O quadro público monta uma lista fechada de campos (`server/publicDashboard.ts`): sem moradores, sem pagamentos por apartamento, sem extrato.
6. Não versionar `.env`, senhas, tokens ou dados financeiros reais.
7. Os pontos de restauração (`condo_snapshots`) guardam o mesmo estado do condomínio, inclusive os pagamentos por apartamento. Listar, criar e restaurar passam pelo login do síndico (`syndicProcedure`); nada disso aparece no quadro público.
8. Produção e teste usam bancos separados. O ambiente de teste só abre para quem está logado na Vercel.

Encontrou um problema? Abra uma issue sem detalhes sensíveis ou fale direto com o mantenedor.
8. As notas das despesas (`condo_receipts`) são enviadas só pelo síndico logado, têm o tipo conferido pelo conteúdo e limite de 2,5 MB, e saem por `/api/receipt/:id`: o síndico vê as dele; o público só vê as de mês fechado. Nota pode ter CNPJ, endereço e CPF: não anexe documento com dado que não deva ficar visível aos moradores.
