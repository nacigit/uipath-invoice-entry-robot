// Simulates failures of the system. Chosen in the address, for example ?mode=slow
const MODES = ["normal", "slow", "unavailable", "flaky", "lost-response"];
const SLOW_MS = 5000;
const FLAKY_KEY = "invoice-desk.flaky-failed";

const requested = new URLSearchParams(location.search).get("mode") ?? "normal";
export const mode = MODES.includes(requested) ? requested : "normal";

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Resolves to false when the page must behave as if the system were down.
export async function isAvailable() {
  if (mode === "slow") await wait(SLOW_MS);
  if (mode === "unavailable") return false;
  if (mode === "flaky") {
    const alreadyFailed = sessionStorage.getItem(FLAKY_KEY) === "yes";
    sessionStorage.setItem(FLAKY_KEY, alreadyFailed ? "no" : "yes");
    return alreadyFailed;
  }
  return true;
}

// Resolves to false when the invoice was saved but the answer never arrives.
export async function answerArrives() {
  if (mode === "slow") await wait(SLOW_MS);
  return mode !== "lost-response";
}
