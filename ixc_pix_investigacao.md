
# Investigação do QR Code Pix no IXC

Data: 2026-08-20

## Fontes oficiais

- Configuração Pix da Central: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/carteira-de-cobranca/configuracoes-carteira-de-cobranca/configurar-pix-central-do-assinante.html
- Solicitação do Pix na Central: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/carteira-de-cobranca/configuracoes-carteira-de-cobranca/como-solicitar-o-pix-na-central-do-assinante.html
- Integração Efí Pix Cobrança: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/carteira-de-cobranca/integracoes-carteira-de-cobranca/integracoes-bancarias---pix/integracoes/efi---pix-cobranca.html
- API fn_areceber: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=fn_areceber

## Achados

A documentação oficial descreve o fluxo Central do Assinante > Login > Faturas > Selecionar fatura > Ações > Pix. O sistema gera automaticamente o Código Pix da fatura e abre uma nova janela com QR Code e código Pix para cópia. A página não publica a URL interna, nome de rota ou formato JSON dessa ação.

Para habilitar a função, a documentação exige Habilitar Pix no Hotsite > Configuração Geral > Financeiro. Se a carteira for do tipo Pix, pode ser necessário selecionar a carteira; para carteiras Gateway ou API, o artigo afirma que basta habilitar o Pix. O título precisa estar vinculado a uma carteira com integração Pix, Pix Cobrança, Pix híbrido ou integração equivalente.

A documentação da Efí mostra que a carteira é configurada com gateway, ambiente, chave Pix, Client ID, Client Secret, certificado, validade e URL callback gerada pelo próprio IXC. O IXC registra uma URL callback para receber notificações de pagamento da Efí. Para Efí, a carteira deve ser ativada no Hotsite ou por Alternativa de Pagamento.

A documentação da API pública de fn_areceber lista campos como gateway_link, boleto, linha_digitavel, pix_txid e tipo_cobranca_pix, mas não lista um campo chamado qr_code, pix_qrcode ou pix_copia_e_cola. Portanto, a consulta genérica do recurso fn_areceber provavelmente não retorna o QR Code diretamente. O QR Code parece ser gerado sob demanda pela ação “Pix” da Central, usando o gateway/carteira e o título.

A documentação oficial diz que a confirmação depende do gateway/banco e pode ser quase imediata por webhook. O portal externo deve consultar o estado da cobrança depois do pagamento ou implementar callback próprio do gateway; não deve marcar o título como pago apenas porque gerou o QR Code.

## Hipótese operacional

O caminho documentado publicamente para o portal próprio é: consultar a fatura no IXC, identificar carteira/gateway e, conforme a configuração, obter ou solicitar o Pix pelo mecanismo oficial do gateway ou reproduzir a ação interna apenas se o fornecedor confirmar a rota. Não é seguro adivinhar uma URL interna da Central, pois ela pode exigir sessão, token CSRF, parâmetros de contrato/fatura e mudar entre versões.

## Descoberta sobre `get_pix`

A página oficial https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=get_pix existe e confirma o recurso `get_pix` sob `/webservice/v1`. Entretanto, o formulário oficial exibido é genérico e lista apenas `id`, `data`, `obs` e `filial_id`; o exemplo PHP usa `post('get_pix', dados)` com `data`, `obs` e `filial_id`, não `id_areceber`, e não documenta resposta contendo QR Code ou código copia-e-cola.

Uma coleção Postman pública derivada de integração IXC–Woovi apresenta uma chamada `POST /webservice/v1/get_pix` com body `{ "id_areceber": "" }`. Isso é uma referência comunitária e ainda precisa ser validado na versão/ambiente do cliente; não deve ser tratado como contrato oficial sem teste controlado. A hipótese mais forte é que `get_pix` seja uma operação especial, mas o catálogo público está inconsistente ou incompleto em relação ao uso da Central.

## Transporte HTTP e referência de SDK

O SDK público `api-ixc-soft` (https://github.com/isacna/ixc-soft-api) confirma que o IXC usa uma camada genérica de tabelas, com verbo HTTP POST e operação escolhida pelo header `ixcsoft`; lista usa `ixcsoft: listar`, leitura usa `ixcsoft: obter`, inclusão usa `ixcsoft: incluir`, alteração usa `ixcsoft: alterar` e exclusão usa `ixcsoft: deletar`. O SDK usa base sem `/webservice/v1` e credenciais em Basic Auth, ou token já no formato Basic.

A referência também confirma a ação de segunda via como `get_boleto`, com PDF base64 e/ou URL. Ela não expõe namespace documentado para `get_pix`; portanto, o `get_pix` precisa ser chamado como operação especial/endpoint genérico e validado no ambiente do cliente.

Fontes:
- https://github.com/isacna/ixc-soft-api
- https://wikiapiprovedor.ixcsoft.com.br/config_webservice.php

## Confirmação do transporte pelo SDK

A inspeção do SDK público `isacna/ixc-soft-api` confirma que a chamada é montada como `POST ${baseUrl}/webservice/v1/${path}`, com `Content-Type: application/json`, `Authorization: <token>` e header `ixcsoft` apenas quando a operação CRUD o exige. O SDK trata ações como `get_boleto` sem header `ixcsoft`; por analogia, `get_pix` deve ser testado primeiro como ação sem `ixcsoft`, e depois com `ixcsoft: incluir` somente se o ambiente retornar erro de operação ausente.

O mapeamento CRUD do SDK é: listar/get -> `ixcsoft: listar`; create -> `ixcsoft: incluir`; update -> `ixcsoft: alterar`; delete -> `ixcsoft: deletar`.

O trecho relevante do SDK é `dist/core/transport.js` e `dist/core/operations.js` no repositório https://github.com/isacna/ixc-soft-api.

# Diagnóstico prático para o portal

## 1. URL e chamada que devem ser testadas

A base documentada pelo IXC é:

```text
https://SEU_DOMINIO/webservice/v1
```

A rota oficial existente no catálogo é:

```text
POST https://SEU_DOMINIO/webservice/v1/get_pix
```

A coleção pública de integração IXC–Woovi mostra o body específico para uma fatura:

```json
{
  "id_areceber": "123456"
}
```

O `123456` deve ser o `fn_areceber.id`, e não `id_cliente`, `id_contrato`, `documento`, `pix_txid` ou `id_cobranca`.

A chamada direta para teste controlado é:

```bash
curl --fail-with-body -X POST \
  'https://SEU_DOMINIO/webservice/v1/get_pix' \
  -H 'Authorization: Basic SEU_TOKEN_NO_FORMATO_ACEITO_PELO_IXC' \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json' \
  --data '{"id_areceber":"123456"}'
```

No cliente oficial `WebserviceClient.php`, a forma equivalente é:

```php
$api->post('get_pix', [
    'id_areceber' => (string) $idAReceber,
]);
$resposta = $api->getRespostaConteudo(false);
```

O SDK público de referência confirma que ações são enviadas como POST para `/webservice/v1/{path}` com JSON e que o header `ixcsoft` pode ser omitido em endpoints de ação. Portanto, a primeira tentativa deve ser sem `ixcsoft`. Se o seu ambiente exigir a operação, teste também o mesmo request com `ixcsoft: incluir`, mas não altere a fatura para “paga” por causa de um retorno de geração.

## 2. O que está documentado e o que não está

| Item | Situação encontrada | Consequência |
|---|---|---|
| Base `/webservice/v1` | Documentada oficialmente | Usar no backend, nunca no navegador |
| Rota `get_pix` | Presente no catálogo oficial | Existe uma operação de Pix, mas a página é inconsistente |
| Body `id_areceber` | Aparece em coleção Postman pública IXC–Woovi | Validar no ambiente e versão do cliente |
| `fn_areceber.pix_txid` | Campo oficial de leitura/alteração | Identifica a cobrança, mas não é o QR Code |
| `fn_areceber.gateway_link` | Campo oficial | Pode ser link de gateway, geralmente não contém o QR Code em si |
| `fn_areceber.tipo_cobranca_pix` | Campo oficial | Indica a modalidade/configuração Pix |
| `fn_areceber.recebido_via_pix` | Campo oficial | Indicador de baixa via Pix, não confirmação de geração |
| `qr_code`/`pix_copia_e_cola` na resposta | Não documentado no catálogo público | Não assumir nomes; registrar a resposta bruta |
| URL interna da Central do Assinante | Não publicada oficialmente | Não reproduzir por tentativa; pode exigir sessão/CSRF e mudar por versão |

A API genérica de `fn_areceber` lista `gateway_link`, `pix_txid`, `tipo_cobranca_pix`, `recebido_via_pix`, `valor_aberto`, `status` e outros campos, mas não lista um campo explícito de imagem ou texto copia-e-cola. Por isso, consultar somente `fn_areceber` não é suficiente para obter o QR Code.

## 3. Diagnóstico por retorno

Registre o HTTP status, headers e corpo bruto do request, removendo token, CPF, nomes, telefone, endereço e qualquer certificado. A interpretação deve seguir esta tabela.

| Resultado | Causa mais provável | Correção |
|---|---|---|
| `401` ou `403` | Token sem acesso ao Webservice, Authorization incorreto ou usuário sem permissão | Validar usuário API, permissões e formato do token |
| `404` | Rota não disponível na versão, base incorreta ou módulo API não publicado | Testar `/webservice/v1`, verificar o domínio e confirmar a versão com o suporte IXC |
| `400`/`422` com campo ausente | Body esperado diferente na versão | Testar `id_areceber` como string e confirmar o ID real de `fn_areceber` |
| Retorno de erro sobre carteira/gateway | Título sem carteira Pix válida ou gateway não configurado | Conferir `id_carteira_cobranca`, tipo de carteira, credenciais, ambiente e Pix habilitado na Central |
| Retorno vazio ou sem QR | Fatura não elegível, cobrança não registrada ou operação `get_pix` incompatível | Verificar status/liberado/valor aberto e solicitar uma amostra ao suporte IXC |
| Retorno com `pix_txid`, mas sem imagem | O endpoint retornou identificação, não representação visual | O QR pode estar em outro campo do retorno ou precisa ser gerado a partir do payload Pix retornado |
| QR exibido na Central, mas API não retorna | A Central pode usar uma chamada interna não publicada ou sessão própria | Pedir ao IXC o endpoint oficial para integração externa; evitar scraping da Central |

## 4. Pré-condições no IXC

Antes de testar a API, a fatura deve estar liberada, em aberto, com valor aberto positivo e vinculada a um contrato/cliente correto. A carteira associada à fatura deve possuir integração Pix ativa. Na Central do Assinante, o Pix precisa estar habilitado nas configurações financeiras. Em gateways como Efí, também precisam estar corretos ambiente, chave Pix, Client ID, Client Secret, certificado e callback da carteira.

A consulta de fatura pode ser feita primeiro para obter e validar o ID:

```json
{
  "qtype": "fn_areceber.id",
  "query": "123456",
  "oper": "=",
  "page": "1",
  "rp": "1",
  "sortname": "fn_areceber.id",
  "sortorder": "desc"
}
```

O retorno precisa ser comparado com `id`, `id_cliente`, `id_contrato`, `id_carteira_cobranca`, `status`, `liberado`, `valor_aberto`, `pix_txid`, `tipo_cobranca_pix` e `gateway_link`. Se `id_carteira_cobranca` estiver vazio, se `valor_aberto` for `0.00` ou se o título estiver cancelado/baixado, a geração não deve ser tentada.

## 5. Não gerar um QR estático por conta própria

Se o IXC retornar um payload Pix válido, o backend pode renderizar a imagem QR a partir do próprio payload. Porém, não se deve montar um QR estático usando apenas a chave Pix da empresa, porque isso pode perder o vínculo com a fatura, valor, vencimento, identificador e conciliação do gateway. A representação correta precisa vir da cobrança dinâmica gerada pelo IXC/gateway.

Também não se deve chamar `fn_areceber_recebimentos_baixas_novo` ou alterar `recebido_via_pix`, `status`, `pagamento_data` ou `valor_recebido` quando o cliente apenas visualiza ou copia o QR. A baixa deve ocorrer pelo webhook/rotina do gateway e ser apenas consultada pelo portal.

## 6. O dado que falta para fechar a implementação

A documentação pública confirma a rota, mas não publica o JSON de resposta da ação `get_pix`. Para fechar o parser do seu portal, execute a chamada com uma fatura de homologação e envie somente um retorno anonimizado, por exemplo:

```json
{
  "status": "...",
  "mensagem": "...",
  "dados": {
    "...": "..."
  }
}
```

Substitua valores reais por `REDACTED` e remova token, CPF, nome, e-mail, telefone, endereço, certificado e qualquer URL privada. Com esse retorno será possível identificar o nome exato do campo do QR, do copia-e-cola, do TXID e do status sem adivinhar a estrutura da sua versão do IXC.

## Referências

[1]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=get_pix — Catálogo oficial da API IXC: recurso `get_pix`.

[2]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=fn_areceber — Catálogo oficial da API IXC: recurso Contas a Receber.

[3]: https://wikiapiprovedor.ixcsoft.com.br/formulario.php?form=fn_areceber_altera — Catálogo oficial da API IXC: alteração de títulos.

[4]: https://wikiapiprovedor.ixcsoft.com.br/config_webservice.php — Documentação oficial de configuração do Webservice e token.

[5]: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/carteira-de-cobranca/configuracoes-carteira-de-cobranca/configurar-pix-central-do-assinante.html — Configuração do Pix na Central do Assinante.

[6]: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/carteira-de-cobranca/configuracoes-carteira-de-cobranca/como-solicitar-o-pix-na-central-do-assinante.html — Solicitação do Pix na Central do Assinante.

[7]: https://wiki-erp.ixcsoft.com.br/documentacao/guias-tutoriais/carteira-de-cobranca/integracoes-carteira-de-cobranca/integracoes-bancarias---pix/integracoes/efi---pix-cobranca.html — Integração Efí Pix Cobrança no IXC.

[8]: https://github.com/entria/woovi-ixcsoft/blob/main/ixc-api.md — Coleção Postman pública IXC–Woovi, usada apenas como referência comunitária para `get_pix` com `id_areceber`.

[9]: https://github.com/isacna/ixc-soft-api — SDK público que confirma o transporte HTTP, headers e ações genéricas do IXC.
