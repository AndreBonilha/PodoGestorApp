# Verificação da V4

- Build dos ativos locais: aprovado.
- Testes automatizados: 11 aprovados, 0 falhas.
- Simulação DOM da interface (jsdom com servidor HTTP e banco simulado): conexão, login, navegação, alteração de paciente fictício, recuperação da sessão após recarga e logout aprovados.
- Segurança de sessão, autorização por perfil, proteção de origem, compatibilidade de hash da V3, conflitos de edição e lógica de lançamento financeiro testados com fixtures sintéticas.
- Estrutura das oito tabelas de negócio preservada da V3; tabela técnica de sessões separada.
- Não houve validação do deploy real no Render, conexão ao TiDB do usuário ou inspeção visual em navegador completo. Homologar em um ambiente de teste antes de usar dados reais.
