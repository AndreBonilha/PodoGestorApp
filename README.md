# PodoGestor Pro — V4 para Render + TiDB Cloud

Sistema web com Node.js/Express e MySQL (TiDB Cloud), preparado para publicação em um único serviço web do Render, a partir de um repositório GitHub. A interface e a API compartilham a mesma origem HTTPS. Não é necessário GitHub Pages, computador local ligado ou disco persistente no Render.

## Antes de publicar

- Faça backup verificável do banco `podologia` e teste a restauração. Utilize primeiro uma cópia do banco com dados fictícios.
- Mantenha o repositório **privado**. Nunca envie o arquivo `.env`, senhas, backups, certificados privados ou CSV de pacientes ao GitHub.
- As oito tabelas da V3 são preservadas: pacientes, agendamentos, prontuarios, usuarios, servicos, financeiro, estoque e auditoria_lgpd.
- A V4 adiciona somente a tabela técnica `podogestor_sessoes` e converte hashes antigos compatíveis para scrypt quando o usuário entra com a senha correta. A V3 não reconhece os novos hashes: não use as duas versões no mesmo banco. Não restaure um backup antigo por cima de dados de produção sem um plano de recuperação.
- Se a senha do administrador foi compartilhada ou exibida em uma captura, altere-a. Use credenciais próprias e fortes para o serviço de banco, preferencialmente com privilégios mínimos no schema da aplicação.

## 1. Criar o repositório no GitHub

1. Acesse https://github.com/new e crie um repositório privado chamado, por exemplo, `podogestor-pro`.
2. Extraia o ZIP para uma pasta. Envie os arquivos e pastas **da raiz extraída** (incluindo os arquivos ocultos `.gitignore` e `.github`) ao repositório. O arquivo `render.yaml` e o `package.json` devem estar na raiz. Não envie o ZIP como único arquivo nem a pasta `node_modules`.
3. Pelo Git, se preferir, execute na pasta extraída:

    git init
    git add .
    git commit -m "PodoGestor Pro V4 para Render"
    git branch -M main
    git remote add origin https://github.com/SEU_USUARIO/podogestor-pro.git
    git push -u origin main

## 2. Criar o serviço no Render

1. Acesse https://dashboard.render.com e conecte sua conta GitHub.
2. Escolha **New > Blueprint**, selecione o repositório e a branch `main`. O Render lê o arquivo `render.yaml`.
3. Preencha as variáveis secretas solicitadas. Use as credenciais do cluster TiDB já utilizado na V3.
4. Crie o Blueprint e aguarde o deploy. Acesse a URL HTTPS indicada pelo Render.

Se preferir criar manualmente um **Web Service**, use:

| Campo | Valor |
| --- | --- |
| Source | GitHub / repositório / branch main |
| Runtime | Node |
| Root Directory | vazio (raiz) |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/healthz` |
| Instance Type | Free para testes |
| Node | 22 |

## 3. Configurar Environment no Render

Não coloque nenhuma senha no código. Use o painel **Environment**.

| Variável | Valor |
| --- | --- |
| DB_HOST | host do gateway TiDB (sem mysql:// ou porta) |
| DB_PORT | 4000 |
| DB_USER | usuário completo fornecido pelo TiDB |
| DB_PASSWORD | senha real do usuário do banco |
| DB_NAME | podologia |
| DB_AUTO_CREATE | true no primeiro deploy se precisar criar as tabelas ausentes |
| NODE_ENV | production |
| NODE_VERSION | 22 |
| PG_CLOUD | 1 |

O Blueprint já inclui os valores não secretos. A V4 usa a URL HTTPS fornecida pelo Render (`RENDER_EXTERNAL_URL`) automaticamente. Para domínio próprio, configure `PUBLIC_ORIGIN` com a URL HTTPS exata. Não defina PORT manualmente no Render.

A conexão com TiDB usa TLS com verificação de certificado e nome do host. Se o cluster exigir uma CA que não está no conjunto de confiança do Node, configure a variável de ambiente `DB_SSL_CA_PEM` com o conteúdo PEM da CA indicado pelo TiDB. Não desabilite a validação TLS.

Se o TiDB restringir IPs, consulte os IPs de saída do serviço Render (painel do serviço, **Connect > Outbound** quando disponível) e autorize os intervalos necessários no TiDB. Não libere toda a internet. Não confunda IP de saída com o endereço do site.

Se o usuário de banco não tiver permissão de CREATE, o administrador do banco deve executar `schema.sql` (se as oito tabelas não existirem) e `SESSOES_V4.sql` no banco `podologia` e configurar `DB_AUTO_CREATE=false`. A criação automática só cria tabelas faltantes; não altera estruturas existentes incompatíveis. Não execute `CRIAR_BANCO.sql` ou `schema.sql` se o banco já estiver preparado, exceto para diagnóstico/criação necessária.

## 4. Testar a publicação

- `https://SEU-SERVICO.onrender.com/healthz`: confirma que o servidor está em execução.
- `https://SEU-SERVICO.onrender.com/api/health`: verifica a conexão com o banco, as oito tabelas e a tabela de sessões. Resultado esperado: `ok: true`, `tables: 8`, `sessions: true`.
- Acesse `https://SEU-SERVICO.onrender.com`. Clique em Testar conexão, faça login com o usuário já cadastrado na tabela usuarios e confira os módulos.
- Se o teste conectar e o login falhar, confira se o usuário está ativo, o e-mail corresponde e a senha é a correta. Não crie um usuário duplicado. Em caso de necessidade, use a redefinição operacional abaixo.
- Se o teste falhar, verifique DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, regras de IP, certificado e as mensagens em Logs do Render.

A instância Free pode suspender-se após 15 minutos sem tráfego; o primeiro acesso seguinte pode demorar. O plano gratuito foi escolhido para testes, não é recomendado para operação clínica de produção. Alterar o tipo de instância pode gerar cobrança. Os dados e sessões são armazenados no TiDB; não dependem do disco efêmero do Render.

## Administrador inicial e redefinição de senha

Se `usuarios` já contém registros, use o login existente: não configure um administrador inicial. Se estiver vazia, defina temporariamente `ADMIN_EMAIL` e `ADMIN_PASSWORD` no Render. Use senha de pelo menos 12 caracteres (máximo de 256 bytes). Após a criação, remova ADMIN_PASSWORD e ADMIN_EMAIL do ambiente do serviço. O login legado válido é migrado automaticamente para scrypt, sem modificar a senha que o usuário digitou. V4 não usa mais SHA-256 simples para senhas novas.

O operador autorizado também pode redefinir uma senha via CLI em um ambiente controlado com acesso ao banco. Configure `.env` local a partir de `.env.example` (não envie ao GitHub); use temporariamente `RESET_EMAIL` e `RESET_PASSWORD` no ambiente local, execute:

    npm ci
    npm run reset-password

A operação revoga as sessões do usuário e gera auditoria. Remova RESET_PASSWORD e RESET_EMAIL após o procedimento. Não use SQL de hash antigo para resetar uma conta migrada e nunca publique a senha na branch ou nos logs.

## Execução local opcional

Instale Node.js 22 LTS, copie `.env.example` para `.env` e configure DB_HOST, DB_USER, DB_PASSWORD e DB_NAME. Com PG_CLOUD=0, execute `npm ci`, `npm run build`, `npm start` e abra http://127.0.0.1:4000. Existe também o inicializador INICIAR_PODOGESTOR.cmd para Windows. Não abra o HTML diretamente.

## CSV e dados

A fonte de dados é o TiDB, não os CSV do navegador. O administrador pode importar CSV com as colunas previstas pela aplicação; valide os registros em uma cópia do banco antes de importar. Para importação operacional, coloque CSV compatíveis em `data/` (nomes iguais aos das tabelas), configure as credenciais locais e execute `npm run import`. O importador não sobrescreve a auditoria nem aceita senhas em texto puro. Não compartilhe CSV ou exportações com dados pessoais. A V4 não inclui dados de pacientes ou arquivos CSV reais.

## Segurança e limitações

Sessões em banco com tokens opacos protegidos por cookie HttpOnly/Secure (HTTPS) e expiração; proteção de ações de alteração por origem e cabeçalho; acesso às tabelas validado no servidor; hash scrypt com sal aleatório; restrição de tentativas de login por processo/IP/conta; auditoria de login e alterações; bloqueio de conflitos de edição; ativos web locais. Perfis de recepção e gestão não recebem campos clínicos detalhados nas consultas de pacientes. A auditoria de alterações não substitui trilha de leitura completa nem proteção contra quem possui acesso administrativo direto ao banco.

**A publicação não foi executada nem a conexão real ao seu cluster verificada.** Os testes automatizados usam dados fictícios e um substituto do driver MySQL. A V4 não constitui certificação LGPD nem garante segurança clínica em produção. Antes de tratar dados de pacientes pela internet, faça revisão de segurança, autenticação forte/MFA, permissões adequadas, backups e restauração, monitoramento, gestão de incidentes, retenção de dados e avaliação de privacidade. Não use dados reais no ambiente gratuito de testes.

## Manutenção

- Atualizações: commit/push na branch de implantação; o Render pode redeployar automaticamente conforme sua configuração.
- Testes: `npm ci --include=dev && npm test`.
- Recompilar ativos: `npm run build`.
- Documentação: https://render.com/docs/blueprint-spec ; https://render.com/docs/web-services ; https://render.com/docs/free ; https://docs.pingcap.com/tidbcloud/connect-to-tidb-cluster/
