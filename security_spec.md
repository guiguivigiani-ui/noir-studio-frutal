# Security Specification — Sol e Lua Store

## 1. Data Invariants
1. `/storeConfig/public` contém apenas configurações públicas da loja (nome, subtítulo, WhatsApp, chave PIX, frete, cupons e tema). Apenas o administrador verificado (`guiguivigiani@gmail.com` com `email_verified == true` ou UID em `/admins/{uid}`) pode criar ou atualizar.
2. `/products/{productId}` é público apenas para leitura (`get` e `list` filtrado por `price >= 0`). Apenas administradores verificados podem criar, editar ou excluir peças.
3. `/orders/{orderId}` contém PII (nome, telefone, e-mail, endereço). Qualquer visitante pode criar um pedido válido com `status == 'aguardando'`, `stockRestored == false` e `serverCreatedAt == request.time`, mas **apenas administradores** podem ler (`get`/`list`), atualizar ou excluir pedidos.
4. Nenhum campo não listado no schema (shadow/ghost fields) é aceito em criações ou atualizações.
5. `id`, `productId`, `orderId`, `configId` respeitam regex `^[a-zA-Z0-9_\-]+$` e tamanho `<= 128`.
6. Campos imutáveis em `/orders` (`id`, `number`, `createdAt`, `serverCreatedAt`, `customer`, `address`, `items`, `subtotal`, `discount`, `shipping`, `total`, `paymentMethod`) nunca podem ser alterados após criação.
7. `/admins/{uid}` é somente leitura pelo próprio usuário (`uid == request.auth.uid`) e proibido para escrita via SDK cliente.

## 2. Dirty Dozen Payloads (Devem retornar PERMISSION_DENIED)
1. Visitante não autenticado tenta alterar `/storeConfig/public`.
2. Usuário comum autenticado (outro e-mail) tenta atualizar `/storeConfig/public`.
3. Admin com `email_verified == false` tenta editar `/storeConfig/public` (Email Spoofing).
4. Atacante tenta criar `/storeConfig/public` com campo extra `isHacked: true` (Shadow Field).
5. Visitante não autenticado tenta criar ou excluir `/products/prod_1`.
6. Atacante tenta criar `/products/../../evil_id` com caracteres inválidos ou 500 chars no ID (ID Poisoning).
7. Visitante tenta ler `/orders` ou `/orders/ord_1` (PII Blanket Read).
8. Usuário comum autenticado tenta listar `/orders` (Query Trust Attack).
9. Cliente cria `/orders/ord_1` já com `status: 'pago'` (State Shortcutting).
10. Cliente cria `/orders/ord_1` com `serverCreatedAt` forjado no cliente (Temporal Integrity).
11. Cliente cria `/orders/ord_1` com `items` vazio ou > 50 itens (Boundary Abuse).
12. Usuário autenticado tenta criar `/admins/meu_uid` para virar admin (Self-Assigned Role).
