let registrationPromise;

export function getWorkerRegistration() {
  if (!window.isSecureContext || !navigator.serviceWorker) return null;
  registrationPromise ??= navigator.serviceWorker
    .register(import.meta.env.BASE_URL + 'sw.js', { updateViaCache: 'none' })
    .catch(error => {
      registrationPromise = null;
      throw error;
    });
  return registrationPromise;
}

export function registerWorker() {
  return getWorkerRegistration()?.then(() => navigator.serviceWorker.ready) ?? null;
}

export async function activateUpdate() {
  const registration = await getWorkerRegistration()?.catch(() => null);
  const waiting = registration?.waiting;
  if (waiting) {
    await new Promise((resolve, reject) => {
      const workers = navigator.serviceWorker;
      const timeout = window.setTimeout(() => {
        workers.removeEventListener('controllerchange', onControllerChange);
        reject(new Error('Service worker activation timed out'));
      }, 10_000);
      function onControllerChange() {
        window.clearTimeout(timeout);
        workers.removeEventListener('controllerchange', onControllerChange);
        resolve();
      }
      workers.addEventListener('controllerchange', onControllerChange);
      waiting.postMessage({ type: 'revendi-apply-update' });
    });
  }
  window.location.reload();
}
