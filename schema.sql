CREATE TABLE IF NOT EXISTS `usuarios` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `nome` LONGTEXT NOT NULL,
  `email` LONGTEXT NOT NULL,
  `senha_hash` LONGTEXT NOT NULL,
  `perfil` LONGTEXT NOT NULL,
  `registro_profissional` LONGTEXT NOT NULL,
  `especialidade` LONGTEXT NOT NULL,
  `sala_padrao` LONGTEXT NOT NULL,
  `cor_agenda` LONGTEXT NOT NULL,
  `ativo` LONGTEXT NOT NULL,
  `criado_em` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS `servicos` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `nome` LONGTEXT NOT NULL,
  `categoria` LONGTEXT NOT NULL,
  `duracao_min` LONGTEXT NOT NULL,
  `intervalo_min` LONGTEXT NOT NULL,
  `valor` LONGTEXT NOT NULL,
  `ativo` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS `pacientes` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `nome` LONGTEXT NOT NULL,
  `cpf` LONGTEXT NOT NULL,
  `data_nascimento` LONGTEXT NOT NULL,
  `sexo` LONGTEXT NOT NULL,
  `telefone` LONGTEXT NOT NULL,
  `email` LONGTEXT NOT NULL,
  `endereco` LONGTEXT NOT NULL,
  `diabetico` LONGTEXT NOT NULL,
  `hipertenso` LONGTEXT NOT NULL,
  `anticoagulante` LONGTEXT NOT NULL,
  `alergias` LONGTEXT NOT NULL,
  `medicamentos` LONGTEXT NOT NULL,
  `observacoes_clinicas` LONGTEXT NOT NULL,
  `consentimento_lgpd` LONGTEXT NOT NULL,
  `status` LONGTEXT NOT NULL,
  `criado_em` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS `agendamentos` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `tipo` LONGTEXT NOT NULL,
  `paciente_id` LONGTEXT NOT NULL,
  `profissional_id` LONGTEXT NOT NULL,
  `servico_id` LONGTEXT NOT NULL,
  `unidade` LONGTEXT NOT NULL,
  `sala` LONGTEXT NOT NULL,
  `data` LONGTEXT NOT NULL,
  `hora_inicio` LONGTEXT NOT NULL,
  `hora_fim` LONGTEXT NOT NULL,
  `status` LONGTEXT NOT NULL,
  `valor` LONGTEXT NOT NULL,
  `motivo_cancelamento` LONGTEXT NOT NULL,
  `observacoes` LONGTEXT NOT NULL,
  `criado_em` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS `prontuarios` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `agendamento_id` LONGTEXT NOT NULL,
  `paciente_id` LONGTEXT NOT NULL,
  `profissional_id` LONGTEXT NOT NULL,
  `data` LONGTEXT NOT NULL,
  `queixa_principal` LONGTEXT NOT NULL,
  `avaliacao_pe_direito` LONGTEXT NOT NULL,
  `avaliacao_pe_esquerdo` LONGTEXT NOT NULL,
  `procedimentos_realizados` LONGTEXT NOT NULL,
  `insumos_utilizados` LONGTEXT NOT NULL,
  `orientacoes_paciente` LONGTEXT NOT NULL,
  `evolucao_clinica` LONGTEXT NOT NULL,
  `criado_em` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS `financeiro` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `tipo` LONGTEXT NOT NULL,
  `categoria` LONGTEXT NOT NULL,
  `descricao` LONGTEXT NOT NULL,
  `paciente_id` LONGTEXT NOT NULL,
  `agendamento_id` LONGTEXT NOT NULL,
  `data_vencimento` LONGTEXT NOT NULL,
  `data_pagamento` LONGTEXT NOT NULL,
  `forma_pagamento` LONGTEXT NOT NULL,
  `valor` LONGTEXT NOT NULL,
  `status` LONGTEXT NOT NULL,
  `criado_em` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS `estoque` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `codigo` LONGTEXT NOT NULL,
  `nome` LONGTEXT NOT NULL,
  `categoria` LONGTEXT NOT NULL,
  `unidade_medida` LONGTEXT NOT NULL,
  `quantidade_atual` LONGTEXT NOT NULL,
  `estoque_minimo` LONGTEXT NOT NULL,
  `custo_unitario` LONGTEXT NOT NULL,
  `lote` LONGTEXT NOT NULL,
  `validade` LONGTEXT NOT NULL,
  `fornecedor` LONGTEXT NOT NULL,
  `atualizado_em` LONGTEXT NOT NULL,
  `fornecedor_endereco` LONGTEXT NOT NULL,
  `fornecedor_telefone_fixo` LONGTEXT NOT NULL,
  `fornecedor_celular` LONGTEXT NOT NULL,
  `fornecedor_representante` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS `auditoria_lgpd` (
  `id` VARCHAR(191) NOT NULL PRIMARY KEY,
  `data_hora` LONGTEXT NOT NULL,
  `usuario_email` LONGTEXT NOT NULL,
  `usuario_nome` LONGTEXT NOT NULL,
  `acao` LONGTEXT NOT NULL,
  `tabela` LONGTEXT NOT NULL,
  `registro_id` LONGTEXT NOT NULL,
  `detalhes` LONGTEXT NOT NULL
) DEFAULT CHARSET=utf8mb4;