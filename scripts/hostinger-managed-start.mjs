import {
  existsSync,
} from "node:fs";

import {
  mkdir,
} from "node:fs/promises";

import {
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
} from "node:path";

import {
  spawn,
  spawnSync,
} from "node:child_process";

import {
  fileURLToPath,
} from "node:url";


const MINIMUM_NODE_VERSION = [
  24,
  19,
  0,
];


function configurationError(
  message
) {
  throw new Error(
    `Hostinger Managed: ${message}`
  );
}


function parseNodeVersion(
  version
) {
  const match =
    String(
      version
    ).match(
      /^(\d+)\.(\d+)\.(\d+)/
    );


  if (
    !match
  ) {
    configurationError(
      `versao Node.js invalida: ${version}`
    );
  }


  return [
    Number(
      match[1]
    ),
    Number(
      match[2]
    ),
    Number(
      match[3]
    ),
  ];
}


function compareVersions(
  left,
  right
) {
  for (
    let index =
      0;
    index <
      3;
    index +=
      1
  ) {
    if (
      left[index] <
      right[index]
    ) {
      return -1;
    }


    if (
      left[index] >
      right[index]
    ) {
      return 1;
    }
  }


  return 0;
}


export function validateNodeRuntime(
  version =
    process.versions.node
) {
  const parsed =
    parseNodeVersion(
      version
    );


  if (
    parsed[0] !==
      24 ||
    compareVersions(
      parsed,
      MINIMUM_NODE_VERSION
    ) <
      0
  ) {
    configurationError(
      [
        "Node.js deve estar na faixa",
        ">=24.19.0 <25.",
        `Versao atual: ${version}.`,
      ].join(
        " "
      )
    );
  }


  return version;
}


function validateHttpsOrigin(
  name,
  rawValue
) {
  const value =
    rawValue
      ?.trim();


  if (
    !value
  ) {
    configurationError(
      `${name} e obrigatoria.`
    );
  }


  let parsed;


  try {
    parsed =
      new URL(
        value
      );
  } catch {
    configurationError(
      `${name} deve ser uma URL valida.`
    );
  }


  if (
    parsed.protocol !==
      "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !==
      "/"
  ) {
    configurationError(
      `${name} deve ser uma origem HTTPS publica sem credenciais, caminho, query ou fragmento.`
    );
  }


  const hostname =
    parsed.hostname
      .toLowerCase();


  if (
    hostname ===
      "localhost" ||
    hostname ===
      "127.0.0.1" ||
    hostname ===
      "::1"
  ) {
    configurationError(
      `${name} nao pode apontar para localhost em producao.`
    );
  }


  return parsed.origin;
}


function pathIsInside(
  parent,
  candidate
) {
  const relationship =
    relative(
      resolve(
        parent
      ),
      resolve(
        candidate
      )
    );


  return (
    relationship ===
      "" ||
    (
      !relationship.startsWith(
        ".."
      ) &&
      !isAbsolute(
        relationship
      )
    )
  );
}


function requireAbsoluteOutsideRelease(
  name,
  value,
  releaseRoot
) {
  const normalized =
    value
      ?.trim();


  if (
    !normalized
  ) {
    configurationError(
      `${name} nao pode ficar vazio.`
    );
  }


  if (
    !isAbsolute(
      normalized
    )
  ) {
    configurationError(
      `${name} deve utilizar caminho absoluto.`
    );
  }


  const resolved =
    resolve(
      normalized
    );


  if (
    pathIsInside(
      releaseRoot,
      resolved
    )
  ) {
    configurationError(
      `${name} deve ficar fora do diretorio de deployment.`
    );
  }


  return resolved;
}


function resolveManagedPath({
  env,
  name,
  fallback,
  releaseRoot,
}) {
  return requireAbsoluteOutsideRelease(
    name,
    env[
      name
    ]?.trim() ||
      fallback,
    releaseRoot
  );
}


export function resolveManagedRuntimeConfiguration({
  env =
    process.env,

  cwd =
    process.cwd(),

  nodeVersion =
    process.versions.node,
} = {}) {
  validateNodeRuntime(
    nodeVersion
  );


  if (
    env.NODE_ENV !==
      "production"
  ) {
    configurationError(
      "NODE_ENV deve ser production."
    );
  }


  const releaseRoot =
    resolve(
      cwd
    );


  const appBaseUrl =
    validateHttpsOrigin(
      "APP_BASE_URL",
      env.APP_BASE_URL
    );


  const publicBaseUrl =
    validateHttpsOrigin(
      "NEXT_PUBLIC_BASE_URL",
      env.NEXT_PUBLIC_BASE_URL
    );


  if (
    appBaseUrl !==
      publicBaseUrl
  ) {
    configurationError(
      "APP_BASE_URL e NEXT_PUBLIC_BASE_URL devem utilizar a mesma origem no Hostinger Managed."
    );
  }


  const storageRoot =
    requireAbsoluteOutsideRelease(
      "HOSTINGER_STORAGE_ROOT",
      env.HOSTINGER_STORAGE_ROOT,
      releaseRoot
    );


  const databasePath =
    resolveManagedPath({
      env,
      name:
        "DATABASE_PATH",
      fallback:
        join(
          storageRoot,
          "database",
          "prod.db"
        ),
      releaseRoot,
    });


  const databaseBackupDirectory =
    resolveManagedPath({
      env,
      name:
        "DATABASE_BACKUP_DIR",
      fallback:
        join(
          storageRoot,
          "backups",
          "sqlite"
        ),
      releaseRoot,
    });


  const uploadRootDirectory =
    resolveManagedPath({
      env,
      name:
        "UPLOAD_ROOT_DIR",
      fallback:
        join(
          storageRoot,
          "uploads"
        ),
      releaseRoot,
    });


  const protectedPdfDirectory =
    resolveManagedPath({
      env,
      name:
        "PROTECTED_PDF_DIR",
      fallback:
        join(
          storageRoot,
          "protected"
        ),
      releaseRoot,
    });


  const portValue =
    env.PORT
      ?.trim();


  if (
    portValue
  ) {
    const port =
      Number(
        portValue
      );


    if (
      !Number.isInteger(
        port
      ) ||
      port <
        1 ||
      port >
        65535
    ) {
      configurationError(
        "PORT deve ser um inteiro entre 1 e 65535."
      );
    }
  }


  return {
    releaseRoot,

    storageRoot,

    databasePath,

    databaseBackupDirectory,

    uploadRootDirectory,

    protectedPdfDirectory,

    env: {
      ...env,

      NODE_ENV:
        "production",

      APP_BASE_URL:
        appBaseUrl,

      NEXT_PUBLIC_BASE_URL:
        publicBaseUrl,

      DATABASE_PATH:
        databasePath,

      DATABASE_BACKUP_DIR:
        databaseBackupDirectory,

      UPLOAD_ROOT_DIR:
        uploadRootDirectory,

      PROTECTED_PDF_DIR:
        protectedPdfDirectory,
    },
  };
}


async function preparePersistentDirectories(
  configuration
) {
  const directories = [
    configuration.storageRoot,
    dirname(
      configuration.databasePath
    ),
    configuration.databaseBackupDirectory,
    configuration.uploadRootDirectory,
    configuration.protectedPdfDirectory,
  ];


  for (
    const directory
    of directories
  ) {
    await mkdir(
      directory,
      {
        recursive:
          true,

        mode:
          0o750,
      }
    );
  }
}


function npmCommand() {
  return process.platform ===
    "win32"
    ? "npm.cmd"
    : "npm";
}


function runNpmScript(
  script,
  env
) {
  const result =
    spawnSync(
      npmCommand(),
      [
        "run",
        script,
      ],
      {
        cwd:
          process.cwd(),

        env,

        stdio:
          "inherit",
      }
    );


  if (
    result.error
  ) {
    throw result.error;
  }


  if (
    result.status !==
      0
  ) {
    configurationError(
      `npm run ${script} falhou com codigo ${String(
        result.status
      )}.`
    );
  }
}


export function runNextServer(
  env,
  nextArguments =
    []
) {
  /**
   * IMPORTANTE:
   *
   * O servidor Next.js é iniciado diretamente.
   *
   * Não utilizamos `npm run start` aqui porque
   * `npm start` é o dispatcher universal e, no
   * Hostinger Managed, retornaria novamente para
   * runManagedStartup(), causando recursão.
   */
  const nextBinary =
    join(
      process.cwd(),
      "node_modules",
      "next",
      "dist",
      "bin",
      "next"
    );


  return new Promise(
    (
      resolvePromise,
      rejectPromise
    ) => {
      const child =
        spawn(
          process.execPath,
          [
            nextBinary,
            "start",
            ...nextArguments,
          ],
          {
            cwd:
              process.cwd(),

            env,

            stdio:
              "inherit",
          }
        );


      const forwardSignal =
        (
          signal
        ) => {
          if (
            !child.killed
          ) {
            child.kill(
              signal
            );
          }
        };


      process.once(
        "SIGTERM",
        () =>
          forwardSignal(
            "SIGTERM"
          )
      );


      process.once(
        "SIGINT",
        () =>
          forwardSignal(
            "SIGINT"
          )
      );


      child.once(
        "error",
        rejectPromise
      );


      child.once(
        "exit",
        (
          code,
          signal
        ) => {
          if (
            signal
          ) {
            rejectPromise(
              new Error(
                `Next.js encerrado pelo sinal ${signal}.`
              )
            );

            return;
          }


          if (
            code !==
              0
          ) {
            rejectPromise(
              new Error(
                `Next.js encerrou com codigo ${String(
                  code
                )}.`
              )
            );

            return;
          }


          resolvePromise();
        }
      );
    }
  );
}


export async function runManagedStartup({
  prepareOnly =
    false,

  nextArguments =
    [],
} = {}) {
  /**
   * Novos arquivos/diretorios ficam, por padrao:
   *
   * arquivos: 640
   * diretorios: 750
   *
   * O filesystem/Hostinger ainda pode aplicar regras
   * adicionais.
   */
  process.umask(
    0o027
  );


  const configuration =
    resolveManagedRuntimeConfiguration();


  console.log(
    "=================================================="
  );

  console.log(
    "FACIL DIGITAL+ | HOSTINGER MANAGED STARTUP"
  );

  console.log(
    "=================================================="
  );


  console.log(
    "✅ Runtime Node.js validado"
  );

  console.log(
    "✅ Origem HTTPS validada"
  );

  console.log(
    "✅ Storage persistente externo ao release validado"
  );


  await preparePersistentDirectories(
    configuration
  );


  console.log(
    "✅ Diretorios persistentes preparados"
  );


  if (
    existsSync(
      configuration.databasePath
    )
  ) {
    console.log(
      "💾 Banco existente detectado; criando backup PRE-MIGRATION..."
    );


    runNpmScript(
      "db:backup",
      configuration.env
    );


    console.log(
      "✅ Backup PRE-MIGRATION concluido"
    );
  } else {
    console.log(
      "ℹ️ Primeiro deploy: banco ainda nao existe; backup PRE-MIGRATION nao e aplicavel"
    );
  }


  console.log(
    "📋 Executando migrations idempotentes..."
  );


  runNpmScript(
    "db:migrate",
    configuration.env
  );


  console.log(
    "✅ Migrations verificadas"
  );


  if (
    prepareOnly
  ) {
    console.log(
      "✅ Preparacao Hostinger Managed concluida; servidor nao iniciado (--prepare-only)"
    );

    return;
  }


  console.log(
    "🚀 Iniciando Next.js..."
  );


  await runNextServer(
    configuration.env,
    nextArguments
  );
}


const executedDirectly =
  Boolean(
    process.argv[1]
  ) &&
  resolve(
    process.argv[1]
  ) ===
    fileURLToPath(
      import.meta.url
    );


if (
  executedDirectly
) {
  const cliArguments =
    process.argv.slice(
      2
    );


  const prepareOnly =
    cliArguments.includes(
      "--prepare-only"
    );


  const nextArguments =
    cliArguments.filter(
      (
        argument
      ) =>
        argument !==
        "--prepare-only"
    );


  runManagedStartup({
    prepareOnly,
    nextArguments,
  })
    .catch(
      (
        error
      ) => {
        console.error(
          "❌ Hostinger Managed startup falhou:",
          error instanceof
            Error
            ? error.message
            : String(
                error
              )
        );


        process.exitCode =
          1;
      }
    );
}