import { useEffect, useState, type FormEvent } from "react";

import { ApiError, blank, call, payload, type Ceremony, type Draft, type Recipe } from "./api";
import { assertionJSON } from "./credential";

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Runs the passkey ceremony in the page, so it works inside the installed app. */
async function signIn(): Promise<string> {
  const { challenge_id, options } = await call<Ceremony<PublicKeyCredentialRequestOptionsJSON>>(
    "POST",
    "/api/auth/login/options",
  );
  const credential = await navigator.credentials.get({
    publicKey: PublicKeyCredential.parseRequestOptionsFromJSON(options),
  });
  if (!credential) throw new Error("no passkey chosen");
  const { email } = await call<{ email: string }>("POST", "/api/auth/login/verify", {
    challenge_id,
    credential: assertionJSON(credential),
  });
  return email;
}

export function App() {
  const [who, setWho] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    call<{ email: string }>("GET", "/api/auth/me").then(
      ({ email }) => setWho(email),
      (e: unknown) => {
        setWho(null);
        if (!(e instanceof ApiError && e.status === 401)) setError(message(e));
      },
    );
  }, []);

  if (who === undefined) {
    return (
      <main className="page">
        <p className="muted">Loading...</p>
      </main>
    );
  }
  if (who === null) return <SignIn error={error} onSignedIn={setWho} />;
  return <Book onSignedOut={() => setWho(null)} />;
}

function SignIn({ error, onSignedIn }: { error: string; onSignedIn: (email: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(error);

  function go() {
    setBusy(true);
    setProblem("");
    signIn().then(onSignedIn, (e: unknown) => {
      setBusy(false);
      const cancelled = e instanceof DOMException && e.name === "NotAllowedError";
      setProblem(cancelled ? "No passkey was used. Try again when you are ready." : message(e));
    });
  }

  return (
    <main className="page narrow">
      <h1>Recipes</h1>
      <p>The weekly meal plan builds on these first, the ones it used longest ago before the rest.</p>
      <button className="primary" type="button" disabled={busy} onClick={go}>
        Sign in with passkey
      </button>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      <p className="muted">
        First time on this phone? Open this site in Safari and <a href="/enroll">add a passkey</a>.
      </p>
    </main>
  );
}

function Book({ onSignedOut }: { onSignedOut: () => void }) {
  const [recipes, setRecipes] = useState<Recipe[] | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [error, setError] = useState("");

  function fail(e: unknown) {
    if (e instanceof ApiError && e.status === 401) onSignedOut();
    else setError(message(e));
  }

  function load() {
    call<Recipe[]>("GET", "/api/recipes").then(
      (got) => setRecipes([...got].sort((a, b) => a.name.localeCompare(b.name))),
      fail,
    );
  }

  useEffect(load, []);

  function signOut() {
    call("POST", "/api/auth/logout").then(onSignedOut, fail);
  }

  if (editing) {
    return (
      <Editor
        draft={editing}
        onFail={fail}
        onDone={(changed) => {
          setEditing(null);
          if (changed) load();
        }}
      />
    );
  }
  return (
    <main className="page">
      <header className="bar">
        <h1>Recipes</h1>
        <button className="primary" type="button" onClick={() => setEditing(blank())}>
          Add
        </button>
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {recipes === null ? (
        <p className="muted">Loading...</p>
      ) : recipes.length === 0 ? (
        <p className="muted">No recipes yet. Add the ones you like to cook, and the weekly meal plan uses them first.</p>
      ) : (
        <ul className="list">
          {recipes.map((recipe) => (
            <li key={recipe.id}>
              <button className="row" type="button" onClick={() => setEditing(recipe)}>
                <span className="name">{recipe.name}</span>
                <span className="muted">
                  Serves {recipe.servings}, {recipe.used ? `last planned the week of ${recipe.used}` : "not planned yet"}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button className="link" type="button" onClick={signOut}>
        Sign out
      </button>
    </main>
  );
}

function Editor({
  draft,
  onDone,
  onFail,
}: {
  draft: Draft;
  onDone: (changed: boolean) => void;
  onFail: (error: unknown) => void;
}) {
  const [form, setForm] = useState<Draft>(draft);
  const [busy, setBusy] = useState(false);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setForm((old) => ({ ...old, [key]: value }));
  }

  function setIngredient(n: number, field: "item" | "amount", value: string) {
    set(
      "ingredients",
      form.ingredients.map((ingredient, i) => (i === n ? { ...ingredient, [field]: value } : ingredient)),
    );
  }

  function run(work: Promise<unknown>) {
    setBusy(true);
    work.then(
      () => onDone(true),
      (e: unknown) => {
        setBusy(false);
        onFail(e);
      },
    );
  }

  function save(event: FormEvent) {
    event.preventDefault();
    run(form.id ? call("PUT", `/api/recipes/${form.id}`, payload(form)) : call("POST", "/api/recipes", payload(form)));
  }

  function remove() {
    if (form.id && confirm(`Delete ${form.name}?`)) run(call("DELETE", `/api/recipes/${form.id}`));
  }

  return (
    <main className="page">
      <form onSubmit={save}>
        <header className="bar">
          <h1>{form.id ? "Edit recipe" : "New recipe"}</h1>
        </header>
        <label>
          Name
          <input required maxLength={120} value={form.name} onChange={(e) => set("name", e.target.value)} />
        </label>
        <label>
          Servings
          <input
            type="number"
            inputMode="numeric"
            required
            min={1}
            max={20}
            value={form.servings}
            onChange={(e) => set("servings", Number(e.target.value))}
          />
        </label>
        <fieldset>
          <legend>Ingredients</legend>
          <p className="muted">Name each one the way you would search for it at AH, in Dutch if you can.</p>
          {form.ingredients.map((ingredient, n) => (
            <div className="ingredient" key={n}>
              <input
                aria-label="Ingredient"
                placeholder="kipdijfilet"
                maxLength={100}
                value={ingredient.item}
                onChange={(e) => setIngredient(n, "item", e.target.value)}
              />
              <input
                aria-label="Amount"
                placeholder="500 g"
                maxLength={40}
                value={ingredient.amount}
                onChange={(e) => setIngredient(n, "amount", e.target.value)}
              />
              <button
                className="icon"
                type="button"
                aria-label="Remove ingredient"
                onClick={() => set("ingredients", form.ingredients.filter((_, i) => i !== n))}
              >
                ×
              </button>
            </div>
          ))}
          <button
            className="link"
            type="button"
            onClick={() => set("ingredients", [...form.ingredients, { item: "", amount: "" }])}
          >
            Add ingredient
          </button>
        </fieldset>
        <label>
          Steps
          <textarea rows={8} maxLength={8000} value={form.steps} onChange={(e) => set("steps", e.target.value)} />
        </label>
        <label>
          Or a link to the recipe
          <input
            type="url"
            inputMode="url"
            placeholder="https://"
            maxLength={500}
            value={form.source}
            onChange={(e) => set("source", e.target.value)}
          />
        </label>
        <div className="actions">
          <button className="primary" type="submit" disabled={busy}>
            Save
          </button>
          <button type="button" disabled={busy} onClick={() => onDone(false)}>
            Cancel
          </button>
          {form.id && (
            <button className="danger" type="button" disabled={busy} onClick={remove}>
              Delete
            </button>
          )}
        </div>
      </form>
    </main>
  );
}
