import { test, describe, before, after } from "node:test";
import assert from "node:assert";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

describe("Fase 6 - Deploy, Otimizacoes e Documentacao", () => {
  before(() => {
    console.log(
      "[TESTE] Preparando testes finais da Fase 6..."
    );
  });

  // ============================================================
  // DEPLOY
  // ============================================================

  test("Script de deploy existe", () => {
    const p = join(
      process.cwd(),
      "scripts",
      "deploy-hostinger.sh"
    );

    assert.ok(
      existsSync(p),
      "scripts/deploy-hostinger.sh deve existir"
    );

    console.log(
      "[OK] Script de deploy existe"
    );
  });

  test("Configuracao PM2 oficial existe", () => {
    const p = join(
      process.cwd(),
      "ecosystem.config.cjs"
    );

    assert.ok(
      existsSync(p),
      "ecosystem.config.cjs deve existir"
    );

    console.log(
      "[OK] Configuracao PM2 oficial existe"
    );
  });

  test("Configuracao Nginx existe", () => {
    const p = join(
      process.cwd(),
      "scripts",
      "nginx-config.conf"
    );

    assert.ok(
      existsSync(p),
      "scripts/nginx-config.conf deve existir"
    );

    console.log(
      "[OK] Configuracao Nginx existe"
    );
  });

  test(".env.example existe", () => {
    const p = join(
      process.cwd(),
      ".env.example"
    );

    assert.ok(
      existsSync(p),
      ".env.example deve existir"
    );

    console.log(
      "[OK] .env.example existe"
    );
  });

  // ============================================================
  // NEXT.JS 16
  // ============================================================

  test("Proxy do Next.js 16 existe", () => {
    const proxyPath = join(
      process.cwd(),
      "proxy.ts"
    );

    const middlewarePath = join(
      process.cwd(),
      "middleware.ts"
    );

    assert.ok(
      existsSync(proxyPath),
      "proxy.ts deve existir"
    );

    assert.strictEqual(
      existsSync(middlewarePath),
      false,
      "middleware.ts legado nao deve existir"
    );

    console.log(
      "[OK] Proxy Next.js 16 configurado"
    );
  });

  // ============================================================
  // SEO
  // ============================================================

  test(
    "Sitemap atualizado com rotas dinamicas",
    async () => {
      const p = join(
        process.cwd(),
        "app",
        "sitemap.ts"
      );

      assert.ok(
        existsSync(p),
        "app/sitemap.ts deve existir"
      );

      const content = await readFile(
        p,
        "utf-8"
      );

      assert.ok(
        content.includes("/concurso/"),
        "Deve ter rotas de concurso"
      );

      assert.ok(
        content.includes("products.map"),
        "Deve mapear produtos"
      );

      console.log(
        "[OK] Sitemap atualizado"
      );
    }
  );

  test(
    "Robots.txt protege areas sensiveis",
    async () => {
      const p = join(
        process.cwd(),
        "app",
        "robots.ts"
      );

      assert.ok(
        existsSync(p),
        "app/robots.ts deve existir"
      );

      const content = await readFile(
        p,
        "utf-8"
      );

      assert.ok(
        content.includes("disallow"),
        "Deve ter disallow"
      );

      assert.ok(
        content.includes("/admin"),
        "Deve bloquear /admin"
      );

      assert.ok(
        content.includes("/api/"),
        "Deve bloquear /api/"
      );

      console.log(
        "[OK] Robots.txt protege areas sensiveis"
      );
    }
  );

  // ============================================================
  // REGRESSAO FINAL
  // ============================================================

  test(
    "Arquivos criticos de todas as fases preservados",
    () => {
      const criticalFiles = [
        // Fase 0
        "db/migrations.ts",
        "proxy.ts",
        ".env.example",

        // Fase 1
        "lib/auth.ts",
        "db/schema.ts",
        "db/init.ts",
        "db/seed.ts",

        // Fase 2
        "components/auth-provider.tsx",
        "app/api/auth/login/route.ts",
        "app/api/auth/register/route.ts",
        "app/login/page.tsx",

        // Fase 3
        "components/student-dashboard.tsx",
        "components/simulation-quiz.tsx",
        "app/api/orders/route.ts",
        "app/api/simulations/route.ts",

        // Fase 4
        "components/checkout-real.tsx",
        "lib/mercadopago.ts",
        "lib/pdf-protection.ts",
        "app/api/checkout/create/route.ts",

        // Fase 5
        "components/admin-dashboard.tsx",
        "components/contest-landing.tsx",
        "lib/json-loader-runtime.ts",
      ];

      const missing = [];

      for (const path of criticalFiles) {
        if (
          !existsSync(
            join(process.cwd(), path)
          )
        ) {
          missing.push(path);
        }
      }

      assert.strictEqual(
        missing.length,
        0,
        `Arquivos faltando: ${missing.join(", ")}`
      );

      console.log(
        `[OK] ${criticalFiles.length} arquivos criticos preservados`
      );
    }
  );

  test(
    "Package.json tem scripts essenciais",
    async () => {
      const p = join(
        process.cwd(),
        "package.json"
      );

      const content = await readFile(
        p,
        "utf-8"
      );

      const pkg = JSON.parse(content);

      const requiredScripts = [
        "dev",
        "build",
        "start",
        "db:init",
        "db:migrate",
        "db:seed",
        "test:phase0",
        "test:phase1",
        "test:phase2",
        "test:phase3",
        "test:phase3b",
        "test:phase4",
        "test:phase5",
        "test:phase6",
        "test:all",
      ];

      const missing = [];

      for (const script of requiredScripts) {
        if (!pkg.scripts[script]) {
          missing.push(script);
        }
      }

      assert.strictEqual(
        missing.length,
        0,
        `Scripts faltando: ${missing.join(", ")}`
      );

      console.log(
        `[OK] ${requiredScripts.length} scripts essenciais presentes`
      );
    }
  );

  test(
    "Deploy nao deve executar seeds de teste automaticamente",
    async () => {
      const deployPath = join(
        process.cwd(),
        "scripts",
        "deploy-hostinger.sh"
      );

      const deployContent = await readFile(
        deployPath,
        "utf-8"
      );

      const executableLines = deployContent
        .split("\n")
        .filter(
          (line) =>
            !line.trim().startsWith("#")
        )
        .join("\n");

      assert.doesNotMatch(
        executableLines,
        /npm\s+run\s+db:seed-orders/,
        "Deploy nao deve criar pedidos de teste"
      );

      assert.doesNotMatch(
        executableLines,
        /npm\s+run\s+db:seed-simulations/,
        "Deploy nao deve criar simulados de teste"
      );

      console.log(
        "[OK] Deploy nao executa seeds de teste"
      );
    }
  );

  after(() => {
    console.log(
      "[OK] Testes da Fase 6 concluidos!"
    );

    console.log(
      "[FINAL] Infraestrutura base validada; readiness depende do gate completo de producao."
    );
  });
});