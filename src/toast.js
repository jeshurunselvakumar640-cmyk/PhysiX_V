let hideTimer = null;
let notificationGeneration = 0;

function dismissToast(generation) {
  if (generation !== notificationGeneration) return;

  notificationGeneration += 1;
  if (hideTimer !== null) {
    clearTimeout(hideTimer);
    hideTimer = null;
  }

  document.getElementById("toast")?.classList.add("hidden");
}

export function showToast(message) {
  const toast = document.getElementById("toast");
  const messageEl = document.getElementById("toast-message");

  if (!toast || !messageEl) {
    console.log("[Toast]", message);
    return;
  }

  if (hideTimer !== null) clearTimeout(hideTimer);
  const generation = ++notificationGeneration;

  messageEl.textContent = String(message ?? "");
  toast.classList.remove("hidden");

  const closeButton = document.getElementById("toast-close");
  if (closeButton && closeButton.dataset.toastDismissBound !== "true") {
    closeButton.dataset.toastDismissBound = "true";
    closeButton.addEventListener("click", () => dismissToast(notificationGeneration));
  }

  hideTimer = setTimeout(() => dismissToast(generation), 2000);
}
