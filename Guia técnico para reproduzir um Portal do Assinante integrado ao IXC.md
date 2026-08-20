# Guia técnico para reproduzir um Portal do Assinante integrado ao IXC

**Autor:** Manus AI  
**Data da pesquisa:** 20 de agosto de 2026  
**Escopo:** faturas, pagamentos, contratos, termos, atendimentos e consumo semanal.

## 1. Conclusão executiva

É tecnicamente viável reproduzir a experiência mostrada nas telas enviadas usando o Webservice do IXC, mas a implementação correta não deve ser um frontend chamando o IXC diretamente. O desenho recomendado é um **backend intermediário**: ele autentica o assinante no seu próprio sistema, consulta o IXC com um usuário técnico, aplica filtros de pertencimento e devolve ao navegador somente os dados necessários.

A documentação oficial confirma que a Central do Assinante reúne faturas, contratos e termos, atendimentos, consumo, notas fiscais e outras funções. Ela também documenta pagamento pela própria Central, incluindo Pix, boleto/segunda via e confirmação posterior do estado financeiro.[1] O seu sistema pode reproduzir essa experiência visual, mas deve tratar o IXC — e o banco ou gateway de cobrança — como **fonte de verdade financeira**.

> **Regra mais importante:** o clique do cliente em “Pagar” não deve criar uma baixa em `fn_areceber_baixas`. O clique deve iniciar ou exibir uma cobrança; somente a confirmação do banco/gateway, com validação e idempotência, pode levar à conciliação no IXC.

A documentação pública expõe os recursos necessários para uma primeira versão: `cliente`, `radusuarios`, `cliente_contrato`, `fn_areceber`, `fn_areceber_baixas`, `fn_areceber_altera`, `su_ticket`, `su_oss_chamado` e `radacct`. A implementação deve confirmar os nomes de campos, códigos de status e permissões no ambiente de homologação, porque parte desses valores é dependente da versão e da configuração do provedor.

## 2. O que a API do IXC oferece

A documentação utiliza o host no formato `https://SEU_DOMINIO/webservice/v1` e apresenta um cliente `IXCsoft\\WebserviceClient`, com operações de consulta, inclusão, edição e exclusão. Para listagens, os exemplos usam `qtype`, `query`, `oper`, `page`, `rp`, `sortname` e `sortorder`.[3]

| Área do portal | Recurso principal | Operações necessárias no MVP | Dados que podem ser exibidos |
|---|---|---|---|
| Identidade do assinante | `cliente` | Consulta restrita | Nome, e-mail mascarado, telefone mascarado e identificador interno não exposto |
| Login de internet | `radusuarios` | Consulta restrita | Login mascarado ou parcialmente visível, online/offline e vínculo com contrato |
| Faturas | `fn_areceber` | Listagem e detalhe | Documento, vencimento, valor, valor aberto, status, boleto, linha digitável, link do gateway, Pix e data de pagamento |
| Contratos | `cliente_contrato` | Listagem e detalhe | Nome do plano, status, ativação, renovação, pago até, fidelidade e situação resumida |
| Termos/documentos | Contrato e configuração do Hotsite | Consulta/entrega controlada | Nome do documento, pendência e arquivo ou URL temporária |
| Atendimento | `su_ticket` | Listagem e criação; atualização somente se necessário | Protocolo, assunto, título, status, mensagem pública e datas |
| Ordem de serviço | `su_oss_chamado` | Consulta quando o atendimento gera OS | Protocolo, agenda, status, SLA, técnico não sensível e mensagens públicas |
| Consumo semanal | `radacct` e/ou `radusuarios` | Consulta agregada | Download, upload, sessão e total por dia, sem IP/MAC/NAS |
| Conciliação | `fn_areceber_baixas` | Uso somente no backend e, preferencialmente, por rotina de integração | Resultado da confirmação bancária, data, valor e referência de conciliação |

Os campos de `fn_areceber` são suficientes para montar a tela de faturas: a documentação lista `id_cliente`, `id_contrato`, `documento`, `data_vencimento`, `valor`, `valor_aberto`, `valor_recebido`, `status`, `boleto`, `gateway_link`, `linha_digitavel`, `pix_txid`, `tipo_cobranca_pix`, `aguardando_confirmacao_pagamento`, `pagamento_data`, `pagamento_valor`, `baixa_data`, `recebido_via_pix` e `estornado`, entre outros.[3]

## 3. Autenticação e vínculo do assinante

### 3.1 Usuário técnico do IXC

A configuração oficial manda criar um usuário em **Configurações do sistema > Usuários > Novo**, marcar **Permite acesso ao webservice** e salvar para que o token seja gerado.[4] A mesma documentação informa que as permissões e os logs da API seguem o usuário do sistema. Ela menciona grupo administrador para evitar restrições em determinados usos, mas isso não deve ser copiado automaticamente para produção: o correto é começar com um usuário técnico exclusivo e o menor conjunto de permissões que funcione.

O token deve ser guardado exclusivamente no servidor, em variável de ambiente ou cofre de segredos. Ele jamais deve aparecer no JavaScript, no aplicativo móvel, em logs, no HTML, em respostas de erro ou em repositórios. O parâmetro `selfSigned` que aparece nos exemplos é voltado a certificados autoassinados; em produção, prefira certificado público válido e não desabilite a verificação TLS sem uma justificativa controlada.[4]

### 3.2 Autenticação no seu portal

Não recomendo usar a senha de `radusuarios` ou a senha administrativa do cliente como sessão do seu portal. O `radusuarios` contém dados técnicos e credenciais do acesso à internet, inclusive `senha`, `senha_md5`, dados de Wi-Fi, IP, MAC e infraestrutura.[7] O seu sistema deve ter uma identidade própria.

#### Login do portal usando CPF

O CPF pode ser utilizado como identificador de acesso, mas não deve ser tratado como senha nem como segredo suficiente para autenticação. O fluxo recomendado é `CPF + senha própria do portal`, com recuperação por código de uso único enviado ao e-mail ou telefone já cadastrado no IXC.

No primeiro acesso, o backend recebe o CPF somente por HTTPS, remove máscara e caracteres não numéricos, valida se há onze dígitos e, opcionalmente, valida o dígito verificador. Em seguida, consulta o recurso `cliente` pelo campo `cnpj_cpf` para obter o `id_cliente`.[15] Essa consulta deve ocorrer apenas no servidor. Se o CPF estiver associado a mais de um cliente ou apresentar inconsistência cadastral, o sistema não deve escolher arbitrariamente um registro: deve bloquear a criação automática e encaminhar para atendimento.

A tabela local de identidade pode ser semelhante à seguinte:

| Campo | Finalidade |
|---|---|
| `id` | Identificador interno do usuário do portal |
| `id_cliente_ixc` | Vínculo com `cliente.id` no IXC |
| `cpf_hmac` | Índice determinístico protegido para localizar o usuário sem depender de CPF em claro |
| `cpf_ultimos_4` | Exibição parcial e suporte operacional |
| `password_hash` | Hash Argon2id ou bcrypt da senha própria do portal; nunca guardar senha em texto puro |
| `status` | `PENDING`, `ACTIVE`, `BLOCKED` ou `DISABLED` |
| `email_verificado_em` | Controle de confirmação do canal |
| `telefone_verificado_em` | Controle de confirmação do canal |
| `ultimo_login_em` | Auditoria e segurança |

O vínculo com o IXC deve ser feito por `id_cliente_ixc`. Os contratos e logins de internet são carregados depois, sempre filtrados por esse ID. Se houver vários contratos, o portal mostra uma seleção autorizada; o usuário nunca informa livremente um `id_contrato` para consultar dados.

O fluxo de primeiro acesso pode ser:

```text
1. Usuário informa CPF.
2. Backend normaliza o CPF e consulta sua tabela local.
3. Se ainda não houver senha, responde sempre com mensagem genérica.
4. Envia código temporário ao e-mail/telefone cadastrado, sem revelar se o CPF existe.
5. Usuário informa código e cria a senha do portal.
6. Backend associa o usuário ao cliente IXC e cria uma sessão.
7. Consultas posteriores usam a sessão do portal e o id_cliente armazenado.
```

O endpoint pode ser definido assim:

```text
POST /auth/login
{
  "cpf": "123.456.789-09",
  "senha": "senha-do-portal"
}
```

A resposta de sucesso deve conter uma sessão segura ou um par de tokens rotacionáveis, nunca o token do IXC:

```json
{
  "user": {
    "id": "portal-user-id",
    "cpf": "***.***.***-09",
    "idCliente": "ixc-id-interno-nao-exposto-no-frontend"
  },
  "session": { "expiresIn": 3600 }
}
```

Para evitar enumeração de clientes, tanto CPF inexistente quanto senha incorreta devem retornar a mesma mensagem, por exemplo: **“CPF ou senha inválidos.”** O endpoint deve aplicar rate limit por IP e por identificador normalizado, atraso progressivo, bloqueio temporário após tentativas repetidas e registro de auditoria sem armazenar a senha.

O primeiro acesso e a recuperação devem ser endpoints separados, com resposta igualmente genérica:

```text
POST /auth/request-access
POST /auth/verify-code
POST /auth/reset-password
```

O código deve expirar rapidamente, ser invalidado após uso e ser armazenado somente como hash. O CPF pode ser protegido em repouso com criptografia e/ou HMAC para índice; não é necessário retorná-lo integralmente ao frontend. Se o provedor quiser aproveitar credenciais que já existem no IXC, confirme primeiro se há um fluxo oficialmente suportado para autenticação externa. Não leia `senha`, `senha_md5` ou credenciais de `radusuarios` para comparar no seu aplicativo.

Depois da autenticação, o fluxo de autorização continua assim:

1. O assinante cria ou recupera acesso por CPF, e-mail ou telefone, com validação adicional.
2. O backend resolve o CPF no recurso `cliente` e grava `id_cliente` em uma tabela local.
3. O backend consulta contratos e logins relacionados, filtrando por esse `id_cliente`.
4. Cada requisição valida a sessão e o vínculo do objeto antes de consultar o IXC.
5. Cada requisição posterior usa a sessão do seu portal e nunca entrega o token do IXC ao navegador.

A validação de pertencimento deve ser repetida no backend. Por exemplo, antes de mostrar uma fatura, o sistema deve confirmar que `fn_areceber.id_cliente` pertence ao `id_cliente` autenticado e, se a tela for por contrato, que `fn_areceber.id_contrato` pertence ao contrato autorizado.

### 3.3 Transporte HTTP

Os formulários oficiais exibem operações abstratas como `get`, `post`, `put` e `delete`. Há também uma implementação comunitária atualizada que descreve uma variante de transporte por `POST /webservice/v1/{tabela}` com o cabeçalho `ixcsoft` escolhendo a operação e credencial em formato `Basic ...`.[8] Como esse detalhe de transporte pode variar conforme a versão do IXC, o adaptador deve ser testado com a documentação/SDK que acompanha a instalação do cliente. Não se deve assumir que um exemplo comunitário seja contrato oficial.

Quando o token recebido estiver no formato cru `id:hash`, a composição mais comum usada pelo cliente é `Authorization: Basic base64(id:hash)`. Se o IXC já entregar o valor completo com o prefixo `Basic`, não o codifique novamente. Faça esse teste em homologação com uma consulta mínima e verifique o status HTTP, o corpo e os logs do IXC.

## 4. Mapeamento funcional das telas

### 4.1 Dashboard

O dashboard enviado pode ser alimentado por consultas resumidas, sem trazer todos os registros. A contagem de faturas abertas pode vir de `fn_areceber`, contratos ativos de `cliente_contrato`, atendimentos do `su_ticket` e consumo de `radacct` ou dos acumuladores em `radusuarios`.[3] A página oficial da Central confirma esse conjunto de cartões e indicadores, incluindo faturas, termos, atendimentos, contratos e consumo semanal.[1]

O backend deve devolver um DTO próprio, por exemplo:

```json
{
  "faturas": { "abertas": 2, "vencidas": 1, "proximoVencimento": "2026-09-10" },
  "contratos": { "ativos": 2, "pendencias": 0 },
  "atendimentos": { "abertos": 1, "naoLidos": 1 },
  "consumo": { "periodo": "2026-08-14/2026-08-20", "downloadGb": 93.4, "uploadGb": 8.2 }
}
```

Os nomes acima são um contrato do seu sistema, não campos que devem ser repassados literalmente pelo IXC. Essa camada evita acoplamento do frontend aos nomes internos do ERP.

### 4.2 Faturas e pagamento

Para listar faturas, filtre por cliente e, opcionalmente, por contrato. Uma consulta conceitual, seguindo o padrão documentado, é:

```text
GET /webservice/v1/fn_areceber
  ?qtype=fn_areceber.id_cliente
  &query={id_cliente_do_usuario}
  &oper==
  &page=1
  &rp=20
  &sortname=fn_areceber.data_vencimento
  &sortorder=asc
```

O backend deve normalizar os status do IXC para estados do portal, por exemplo `OPEN`, `OVERDUE`, `PAID`, `CANCELED` e `PENDING_CONFIRMATION`. Não convém exibir diretamente todas as colunas do ERP, pois o recurso contém campos de cobrança, operação interna, remessa, cancelamento e conciliação.

O Pix documentado na Central funciona assim: o assinante abre a fatura, seleciona Pix, recebe QR Code e código copia-e-cola, paga no aplicativo bancário e aguarda a atualização do título. A atualização quase imediata depende da comunicação da instituição financeira por webhook ou mecanismo equivalente.[2] No seu portal, a tela deve mostrar explicitamente estados como **Aguardando pagamento**, **Pagamento recebido, aguardando conciliação**, **Pago**, **Expirado** e **Falha na geração**.

Para boleto, o primeiro caminho é exibir a informação já gerada pelo IXC — `boleto`, `linha_digitavel` ou `gateway_link` — ou abrir uma URL de cobrança do gateway. A documentação da Central também trata a segunda via como função nativa.[1] Um SDK comunitário apresenta uma ação `boleto.getPdf`, mas isso deve ser considerado referência não oficial e validado na versão do seu IXC antes de ser incorporado.[8]

### 4.3 Fluxo de pagamento recomendado

O fluxo recomendado para Pix, boleto ou cartão é o seguinte:

```text
Assinante
   |
   | 1. Escolhe fatura e método
   v
Seu backend
   |
   | 2. Confirma pertencimento e valor em aberto
   | 3. Obtém/exibe cobrança do IXC ou cria cobrança no gateway autorizado
   v
IXC / Gateway / Banco
   |
   | 4. Cliente paga
   | 5. Gateway/banco confirma por webhook ou consulta
   v
Seu backend
   |
   | 6. Valida assinatura, valor, moeda, título e idempotência
   | 7. Reconsulta o IXC ou executa a rotina oficial de conciliação
   v
IXC
   |
   | 8. Status financeiro passa a refletir a baixa
   v
Seu portal consulta novamente a fatura
```

O recurso `fn_areceber_baixas` documenta campos para registrar recebimentos, como `id_receber`, documento, data, crédito, descontos, acréscimos e valor recebido.[5] Apesar de a API mostrar CRUD para esse recurso, ele representa uma **baixa contábil**, não uma intenção de pagamento. O uso manual pelo portal poderia gerar pagamentos falsos, duplicidade, divergência de valor ou alteração indevida do período de conexão. Por isso, a recomendação é que apenas um serviço de conciliação, acionado por confirmação confiável, tenha permissão para essa operação.

O recurso `fn_areceber_altera` também expõe campos como `status`, `aguardando_confirmacao_pagamento`, `nn_boleto` e `pix_txid`.[6] Isso pode ser útil para integração administrativa, mas não deve ser usado pelo frontend como atalho para marcar uma fatura como paga.

### 4.4 Contratos e termos

O recurso `cliente_contrato` permite vincular o contrato por `id_cliente` e expõe campos como `contrato`, descrição do plano, `data_assinatura`, `data_ativacao`, `data_renovacao`, `pago_ate_data`, `status`, `status_internet`, `fidelidade`, `data_expiracao`, `contrato_suspenso` e datas de cancelamento.[9]

O portal deve apresentar uma seleção pequena desses campos: nome do plano, status amigável, data de ativação, próximo vencimento ou pago até, fidelidade e pendências. Campos de assinatura como `url_assinatura_digital` e `token_assinatura_digital` são sensíveis; a entrega deve ocorrer somente por uma rota de assinatura controlada, com expiração e validação de identidade.

A documentação da Central confirma que contratos e termos podem ser assinados ou ficar pendentes, e que a visualização/impressão pode gerar relatório para download.[1] Para reproduzir isso, o backend pode emitir uma URL temporária ou fazer streaming do documento depois de validar a sessão, em vez de expor a URL administrativa do IXC.

### 4.5 Atendimentos

Para abertura simples, o recurso principal é `su_ticket`. Ele contém vínculo com cliente e contrato, assunto, título, mensagem, setor, status, protocolo e campos de leitura/pendência.[10] A documentação oficial da Central informa que o menu precisa estar habilitado, que os assuntos devem ser disponibilizados no Hotsite, que o departamento deve permitir atendimento externo e que as mensagens públicas são necessárias para o assinante visualizar respostas.[11]

A criação deve exigir no seu portal o departamento, assunto, título e descrição. O backend deve preencher somente os valores permitidos no seu ambiente, marcar a origem apropriada conforme a configuração do IXC e gravar o protocolo retornado. A listagem deve ser filtrada por `id_cliente` e, se aplicável, `id_contrato`; mensagens internas nunca devem ser retornadas.

Use `su_oss_chamado` quando o fluxo interno criar uma Ordem de Serviço técnica ou agendada. Esse recurso inclui `id_ticket`, cliente, contrato, assunto, status, técnico, agenda, SLA, mensagem e data de fechamento.[12] Não misture ticket e OS no frontend sem uma camada de normalização.

### 4.6 Consumo semanal

A tela de consumo pode utilizar duas fontes. `radusuarios` traz acumuladores e indicadores atuais, como `download_atual`, `upload_atual`, `franquia_consumo` e `franquia_atingida`.[7] `radacct` traz sessões RADIUS com horário de início/fim e octetos de entrada/saída, o que permite agrupar o consumo por dia.[13]

Uma estratégia segura é filtrar sessões pelo login vinculado ao assinante, limitar o período aos últimos sete dias, somar `acctinputoctets` e `acctoutputoctets`, converter bytes para GB no backend e remover IP, MAC, NAS e identificadores de rede do DTO. Sessões ainda abertas devem ser tratadas pela última atualização disponível. Confirme em homologação se a sua instalação grava os octetos em sentido de download/upload conforme a convenção esperada.

## 5. Arquitetura recomendada

| Componente | Responsabilidade | Deve acessar o token IXC? |
|---|---|---:|
| Frontend web/app | Exibir dashboard, faturas, contratos, atendimento e consumo | Não |
| API do seu sistema | Autenticar assinante, autorizar recursos e normalizar respostas | Não diretamente no cliente; sim no servidor |
| Adaptador IXC | Encapsular autenticação, filtros, paginação, retries e mapeamentos | Sim |
| Banco local | Sessões, associação de usuários, auditoria, idempotência e cache | Não |
| Serviço de pagamento | Criar/exibir cobrança, receber webhook e consultar status | Não deve receber token IXC no navegador |
| Serviço de conciliação | Validar pagamento e atualizar o IXC pelo fluxo autorizado | Sim, com permissões restritas |
| Observabilidade | Logs sem CPF completo, token, senha ou dados bancários | Não |

Uma estrutura de API própria poderia ser:

```text
POST /auth/login
POST /auth/recovery
GET  /me
GET  /dashboard
GET  /billing/invoices
GET  /billing/invoices/:id
POST /billing/invoices/:id/payment-intent
GET  /billing/invoices/:id/payment-status
GET  /contracts
GET  /contracts/:id/document
GET  /support/tickets
POST /support/tickets
GET  /support/tickets/:id
POST /support/tickets/:id/messages
GET  /usage/weekly
POST /webhooks/payment-provider
```

A rota `/billing/invoices/:id/payment-intent` não deve confiar no valor enviado pelo cliente. Ela deve carregar a fatura pelo ID interno, confirmar o `id_cliente` da sessão, recalcular o valor aberto e então retornar somente os dados da cobrança. Se o gateway usar cartão, o navegador deve enviar os dados diretamente para o componente/tokenizador do gateway; o seu servidor não deve armazenar PAN ou CVV.

## 6. Exemplo de adaptador de leitura no backend

O exemplo abaixo é deliberadamente genérico porque o transporte exato deve ser confirmado no ambiente IXC. Ele mostra a separação correta entre portal e ERP, a composição opcional do Basic Auth e a filtragem por pertencimento.

```ts
const IXC_BASE_URL = process.env.IXC_BASE_URL!; // https://host/webservice/v1
const IXC_AUTHORIZATION = process.env.IXC_AUTHORIZATION!;

function authorizationHeader(value: string): string {
  const v = value.trim();
  if (/^Basic\\s/i.test(v)) return v;
  // Usar somente se o segredo bruto vier no formato exigido pelo ambiente, por exemplo id:hash.
  return `Basic ${Buffer.from(v, "utf8").toString("base64")}`;
}

export async function listOpenInvoices(idCliente: string) {
  const params = new URLSearchParams({
    qtype: "fn_areceber.id_cliente",
    query: idCliente,
    oper: "=",
    page: "1",
    rp: "50",
    sortname: "fn_areceber.data_vencimento",
    sortorder: "asc",
  });

  const response = await fetch(`${IXC_BASE_URL}/fn_areceber?${params}`, {
    headers: {
      Authorization: authorizationHeader(IXC_AUTHORIZATION),
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`IXC request failed: ${response.status}`);
  }

  const payload = await response.json();
  return (payload.registros ?? []).map((row: any) => ({
    id: String(row.id),
    dueDate: row.data_vencimento,
    amount: Number(row.valor ?? 0),
    openAmount: Number(row.valor_aberto ?? 0),
    status: normalizeInvoiceStatus(row),
    boletoUrl: row.gateway_link || null,
    digitableLine: row.linha_digitavel || null,
    pixTxid: row.pix_txid || null,
  }));
}

function normalizeInvoiceStatus(row: any) {
  if (row.estornado === "S") return "REFUNDED";
  if (row.baixa_data || Number(row.valor_aberto ?? 0) <= 0) return "PAID";
  if (row.aguardando_confirmacao_pagamento === "S") return "PENDING_CONFIRMATION";
  if (new Date(row.data_vencimento) < new Date()) return "OVERDUE";
  return "OPEN";
}
```

Em produção, acrescente timeout, retry limitado somente para falhas transitórias, circuit breaker, paginação, cache de curta duração, correlação de requisições e mascaramento de dados nos logs. Não faça retry automático de uma mutação de pagamento sem chave de idempotência.

## 7. Segurança e controles obrigatórios

| Controle | Implementação recomendada |
|---|---|
| Segredo do IXC | Secret manager ou variável de ambiente; rotação e nunca no frontend |
| Autorização por objeto | Conferir `id_cliente` e `id_contrato` em toda consulta e mutação |
| CPF/e-mail/telefone | Minimização e mascaramento no retorno |
| Pagamento | Tokenização no gateway; nenhum cartão bruto armazenado |
| Webhook | Assinatura/HMAC, timestamp, replay protection, idempotência e registro bruto controlado |
| Baixa financeira | Somente serviço de conciliação, nunca o navegador |
| Documentos | URL curta, expiração, autorização por sessão e sem URL administrativa pública |
| Atendimento | Apenas mensagens públicas e assuntos/departamentos liberados |
| Logs | Sem token IXC, senha, CVV, PAN, CPF integral ou resposta financeira completa |
| TLS | HTTPS ponta a ponta; não aceitar HTTP em produção |
| Limites | Rate limit por usuário, IP e endpoint; paginação máxima |
| Auditoria | Registrar quem abriu cobrança, quem recebeu webhook e qual título foi conciliado |

A documentação oficial lista `401` como credencial inválida, token alterado ou usuário excluído; `404` pode decorrer de configuração incorreta do Nginx, incluindo a diretiva `try_files`; e `400` pode ocorrer quando o acesso é feito por HTTP em vez de HTTPS.[14] Essas causas devem aparecer no runbook operacional, sem revelar ao usuário final detalhes do token ou da infraestrutura.

## 8. Ordem recomendada de implementação

### Fase 1 — Leitura segura

Implemente primeiro o login próprio, associação a `id_cliente`, consulta de `cliente`, contratos e faturas. Faça apenas leituras e valide que um assinante nunca consegue alterar o `id_cliente` ou consultar o registro de outro.

### Fase 2 — Experiência financeira

Exiba boleto, linha digitável, `gateway_link` e Pix quando já estiverem disponíveis no IXC. Depois integre o gateway escolhido para geração/checkout e implemente o webhook com idempotência. Só então defina o mecanismo de conciliação com o IXC.

### Fase 3 — Contratos, termos e documentos

Inclua lista de contratos, status amigável, download controlado e pendências. Se houver assinatura digital, trate a URL/token como segredo operacional e confirme o fluxo de assinatura específico habilitado no IXC.

### Fase 4 — Atendimento

Habilite assuntos, departamentos e mensagens públicas no IXC. Implemente abertura de `su_ticket`, listagem do histórico e, se o provedor usar OS, consolide `su_oss_chamado` em uma visão única.

### Fase 5 — Consumo e refinamentos

Implemente o consumo diário/semanal a partir de `radacct` e/ou acumuladores de `radusuarios`, confirme a convenção de octetos e só depois replique gráficos mais detalhados.

## 9. Checklist de homologação com o provedor

Antes de colocar o portal em produção, peça ou valide os seguintes pontos no ambiente de testes:

1. URL base exata do Webservice e se há proxy, Nginx, Apache ou autenticação adicional.
2. Formato do token e exemplo de uma chamada de leitura sem credencial real exposta.
3. Grupo/permissões mínimas para consultar cliente, login, contrato, financeiro, tickets e consumo.
4. Campo e código que identificam uma fatura aberta, vencida, paga, cancelada e aguardando confirmação.
5. Se `gateway_link`, `boleto`, `linha_digitavel` e `pix_txid` são preenchidos no seu ambiente.
6. Se existe endpoint/ação oficial para gerar PDF de boleto ou se o link deve ser aberto no gateway.
7. Qual gateway/carteira gera Pix e qual mecanismo confirma a liquidação.
8. Se o IXC possui webhook disponível para o seu produto, versão e carteira; caso contrário, qual rotina de consulta/conciliação é recomendada.
9. Qual recurso de atendimento o Hotsite realmente usa: `su_ticket`, OS ou ambos.
10. Quais mensagens são públicas e quais status devem ser exibidos ao assinante.
11. Como vincular `radusuarios` a `id_cliente` e `id_contrato` no caso de múltiplos logins ou múltiplos contratos.
12. Qual campo de `radacct` representa entrada/saída na convenção do provedor e qual retenção existe para sessões históricas.
13. Se o contrato/termo pode ser obtido por relatório ou URL temporária, sem expor caminho administrativo.
14. Como o provedor espera que uma baixa confirmada pelo gateway seja conciliada no `fn_areceber`.

## 10. Minha recomendação prática

Para começar sem risco, eu faria um MVP com **login próprio, dashboard, consulta de faturas, consulta de contratos, Pix/boleto já gerados pelo IXC e abertura de tickets**. Deixaria cartão, assinatura digital completa, consumo histórico detalhado e baixa automática para a segunda etapa, depois que os testes de homologação confirmarem o gateway e o transporte real da API.

A maior decisão ainda pendente não é a tela: é o **modelo de cobrança**. Se o seu IXC já está configurado com carteira/gateway e a Central nativa gera Pix ou boleto, o seu portal pode ser uma camada de experiência que consulta e redireciona. Se você pretende criar a cobrança diretamente em um gateway externo, será necessário definir a conciliação e o tratamento de webhooks antes de liberar pagamentos reais.

## Referências

[1]: https://wiki-erp.ixcsoft.com.br/documentacao/menu-sistema/hotsite/central-assinante/central-do-assinante.html "Central do Assinante — IXC Provedor"
[2]: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/carteira-de-cobranca/configuracoes-carteira-de-cobranca/configurar-pix-central-do-assinante.html "Configurar Pix na Central do Assinante — IXC Provedor"
[3]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=fn_areceber "Contas a receber — API IXCSoft"
[4]: https://wikiapiprovedor.ixcsoft.com.br/config_webservice.php "Configuração Webservice — API IXCSoft"
[5]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=fn_areceber_baixas "Recebimentos — API IXCSoft"
[6]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=fn_areceber_altera "Alterar a receber — API IXCSoft"
[7]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=radusuarios "Login — API IXCSoft"
[8]: https://github.com/isacna/ixc-soft-api "SDK comunitário TypeScript para o Webservice do IXCSoft"
[9]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=cliente_contrato "Contrato do cliente — API IXCSoft"
[10]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=su_ticket "Atendimento — API IXCSoft"
[11]: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/estoque-e-ordem-de-servico/gestao-de-atendimentos-na-central-do-assinante.html "Gestão de Atendimentos na Central do Assinante — IXC Provedor"
[12]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=su_oss_chamado "Ordem de serviço — API IXCSoft"
[13]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=radacct "Radacct — API IXCSoft"
[14]: https://wikiapiprovedor.ixcsoft.com.br/erros_api.php "Erros comuns da API — IXCSoft"
[15]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=cliente "Cliente — API IXCSoft"
