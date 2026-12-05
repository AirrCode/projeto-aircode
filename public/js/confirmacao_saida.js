(function () {
    var modal = document.getElementById("modal_confirmacao_saida");
    var destinoSaida = "index.html";
    var limparSessao = false;

    document.addEventListener("click", function (evento) {
        var acionador = evento.target.closest("[data-confirmar-saida]");
        if (!acionador) {
            return;
        }

        evento.preventDefault();
        destinoSaida = acionador.getAttribute("data-destino-saida") || acionador.href || "index.html";
        limparSessao = acionador.getAttribute("data-limpar-sessao") === "true";
        modal.showModal();
    });

    document.querySelector("[data-cancelar-saida]").addEventListener("click", function () {
        modal.close();
    });

    document.querySelector("[data-confirmar-saida-modal]").addEventListener("click", function () {
        modal.close();
        if (limparSessao) {
            sessionStorage.clear();
        }
        window.location.href = destinoSaida;
    });

    modal.addEventListener("click", function (evento) {
        if (evento.target === modal) {
            modal.close();
        }
    });
})();
