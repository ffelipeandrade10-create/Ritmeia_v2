import { expect, test, type Page } from "@playwright/test";

async function autenticarTeste(page: Page) {
  const userId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const user = {
    id: userId,
    aud: "authenticated",
    role: "authenticated",
    email: "auditoria@example.com",
    app_metadata: {},
    user_metadata: {},
    created_at: "2026-09-27T12:00:00.000Z",
  };
  await page.addInitScript((u) => {
    const encode = (obj: object) =>
      btoa(JSON.stringify(obj)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const expiration = Math.floor(Date.now() / 1000) + 7200;
    const token =
      encode({ alg: "HS256", typ: "JWT" }) +
      "." +
      encode({ sub: u.id, aud: "authenticated", role: "authenticated", exp: expiration }) +
      ".fakesignature";
    localStorage.setItem(
      "sb-example-auth-token",
      JSON.stringify({
        access_token: token,
        refresh_token: "fake-refresh-token",
        token_type: "bearer",
        expires_in: 7200,
        expires_at: expiration,
        user: u,
      }),
    );
  }, user);
  return user;
}

test("cadastro fechado não oferece conta e deixa recuperar senha", async ({ page }) => {
  await page.route("https://example.supabase.co/**", (r) =>
    r.fulfill({ json: { aberto: false, captcha: null } }),
  );
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeEnabled();
  await expect(page.getByText("Criar conta grátis")).toHaveCount(0);
  await page.getByText("Esqueci a senha").click();
  await expect(page.getByText("Enviar link de recuperação")).toBeEnabled();
});
test("criar oficina em 320px exige verificação, valida senhas e pede confirmação", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 750 });
  let cadastro: Record<string, unknown> | undefined;
  await page.route("https://challenges.cloudflare.com/**", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `window.turnstile={render:(el,opts)=>{el.innerHTML="<button type='button'>Validar simulação</button>";el.firstChild.onclick=()=>opts.callback("teste-captcha");return "mock"},remove:()=>{}}`,
    }),
  );
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request();
    if (req.url().includes("/signup")) {
      cadastro = req.postDataJSON();
      return r.fulfill({
        json: { id: "ficticio", aud: "authenticated", email: "oficina@example.com" },
      });
    }
    return r.fulfill({ json: { aberto: true, captcha: "site-key-de-teste" } });
  });
  await page.goto("/login");
  await page.getByText("Criar conta grátis").click();
  await page.getByLabel("Seu nome").fill("Teste");
  await page.getByLabel("Nome da oficina").fill("Oficina QA");
  await page.getByLabel("E-mail", { exact: true }).fill("oficina@example.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-ficticia");
  await page.getByLabel("Repita a senha").fill("incorreta");
  const enviar = page.getByRole("button", { name: "Criar conta", exact: true });
  await expect(enviar).toBeDisabled();
  await page.getByText("Validar simulação").click();
  await enviar.click();
  await expect(page.getByText("As senhas precisam ser iguais.")).toBeVisible();
  expect(cadastro).toBeUndefined();
  await page.getByLabel("Repita a senha").fill("senha-ficticia");
  await enviar.click();
  await expect(page.getByText(/Confira seu e-mail para ativar/)).toBeVisible();
  expect(cadastro?.data).toEqual({ nome: "Teste", oficina: "Oficina QA" });
  expect(cadastro?.gotrue_meta_security).toEqual({ captcha_token: "teste-captcha" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test("a filial escolhida persiste na aba e não mistura clientes", async ({ page }) => {
  const u = await autenticarTeste(page);
  const filial = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  let gravada = false;
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request(),
      rota = new URL(req.url()).pathname.split("/").pop();
    if (rota === "ritmeia_conta")
      return r.fulfill({
        json: {
          oficinas: [
            { id: u.id, nome: "Principal QA" },
            ...(gravada ? [{ id: filial, nome: "Filial QA" }] : []),
          ],
          exclusao: false,
          admin: null,
        },
      });
    if (rota === "ritmeia_nova_oficina") {
      gravada = true;
      return r.fulfill({ json: filial });
    }
    if (rota === "ordens")
      return r.fulfill({
        json: [
          {
            id: "ordem-qa",
            numero: "OS-0001",
            cliente:
              req.headers()["x-ritmeia-oficina"] === filial
                ? "Outro cliente QA"
                : "Primeiro cliente QA",
            tipo_maquina: "Motor",
            criada_em: new Date().toISOString(),
            status: "Recebida",
            itens: [],
            pagamentos: [],
            historico: [],
          },
        ],
      });
    return r.fulfill({ json: [] });
  });
  await page.goto("/");
  await expect(page.getByText("Primeiro cliente QA")).toBeVisible();
  await expect(page.getByRole("button", { name: /Trocar de oficina/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Configurações da conta" }).click();
  await expect(page.getByText("Gerenciar contas")).toHaveCount(0);
  await expect(page.getByText("Criar outra oficina")).toBeHidden();
  await expect(page.getByText("Equipe e convites →")).toBeVisible();
  await page.getByText("Opções avançadas").click();
  await page.getByText("Criar outra oficina").click();
  await page.getByLabel("Nome da nova oficina").fill("Filial QA");
  page.once("dialog", (d) => void d.accept());
  await page.getByText("Criar e abrir").click();
  await expect(page.getByText("Outro cliente QA")).toBeVisible();
  await expect(page.getByText("Primeiro cliente QA")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Outro cliente QA")).toBeVisible();
  await page.getByRole("button", { name: "Trocar de oficina · Filial QA" }).click();
  await expect(page.getByText("Administração do Ritmeia")).toHaveCount(0);
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: /Principal QA/ }).click();
  await expect(page.getByText("Primeiro cliente QA")).toBeVisible();
  await expect(page.getByText("Outro cliente QA")).toHaveCount(0);
});

test("pedido de exclusão suspende a interface e não consulta registros", async ({ page }) => {
  await autenticarTeste(page);
  const leituras: string[] = [];
  await page.route("https://example.supabase.co/**", (r) => {
    const rota = new URL(r.request().url()).pathname;
    if (rota.endsWith("/ritmeia_conta"))
      return r.fulfill({ json: { oficinas: [], exclusao: true, admin: null } });
    if (rota.startsWith("/rest/")) leituras.push(rota);
    return r.fulfill({ json: [] });
  });
  await page.goto("/financeiro");
  await expect(page.getByText(/Conta desativada/)).toBeVisible();
  expect(leituras).toEqual([]);
});
test("cadastro indisponível não simula sucesso e pode ser recarregado", async ({ page }) => {
  let ok = false;
  await page.route("https://example.supabase.co/**", (r) =>
    ok
      ? r.fulfill({ json: { aberto: false, captcha: null } })
      : r.fulfill({ status: 400, json: { message: "indisponível" } }),
  );
  await page.goto("/login");
  await expect(page.getByText("Falha de conexão. Tentar novamente")).toBeVisible();
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeDisabled();
  ok = true;
  await page.getByText("Falha de conexão. Tentar novamente").click();
  await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeEnabled();
});

test("link vencido orienta a recuperação e aviso de privacidade preserva o formulário", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 600 });
  await page.route("https://example.supabase.co/**", (r) =>
    r.fulfill({ json: { aberto: false, captcha: null } }),
  );
  await page.goto("/login#error=access_denied&error_code=otp_expired");
  await expect(page.getByText(/Link inválido ou vencido/)).toBeVisible();
  await expect.poll(() => new URL(page.url()).hash).toBe("");
  const email = page.locator('input[type="email"]');
  await email.fill("teste@example.com");
  await page.getByRole("button", { name: "Privacidade e dados" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(email).toHaveValue("teste@example.com");
});

test("Gestor aceita o convite no celular e entra no balcão sem administrar acessos", async ({
  page,
}) => {
  const u = await autenticarTeste(page);
  const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const codigo = "aaaaaaaa-cccc-4aaa-8aaa-aaaaaaaaaaaa";
  let entrou = false;
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request(),
      rota = req.url().split("?")[0].split("/").pop();
    if (rota === "ritmeia_conta")
      return r.fulfill({
        json: {
          oficinas: [
            { id: u.id, nome: "Pessoal" },
            ...(entrou ? [{ id, nome: "Oficina QA", gestor: true }] : []),
          ],
          exclusao: false,
        },
      });
    if (rota === "ritmeia_entrar_equipe") {
      entrou = req.postDataJSON().p_codigo === codigo;
      return r.fulfill({ json: id });
    }
    if (rota === "ritmeia_atividade" && req.headers()["x-ritmeia-oficina"] === id)
      return r.fulfill({
        json: [
          {
            nome: "João",
            quando: new Date().toISOString(),
            acao: "Pagamento ou estorno",
            recurso: "Ordem",
            registro: "OS-0001",
          },
        ],
      });
    return r.fulfill({ json: [] });
  });
  await page.goto("/equipe");
  await page.getByLabel("Permissão").selectOption("gestor");
  await expect(page.getByLabel("E-mail do Gestor")).toBeVisible();
  await page.getByLabel("Código recebido").fill(codigo);
  await page.getByText("Aceitar convite").click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Oficina QA · Gestor", { exact: true }).first()).toBeVisible();
  await page.goto("/equipe");
  await expect(page.getByText(/Você está como Gestor/)).toBeVisible();
  await expect(page.getByText("Gerar convite")).toHaveCount(0);
  await page.getByText("Atividade da oficina").click();
  await expect(page.getByText(/Pagamento ou estorno/)).toBeVisible();
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await expect(page.getByText("Onde você vai trabalhar?")).toBeVisible();
  await page.getByText("Compartilhada · Gestor").click();
  await expect(page).toHaveURL("/");
});

for (const modo of ["leitura", "gravação"]) {
  test("Gestor escolhe a oficina com " + modo + " bloqueada", async ({ page }) => {
    const u = await autenticarTeste(page);
    const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    await page.addInitScript((m) => {
      const original = Storage.prototype.getItem;
      const salvar = Storage.prototype.setItem;
      Storage.prototype.getItem = function (k) {
        if (this === sessionStorage && m === "leitura")
          throw new DOMException("Bloqueado", "SecurityError");
        return original.call(this, k);
      };
      Storage.prototype.setItem = function (k, v) {
        if (this === sessionStorage && m === "gravação")
          throw new DOMException("Sem espaço", "QuotaExceededError");
        salvar.call(this, k, v);
      };
    }, modo);
    const leituras: string[] = [];
    await page.route("https://example.supabase.co/**", (r) => {
      const req = r.request(),
        rota = req.url().split("?")[0].split("/").pop();
      if (rota === "ritmeia_conta")
        return r.fulfill({
          json: {
            oficinas: [
              { id: u.id, nome: "Pessoal" },
              { id, nome: "Oficina QA", gestor: true },
            ],
            exclusao: false,
          },
        });
      if (rota === "ordens") leituras.push(req.headers()["x-ritmeia-oficina"] || "");
      return r.fulfill({ json: [] });
    });
    await page.goto("/");
    await expect(page.getByText("Onde você vai trabalhar?")).toBeVisible();
    expect(leituras).toHaveLength(0);
    await page.getByText("Compartilhada · Gestor").click();
    await expect(page.getByText(/Sua escolha vale/)).toBeVisible();
    expect(leituras.length).toBeGreaterThan(0);
    expect(leituras.every((x) => x === id)).toBe(true);
  });
}

test("ativação pendente permite reenviar sem senha e exige nova verificação", async ({ page }) => {
  let pedidos = 0;
  await page.route("https://challenges.cloudflare.com/**", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: `window.turnstile={render:(el,opts)=>{el.innerHTML="<button type='button'>Validar simulação</button>";el.firstChild.onclick=()=>opts.callback("token-qa");return "mock"},remove:()=>{}}`,
    }),
  );
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request();
    if (req.url().includes("/token?"))
      return r.fulfill({
        status: 400,
        json: {
          code: "email_not_confirmed",
          error_code: "email_not_confirmed",
          msg: "Email not confirmed",
        },
      });
    if (req.url().includes("/resend")) {
      pedidos++;
      expect(req.postDataJSON()).toEqual({
        code_challenge: null,
        code_challenge_method: null,
        email: "teste@example.com",
        type: "signup",
        gotrue_meta_security: { captcha_token: "token-qa" },
      });
      expect(new URL(req.url()).searchParams.get("redirect_to")).toBe(
        new URL("/login", page.url()).href,
      );
      if (pedidos === 1) return r.fulfill({ status: 400, json: { msg: "erro" } });
      return r.fulfill({ json: {} });
    }
    return r.fulfill({ json: { aberto: true, captcha: "qa" } });
  });
  await page.goto("/login");
  await page.getByText("Não recebi a confirmação").click();
  await page.getByText("Voltar para entrar").click();
  await page.getByLabel("E-mail", { exact: true }).fill("teste@example.com");
  await page.getByLabel("Senha", { exact: true }).fill("senha-teste");
  const validar = page.getByText("Validar simulação");
  await validar.click();
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByLabel("E-mail do cadastro")).toHaveValue("teste@example.com");
  const enviar = page.getByText("Reenviar confirmação", { exact: true });
  await expect(enviar).toBeDisabled();
  await validar.click();
  await enviar.click();
  await expect(page.getByText(/Não foi possível pedir/)).toBeVisible({ timeout: 15000 });
  await validar.click();
  await enviar.click();
  await expect(page.getByText(/Se a conta aguarda/)).toBeVisible();
  await expect(page.getByText(/Reenviar em/)).toBeDisabled();
  await page.getByText("Voltar para entrar").click();
  await expect(page.getByLabel("Senha", { exact: true })).toHaveValue("");
  expect(pedidos).toBe(2);
});
test("administrador confere pendências e confirma suspensão reversível", async ({ page }) => {
  const u = await autenticarTeste(page);
  const alvo = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  let versao = 0;
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request(),
      rota = new URL(req.url()).pathname.split("/").pop();
    if (rota === "ritmeia_conta")
      return r.fulfill({
        json: {
          oficinas: [{ id: u.id, nome: "Oficina QA" }],
          exclusao: false,
          admin: { contas: 1, oficinas: 1, exclusoes: 0, ultimaCopia: "2026-12-21" },
        },
      });
    if (rota === "ritmeia_painel") {
      const { p_acao, p_id, p_versao } = req.postDataJSON();
      if (p_acao !== "listar") {
        expect(p_id).toBe(alvo);
        expect(p_versao).toBe(versao);
        expect(p_acao).toBe(versao === 0 ? "suspender" : "reativar");
        versao++;
      }
      return r.fulfill({
        json: {
          aberto: true,
          versao,
          falhas: 0,
          historico: [],
          usuarios: [
            {
              id: alvo,
              email: "teste@example.org",
              confirmada: false,
              oficinas: [],
              suspensa: versao === 1,
            },
          ],
        },
      });
    }
    return r.fulfill({ json: [] });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Configurações da conta" }).click();
  await page.getByText("Gerenciar contas").click();
  await page.getByText("Aguardando confirmação").click();
  await expect(page.getByText("Reenviar confirmação")).toBeVisible();
  page.once("dialog", (d) => void d.dismiss());
  await page.getByText("Suspender acesso").click();
  expect(versao).toBe(0);
  page.once("dialog", (d) => void d.accept());
  await page.getByText("Suspender acesso").click();
  page.once("dialog", (d) => void d.accept());
  await page.getByText("Reativar acesso").click();
  await expect(page.getByText("Aguardando confirmação")).toBeVisible();
  expect(versao).toBe(2);
});

test("recibo digital no celular, segunda via e histórico", async ({ page }) => {
  const u = await autenticarTeste(page);
  const emitido = new Date().toISOString(),
    chave = "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    registro = { numero: "R-OS-0021-1", valor: 150, emitido, chave };
  const ordem = {
    id: "qa-recibo",
    revisao: 5,
    user_id: u.id,
    cliente: "Cliente fictício",
    numero: "OS-0021",
    tipo_maquina: "Gerador",
    problema: "Privado",
    status: "Pronta",
    criada_em: emitido,
    concluida_em: emitido,
    historico: [],
    itens: [{ id: "i", descricao: "Ajuste", tipo: "Mão de obra", valor: 150 }],
    pagamentos: [{ id: "p", forma: "Pix", valor: 150, data: emitido }],
  };
  await page.setViewportSize({ width: 360, height: 780 });
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request(),
      rota = new URL(req.url()).pathname.split("/").pop();
    if (rota === "ritmeia_conta")
      return r.fulfill({ json: { oficinas: [{ id: u.id, nome: "Oficina QA" }], exclusao: false } });
    if (rota === "ordens")
      return r.fulfill({ json: req.headers()["accept"]?.includes("object") ? ordem : [ordem] });
    if (rota === "perfil_oficina")
      return r.fulfill({
        json: [
          {
            user_id: u.id,
            nome: "Oficina QA",
            cnpj: "",
            logo: "",
            localidade: "São Lourenço",
            revisao: 1,
          },
        ],
      });
    if (rota === "ritmeia_recibo") return r.fulfill({ json: registro });
    if (rota === "ritmeia_recibos")
      return r.fulfill({ json: [{ ...registro, ordem: ordem.id, invalidado: null }] });
    return r.fulfill({ json: [] });
  });
  await page.goto("/ordens");
  await page.getByText("Histórico de recibos").click();
  await page.getByText("Abrir recibo").click();
  await expect(page.getByRole("link", { name: "Verificar recibo" })).toHaveAttribute(
    "href",
    new RegExp(chave),
  );
  await expect(page.getByText(/Emitir NFS-e no portal/)).toBeVisible();
  for (let i = 0; i < 2; i++) {
    const baixou = page.waitForEvent("download");
    await page.getByRole("button", { name: "Baixar PDF", exact: true }).click();
    const arq = await baixou;
    expect(arq.suggestedFilename()).toBe("Recibo-R-OS-0021-1.pdf");
    expect(await arq.failure()).toBeNull();
  }
});
test("consulta do recibo sem login permite conferir a situação após estorno", async ({ page }) => {
  let valido = true;
  await page.route("https://example.supabase.co/**", (r) =>
    r.fulfill({
      json: {
        valido,
        numero: "R-OS-0021-1",
        emissor: "Oficina QA",
        valor: 150,
        emitido: new Date().toISOString(),
      },
    }),
  );
  await page.goto("/login#recibo=cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  await expect(page.getByText("Recibo vigente")).toBeVisible();
  await expect(page.getByText("Oficina QA")).toBeVisible();
  valido = false;
  await page.reload();
  await expect(page.getByText(/Recibo invalidado/)).toBeVisible();
  await expect(page.getByText("Oficina QA")).toHaveCount(0);
});
