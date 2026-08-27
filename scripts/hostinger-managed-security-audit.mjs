import {
  existsSync,
  readFileSync,
} from "node:fs";

import {
  join,
} from "node:path";


const ROOT =
  process.cwd();


const checks =
  [];


function read(
  relativePath
) {
  return readFileSync(
    join(
      ROOT,
      relativePath
    ),
    "utf8"
  );
}


function check(
  name,
  callback
) {
  try {
    callback();

    checks.push({
      name,
      passed:
        true,
    });

    console.log(
      `PASS  ${name}`
    );
  } catch (
    error
  ) {
    checks.push({
      name,
      passed:
        false,

      message:
        error instanceof
          Error
          ? error.message
          : String(
              error
            ),
    });

    console.log(
      `FAIL  ${name}`
    );
  }
}


function assert(
  condition,
  message
) {
  if (
    !condition
  ) {
    throw new Error(
      message
    );
  }
}


console.log(
  "=== FACIL DIGITAL+ | AUDITORIA HOSTINGER MANAGED ==="
);


check(
  "arquivos do runtime gerenciado existem",
  () => {
    for (
      const file
      of [
        "scripts/start.mjs",
        "scripts/hostinger-managed-start.mjs",
        "scripts/hostinger-managed-security-audit.mjs",
        "tests/hostinger-managed-deploy.test.mjs",
      ]
    ) {
      assert(
        existsSync(
          join(
            ROOT,
            file
          )
        ),
        `Arquivo ausente: ${file}`
      );
    }
  }
);


check(
  "package possui dispatcher universal e start Hostinger Managed explícito",
  () => {
    const pkg =
      JSON.parse(
        read(
          "package.json"
        )
      );


    assert(
      pkg.scripts
        .start ===
        "node scripts/start.mjs",
      "npm start deve utilizar o dispatcher universal"
    );


    assert(
      pkg.scripts[
        "start:hostinger"
      ] ===
        "node scripts/hostinger-managed-start.mjs",
      "start:hostinger incorreto"
    );
  }
);


check(
  "dispatcher ativa Managed somente com HOSTINGER_STORAGE_ROOT",
  () => {
    const source =
      read(
        "scripts/start.mjs"
      );


    assert(
      source.includes(
        "HOSTINGER_STORAGE_ROOT"
      ),
      "Dispatcher não utiliza HOSTINGER_STORAGE_ROOT como marcador Managed"
    );


    assert(
      source.includes(
        "runManagedStartup"
      ),
      "Dispatcher não encaminha Hostinger para runManagedStartup"
    );


    assert(
      source.includes(
        "runNextServer"
      ),
      "Dispatcher não preserva start Next.js tradicional"
    );
  }
);


check(
  "tsx permanece disponivel em runtime",
  () => {
    const pkg =
      JSON.parse(
        read(
          "package.json"
        )
      );


    assert(
      pkg.dependencies
        ?.tsx ===
        "4.23.12",
      "tsx deve estar em dependencies"
    );


    assert(
      !pkg.devDependencies
        ?.tsx,
      "tsx nao deve permanecer duplicado em devDependencies"
    );
  }
);


check(
  "runtime exige Node 24.19 ou superior dentro da major 24",
  () => {
    const pkg =
      JSON.parse(
        read(
          "package.json"
        )
      );


    assert(
      pkg.engines
        ?.node ===
        ">=24.19.0 <25",
      "Contrato engines.node foi alterado"
    );


    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    assert(
      /24[\s\S]{0,120}19/.test(
        source
      ),
      "Startup nao valida baseline Node 24.19"
    );
  }
);


check(
  "runtime exige producao e origem HTTPS",
  () => {
    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    assert(
      source.includes(
        'env.NODE_ENV !==\n      "production"'
      ),
      "NODE_ENV=production nao e exigido"
    );


    assert(
      source.includes(
        '"https:"'
      ),
      "Validacao HTTPS ausente"
    );


    assert(
      source.includes(
        "APP_BASE_URL"
      ) &&
      source.includes(
        "NEXT_PUBLIC_BASE_URL"
      ),
      "Origens publicas nao sao validadas"
    );
  }
);


check(
  "storage Hostinger deve ficar fora do release",
  () => {
    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    assert(
      source.includes(
        "HOSTINGER_STORAGE_ROOT"
      ),
      "HOSTINGER_STORAGE_ROOT ausente"
    );


    assert(
      source.includes(
        "pathIsInside"
      ),
      "Validacao de confinamento ausente"
    );


    assert(
      source.includes(
        "deve ficar fora do diretorio de deployment"
      ),
      "Runtime nao bloqueia storage dentro do release"
    );
  }
);


check(
  "paths persistentes sao derivados do storage externo",
  () => {
    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    for (
      const value
      of [
        "DATABASE_PATH",
        "DATABASE_BACKUP_DIR",
        "UPLOAD_ROOT_DIR",
        "PROTECTED_PDF_DIR",
      ]
    ) {
      assert(
        source.includes(
          value
        ),
        `Variavel ausente: ${value}`
      );
    }


    for (
      const value
      of [
        '"database"',
        '"backups"',
        '"uploads"',
        '"protected"',
      ]
    ) {
      assert(
        source.includes(
          value
        ),
        `Path derivado ausente: ${value}`
      );
    }
  }
);


check(
  "backup ocorre antes das migrations",
  () => {
    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    const backupIndex =
      source.indexOf(
        '"db:backup"'
      );


    const migrationIndex =
      source.indexOf(
        '"db:migrate"'
      );


    const startIndex =
      source.indexOf(
        "await runNextServer("
      );


    assert(
      backupIndex >=
        0,
      "db:backup ausente"
    );


    assert(
      migrationIndex >
        backupIndex,
      "Migration ocorre antes do backup"
    );


    assert(
      startIndex >
        migrationIndex,
      "Next inicia antes da migration"
    );
  }
);


check(
  "prepare-only nao faz parte de nenhum Start Command de producao",
  () => {
    const pkg =
      JSON.parse(
        read(
          "package.json"
        )
      );


    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    assert(
      source.includes(
        "--prepare-only"
      ),
      "Modo operacional prepare-only ausente"
    );


    assert(
      pkg.scripts
        .start ===
        "node scripts/start.mjs",
      "npm start de producao nao pode utilizar --prepare-only"
    );


    assert(
      pkg.scripts[
        "start:hostinger"
      ] ===
        "node scripts/hostinger-managed-start.mjs",
      "start:hostinger nao pode utilizar --prepare-only"
    );
  }
);


check(
  "Managed inicia Next diretamente sem recursao por npm start",
  () => {
    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    const functionStart =
      source.indexOf(
        "export function runNextServer("
      );


    const functionEnd =
      source.indexOf(
        "export async function runManagedStartup("
      );


    assert(
      functionStart >=
        0 &&
      functionEnd >
        functionStart,
      "runNextServer não pôde ser localizado"
    );


    const runNextSource =
      source.slice(
        functionStart,
        functionEnd
      );


    assert(
      runNextSource.includes(
        '"node_modules"'
      ) &&
      runNextSource.includes(
        '"next"'
      ) &&
      runNextSource.includes(
        '"dist"'
      ) &&
      runNextSource.includes(
        '"bin"'
      ),
      "runNextServer deve localizar o binário Next diretamente"
    );


    assert(
      runNextSource.includes(
        "process.execPath"
      ),
      "runNextServer deve iniciar Next diretamente pelo Node.js"
    );


    assert(
      !runNextSource.includes(
        "npmCommand()"
      ),
      "runNextServer não pode retornar para npm start"
    );
  }
);


check(
  "primeiro deploy nao cria backup vazio",
  () => {
    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    assert(
      /existsSync\s*\([\s\S]{0,160}databasePath/.test(
        source
      ),
      "Existencia do SQLite nao e verificada antes do backup"
    );
  }
);


check(
  "startup gerenciado nao executa seeds",
  () => {
    const source =
      read(
        "scripts/hostinger-managed-start.mjs"
      );


    assert(
      !/\bdb:seed\b|seed-orders|seed-simulations|db\/seed\.ts/.test(
        source
      ),
      "Startup nao pode executar seed automaticamente"
    );
  }
);


check(
  "VPS continua sendo alvo independente",
  () => {
    assert(
      existsSync(
        join(
          ROOT,
          "ecosystem.config.cjs"
        )
      ),
      "ecosystem.config.cjs foi removido"
    );


    assert(
      existsSync(
        join(
          ROOT,
          "scripts",
          "nginx-config.conf"
        )
      ),
      "nginx-config.conf foi removido"
    );


    assert(
      existsSync(
        join(
          ROOT,
          "scripts",
          "deploy-hostinger.sh"
        )
      ),
      "deploy-hostinger.sh VPS foi removido"
    );
  }
);


check(
  "auditoria P0/VPS original permanece intacta como comando oficial",
  () => {
    const pkg =
      JSON.parse(
        read(
          "package.json"
        )
      );


    assert(
      pkg.scripts[
        "security:audit"
      ] ===
        "node scripts/production-security-audit.mjs",
      "security:audit P0/VPS foi substituido"
    );
  }
);


check(
  ".env.example documenta Hostinger sem segredos",
  () => {
    const source =
      read(
        ".env.example"
      );


    assert(
      source.includes(
        "HOSTINGER_STORAGE_ROOT="
      ),
      "HOSTINGER_STORAGE_ROOT nao documentada"
    );


    assert(
      /^MERCADO_PAGO_ACCESS_TOKEN=\s*$/m.test(
        source
      ),
      "Access Token deve permanecer vazio"
    );


    assert(
      /^MERCADO_PAGO_WEBHOOK_SECRET=\s*$/m.test(
        source
      ),
      "Webhook Secret deve permanecer vazio"
    );
  }
);


const failed =
  checks.filter(
    (
      item
    ) =>
      !item.passed
  );


console.log(
  ""
);

console.log(
  `resultado: ${
    failed.length ===
      0
      ? "passed"
      : "failed"
  }`
);

console.log(
  `checks: ${checks.length}`
);

console.log(
  `passaram: ${
    checks.length -
    failed.length
  }`
);

console.log(
  `falharam: ${failed.length}`
);


if (
  failed.length >
    0
) {
  console.log(
    ""
  );


  for (
    const failure
    of failed
  ) {
    console.log(
      `- ${failure.name}: ${failure.message}`
    );
  }


  process.exitCode =
    1;
}