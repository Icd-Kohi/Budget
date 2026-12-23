# Budget

Teste de design e versão local do OrcamentoPDF: um gestor de orçamentos para o navegador.

A aplicação é um site estático (React + Vite) que guarda todos os dados no **IndexedDB do próprio navegador** e gera os **PDFs A4 no cliente** com jsPDF.

# Dados

- Apagar os Cookies e dados do site apaga o banco `budget-local` por completo. Não há como recuperar depois.
- Limpar os dados de navegação/site, usar uma janela privada que é descartada ou trocar de navegador/dispositivo faz com que os registros não apareçam mais. O navegador pode descartar dados locais sob pressão de espaço; faça backups conforme a política da sua organização.
- qualquer e-mail válido e uma senha de teste com 8 ou mais caracteres entram. A senha não é salva nem enviada, e o e-mail fica em `localStorage` (`folio.cobalt4.session.v1`). Não existe autenticação de servidor nem proteção contra quem tem acesso ao navegador/perfil.
- Banco local: IndexedDB `budget-local` (versão 1), com os armazenamentos `studio`, `clients`, `services` e `quotes`. Os itens de cada orçamento ficam dentro do próprio registro do orçamento.
- O idioma selecionado fica em `localStorage` (`folio.cobalt4.language`).

Obs. Adicionei uma página de login apenas para espelhar o fluxo do sistema original `OrcamentoPDF`.

# Services 

- **Editor de orçamento**: emissão, validade, cliente do catálogo ou dados livres, itens do catálogo ou livres, quantidade com até 3 casas, preço unitário, desconto percentual ou fixo, condições de pagamento, condições gerais e observações. A prévia é contínua e acompanha a edição; o PDF final pagina o conteúdo.
- **Cálculos**: arredondamento `HALF_UP` em inteiros — quantidade com 3 casas, preço, total de cada linha, subtotal, desconto e total com 2 casas. Moeda sempre em reais (`R$`).
- **Numeração**: `ORC-AAAA-NNN` por ano da data de emissão, preservando códigos históricos ao editar.
- **Snapshots**: o orçamento guarda os dados do emissor no momento da criação e o cliente copiado no momento de salvar. Editar o estúdio ou o cliente não altera documentos existentes. Excluir cliente ou serviço apenas limpa os vínculos (`clientId` / `serviceId`) e mantém o texto e os valores gravados.
- **Conflitos de versão**: salvar exige a `version` atual. Se o orçamento foi alterado em outra aba/janela, a gravação é rejeitada com `409 VERSION_CONFLICT` e a interface oferece **Recarregar orçamento**.
- **Alterações pendentes**: sair de telas com edição não salva pede confirmação; rascunhos não são gravados automaticamente.
- **Estúdio**: identificação, contato, validade padrão, condições padrão, rodapé e logotipo. O logotipo é convertido no navegador para PNG de até 600 × 400 px. O rodapé e o logotipo **atuais** aparecem na prévia e nos próximos PDFs; os dados do emissor gravados no orçamento não mudam.

## Running locally 

Requisitos: Node.js 20+ e npm.

```sh
cd local-cobalt
npm ci
npm run dev
```

```sh
npm test         # testes de API local, cálculos, tinta e PDF
npm run build    # gera dist/ estático
npm run preview  # serve dist/ em http://127.0.0.1:8080/
```

## Estrutura

```text
local-cobalt/
├── .github/workflows/deploy.yml   # testes + build + publicação no GitHub Pages
├── index.html
├── public/                        # fontes, ícone e textura SVG
├── src/
│   ├── api.js                     # superfície de API em IndexedDB
│   ├── lib/
│   │   ├── db.js                  # abertura, schema e transações do IndexedDB
│   │   ├── pdf.js                 # geração do PDF A4 com jsPDF
│   │   └── ...                    # i18n, formatação, cálculos, sessão, logo, guarda
│   ├── components/
│   ├── pages/
│   └── styles/
├── test/
│   ├── api.test.js                # API local com fake-indexeddb
│   ├── pdf.test.js                # conteúdo, idioma, logo, multipágina
│   ├── quote.test.js
│   └── inkFlow.test.js
├── vite.config.js
└── package.json
```


`src/api.js` exporta `api` e `ApiError` com a mesma nomenclatura usada pelos componentes (`quotePage`, `listQuotes`, `getQuote`, `createQuote`, `updateQuote`, `deleteQuote`, `getStudio`, `updateStudio`, `listClients`, `createClient`, `updateClient`, `deleteClient`, `listServices`, `createService`, `updateService`, `deleteService`). Os erros carregam `status`, `code` (`VALIDATION_ERROR`, `BAD_REQUEST`, `NOT_FOUND`, `VERSION_CONFLICT`, `STORAGE_ERROR`) e `fields`, e as mensagens em português são traduzidas pelo dicionário `src/lib/en.json` quando o idioma é inglês.

## Testes e verificação

```sh
npm test
npm run build
```

- instalação vazia, CRUD, buscas, ordenação, paginação com foco, código por ano, validações, snapshots, conflito de versão, preservação de snapshots ao excluir cliente/serviço e regras de arredondamento;
- conteúdo dos PDFs em português e inglês, números/datas, desconto percentual/fixo/ausente, logotipo, placeholder, itens quebrados em várias páginas, descrição gigante e rodapé numerado;
- cálculos/validações de formulário e simulação de partículas.
