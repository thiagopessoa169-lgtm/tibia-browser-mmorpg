(() => {
  "use strict";
  const button = document.getElementById("fullscreen-toggle");
  if (!button) return;
  const shell = document.querySelector(".game-shell");
  const label = button.querySelector("span");
  const update = () => {
    const active = document.fullscreenElement === shell;
    button.setAttribute("aria-label", active ? "Sair da tela cheia" : "Ativar tela cheia");
    if (label) label.textContent = active ? "Sair da tela cheia" : "Tela cheia";
  };
  button.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (shell?.requestFullscreen) {
        await shell.requestFullscreen();
      } else {
        if (label) label.textContent = "Tela cheia indisponível";
        button.setAttribute("aria-label", "Tela cheia indisponível neste navegador");
      }
    } catch (error) {
      console.warn("[Aetheria] Tela cheia indisponível:", error);
      if (label) label.textContent = "Use o menu do navegador";
    }
  });
  document.addEventListener("fullscreenchange", update);
  document.addEventListener("fullscreenerror", () => {
    if (label) label.textContent = "Tela cheia indisponível";
  });
  update();
})();