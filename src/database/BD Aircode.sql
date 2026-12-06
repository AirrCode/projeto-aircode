CREATE DATABASE IF NOT EXISTS aircode;
USE aircode;

-- 1. Tabela: empresa (Cadastro B2B + Aprovação AirCode)
CREATE TABLE empresa (
    id_empresa INT PRIMARY KEY AUTO_INCREMENT,
    razao_social VARCHAR(150) NOT NULL,
    cnpj VARCHAR(14) NOT NULL UNIQUE,
    setor_atuacao VARCHAR(50) NOT NULL DEFAULT 'AGENCIA',
    status_aprovacao VARCHAR(20) NOT NULL DEFAULT 'PENDENTE' CHECK (status_aprovacao IN ('PENDENTE', 'APROVADO', 'RECUSADO'))
);

-- 2. CRUD 1: Usuários com Permissões e Preferências
CREATE TABLE usuario (
    id_usuario INT AUTO_INCREMENT PRIMARY KEY,
    id_empresa INT NOT NULL,
    nome VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    senha VARCHAR(255) NOT NULL,
    cargo VARCHAR(50) NULL,
    nivel_acesso VARCHAR(20) NOT NULL DEFAULT 'FUNCIONARIO' CHECK (nivel_acesso IN ('ADMIN_MASTER', 'GERENTE', 'FUNCIONARIO')),
    tema_preferido VARCHAR(10) DEFAULT 'LIGHT' CHECK (tema_preferido IN ('LIGHT', 'DARK')),
    status_usuario BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT fk_usuario_empresa FOREIGN KEY (id_empresa) REFERENCES empresa(id_empresa) ON DELETE CASCADE
);

-- 3. CRUD 2: Filtros e Visões Salvas da Dashboard (Com CASCADE corrigido)
CREATE TABLE filtro_dashboard (
    id_filtro INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL,
    nome_filtro VARCHAR(100) NOT NULL,
    uf_origem VARCHAR(2) NULL,
    uf_destino VARCHAR(2) NULL,
    id_companhia INT NULL,
    ano_inicio INT NULL,
    ano_fim INT NULL,
    grupo_problema VARCHAR(100) NULL,
    status_filtro BOOLEAN DEFAULT TRUE,
    CONSTRAINT fk_filtro_usuario FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE
);

-- 4. CRUD 3: Metas e Alvos de KPI (Adicionado para completar os 3 CRUDs do projeto)
CREATE TABLE metrica_kpi (
    id_metrica INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL,
    nome_meta VARCHAR(100) NOT NULL,
    indicador_alvo VARCHAR(50) NOT NULL, 
    valor_alvo DECIMAL(10,2) NOT NULL,
    operador_comparacao VARCHAR(5) NOT NULL CHECK (operador_comparacao IN ('>', '>=', '<', '<=', '=')),
    status_metrica BOOLEAN DEFAULT TRUE,
    CONSTRAINT fk_metrica_usuario FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ancora_dashboard (
    id_ancora INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL,
    nome_ancora VARCHAR(100) NOT NULL,
    indicador_alvo VARCHAR(50) NOT NULL,
    estado CHAR(2) NULL,
    posicao_top INT NULL,
    valor_alvo DECIMAL(12,2) NULL,
    operador_comparacao VARCHAR(5) NOT NULL DEFAULT '>=',
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_ancora_dashboard_usuario
        FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS alerta_dashboard (
    id_alerta INT AUTO_INCREMENT PRIMARY KEY,
    id_usuario INT NOT NULL,
    id_ancora INT NOT NULL,
    nome_alerta VARCHAR(100) NOT NULL,
    filtro_json LONGTEXT NULL,
    mensagem_alerta TEXT NOT NULL,
    status_alerta BOOLEAN NOT NULL DEFAULT TRUE,
    ja_disparado BOOLEAN NOT NULL DEFAULT FALSE,
    criado_em TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_alerta_dashboard_usuario
        FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_alerta_dashboard_ancora
        FOREIGN KEY (id_ancora) REFERENCES ancora_dashboard(id_ancora) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS `alertas_histórico` (
    id_historico INT AUTO_INCREMENT PRIMARY KEY,
    id_alerta INT NULL,
    id_usuario INT NOT NULL,
    nome_alerta VARCHAR(100) NOT NULL,
    nome_ancora VARCHAR(100) NOT NULL,
    indicador_alvo VARCHAR(50) NOT NULL,
    mensagem_alerta TEXT NOT NULL,
    filtro_json LONGTEXT NULL,
    status_envio ENUM('PENDENTE', 'ENVIADO', 'ERRO') NOT NULL DEFAULT 'PENDENTE',
    detalhe_envio TEXT NULL,
    data_hora DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_alertas_historico_usuario_data (id_usuario, data_hora),
    CONSTRAINT fk_alertas_historico_usuario
        FOREIGN KEY (id_usuario) REFERENCES usuario(id_usuario) ON DELETE CASCADE,
    CONSTRAINT fk_alertas_historico_alerta
        FOREIGN KEY (id_alerta) REFERENCES alerta_dashboard(id_alerta) ON DELETE SET NULL
);

CREATE TABLE companhia (
    id_companhia INT AUTO_INCREMENT PRIMARY KEY,
    sigla_icao VARCHAR(5) NULL,
    nome_empresa VARCHAR(150) NOT NULL,
    nome_fantasia_consumidor VARCHAR(150) NULL,
    nacionalidade VARCHAR(30) NOT NULL DEFAULT 'BRASILEIRA',
    status_ativa BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE aeroporto ( 
    id_aeroporto INT AUTO_INCREMENT PRIMARY KEY,
    sigla_icao_iata VARCHAR(10) NOT NULL UNIQUE,
    nome_aeroporto VARCHAR(100) NOT NULL,
    uf VARCHAR(2) NULL,
    nome_estado VARCHAR(50) NULL,
    regiao VARCHAR(30) NULL,
    pais VARCHAR(50) NOT NULL DEFAULT 'BRASIL',
    continente VARCHAR(50) NULL
);

CREATE TABLE rota (  
    id_rota INT AUTO_INCREMENT PRIMARY KEY,
    id_aeroporto_origem INT NOT NULL,
    id_aeroporto_destino INT NOT NULL,
    natureza VARCHAR(20) NOT NULL CHECK (natureza IN ('DOMÉSTICA', 'INTERNACIONAL')),
    distancia_km DECIMAL(10,2) NULL,
    CONSTRAINT fk_rota_origem FOREIGN KEY (id_aeroporto_origem) REFERENCES aeroporto(id_aeroporto),
    CONSTRAINT fk_rota_destino FOREIGN KEY (id_aeroporto_destino) REFERENCES aeroporto(id_aeroporto)
);

CREATE TABLE voo_mensal (  
    id_voo_mensal INT AUTO_INCREMENT PRIMARY KEY,
    id_companhia INT NOT NULL,
    id_rota INT NOT NULL,
    ano INT NOT NULL,
    mes INT NOT NULL CHECK (mes BETWEEN 1 AND 12),
    grupo_voo VARCHAR(30) NULL,
    passageiros_pagos INT NOT NULL DEFAULT 0,
    passageiros_gratis int NOT NULL DEFAULT 0,
    assentos_ofertados INT NOT NULL DEFAULT 0,
    decolagens INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_voo_companhia FOREIGN KEY (id_companhia) REFERENCES companhia(id_companhia),
    CONSTRAINT fk_voo_rota FOREIGN KEY (id_rota) REFERENCES rota(id_rota)
);

CREATE TABLE reclamacao (
    id_reclamacao INT AUTO_INCREMENT PRIMARY KEY,
    id_companhia INT NOT NULL,
    uf_consumidor VARCHAR(2) NULL,
    cidade_consumidor VARCHAR(100) NULL,
    data_abertura DATE NOT NULL,
    data_finalizacao DATE NULL,
    tempo_resposta_dias INT NULL, 
    grupo_problema VARCHAR(100) NOT NULL,
    problema VARCHAR(255) NOT NULL,
    avaliacao_reclamacao VARCHAR(30) CHECK (avaliacao_reclamacao IN ('Resolvida', 'Não Resolvida', 'Não Avaliada')),
    nota_consumidor INT CHECK (nota_consumidor BETWEEN 1 AND 5),
    CONSTRAINT fk_reclamacao_companhia FOREIGN KEY (id_companhia) REFERENCES companhia(id_companhia)
);

CREATE TABLE log_importacao (
    id_log INT AUTO_INCREMENT PRIMARY KEY,
    arquivo_voos VARCHAR(255) NOT NULL,
    linhas_voos INT NOT NULL,
    arquivo_reclamacoes VARCHAR(255) NOT NULL,
    linhas_reclamacoes INT NOT NULL,
    data_hora_inicio DATETIME NOT NULL,
    data_hora_fim DATETIME NOT NULL
);


INSERT INTO empresa (razao_social, cnpj, setor_atuacao, status_aprovacao)
VALUES ('Aircode', '00000000000000', 'AGENCIA', 'APROVADO');

INSERT INTO usuario (id_empresa, nome, email, senha, cargo, nivel_acesso, status_usuario)
VALUES (
    (SELECT id_empresa FROM empresa WHERE cnpj = '00000000000000'),
    'Administrador Aircode',
    'aircode@sptech.com',
    'Aircode123@',
    'Administrador',
    'ADMIN_MASTER',
    TRUE
);


-- Controle de duplicidade das importacoes Apache POI
CREATE TABLE IF NOT EXISTS controle_importacao (
    id_controle INT AUTO_INCREMENT PRIMARY KEY,
    tipo_arquivo ENUM('VOOS', 'RECLAMACOES') NOT NULL,
    nome_arquivo VARCHAR(255) NOT NULL,
    hash_sha256 CHAR(64) NOT NULL,
    data_importacao DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_importacao_hash UNIQUE (tipo_arquivo, hash_sha256)
) ENGINE=InnoDB;
