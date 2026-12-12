/** Preserve the static navigation and instructions if an entry fails to load. */
export async function loadExperiment(load: () => Promise<unknown>): Promise<void> {
  try {
    await load();
  } catch (error) {
    console.error('Game could not load.', error);
    const container = document.getElementById('experiment-root');
    if (!container) return;
    const message = document.createElement('p');
    message.className = 'pg-loading';
    message.setAttribute('role', 'alert');
    message.textContent = 'This game could not load. Reload to try again, or return to the game library.';
    const button = document.createElement('button');
    button.textContent = 'Reload game';
    button.addEventListener('click', () => window.location.reload());
    container.replaceChildren(message, button);
  }
}
