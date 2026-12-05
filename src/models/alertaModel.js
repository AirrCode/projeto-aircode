const database = require("../database/config");
const dashboardModel = require("./dashboardModel");

async function obterUltimoEstadoAlerta(executar, idAlerta) {
    const resultado = await executar(`
        SELECT status_alerta, ja_disparado
        FROM alerta_historico
        WHERE id_alerta = ?
        ORDER BY id_historico DESC
        LIMIT 1
        FOR UPDATE;
    `, [idAlerta]);
    return resultado[0] || { status_alerta: 1, ja_disparado: 0 };
}

async function registrarEstadoAlerta(executar, idAlerta, ativo, disparado) {
    if (disparado) {
        return executar(`
            INSERT INTO alerta_historico
                (id_alerta, status_alerta, ja_disparado, disparado_em)
            VALUES (?, ?, TRUE, CURRENT_TIMESTAMP);
        `, [idAlerta, ativo]);
    }

    return executar(`
        INSERT INTO alerta_historico
            (id_alerta, status_alerta, ja_disparado, disparado_em)
        VALUES (?, ?, FALSE, NULL);
    `, [idAlerta, ativo]);
}

async function registrarDisparoSeNecessario(idUsuario, idAlerta, disparado) {
    return database.executarTransacao(async function (executar) {
        const alerta = await executar(`
            SELECT id_alerta
            FROM alerta_dashboard
            WHERE id_alerta = ? AND id_usuario = ?
            FOR UPDATE;
        `, [idAlerta, idUsuario]);
        if (!alerta.length) {
            return null;
        }

        const estado = await obterUltimoEstadoAlerta(executar, idAlerta);
        const ativo = Boolean(Number(estado.status_alerta));
        const jaDisparado = Boolean(Number(estado.ja_disparado));
        if (!ativo || jaDisparado === disparado) {
            return null;
        }

        const resultado = await registrarEstadoAlerta(executar, idAlerta, ativo, disparado);
        return disparado ? resultado.insertId : true;
    });
}

async function listarEstados() {
    return database.executar(`
        SELECT DISTINCT uf, nome_estado
        FROM aeroporto
        WHERE uf IS NOT NULL
        ORDER BY nome_estado;
    `);
}

async function listarAncoras(idUsuario) {
    return database.executar(`
        SELECT id_ancora, nome_ancora, indicador_alvo, estado, posicao_top,
               valor_alvo, operador_comparacao
        FROM ancora_dashboard
        WHERE id_usuario = ?
        ORDER BY criado_em DESC;
    `, [idUsuario]);
}

async function obterAncora(idUsuario, idAncora) {
    const resultado = await database.executar(`
        SELECT id_ancora, nome_ancora, indicador_alvo, estado, posicao_top,
               valor_alvo, operador_comparacao
        FROM ancora_dashboard
        WHERE id_usuario = ? AND id_ancora = ?;
    `, [idUsuario, idAncora]);
    return resultado[0] || null;
}

async function salvarAncora(idUsuario, ancora) {
    if (ancora.id) {
        return database.executarTransacao(async function (executar) {
            await executar(`
                UPDATE ancora_dashboard
                SET nome_ancora = ?, indicador_alvo = ?, estado = ?, posicao_top = ?,
                    valor_alvo = ?, operador_comparacao = ?
                WHERE id_usuario = ? AND id_ancora = ?;
            `, [
                ancora.nome,
                ancora.indicador,
                ancora.estado,
                ancora.posicao,
                ancora.valor,
                ancora.operador,
                idUsuario,
                ancora.id
            ]);

            const alertas = await executar(`
                SELECT a.id_alerta,
                       COALESCE((
                           SELECT h.status_alerta
                           FROM alerta_historico h
                           WHERE h.id_alerta = a.id_alerta
                           ORDER BY h.id_historico DESC
                           LIMIT 1
                       ), TRUE) AS status_alerta
                FROM alerta_dashboard a
                WHERE a.id_usuario = ? AND a.id_ancora = ?;
            `, [idUsuario, ancora.id]);

            for (const alerta of alertas) {
                await registrarEstadoAlerta(
                    executar,
                    alerta.id_alerta,
                    Boolean(Number(alerta.status_alerta)),
                    false
                );
            }
            return ancora.id;
        });
    }

    const resultado = await database.executar(`
        INSERT INTO ancora_dashboard
            (id_usuario, nome_ancora, indicador_alvo, estado, posicao_top, valor_alvo, operador_comparacao)
        VALUES (?, ?, ?, ?, ?, ?, ?);
    `, [
        idUsuario,
        ancora.nome,
        ancora.indicador,
        ancora.estado,
        ancora.posicao,
        ancora.valor,
        ancora.operador
    ]);
    return resultado.insertId;
}

async function excluirAncora(idUsuario, idAncora) {
    return database.executar(
        "DELETE FROM ancora_dashboard WHERE id_usuario = ? AND id_ancora = ?;",
        [idUsuario, idAncora]
    );
}

async function listarAlertas(idUsuario) {
    return database.executar(`
        SELECT a.id_alerta, a.nome_alerta, a.filtro_json, a.mensagem_alerta,
               a.id_ancora, m.nome_ancora, m.indicador_alvo,
               COALESCE(estado.status_alerta, TRUE) AS status_alerta,
               COALESCE(estado.ja_disparado, FALSE) AS ja_disparado,
               (
                   SELECT h.disparado_em
                   FROM alerta_historico h
                   WHERE h.id_alerta = a.id_alerta AND h.ja_disparado = TRUE
                   ORDER BY h.id_historico DESC
                   LIMIT 1
               ) AS disparado_em
        FROM alerta_dashboard a
        JOIN ancora_dashboard m ON m.id_ancora = a.id_ancora
        LEFT JOIN alerta_historico estado
            ON estado.id_historico = (
                SELECT h.id_historico
                FROM alerta_historico h
                WHERE h.id_alerta = a.id_alerta
                ORDER BY h.id_historico DESC
                LIMIT 1
            )
        WHERE a.id_usuario = ?
        ORDER BY a.id_alerta DESC;
    `, [idUsuario]);
}

async function listarHistorico(idUsuario) {
    return database.executar(`
        SELECT h.id_historico, h.id_alerta, a.nome_alerta, m.nome_ancora,
               h.status_alerta, h.ja_disparado, h.disparado_em
        FROM alerta_historico h
        JOIN alerta_dashboard a ON a.id_alerta = h.id_alerta
        JOIN ancora_dashboard m ON m.id_ancora = a.id_ancora
        WHERE a.id_usuario = ?
        ORDER BY h.id_historico DESC;
    `, [idUsuario]);
}

async function obterAlerta(idUsuario, idAlerta) {
    const resultado = await database.executar(`
        SELECT id_alerta, id_ancora, nome_alerta, filtro_json, mensagem_alerta
        FROM alerta_dashboard
        WHERE id_usuario = ? AND id_alerta = ?;
    `, [idUsuario, idAlerta]);
    return resultado[0] || null;
}

async function salvarAlerta(idUsuario, alerta) {
    const ancora = await obterAncora(idUsuario, alerta.idAncora);
    if (!ancora) {
        throw new Error("A âncora selecionada não existe.");
    }

    const filtro = alerta.filtro ? JSON.stringify(alerta.filtro) : null;
    if (alerta.id) {
        return database.executarTransacao(async function (executar) {
            const existente = await executar(`
                SELECT id_alerta
                FROM alerta_dashboard
                WHERE id_usuario = ? AND id_alerta = ?
                FOR UPDATE;
            `, [idUsuario, alerta.id]);
            if (!existente.length) {
                return null;
            }

            await executar(`
                UPDATE alerta_dashboard
                SET nome_alerta = ?, id_ancora = ?, filtro_json = ?, mensagem_alerta = ?
                WHERE id_usuario = ? AND id_alerta = ?;
            `, [alerta.nome, alerta.idAncora, filtro, alerta.mensagem, idUsuario, alerta.id]);

            const estado = await obterUltimoEstadoAlerta(executar, alerta.id);
            await registrarEstadoAlerta(
                executar,
                alerta.id,
                Boolean(Number(estado.status_alerta)),
                false
            );
            return alerta.id;
        });
    }

    return database.executarTransacao(async function (executar) {
        const resultado = await executar(`
            INSERT INTO alerta_dashboard
                (id_usuario, id_ancora, nome_alerta, filtro_json, mensagem_alerta)
            VALUES (?, ?, ?, ?, ?);
        `, [idUsuario, alerta.idAncora, alerta.nome, filtro, alerta.mensagem]);
        await registrarEstadoAlerta(executar, resultado.insertId, true, false);
        return resultado.insertId;
    });
}

async function alterarStatusAlerta(idUsuario, idAlerta, ativo) {
    return database.executarTransacao(async function (executar) {
        const alerta = await executar(`
            SELECT id_alerta
            FROM alerta_dashboard
            WHERE id_usuario = ? AND id_alerta = ?
            FOR UPDATE;
        `, [idUsuario, idAlerta]);
        if (!alerta.length) {
            return false;
        }

        const estado = await obterUltimoEstadoAlerta(executar, idAlerta);
        if (Boolean(Number(estado.status_alerta)) !== ativo) {
            await registrarEstadoAlerta(executar, idAlerta, ativo, false);
        }
        return true;
    });
}

async function excluirAlerta(idUsuario, idAlerta) {
    return database.executar(
        "DELETE FROM alerta_dashboard WHERE id_usuario = ? AND id_alerta = ?;",
        [idUsuario, idAlerta]
    );
}

function comparar(valor, operador, limite) {
    if (operador === ">") return valor > limite;
    if (operador === "<") return valor < limite;
    if (operador === "<=") return valor <= limite;
    if (operador === "=") return valor === limite;
    return valor >= limite;
}

async function avaliarAncora(ancora, filtro) {
    if (ancora.indicador_alvo === "internacionais") {
        const painel = await dashboardModel.obterPainelDestinos(filtro);
        const posicao = (painel.porEstadoInternacional || []).findIndex(function (estado) {
            return estado.uf === ancora.estado;
        }) + 1;
        return posicao > 0 && posicao <= Number(ancora.posicao_top);
    }

    if (ancora.indicador_alvo === "destinos" || ancora.indicador_alvo === "destaque") {
        const painel = await dashboardModel.obterPainelDestinos(filtro);
        const posicao = painel.porEstado.findIndex(function (estado) {
            return estado.uf === ancora.estado;
        }) + 1;
        return posicao > 0 && posicao <= Number(ancora.posicao_top);
    }

    if (ancora.indicador_alvo === "faturamento") {
        const painel = await dashboardModel.obterPainelDestinos(filtro);
        return comparar(
            Number(painel.totais.faturamentoEstimado),
            ancora.operador_comparacao,
            Number(ancora.valor_alvo)
        );
    }

    const painel = await dashboardModel.obterPainelCompanhias(filtro);
    let valorAtual;

    if (ancora.indicador_alvo === "avaliacao") {
        valorAtual = painel.totais.notaMedia === null ? null : Number(painel.totais.notaMedia);
    } else if (ancora.indicador_alvo === "resolucao") {
        valorAtual = painel.totais.taxaResolucao === null ? null : Number(painel.totais.taxaResolucao);
    } else if (ancora.indicador_alvo === "reclamacao") {
        valorAtual = Number(painel.totais.reclamacoes);
    } else if (ancora.indicador_alvo === "frequente") {
        valorAtual = Number((painel.porProblema[0] || {}).quantidade || 0);
    } else {
        return false;
    }

    return Number.isFinite(valorAtual) && comparar(
        valorAtual,
        ancora.operador_comparacao,
        Number(ancora.valor_alvo)
    );
}

async function avaliarAlertas(idUsuario) {
    const alertas = await database.executar(`
        SELECT a.id_alerta, a.nome_alerta, a.filtro_json, a.mensagem_alerta,
               COALESCE(estado.status_alerta, TRUE) AS status_alerta,
               COALESCE(estado.ja_disparado, FALSE) AS ja_disparado,
               m.id_ancora, m.nome_ancora, m.indicador_alvo,
               m.estado, m.posicao_top, m.valor_alvo, m.operador_comparacao
        FROM alerta_dashboard a
        JOIN ancora_dashboard m ON m.id_ancora = a.id_ancora
        LEFT JOIN alerta_historico estado
            ON estado.id_historico = (
                SELECT h.id_historico
                FROM alerta_historico h
                WHERE h.id_alerta = a.id_alerta
                ORDER BY h.id_historico DESC
                LIMIT 1
            )
        WHERE a.id_usuario = ? AND COALESCE(estado.status_alerta, TRUE) = TRUE;
    `, [idUsuario]);

    const disparados = [];
    for (const alerta of alertas) {
        const filtro = alerta.filtro_json ? JSON.parse(alerta.filtro_json) : {};
        const atingido = await avaliarAncora(alerta, filtro);
        const jaDisparado = Boolean(Number(alerta.ja_disparado));

        if (atingido && !jaDisparado) {
            const dataHora = new Date().toLocaleString("pt-BR", {
                timeZone: "America/Sao_Paulo"
            });

            const payloadDisparo = {
                id: alerta.id_alerta,
                nome: alerta.nome_alerta,
                ancora: alerta.nome_ancora,
                mensagem: alerta.mensagem_alerta,
                dataHora: dataHora,
                filtro: alerta.filtro_json ? filtro : null,
                indicador: alerta.indicador_alvo
            };

            const idHistorico = await registrarDisparoSeNecessario(
                idUsuario,
                alerta.id_alerta,
                true
            );

            if (idHistorico === null) {
                continue;
            }

            disparados.push(payloadDisparo);

            // Dispara para a API Java -> Webhook Slack
            await enviarParaApiJava(payloadDisparo);
        } else if (!atingido && jaDisparado) {
            await registrarDisparoSeNecessario(idUsuario, alerta.id_alerta, false);
        }
    }

    return disparados;
}

const URL_API_NOTIFICACAO = process.env.NOTIFICACAO_JAVA_URL || "http://localhost:8080/notificar";

async function enviarParaApiJava(alertaDisparado) {
    try {
        const resposta = await fetch(URL_API_NOTIFICACAO, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(alertaDisparado)
        });

        if (!resposta.ok) {
            const detalhe = await resposta.text();
            console.error("API Java retornou erro:", resposta.status, detalhe);
            return {
                enviado: false,
                detalhe: `HTTP ${resposta.status}: ${detalhe}`.slice(0, 4000)
            };
        }

        return { enviado: true, detalhe: null };
    } catch (erro) {
        const detalhe = String(erro.message || erro);
        console.error("Falha ao conectar com NotificacaoAircode (Java):", detalhe);
        return { enviado: false, detalhe: detalhe.slice(0, 4000) };
    }
}

module.exports = {
    listarEstados,
    listarAncoras,
    obterAncora,
    salvarAncora,
    excluirAncora,
    listarAlertas,
    listarHistorico,
    obterAlerta,
    salvarAlerta,
    alterarStatusAlerta,
    excluirAlerta,
    avaliarAlertas
};
