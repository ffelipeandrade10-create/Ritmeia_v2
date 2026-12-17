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

test("an authenticated user can create an OS and reopen it in a mobile viewport", async ({
  page,
}) => {
  const user = await autenticarTeste(page);
  const userId = user.id;
  let entrada: Record<string, unknown> | null = null;
  let saved: Record<string, unknown> | null = null;
  let savedClient: Record<string, unknown> | null = null;
  let savedEquipment: Record<string, unknown> | null = null;
  let fiscalDraft: Record<string, unknown> | null = null;
  let charge: Record<string, unknown> | null = null;
  let dataReads = 0;
  let ordensCriadas = 0;
  let falhouFoto = false;
  let falhouMaquina = false;
  const idsClientes: string[] = [];
  await page.route("**/api/nfse/status", (r) =>
    r.fulfill({
      json: {
        enabled: true,
        ready: false,
        ambiente: "homologacao",
        provider: "nacional",
        missing: [],
        invalid: [],
      },
    }),
  );

  await page.route("https://example.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/rest/v1/entrada_comprovantes") {
      if (route.request().method() === "POST") {
        if (!falhouFoto) {
          falhouFoto = true;
          await route.fulfill({ status: 400, json: { message: "Erro de teste" } });
          return;
        }
        entrada = route.request().postDataJSON();
        await route.fulfill({ status: 201, body: "" });
      } else await route.fulfill({ json: entrada ? [entrada] : [] });
    } else if (url.pathname === "/rest/v1/clientes") {
      if (route.request().method() === "POST") {
        const posted = JSON.parse(route.request().postData() ?? "{}");
        idsClientes.push(posted.id);
        savedClient = {
          telefone: null,
          documento: null,
          email: null,
          cep: null,
          logradouro: null,
          numero: null,
          complemento: null,
          bairro: null,
          cidade: null,
          uf: null,
          observacoes: null,
          ...posted,
          user_id: userId,
          criado_em: "2026-09-28T12:00:00.000Z",
          atualizado_em: "2026-09-28T12:00:00.000Z",
        };
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify(savedClient),
        });
      } else {
        dataReads += 1;
        const single = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(single ? savedClient : savedClient ? [savedClient] : []),
        });
      }
    } else if (url.pathname === "/rest/v1/equipamentos") {
      if (route.request().method() === "PATCH") {
        await route.fulfill({ status: 400, json: { message: "Erro de teste" } });
        return;
      }
      if (route.request().method() === "POST") {
        const posted = JSON.parse(route.request().postData() ?? "{}");
        if (!falhouMaquina) {
          falhouMaquina = true;
          await route.fulfill({ status: 400, json: { message: "Erro de teste" } });
          return;
        }
        savedEquipment = {
          marca: null,
          modelo: null,
          serie: null,
          apelido: null,
          observacoes: null,
          ...posted,
          user_id: userId,
          criado_em: "2026-09-28T12:01:00.000Z",
          atualizado_em: "2026-09-28T12:01:00.000Z",
        };
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify(savedEquipment),
        });
      } else {
        const single = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(single ? savedEquipment : savedEquipment ? [savedEquipment] : []),
        });
      }
    } else if (url.pathname === "/rest/v1/ordens") {
      if (route.request().method() === "POST") {
        const posted = JSON.parse(route.request().postData() ?? "{}");
        ordensCriadas++;
        saved = {
          telefone: null,
          marca: null,
          modelo: null,
          serie: null,
          observacoes: null,
          prazo: null,
          concluida_em: null,
          entregue_em: null,
          ...posted,
          user_id: userId,
          numero: "OS-0001",
          revisao: 0,
        };
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify(saved),
        });
      } else if (route.request().method() === "PATCH") {
        saved = {
          ...saved,
          ...JSON.parse(route.request().postData() ?? "{}"),
          revisao: Number(saved?.revisao ?? 0) + 1,
        };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(saved),
        });
      } else {
        const single = (route.request().headers()["accept"] ?? "").includes("vnd.pgrst.object");
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(single ? saved : saved ? [saved] : []),
        });
      }
    } else if (url.pathname === "/rest/v1/documentos_fiscais") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(fiscalDraft ? [fiscalDraft] : []),
      });
    } else if (url.pathname === "/rest/v1/rpc/ritmeia_preparar_nfse") {
      const input = JSON.parse(route.request().postData() ?? "{}");
      fiscalDraft = {
        id: input.p_documento_id,
        user_id: userId,
        ordem_id: input.p_ordem,
        cliente_id: savedClient?.id,
        status: "rascunho",
        ambiente: "homologacao",
        provedor: "nao_configurado",
        valor_servicos: 100,
        valor_pecas: 0,
        valor_total_ordem: 100,
        ordem_revisao: Number(saved?.revisao ?? 0),
        tomador: { nome: "Cliente de teste" },
        servico: { numero_os: "OS-0001" },
        numero_nfse: null,
        codigo_verificacao: null,
        protocolo: null,
        xml_url: null,
        pdf_url: null,
        erro_codigo: null,
        erro_mensagem: null,
        criado_em: "2026-09-29T01:00:00.000Z",
        atualizado_em: "2026-09-29T01:00:00.000Z",
        emitido_em: null,
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(fiscalDraft),
      });
    } else if (url.pathname === "/rest/v1/cobrancas") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(charge ? [charge] : []),
      });
    } else if (url.pathname === "/rest/v1/rpc/oficinia_criar_cobranca") {
      const input = JSON.parse(route.request().postData() ?? "{}");
      charge = {
        id: input.p_id,
        user_id: userId,
        ordem_id: input.p_ordem,
        valor: input.p_valor,
        forma: input.p_forma,
        status: "aguardando",
        criada_em: "2026-09-27T12:10:00.000Z",
        informada_em: null,
        confirmada_em: null,
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(charge),
      });
    } else if (url.pathname === "/rest/v1/rpc/oficinia_marcar_cobranca") {
      charge = { ...charge, status: "informado", informada_em: "2026-09-27T12:11:00.000Z" };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(charge),
      });
    } else if (url.pathname === "/rest/v1/rpc/oficinia_confirmar_cobranca") {
      charge = { ...charge, status: "confirmado", confirmada_em: "2026-09-27T12:12:00.000Z" };
      saved = {
        ...saved,
        revisao: Number(saved?.revisao ?? 0) + 1,
        pagamentos: [
          ...((saved?.pagamentos as unknown[]) ?? []),
          { id: charge.id, valor: charge.valor, forma: charge.forma, data: charge.confirmada_em },
        ],
      };
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(charge),
      });
    } else if (url.pathname === "/auth/v1/user") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(user),
      });
    } else {
      await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
    }
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(page.getByText("Nenhuma máquina na oficina no momento.")).toBeVisible();

  await page.getByRole("link", { name: "Nova entrada" }).first().click();
  await page.locator('input[placeholder="Ex.: João Pereira"]').fill("Teste anterior");
  await page.getByLabel("Tipo de máquina *").selectOption("Motosserra");
  await page.locator('textarea[placeholder="O que o cliente relatou"]').fill("Motor não liga");
  await page.getByText("Fotos e acessórios", { exact: true }).click();
  await page.getByLabel("Acessórios entregues").fill("Lâmina e cinto");
  await page.getByLabel("Fotos da entrada").setInputFiles({
    name: "teste.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAABQAAAAUCAIAAAAC64paAAAAHUlEQVR4nGP0ymliIBcwka1zVPOo5lHNo5qpohkAMKYBYDdIrEgAAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await expect(page.getByAltText("Foto selecionada 1")).toBeVisible();
  await page.goto("/ordens");
  await page.goto("/nova");
  await expect(page.getByLabel("Acessórios entregues")).toHaveValue("Lâmina e cinto");
  await expect(page.getByAltText("Foto selecionada 1")).toBeVisible();
  await page.getByRole("button", { name: "Salvar entrada" }).click();
  await expect(page.getByText("Não foi possível salvar a máquina.")).toBeVisible();
  await page.getByLabel("Nome do cliente").fill("Cliente de teste");
  await page.getByLabel("Tipo de máquina").selectOption("Motosserra");
  await page.getByRole("button", { name: "Salvar entrada" }).click();
  await expect(page.getByLabel("Problema relatado")).toBeDisabled();
  await page.getByRole("button", { name: "Salvar fotos e acessórios" }).click();
  await expect.poll(() => ordensCriadas).toBe(1);
  expect(new Set(idsClientes).size).toBe(2);

  await expect(page).toHaveURL(/\/ordem\//);
  await expect(page.getByText("OS-0001").first()).toBeVisible();
  await expect(page.getByText("Cliente de teste").first()).toBeVisible();
  await expect(page.locator("#comprovante-entrada")).toContainText("Lâmina e cinto");
  await expect(page.getByAltText("Foto de entrada 1")).toBeVisible();
  for (const width of [320, 390, 768, 1024, 1365, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await expect(page.getByRole("button", { name: "Iniciar diagnóstico" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const pos = await page.evaluate(() =>
      ["andamento", "itens", "documentos"].map((id) => {
        const box = document.getElementById(id)!.getBoundingClientRect();
        return { x: box.left, y: box.top };
      }),
    );
    expect(pos[0]!.y).toBeLessThan(pos[2]!.y);
    if (width >= 1280) expect(pos[1]!.x).toBeGreaterThan(pos[0]!.x);
    else expect(pos[1]!.y).toBeGreaterThan(pos[0]!.y);
  }
  for (const width of [390, 1365]) {
    await page.setViewportSize({ width, height: 844 });
    await page.emulateMedia({ media: "print" });
    await expect(page.getByText("Comprovante de entrada — Ritmeia", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Imprimir comprovante de entrada" }),
    ).toBeHidden();
    await page.emulateMedia({ media: "screen" });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(saved).not.toBeNull();
  expect(savedClient).not.toBeNull();
  expect(savedEquipment).not.toBeNull();
  expect(saved?.cliente_id).toBe(savedClient?.id);
  expect(saved?.equipamento_id).toBe(savedEquipment?.id);
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  // Real browser interaction; Supabase responses are controlled by this test.
  const itens = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Peças e mão de obra" }) });
  await itens.locator('input[placeholder="Descrição"]').fill("Reparo");
  await itens.getByLabel("Tipo de item").selectOption("Mão de obra");
  await itens.locator('input[placeholder="Valor R$"]').fill("1.250");
  await expect(itens).toContainText("R$ 1.250,00");
  await itens.locator('input[placeholder="Valor R$"]').fill("100");
  await itens.getByRole("button", { name: "Adicionar item" }).click();
  await expect(itens).toContainText("R$ 100,00");

  await page.getByText("Nota fiscal de serviço (NFS-e)", { exact: true }).click();
  const fiscal = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "NFS-e" }) });
  await fiscal.getByRole("button", { name: "Preparar NFS-e" }).click();
  await expect(fiscal).toContainText("Rascunho fiscal preparado");
  await expect(fiscal).toContainText("Serviços: R$ 100,00");
  await expect(fiscal).toContainText("Peças separadas: R$ 0,00");
  await expect(fiscal).toContainText("Homologação");
  await expect(fiscal.getByRole("button", { name: /Emitir NFS-e/ })).toBeDisabled();

  await page.getByRole("button", { name: /Preencher saldo de/ }).click();
  await expect(page.getByLabel("Recebido (R$)", { exact: true })).toHaveValue("100,00");
  await itens.locator('input[placeholder="Descrição"]').fill("Ajuste de cadastro fiscal");
  await itens.getByLabel("Tipo de item").selectOption("Mão de obra");
  await itens.locator('input[placeholder="Valor R$"]').fill("0");
  await itens.getByRole("button", { name: "Adicionar item" }).click();
  await expect(fiscal).toContainText("A OS mudou depois que este rascunho foi preparado.");
  await fiscal.getByRole("button", { name: "Atualizar rascunho fiscal" }).click();
  await expect(fiscal).not.toContainText("A OS mudou depois que este rascunho foi preparado.");

  const cobrancas = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Receber pagamento" }) });
  await cobrancas.getByText("Pedir pagamento pelo WhatsApp").click();
  await cobrancas.getByRole("textbox", { name: "Valor da cobrança" }).fill("60");
  await cobrancas.getByRole("button", { name: "Preparar cobrança" }).click();
  await expect(cobrancas.getByRole("button", { name: "Cliente avisou que pagou" })).toBeVisible();
  const compartilhar = cobrancas.getByRole("link", { name: "Abrir no WhatsApp" });
  const destino = new URL((await compartilhar.getAttribute("href"))!);
  expect(destino.origin).toBe("https://wa.me");
  expect(destino.searchParams.get("text")).toContain("OS-0001");
  await cobrancas.getByRole("button", { name: "Cliente avisou que pagou" }).click();
  await expect(cobrancas).toContainText("Cliente informou");
  await expect(itens).toContainText("R$ 100,00");
  await expect(itens).toContainText("R$ 0,00");

  page.once("dialog", (dialog) => void dialog.accept());
  await cobrancas.getByRole("button", { name: "Confirmar após conferir" }).click();
  await expect(cobrancas).toContainText("Confirmado manualmente");
  await expect(itens).toContainText("R$ 60,00");
  await expect(itens).toContainText("R$ 40,00");

  const lixeira = itens.getByRole("button", { name: "Remover Ajuste de cadastro fiscal" });
  page.once("dialog", (d) => void d.dismiss());
  await lixeira.click();
  await expect(lixeira).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await lixeira.click();
  await expect(page.getByText(/Item removido: Ajuste de cadastro fiscal/)).toBeVisible();
  await expect(lixeira).toHaveCount(0);
  await itens.getByText("Já enviei: aguardar resposta").click();
  page.once("dialog", (d) => void d.accept());
  await itens.getByText("Cliente aprovou o orçamento").click();
  await page.getByText("Marcar como pronta").click();
  const entregar = page.getByRole("button", { name: "Entregar máquina" });
  await expect(entregar).toBeVisible();
  const conclusao = saved?.concluida_em;
  expect(conclusao).toBeTruthy();
  let pergunta = "";
  page.once("dialog", (d) => {
    pergunta = d.message();
    void d.dismiss();
  });
  await entregar.click();
  expect(pergunta).toMatch(/40,00/);
  await expect(entregar).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await entregar.click();
  page.once("dialog", (d) => void d.accept());
  await page.getByText("Desfazer entrega").click();
  await expect(entregar).toBeVisible();
  expect(saved?.concluida_em).toBe(conclusao);
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const texto = page.getByLabel("Problema relatado");
  await texto.fill("Texto ainda em edição");
  if (saved) {
    saved.revisao = Number(saved.revisao) + 1;
    saved.problema = "Atualizado em outro aparelho";
  }
  await page.getByText("Salvar alterações").click();
  await expect(page.getByText(/A ordem mudou depois/)).toBeVisible();
  expect(saved?.problema).toBe("Atualizado em outro aparelho");
  await expect(texto).toHaveValue("Texto ainda em edição");
  await page.getByRole("link", { name: "Financeiro" }).first().click();
  await expect(page.getByText("Recebido no mês")).toBeVisible();
  await expect(page.getByText("R$ 60,00").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  await page.getByRole("link", { name: "Agenda" }).first().click();
  await expect(page.getByRole("heading", { name: "Agenda" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  await page.getByRole("link", { name: "Clientes" }).first().click();
  await expect(page.getByRole("heading", { name: "Clientes" })).toBeVisible();
  await expect(page.getByText("Cliente de teste").first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  await page.getByRole("link", { name: "Cliente de teste" }).first().click();
  await expect(page.getByRole("heading", { name: "Cliente de teste" })).toBeVisible();
  await expect(page.getByText("Motosserra").first()).toBeVisible();
  await expect(page.getByText("OS-0001").first()).toBeVisible();

  await page.getByRole("button", { name: "Editar", exact: true }).click();
  const apelido = page.getByLabel("Apelido da máquina");
  await apelido.fill("Modelo em edição");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Salvar máquina" }).click();
  await expect(page.getByRole("button", { name: "Salvar máquina" })).toBeEnabled();
  await expect(apelido).toHaveValue("Modelo em edição");
  await page.getByRole("link", { name: "Nova entrada para este cliente" }).click();
  await expect(page.getByText("Cadastro salvo")).toBeVisible();
  await page.locator('input[placeholder="Ex.: João Pereira"]').fill("Cliente de");
  await page.getByRole("button", { name: /Cliente de teste/ }).click();
  await expect(page.getByText("Cadastro salvo")).toBeVisible();
  await page.getByLabel("Máquina já cadastrada").selectOption(String(savedEquipment?.id ?? ""));
  await expect(page.getByLabel("Tipo de máquina *")).toHaveValue("Motosserra");
  await expect(page.getByText("Dados preenchidos a partir da máquina salva")).toBeVisible();

  await page.getByRole("link", { name: "Ordens" }).first().click();
  await expect(page.getByRole("heading", { name: "Ordens de serviço" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  await page.setViewportSize({ width: 1365, height: 900 });
  await page.goto("/");
  await expect(page.getByLabel("Menu principal")).toBeVisible();
  await expect(page.getByLabel("Ritmeia — ir para o início")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);

  const readsBeforeResume = dataReads;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect.poll(() => dataReads).toBeGreaterThan(readsBeforeResume);
});

test("busca de balcão e acesso aos saldos além dos 30 primeiros", async ({ page }) => {
  const { id: owner } = await autenticarTeste(page);
  const ordens = Array.from({ length: 31 }, (_, i) => ({
    id: "ordem-" + i,
    user_id: owner,
    cliente: i === 30 ? "José Alves" : "Oficina " + i,
    numero: "OS-" + i,
    tipo_maquina: "Roçadeira",
    problema: "Falha ao ligar",
    serie: "SER-" + i,
    telefone: i === 30 ? "(35) 99999-3210" : null,
    status: "Concluída",
    criada_em: "2026-10-01T12:00:00Z",
    historico: [],
    itens: [{ valor: 100 }],
    pagamentos: [],
    revisao: 0,
  }));
  await page.route("https://example.supabase.co/**", (route) =>
    route.fulfill({
      json: new URL(route.request().url()).pathname === "/rest/v1/ordens" ? ordens : [],
    }),
  );
  await page.goto("/financeiro");
  const mais = page.getByRole("button", { name: "Mostrar mais saldos (30 de 31)" });
  await mais.click();
  await expect(page.getByText("José Alves", { exact: true })).toBeVisible();
  await page.getByLabel("Buscar ordem ou cliente").fill("35999993210");
  await expect(page.getByText("José Alves", { exact: true })).toBeVisible();
  await expect(page.getByText("Oficina 0", { exact: true })).toHaveCount(0);
  await page.goto("/ordens");
  const busca = page.getByLabel("Buscar ordens de serviço");
  for (const termo of ["jose alves", "SER-30", "99999-3210"]) {
    await busca.fill(termo);
    await expect(page.getByText("José Alves", { exact: true })).toBeVisible();
    await expect(page.getByText("Oficina 0", { exact: true })).toHaveCount(0);
  }
});

test("estoque mantém os valores do mês corretos mesmo após falha de rede", async ({ page }) => {
  await autenticarTeste(page);
  let falha = false;
  await page.route("https://example.supabase.co/**", async (route) => {
    const tabela = new URL(route.request().url()).pathname.split("/").pop();
    if (tabela === "despesas_oficina" && falha) {
      await route.abort();
      return;
    }
    const dados: Record<string, object[]> = {
      pecas_estoque: [{ id: "p", nome: "Filtro", saldo: 1, minimo: 1 }],
      movimentos_estoque: [
        {
          id: "s",
          peca_id: "p",
          quantidade: 2,
          tipo: "saida",
          custo_unitario: 5,
          criado_em: new Date().toISOString(),
        },
      ],
      despesas_oficina: [{ id: "d", descricao: "Luz", valor: 30, dia: "2026-12-01" }],
    };
    await route.fulfill({ json: dados[tabela ?? ""] ?? [] });
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/estoque");
  await expect(page.getByText(/Repor estoque/)).toBeVisible();
  await expect(page.getByText(/Resultado:.*40,00/).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  falha = true;
  await page.getByLabel("Mês de referência").fill("2025-05");
  await expect(page.getByText("Resultado indisponível.")).toBeVisible({ timeout: 20000 });
  await expect(page.getByText("Luz", { exact: false })).toBeHidden();
  falha = false;
  await page.getByRole("button", { name: "Tentar novamente" }).click();
  await expect(page.getByText(/Resultado:.*40,00/).first()).toBeVisible();
});

test("equipe e relato técnico em tela pequena", async ({ page }) => {
  const usuario = await autenticarTeste(page);
  const dono = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  let status = "Recebida";
  let entrou = false;
  await page.route("https://example.supabase.co/**", async (route) => {
    const req = route.request();
    const recurso = new URL(req.url()).pathname.split("/").pop();
    if (recurso === "ritmeia_convidar") return route.fulfill({ json: dono });
    if (recurso === "ritmeia_aceitar_convite") entrou = true;
    if (recurso === "equipe_membros" && entrou)
      return route.fulfill({
        json: [{ membro: usuario.id, dono, nome: "Teste", funcao: "tecnico" }],
      });
    if (recurso === "ritmeia_fila_tecnica")
      return route.fulfill({
        json: [
          {
            id: dono,
            numero: "OS-0123",
            tipo_maquina: "Gerador",
            problema: "Correia solta",
            status,
            revisao: 1,
          },
        ],
      });
    if (recurso === "ritmeia_status_tecnico") status = req.postDataJSON().p_status;
    return route.fulfill({ json: [] });
  });
  await page.setViewportSize({ width: 360, height: 740 });
  const sessao = await page.context().newCDPSession(page);
  await sessao.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await page.goto("/");
  await expect(page.getByText("Assistente local")).toHaveCount(0);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("link", { name: "Equipe", exact: true }).click();
  await page.getByLabel("Nome na equipe").fill("Teste");
  await page.getByText("Gerar convite").click();
  await expect(page.locator("code")).toHaveText(dono);
  await page.getByLabel("Código recebido").fill(dono);
  await page.getByText("Aceitar convite").click();
  await page.getByText("Ver fila").click();
  await expect(page.getByText(/Correia solta/)).toBeVisible();
  await page.getByLabel("Novo andamento de OS-0123").selectOption("Pronta");
  await page.getByText("Salvar andamento").click();
  await expect(page.getByText(/Pronta · Sem prazo/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("primeiro atendimento, menu, prazos e correção do nome no celular", async ({ page }) => {
  const user = await autenticarTeste(page);
  const ordens = ["Hoje", "Antiga", "Retirada"].map((cliente, i) => ({
    id: "ordem" + i,
    user_id: user.id,
    numero: "OS-000" + i,
    cliente,
    tipo_maquina: "Gerador",
    problema: "Teste",
    criada_em: new Date().toISOString(),
    prazo: i === 0 ? new Date().toISOString() : "2020-01-01T12:00:00Z",
    status: i === 2 ? "Pronta" : "Recebida",
    revisao: 0,
    historico: [],
    itens: [],
    pagamentos: [],
  }));
  await page.route("https://example.supabase.co/**", (route) =>
    route.fulfill({
      json: new URL(route.request().url()).pathname === "/rest/v1/ordens" ? ordens : [],
    }),
  );
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await page.getByText("Como fazer o primeiro atendimento?").click();
  await expect(page.getByText(/A ordem de serviço \(OS\) ganha/)).toBeVisible();
  await page.getByRole("link", { name: /Prazo hoje/ }).click();
  await expect(page.getByLabel("Mostrar ordens")).toHaveValue("Para hoje");
  await expect(page.getByText("Hoje", { exact: true })).toBeVisible();
  await expect(page.getByText("Antiga", { exact: true })).toHaveCount(0);
  await page.getByLabel("Mostrar ordens").selectOption("Atrasadas");
  await expect(page.getByText("Antiga", { exact: true })).toBeVisible();
  await expect(page.getByText("Retirada", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Limpar filtros" }).click();
  await expect(page.getByText("Retirada", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const menu = page.getByRole("dialog");
  await expect(menu.getByRole("link", { name: "Equipe" })).toBeVisible();
  await expect(menu.getByRole("link", { name: "Estoque e custos" })).toBeVisible();
  await menu.getByRole("link", { name: "Nova entrada" }).click();
  const nome = page.getByLabel("Nome do cliente");
  await nome.fill("Joao");
  await page.getByLabel("Tipo de máquina").selectOption("Gerador");
  await expect(page.getByLabel("Modelo", { exact: true })).not.toBeVisible();
  await page.getByText("Marca, modelo e número de série", { exact: true }).click();
  await page.getByLabel("Modelo", { exact: true }).fill("Teste 5");
  await nome.fill("João");
  await expect(page.getByLabel("Tipo de máquina")).toHaveValue("Gerador");
  await expect(page.getByLabel("Modelo", { exact: true })).toHaveValue("Teste 5");
  await page.getByRole("button", { name: "Salvar entrada" }).click();
  await expect(page.getByLabel("Problema relatado")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("mantém formulário ao falhar na retomada e reaproveita dados na navegação", async ({
  page,
}) => {
  await autenticarTeste(page);
  let falha = false,
    leituras = 0;
  await page.route("https://example.supabase.co/**", (r) => {
    if (r.request().url().includes("/ordens?")) {
      leituras++;
      if (falha) return r.fulfill({ status: 400, json: { message: "Falha" } });
    }
    return r.fulfill({ json: [] });
  });
  await page.goto("/");
  await page.getByText("Buscar uma ordem").click();
  await expect(page.getByLabel("Mostrar ordens")).toBeVisible();
  expect(leituras).toBe(1);
  await page.getByRole("link", { name: "Clientes", exact: true }).click();
  await page.getByRole("button", { name: "Novo cliente" }).click();
  const nome = page.getByLabel("Nome do cliente");
  await nome.fill("Nome em edição");
  falha = true;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.getByText(/Sem conexão para atualizar/)).toBeVisible();
  await expect(nome).toHaveValue("Nome em edição");
  falha = false;
  await page.getByText("Tentar novamente").click();
  await expect(page.getByText(/Sem conexão para atualizar/)).toHaveCount(0);
  await expect(nome).toHaveValue("Nome em edição");
});

test("piloto no celular: busca, prévia, estorno, caixa, Excel e relato", async ({ page }) => {
  const user = await autenticarTeste(page);
  const pag = { id: "p1", valor: 20, forma: "Pix", data: new Date().toISOString() };
  const ordem = {
    id: "os-piloto",
    user_id: user.id,
    cliente: "Teste da Serra",
    numero: "OS-1001",
    cliente_id: "c1",
    equipamento_id: "m1",
    criada_em: pag.data,
    problema: "Não liga",
    tipo_maquina: "Gerador",
    telefone: "35999990000",
    status: "Recebida",
    revisao: 0,
    historico: [],
    itens: [{ id: "i", valor: 30, descricao: "Filtro", tipo: "Peça" }],
    pagamentos: [pag],
    estornos: [] as object[],
  };
  let caixa = false,
    relato = false;
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request(),
      recurso = new URL(req.url()).pathname.split("/").pop();
    if (recurso === "ritmeia_estornar_pagamento") {
      ordem.pagamentos = [];
      ordem.estornos = [{ ...pag, quando: pag.data, motivo: "Duplicado" }];
      ordem.revisao++;
    }
    if (recurso === "ritmeia_fechar") caixa = req.postDataJSON().p_valores.movimentos === 2;
    if (recurso === "piloto_eventos" && req.method() === "POST")
      relato = req.postDataJSON().detalhe === "Teste fictício";
    return r.fulfill({
      json:
        recurso === "ordens"
          ? [ordem]
          : recurso === "clientes"
            ? [{ id: "c1", nome: ordem.cliente, user_id: user.id }]
            : recurso === "equipamentos"
              ? [{ id: "m1", tipo: "Gerador", cliente_id: "c1", user_id: user.id }]
              : [],
    });
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await page.getByLabel("Busca geral").fill("(35) 99999-0000");
  await page.getByText("OS-1001 · Teste da Serra").click();
  await page.getByText("Ver orçamento antes de enviar").click();
  await expect(page.getByText(/Olá, Teste da Serra/)).toContainText("30,00");
  page.once("dialog", async (d) => {
    page.once("dialog", (x) => void x.accept());
    await d.accept("Duplicado");
  });
  await page.getByRole("button", { name: "Estornar", exact: true }).click();
  await expect(page.getByText(/Estornado ·/)).toBeVisible();
  await page.getByText("Nova entrada desta máquina").click();
  await expect(page.getByLabel("Nome do cliente")).toHaveValue(ordem.cliente);
  await expect(page.getByLabel("Tipo de máquina *")).toHaveValue("Gerador");
  await expect(page.getByLabel("Problema relatado")).toHaveValue("");
  await page.getByRole("link", { name: "Financeiro", exact: true }).first().click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Fechar caixa" }).click();
  await expect(page.getByText("Fechamento registrado.")).toBeVisible();
  expect(caixa).toBe(true);
  await page.getByText("Exportar para Excel").click();
  const arquivo = page.waitForEvent("download");
  await page.getByText("Baixar planilha").click();
  expect((await arquivo).suggestedFilename()).toMatch(/\.xlsx$/);
  await page.getByText("Relatar problema ou sugerir melhoria").click();
  await page.getByLabel("O que aconteceu?").fill("Teste fictício");
  await page.getByText("Registrar relato").click();
  await expect(page.getByText(/Relato registrado/)).toBeVisible();
  expect(relato).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("fechamento baixa e confere cópia protegida da conta", async ({ page }) => {
  await autenticarTeste(page);
  await page.route("https://example.supabase.co/**", (route) =>
    route.fulfill({
      json: [],
      headers: { "Content-Range": "*/0", "Access-Control-Expose-Headers": "Content-Range" },
    }),
  );
  await page.goto("/financeiro");
  await page.getByText("Cópia protegida", { exact: true }).click();
  const senha = "Apenas teste de navegador";
  await page.getByLabel("Senha da cópia").fill(senha);
  await page.getByLabel("Repita a senha").fill(senha);
  const evento = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar cópia protegida" }).click();
  const download = await evento;
  await page.getByLabel("Arquivo da oficina").setInputFiles(await download.path());
  await page.getByLabel("Senha da cópia").fill(senha);
  await page.getByRole("button", { name: "Conferir arquivo" }).click();
  await expect(page.getByText(/Cópia conferida/)).toBeVisible();
});

test("recibo automático, reimpressão e bloqueio após estorno em outra sessão", async ({ page }) => {
  const user = await autenticarTeste(page);
  const data = new Date().toISOString();
  let perfil: Record<string, unknown> | undefined;
  const ordem = {
    id: "os-recibo",
    user_id: user.id,
    cliente: "Ficha QA",
    numero: "OS-1401",
    tipo_maquina: "Gerador",
    problema: "Informação interna",
    status: "Pronta",
    criada_em: data,
    concluida_em: data,
    revisao: 1,
    historico: [],
    itens: [{ id: "i", descricao: "Filtro", tipo: "Peça", valor: 1250 }],
    pagamentos: [{ id: "p1", valor: 250, forma: "Pix", data }],
  };
  await page.route("https://example.supabase.co/**", (r) => {
    const req = r.request(),
      parte = new URL(req.url()).pathname.split("/").pop();
    if (parte === "ordens" && req.method() === "PATCH") {
      Object.assign(ordem, req.postDataJSON());
      ordem.revisao++;
      return r.fulfill({ json: ordem });
    }
    if (parte === "perfil_oficina") {
      if (req.method() === "POST") {
        perfil = req.postDataJSON();
        return r.fulfill({ json: { revisao: 1 } });
      }
      return r.fulfill({ json: perfil ? [perfil] : [] });
    }
    if (parte === "oficinia_registrar_pagamento") {
      const args = req.postDataJSON();
      ordem.pagamentos.push({
        id: args.p_pagamento_id,
        valor: args.p_valor,
        forma: args.p_forma,
        data,
      });
      ordem.revisao++;
      return r.fulfill({ json: ordem });
    }
    return r.fulfill({
      json:
        parte === "ordens" ? (req.headers()["accept"]?.includes("object") ? ordem : [ordem]) : [],
    });
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/ordem/os-recibo");
  const resumoGarantia = page
    .locator("summary")
    .filter({ hasText: "Histórico da máquina e garantia" });
  await resumoGarantia.click();
  await page.getByRole("button", { name: "Anotar garantia" }).click();
  await page.getByLabel("Garantia até").fill("2027-06-01");
  await page.getByLabel("O que está coberto?").fill("Filtro de teste");
  await page.getByRole("button", { name: "Salvar garantia" }).click();
  await expect(resumoGarantia).toContainText("Garantia informada até 01/06/2027 · Filtro de teste");
  await expect(resumoGarantia.locator("span")).toBeVisible();
  await expect(page.getByText("Recibo disponível")).toHaveCount(0);
  await expect(page.getByText("Copiar recibo")).toHaveCount(0);
  await page.getByText(/Preencher saldo de/).click();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Registrar pagamento" }).click();
  await page.getByText("Peças e histórico fiscal").click();
  await expect(page.getByText("Baixar lista de peças")).toBeVisible();
  await expect(page.getByText("Abrir emissor nacional")).toHaveCount(0);
  await expect(page.getByText("Nota de serviço para empresa")).toHaveCount(0);
  await page.getByLabel("Nome da oficina").fill("Oficina QA");
  await page.getByLabel("Cidade e estado").fill("São Lourenço, MG");
  await page.getByLabel("CNPJ (opcional)").fill("11222333000181");
  await page.getByText("Salvar dados da oficina").click();
  await expect(page.locator("details[open] article")).toContainText("11.222.333/0001-81");
  expect(perfil?.nome).toBe("Oficina QA");
  await page.evaluate(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith("ritmeia-oficina-"))
      .forEach((k) => localStorage.removeItem(k)),
  );
  await page.reload();
  await expect(page.getByText("Recibo disponível")).toBeVisible();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copiar recibo" }).click();
  await expect(page.getByText(/Recibo copiado/)).toBeVisible();
  const texto = await page.evaluate(() => navigator.clipboard.readText());
  expect(texto).toContain("SEM VALOR FISCAL");
  expect(texto).toContain("Oficina QA");
  expect(texto).toContain("Garantia informada até 01/06/2027 · Filtro de teste");
  expect(texto).toContain("1.250,00");
  expect(texto).not.toContain("Informação interna");
  await page.evaluate(() => {
    const original = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.hostname === "wa.me") {
        document.body.dataset["linkTeste"] = this.href;
        return;
      }
      original.call(this);
    };
  });
  await page.getByRole("button", { name: "Recibo pelo WhatsApp" }).click();
  await expect(page.getByText(/Confira o contato antes de enviar/)).toBeVisible();
  const link = await page.locator("body").getAttribute("data-link-teste");
  expect(new URL(link!).searchParams.get("text")).toBe(texto);
  await expect(page.locator("details[open] article")).toContainText("Oficina QA");
  await page.evaluate(() => {
    window.print = () => {
      if (document.body.hasAttribute("data-imprimir-recibo")) document.title = "Imprimiu QA";
    };
  });
  const imprimir = page.getByText("Imprimir ou salvar em PDF");
  await imprimir.click();
  await expect(page).toHaveTitle("Imprimiu QA");
  await page.emulateMedia({ media: "print" });
  const impressao = await page.evaluate(() => {
    let conteudo = "";
    window.print = () => {
      const etiqueta = document.getElementById("etiqueta-maquina");
      if (etiqueta?.offsetWidth && !document.getElementById("comprovante-entrada")?.offsetWidth)
        conteudo = etiqueta.innerText;
    };
    const botao = Array.from(document.querySelectorAll("button")).find(
      (b) => b.textContent?.trim() === "Imprimir etiqueta",
    );
    botao?.click();
    return conteudo;
  });
  expect(impressao).toContain("OS-1401");
  expect(impressao).not.toContain("Ficha QA");
  expect(impressao).not.toContain("R$");
  await expect(page.locator("#etiqueta-maquina")).toHaveCount(0);
  await page.evaluate(() => document.body.setAttribute("data-imprimir-recibo", ""));
  await expect(page.locator("#recibo-para-impressao")).toBeVisible();
  await expect(page.locator("#comprovante-entrada")).toBeHidden();
  await expect(page.locator("#recibo-para-impressao")).toContainText("1.250,00");
  await page.evaluate(() => document.body.removeAttribute("data-imprimir-recibo"));
  await expect(page.locator("#recibo-para-impressao")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
  ordem.pagamentos.pop();
  ordem.revisao++;
  await imprimir.click();
  await expect(page.getByText(/Não foi possível confirmar a quitação/)).toBeVisible();
});

test("ordem mista separa parcelas, resumo, XML de teste e relatório sem emitir", async ({
  page,
}) => {
  const user = await autenticarTeste(page);
  const data = new Date().toISOString();
  const os = {
    id: "os-mista",
    cliente_id: "empresa-qa",
    numero: "OS-0042",
    user_id: user.id,
    cliente: "Ficha QA",
    tipo_maquina: "Roçadeira",
    marca: "Stihl",
    telefone: "35999990000",
    problema: "Dado interno",
    status: "Pronta",
    revisao: 2,
    criada_em: data,
    concluida_em: data,
    itens: [
      { id: "i1", tipo: "Mão de obra", descricao: "Troca do carburador", valor: 150 },
      { id: "i2", tipo: "Peça", descricao: "Carburador", valor: 230 },
    ],
    historico: [],
    pagamentos: [],
  };
  let transmitiu = false;
  let historico = false;
  await page.route("**/api/nfse/emit", (r) => {
    transmitiu = true;
    return r.abort();
  });
  await page.route("https://example.supabase.co/**", (r) => {
    const parte = new URL(r.request().url()).pathname.split("/").pop();
    const docs = historico
      ? [
          {
            id: "doc-qa",
            user_id: user.id,
            ordem_id: os.id,
            criado_em: data,
            atualizado_em: data,
            emitido_em: data,
            ambiente: "homologacao",
            status: "emitido",
            valor_servicos: 150,
            xml_nfse: "<teste/>",
          },
        ]
      : [];
    const rows =
      parte === "ordens"
        ? [os]
        : parte === "clientes"
          ? [
              {
                id: "empresa-qa",
                user_id: user.id,
                nome: "Empresa de teste",
                documento: "11222333000181",
              },
            ]
          : parte === "documentos_fiscais"
            ? docs
            : [];
    return r.fulfill({
      json: rows,
      headers: {
        "Content-Range": rows.length ? "0-0/1" : "*/0",
        "Access-Control-Expose-Headers": "Content-Range",
      },
    });
  });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/ordem/os-mista");
  const url = new URL(
    (await page.getByRole("link", { name: "Enviar resumo pelo WhatsApp" }).getAttribute("href"))!,
  );
  expect(url.pathname).toBe("/5535999990000");
  expect(url.searchParams.get("text")).toContain("380,00");
  expect(url.searchParams.get("text")).not.toContain("Dado interno");
  await page.getByText("Nota de serviço para empresa").click();
  await expect(page.getByLabel("CNPJ da empresa cliente")).toHaveValue("11.222.333/0001-81");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const copiarCnpj = page.getByRole("button", { name: "Copiar CNPJ" });
  await copiarCnpj.click();
  await expect(page.getByText(/CNPJ copiado/)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("11222333000181");
  await page.getByLabel("CNPJ da empresa cliente").fill("11222333000182");
  await expect(copiarCnpj).toBeDisabled();
  await page.getByLabel("CNPJ da empresa cliente").fill("11222333000181");
  await page.getByText("Primeira vez ou serviço fora da lista?").click();
  await expect(page.getByText("Serviços Favoritos", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.getByText("Peças e histórico fiscal").click();
  await expect(page.getByText(/Serviços · R/)).toContainText("150,00");
  await expect(page.getByText(/Peças · R/)).toContainText("230,00");
  const portal = page.getByRole("link", { name: "Abrir emissor nacional" });
  await expect(portal).toHaveAttribute("href", "https://www.nfse.gov.br/EmissorNacional/");
  await expect(portal).toHaveAttribute("rel", /noreferrer/);
  await expect(page.getByLabel("Descrição dos serviços")).toHaveValue("Troca do carburador");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.getByRole("button", { name: "Copiar descrição", exact: true }).click();
  await expect(page.getByText("Descrição copiada.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("Troca do carburador");
  await page.getByRole("button", { name: "Copiar valor", exact: true }).click();
  await expect(page.getByText("Valor dos serviços copiado.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("150,00");
  await page.getByText("Histórico e rascunhos de teste").click();
  await expect(page.getByText("Salvar rascunho de NFS-e")).toBeVisible();
  historico = true;
  await page.getByText("Atualizar histórico fiscal").click();
  await expect(page.getByText("Salvar rascunho de NFS-e")).toHaveCount(0);
  const xml = page.waitForEvent("download");
  await page.getByText("Baixar XML").click();
  expect((await xml).suggestedFilename()).toBe("TESTE-NFSe-doc-qa.xml");
  await page.getByText("Como cancelar").click();
  await expect(page.getByText(/O estorno no caixa/)).toBeVisible();
  await page.goto("/financeiro");
  await page.getByText("Relatório mensal para o contador").click();
  const excel = page.waitForEvent("download");
  await page.getByText("Baixar relatório mensal").click();
  expect((await excel).suggestedFilename()).toMatch(/conferencia-.*xlsx/);
  expect(transmitiu).toBe(false);
});

test.describe("Navegação com selo da hospedagem", () => {
  test.use({ hasTouch: true });
  test("os cinco atalhos ficam fora do iframe e respondem ao toque", async ({ page }) => {
    await autenticarTeste(page);
    await page.route("https://example.supabase.co/**", (r) => r.fulfill({ json: [] }));
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navegação inferior" });
    await expect(nav).toBeVisible();
    const normal = await nav.evaluate((n) => n.getBoundingClientRect().height);
    await page.evaluate(() => {
      const selo = document.createElement("iframe");
      selo.id = "nl-badge-frame";
      selo.title = "Powered by Netlify";
      selo.style.cssText =
        "position:fixed;right:0;bottom:0;width:194px;height:64px;border:0;z-index:2147483647";
      document.body.appendChild(selo);
    });
    for (const width of [320, 390, 430, 740]) {
      await page.setViewportSize({ width, height: width === 740 ? 360 : 650 });
      const links = nav.getByRole("link");
      await expect(links).toHaveCount(5);
      for (const link of await links.all()) {
        expect(
          await link.evaluate(
            (a) =>
              a.getBoundingClientRect().bottom <=
              document.getElementById("nl-badge-frame")!.getBoundingClientRect().top,
          ),
        ).toBe(true);
        await link.tap({ trial: true });
      }
    }
    await page.setViewportSize({ width: 390, height: 844 });
    for (const [nome, rota] of [
      ["Financeiro", "/financeiro"],
      ["Clientes", "/clientes"],
      ["Agenda", "/agenda"],
      ["Ordens", "/ordens"],
      ["Início", "/"],
    ] as const) {
      await nav.getByRole("link", { name: nome, exact: true }).tap();
      await expect(page).toHaveURL(rota);
      await expect(page.locator("#nl-badge-frame")).toBeVisible();
    }
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(nav).toBeHidden();
    await page.locator("#nl-badge-frame").evaluate((el) => el.remove());
    await page.setViewportSize({ width: 320, height: 568 });
    expect(await nav.evaluate((n) => n.getBoundingClientRect().height)).toBe(normal);
  });
});
