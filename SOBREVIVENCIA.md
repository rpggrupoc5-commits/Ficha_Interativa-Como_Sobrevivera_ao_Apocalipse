# Ações da ficha

A versão 2026.12.28-sobrevivencia-2 troca a fila automática por POST autenticado em /api/sobrevivencia. A fila permanece para ajuda manual quando o personagem não possui um item reconhecido. O descanso começa na hora. A recuperação continua dependendo das horas da história.

## Antes de liberar

- Manter a branch sem deploy e aguardar aprovação. Nenhuma alteração em firestore.rules.
- A função usa Firebase Admin no servidor. Configurar SOBREVIVENCIA_FIREBASE_ADMIN como segredo da Vercel com o JSON de uma conta de serviço exclusiva do projeto painel-ficha-apocalipse. Nunca inserir esse JSON no repositório, em variáveis públicas ou no navegador. A conta precisa verificar revogação do usuário no Firebase Auth e ler e gravar documentos transacionais no Firestore. Não conceder administração do projeto ou das regras.
- O Admin ignora as regras de cliente. Por isso a função verifica o token, a propriedade, o bloqueio, a aprovação de entrada e a sessão antes de ler o recibo ou efetuar a ação. O Mestre é identificado pelo mesmo e-mail verificado das regras. A operação usa o inventário persistido. A edição normal do inventário segue as permissões preexistentes da ficha.
- Validar a configuração em ambiente isolado com TESTE PR181 antes da liberação. Sem credencial válida a função falha de forma fechada. Não há retorno à fila antiga.
- A mesma transação registra o efeito e o recibo no histórico do relógio. Tentativas com o mesmo identificador devolvem o resultado já gravado. Abrir a ficha cancela pedidos automáticos legados sem consumir o item. Pedidos de ajuda manual têm cancelamento próprio e não bloqueiam as ações comuns.

## Testes locais

Usar Node 24 e npm ci. Para os testes das regras, disponibilizar também firebase e @firebase/rules-unit-testing conforme os testes existentes. Iniciar o emulador Firestore com demo-pr181, porta 8189 em 127.0.0.1 e firestore.rules. Usar uma instância descartável e exclusiva de teste.

```
node --test tests/*.test.mjs
node --test --test-concurrency=1 tests/acoes-sobrevivencia.emulator.mjs tests/firestore-corrida.emulator.mjs tests/firestore-talentos.emulator.mjs tests/sobrevivencia.emulator.mjs
```

No Chrome, conferir com a Central fechada e aberta a sequência feijão, garrafa e cochilo. Simular indisponibilidade antes da gravação e perda da resposta depois da gravação. Reabrir a ficha, verificar o recibo e conferir quantidades no banco emulado. Não usar dados de produção.
