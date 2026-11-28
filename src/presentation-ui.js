(() => {
  "use strict";
  const button = document.getElementById("fullscreen-toggle");
  const shell = document.querySelector(".game-shell");
  if (!button || !shell) return;
  const label = button.querySelector("span");
  let resizeFrame = 0;

  const syncFullscreenLayout = () => {
    const active = document.fullscreenElement === shell;
    shell.classList.toggle("is-fullscreen", active);
    button.setAttribute("aria-label", active ? "Sair da tela cheia" : "Ativar tela cheia");
    if (label) label.textContent = active ? "Sair da tela cheia" : "Tela cheia";

    // Phaser usa Scale.RESIZE; o redimensionamento do contêiner dispara
    // a atualização do canvas. O frame seguinte evita medir antes do CSS.
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
  };

  button.addEventListener("click", async () => {
    try {
      if (document.fullscreenElement === shell) {
        await document.exitFullscreen();
        return;
      }
      if (document.fullscreenElement) await document.exitFullscreen();
      if (typeof shell.requestFullscreen === "function") {
        await shell.requestFullscreen();
      } else {
        if (label) label.textContent = "Tela cheia não suportada";
        button.setAttribute("aria-label", "Tela cheia não suportada neste navegador");
      }
    } catch (error) {
      console.warn("[Aetheria] Não foi possível ativar tela cheia:", error);
      if (label) label.textContent = "Use o menu do navegador";
    }
  });

  document.addEventListener("fullscreenchange", syncFullscreenLayout);
  document.addEventListener("fullscreenerror", () => {
    if (label) label.textContent = "Tela cheia indisponível";
  });
  window.addEventListener("resize", () => {
    if (document.fullscreenElement === shell) syncFullscreenLayout();
  });
  syncFullscreenLayout();
})();