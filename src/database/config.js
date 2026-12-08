var mysql = require("mysql2");
var mysqlPromise = require("mysql2/promise");
var fs = require("fs");

// CONEXÃO DO BANCO MYSQL SERVER
var mySqlConfig = {
    host: process.env.DB_HOST,
    database: process.env.DB_DATABASE,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: process.env.DB_PORT
};

if (process.env.DB_PUBLIC_KEY_PATH) {
    mySqlConfig.serverPublicKey = fs.readFileSync(
        process.env.DB_PUBLIC_KEY_PATH,
        "utf8"
    );
}

function executar(instrucao, valores = []) {

    if (process.env.AMBIENTE_PROCESSO !== "producao" && process.env.AMBIENTE_PROCESSO !== "desenvolvimento") {
        console.log("\nO AMBIENTE (produção OU desenvolvimento) NÃO FOI DEFINIDO EM .env OU dev.env OU app.js\n");
        return Promise.reject("AMBIENTE NÃO CONFIGURADO EM .env");
    }

    return new Promise(function (resolve, reject) {
        var conexao = mysql.createConnection(mySqlConfig);
        conexao.connect();
        conexao.query(instrucao, valores, function (erro, resultados) {
            conexao.end();
            if (erro) {
                reject(erro);
            }
            console.log(resultados);
            resolve(resultados);
        });
        conexao.on('error', function (erro) {
            return ("ERRO NO MySQL SERVER: ", erro.sqlMessage);
        });
    });
}

async function executarTransacao(operacoes) {
    if (process.env.AMBIENTE_PROCESSO !== "producao" && process.env.AMBIENTE_PROCESSO !== "desenvolvimento") {
        throw new Error("AMBIENTE NÃO CONFIGURADO EM .env");
    }

    var conexao = await mysqlPromise.createConnection(mySqlConfig);
    try {
        await conexao.beginTransaction();
        var executar = async function (instrucao, valores) {
            var [resultado] = await conexao.execute(instrucao, valores);
            return resultado;
        };
        var resultado = await operacoes(executar);
        await conexao.commit();
        return resultado;
    } catch (erro) {
        await conexao.rollback();
        throw erro;
    } finally {
        await conexao.end();
    }
}

module.exports = {
    executar,
    executarTransacao
};
