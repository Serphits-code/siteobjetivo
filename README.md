# Objetivo Fibra - Website Institucional & Portal do Assinante

Website institucional moderno e Portal do Assinante integrado ao ERP **IXC Soft**, desenvolvido para a **Objetivo Informática / Objetivo Fibra**.

---

## 🚀 Funcionalidades

### 🌐 Website Institucional
- **Apresentação de Planos**: Fibra óptica residencial e empresarial com visual dinâmico.
- **Verificador de Cobertura Inteligente**: Consulta de viabilidade técnica em tempo real com mapas interativos (OpenStreetMap / Leaflet) e algoritmo de polígonos de fibra e rádio.
- **Personalizador de Planos**: Simulador de contratação e upgrade de velocidade integrado ao WhatsApp comercial.
- **Central de Aplicativos**: Acesso rápido a apps de streaming e canais inclusos nos planos.

### 📱 Portal do Assinante
- **Acesso Descomplicado por CPF**: Login simplificado sem necessidade de senha complexa.
- **Painel Financeiro Completo**:
  - Listagem de faturas em aberto e histórico de pagamentos.
  - **Pix Dinâmico CobV Nativo**: Integração direta com a API do IXC (`POST /webservice/v1/get_pix`), gerando QR Code oficial do Banco Central com cálculo de juros, multa e vencimento.
  - **Linha Digitável e 2ª Via**: Cópia rápida do código de barras e download de fatura.
- **Desbloqueio em Confiança**: Liberação temporária de conexão com 1 clique diretamente no IXC.
- **Gestão de Contratos**: Visualização do status do plano, endereço de instalação e dados cadastrais.
- **Atendimento e Suporte**: Abertura e acompanhamento de chamados técnicos (O.S.).
- **Gráficos de Consumo**: Histórico detalhado de download e upload.

---

## 🛠️ Tecnologias Utilizadas

- **Frontend**: HTML5 Semântico, CSS3 / Vanilla CSS, TailwindCSS, JavaScript Moderno (ES6+), FontAwesome 6, Leaflet.js, QRCode.js, Chart.js.
- **Backend**: Node.js, Express, JWT (JSON Web Tokens), Cors.
- **Integração ERP**: Webservice REST IXC Soft (endpoints `fn_areceber`, `cliente`, `cliente_contrato`, `su_oss_chamado`, `get_pix`).

---

## 📦 Como Instalar e Rodar

### Pré-requisitos
- Node.js (v18+ recomendado)
- NPM

### Passos

1. **Clonar o Repositório:**
   ```bash
   git clone https://github.com/Serphits-code/siteobjetivo.git
   cd siteobjetivo
   ```

2. **Instalar Dependências:**
   ```bash
   npm install
   ```

3. **Configurar Variáveis de Ambiente:**
   Copie o arquivo de exemplo e preencha com suas configurações:
   ```bash
   cp .env.example .env
   ```

   Edite o `.env`:
   ```env
   PORT=3000
   JWT_SECRET=sua_chave_secreta_jwt
   IXC_BASE_URL=https://ixc.seudominio.com.br/webservice/v1
   IXC_AUTHORIZATION=Basic SEU_TOKEN_IXC_BASE64
   DEMO_MODE=false
   ```

4. **Executar o Servidor:**
   ```bash
   npm start
   ```

5. **Acessar a Aplicação:**
   - Website: `http://localhost:3000/index.html`
   - Portal do Assinante: `http://localhost:3000/portal.html` ou `http://localhost:3000/portal`

---

## 🔒 Segurança

- Credenciais de API do ERP ficam restritas ao backend.
- O `.env` está protegido no `.gitignore` para não expor tokens ou chaves em repositórios públicos.
- Autenticação de rotas protegidas validada via JWT Middleware.

---

## 📄 Licença

Propriedade de **Objetivo Informática LTDA**. Todos os direitos reservados.
