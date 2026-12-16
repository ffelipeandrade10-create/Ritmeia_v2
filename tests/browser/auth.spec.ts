import { expect, test } from "@playwright/test";

import { safeNext } from "../../src/lib/safe-next";

test("return paths preserve internal destinations and fall back to home for invalid targets", () => {
  expect(safeNext("/ordens?status=aberta")).toBe("/ordens?status=aberta");
  expect(safeNext("/login")).toBe("/");
  expect(safeNext("https://example.org")).toBe("/");
  expect(safeNext(undefined)).toBe("/");
});

test("anonymous access redirects to login and invalid password shows a safe error", async ({
  page,
}) => {
  await page.route("https://example.supabase.co/**", async (route) => {
    if (route.request().url().includes("/auth/v1/token")) {
      await route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({
          error_code: "invalid_credentials",
          code: "invalid_credentials",
          msg: "Invalid login credentials",
        }),
      });
    } else {
      await route.fulfill({ status: 401, contentType: "application/json", body: "{}" });
    }
  });

  await page.goto("/ordens");
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(page.getByRole("heading", { name: "Ritmeia" })).toBeVisible();

  await page.locator('input[type="email"]').fill("invalido@example.com");
  await page.locator('input[type="password"]').fill("senha-incorreta");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("E-mail ou senha incorretos.");
});

test("the login page fits a phone-sized Chromium viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeVisible();
  const overflowing = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  expect(overflowing).toBe(false);
});

test("Ritmeia stays light even when the device prefers dark mode", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Ritmeia" })).toBeVisible();
  const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(scheme).toContain("light");
  expect(background).not.toBe("rgb(0, 0, 0)");
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

test("login shows a connection error and allows another attempt", async ({ page }) => {
  await page.route("https://example.supabase.co/**", (route) =>
    route.abort("internetdisconnected"),
  );
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("teste@example.com");
  await page.getByLabel("Senha").fill("senha-teste");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Confira sua conexão");
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeEnabled();
  await expect(page.getByRole("button", { name: /Criar agora/ })).toHaveCount(0);
  await page.getByText("Esqueci a senha").click();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("solicita recuperação por e-mail sem enviar mensagens externas", async ({ page }) => {
  let solicitado = false;
  await page.route("https://example.supabase.co/**", (route) => {
    solicitado = route.request().url().includes("/auth/v1/recover");
    return route.fulfill({ json: {} });
  });
  await page.goto("/login");
  await page.getByText("Esqueci a senha").click();
  await page.getByLabel("E-mail cadastrado").fill("exemplo@example.com");
  await page.getByText("Enviar link de recuperação").click();
  await expect(page.getByText(/Se o e-mail estiver cadastrado/)).toBeVisible();
  expect(solicitado).toBe(true);
});

for (const tipo of ["recovery", "invite"]) {
  test("retorno simulado permite confirmar a nova senha · " + tipo, async ({ page }) => {
    const pessoa = {
      id: "00000000-0000-4000-8000-000000000004",
      email: "ficticio@example.com",
      aud: "authenticated",
      app_metadata: {},
      user_metadata: {},
    };
    let atualizacoes = 0;
    await page.route("https://example.supabase.co/**", (r) => {
      if (r.request().url().includes("/auth/v1/user")) {
        if (r.request().method() === "PUT") atualizacoes++;
        return r.fulfill({ json: pessoa });
      }
      return r.fulfill({ json: [] });
    });
    await page.goto(
      `/login#type=${tipo}&access_token=mock-only&refresh_token=mock-only&expires_in=3600&token_type=bearer`,
    );
    await expect(page.getByRole("heading", { name: "Criar nova senha" })).toBeVisible();
    await page.getByLabel("Nova senha", { exact: true }).fill("teste-ficticio");
    await page.getByLabel("Repita a nova senha").fill("diferente");
    await page.getByText("Salvar nova senha").click();
    await expect(page.getByText("As senhas precisam ser iguais.")).toBeVisible();
    expect(atualizacoes).toBe(0);
    await page.getByLabel("Repita a nova senha").fill("teste-ficticio");
    await page.getByText("Salvar nova senha").click();
    await expect(page).toHaveURL("http://127.0.0.1:4188/");
    expect(atualizacoes).toBe(1);
  });
}
