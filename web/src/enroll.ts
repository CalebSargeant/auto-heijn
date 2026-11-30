import "./app.css";

import { call, type Ceremony } from "./api";
import { registrationJSON } from "./credential";

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`missing #${id}`);
  return found;
}

const go = element("go") as HTMLButtonElement;
const status = element("status");

go.addEventListener("click", () => {
  void (async () => {
    go.disabled = true;
    status.textContent = "Waiting for your phone...";
    try {
      const { challenge_id, options } = await call<Ceremony<PublicKeyCredentialCreationOptionsJSON>>(
        "POST",
        "/api/auth/enroll/options",
      );
      const credential = await navigator.credentials.create({
        publicKey: PublicKeyCredential.parseCreationOptionsFromJSON(options),
      });
      if (!credential) throw new Error("no credential");
      await call("POST", "/api/auth/register", { challenge_id, credential: registrationJSON(credential) });
      status.textContent = "Passkey saved. Opening the app...";
      location.assign("/");
    } catch (error) {
      go.disabled = false;
      // The detail is what someone can read back to us from the phone.
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      const cancelled = error instanceof DOMException && error.name === "NotAllowedError";
      status.textContent = `${cancelled ? "No passkey was created. Try again when you are ready." : "That did not work. Reload this page and try again."} (${detail})`;
    }
  })();
});
