import assert from "node:assert/strict";

import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";

import {
  tmpdir,
} from "node:os";

import {
  dirname,
  join,
  resolve,
} from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  spawnSync,
} from "node:child_process";

import {
  describe,
  test,
} from "node:test";

import {
  resolveManagedRuntimeConfiguration,
  validateNodeRuntime,
} from "../scripts/hostinger-managed-start.mjs";

import {
  shouldUseManagedStartup,
} from "../scripts/start.mjs";


const ROOT =
  resolve(
    dirname(
      fileURLToPath(
        import.meta.url
      )
    ),
    ".."
  );


function readProjectFile(
  ...parts
) {
  return readFileSync(
    join(
      ROOT,
      ...parts
    ),
    "utf8"
  );
}


function createPaths() {
  const root =
    mkdtempSync(
      join(
        tmpdir(),
        "facildigital-hostinger-"
      )
    );


  const release =
    join(
      root,
      "release"
    );


  const storage =
    join(
      root,
      "persistent"
    );


  mkdirSync(
    release,
    {
      recursive:
        true,
    }
  );


  mkdirSync(
    storage,
    {
      recursive:
        true,
    }
  );


  return {
    root,
    release,
    storage,

    cleanup() {
      rmSync(
        root,
        {
          recursive:
            true,

          force:
            true,
        }
      );
    },
  };
}


function productionEnv(
  storage
) {
  return {
    NODE_ENV:
      "production",

    APP_BASE_URL:
      "https://temporary.example.com",

    NEXT_PUBLIC_BASE_URL:
      "https://temporary.example.com",

    HOSTINGER_STORAGE_ROOT:
      storage,

    DATABASE_BACKUP_RETENTION:
      "14",

    PORT:
      "3000",
  };
}


describe(
  "7B - Hostinger Managed deployment",
  () => {
    test(
      "deve preservar contrato Node >=24.6 e <25",
      () => {
        assert.equal(
          validateNodeRuntime(
            "24.6.0"
          ),
          "24.6.0"
        );


        assert.equal(
          validateNodeRuntime(
            "24.99.1"
          ),
          "24.99.1"
        );


        assert.equal(
          validateNodeRuntime(
            "24.19.0"
          ),
          "24.19.0"
        );


        assert.throws(
          () =>
            validateNodeRuntime(
              "24.5.99"
            ),
          />=24\.6\.0 <25/
        );


        assert.throws(
          () =>
            validateNodeRuntime(
              "25.0.0"
            ),
          />=24\.6\.0 <25/
        );
      }
    );


    test(
      "dispatcher deve ativar Managed somente quando HOSTINGER_STORAGE_ROOT estiver configurado",
      () => {
        assert.equal(
          shouldUseManagedStartup(
            {}
          ),
          false
        );


        assert.equal(
          shouldUseManagedStartup({
            HOSTINGER_STORAGE_ROOT:
              "",
          }),
          false
        );


        assert.equal(
          shouldUseManagedStartup({
            HOSTINGER_STORAGE_ROOT:
              "   ",
          }),
          false
        );


        assert.equal(
          shouldUseManagedStartup({
            HOSTINGER_STORAGE_ROOT:
              "/home/example/facil-digital-data",
          }),
          true
        );
      }
    );


    test(
      "deve derivar storage persistente fora do release",
      () => {
        const paths =
          createPaths();


        try {
          const configuration =
            resolveManagedRuntimeConfiguration({
              cwd:
                paths.release,

              env:
                productionEnv(
                  paths.storage
                ),

              nodeVersion:
                "24.6.0",
            });


          assert.equal(
            configuration.storageRoot,
            paths.storage
          );


          assert.equal(
            configuration.databasePath,
            join(
              paths.storage,
              "database",
              "prod.db"
            )
          );


          assert.equal(
            configuration.databaseBackupDirectory,
            join(
              paths.storage,
              "backups",
              "sqlite"
            )
          );


          assert.equal(
            configuration.uploadRootDirectory,
            join(
              paths.storage,
              "uploads"
            )
          );


          assert.equal(
            configuration.protectedPdfDirectory,
            join(
              paths.storage,
              "protected"
            )
          );


          assert.equal(
            configuration.env
              .DATABASE_PATH,
            configuration.databasePath
          );


          assert.equal(
            configuration.env
              .UPLOAD_ROOT_DIR,
            configuration.uploadRootDirectory
          );
        } finally {
          paths.cleanup();
        }
      }
    );


    test(
      "deve bloquear storage dentro do diretorio de deployment",
      () => {
        const paths =
          createPaths();


        try {
          const unsafeStorage =
            join(
              paths.release,
              "data",
              "persistent"
            );


          assert.throws(
            () =>
              resolveManagedRuntimeConfiguration({
                cwd:
                  paths.release,

                env:
                  productionEnv(
                    unsafeStorage
                  ),

                nodeVersion:
                  "24.6.0",
              }),
            /fora do diretorio de deployment/
          );
        } finally {
          paths.cleanup();
        }
      }
    );


    test(
      "deve exigir NODE_ENV production",
      () => {
        const paths =
          createPaths();


        try {
          const env =
            productionEnv(
              paths.storage
            );


          env.NODE_ENV =
            "development";


          assert.throws(
            () =>
              resolveManagedRuntimeConfiguration({
                cwd:
                  paths.release,

                env,

                nodeVersion:
                  "24.6.0",
              }),
            /NODE_ENV deve ser production/
          );
        } finally {
          paths.cleanup();
        }
      }
    );


    test(
      "deve exigir HTTPS publico",
      () => {
        const paths =
          createPaths();


        try {
          const env =
            productionEnv(
              paths.storage
            );


          env.APP_BASE_URL =
            "http://localhost:3000";


          assert.throws(
            () =>
              resolveManagedRuntimeConfiguration({
                cwd:
                  paths.release,

                env,

                nodeVersion:
                  "24.6.0",
              }),
            /HTTPS publica|localhost/
          );
        } finally {
          paths.cleanup();
        }
      }
    );


    test(
      "APP_BASE_URL e NEXT_PUBLIC_BASE_URL devem possuir mesma origem",
      () => {
        const paths =
          createPaths();


        try {
          const env =
            productionEnv(
              paths.storage
            );


          env.NEXT_PUBLIC_BASE_URL =
            "https://other.example.com";


          assert.throws(
            () =>
              resolveManagedRuntimeConfiguration({
                cwd:
                  paths.release,

                env,

                nodeVersion:
                  "24.6.0",
              }),
            /mesma origem/
          );
        } finally {
          paths.cleanup();
        }
      }
    );


    test(
      "override persistente manual tambem deve ficar fora do release",
      () => {
        const paths =
          createPaths();


        try {
          const env =
            productionEnv(
              paths.storage
            );


          env.DATABASE_PATH =
            join(
              paths.release,
              "unsafe.db"
            );


          assert.throws(
            () =>
              resolveManagedRuntimeConfiguration({
                cwd:
                  paths.release,

                env,

                nodeVersion:
                  "24.6.0",
              }),
            /DATABASE_PATH deve ficar fora do diretorio de deployment/
          );
        } finally {
          paths.cleanup();
        }
      }
    );


    test(
      "startup deve manter backup antes de migration e start",
      () => {
        const source =
          readProjectFile(
            "scripts",
            "hostinger-managed-start.mjs"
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


        assert.ok(
          backupIndex >=
            0
        );


        assert.ok(
          migrationIndex >
            backupIndex
        );


        assert.ok(
          startIndex >
            migrationIndex
        );


        assert.match(
          source,
          /existsSync\s*\([\s\S]{0,160}databasePath/
        );


        assert.doesNotMatch(
          source,
          /\bdb:seed\b|seed-orders|seed-simulations|db\/seed\.ts/
        );
      }
    );


    test(
      "prepare-only deve provar primeiro deploy e backup PRE-MIGRATION sem iniciar Next",
      () => {
        const paths =
          createPaths();


        try {
          const env = {
            ...process.env,

            ...productionEnv(
              paths.storage
            ),

            DATABASE_PATH:
              "",

            DATABASE_BACKUP_DIR:
              "",

            UPLOAD_ROOT_DIR:
              "",

            PROTECTED_PDF_DIR:
              "",
          };


          const firstRun =
            spawnSync(
              process.execPath,
              [
                "scripts/hostinger-managed-start.mjs",
                "--prepare-only",
              ],
              {
                cwd:
                  ROOT,

                env,

                encoding:
                  "utf8",
              }
            );


          assert.equal(
            firstRun.status,
            0,
            [
              firstRun.stdout,
              firstRun.stderr,
            ].join(
              "\n"
            )
          );


          assert.match(
            firstRun.stdout,
            /Primeiro deploy/
          );


          assert.match(
            firstRun.stdout,
            /Migrations verificadas/
          );


          assert.match(
            firstRun.stdout,
            /servidor nao iniciado/
          );


          const databasePath =
            join(
              paths.storage,
              "database",
              "prod.db"
            );


          assert.equal(
            existsSync(
              databasePath
            ),
            true,
            "Primeiro prepare-only deve criar o SQLite migrado"
          );


          const secondRun =
            spawnSync(
              process.execPath,
              [
                "scripts/hostinger-managed-start.mjs",
                "--prepare-only",
              ],
              {
                cwd:
                  ROOT,

                env,

                encoding:
                  "utf8",
              }
            );


          assert.equal(
            secondRun.status,
            0,
            [
              secondRun.stdout,
              secondRun.stderr,
            ].join(
              "\n"
            )
          );


          assert.match(
            secondRun.stdout,
            /Banco existente detectado/
          );


          assert.match(
            secondRun.stdout,
            /Backup PRE-MIGRATION concluido/
          );


          assert.match(
            secondRun.stdout,
            /Migrations verificadas/
          );


          assert.match(
            secondRun.stdout,
            /servidor nao iniciado/
          );


          const backupDirectory =
            join(
              paths.storage,
              "backups",
              "sqlite"
            );


          const backups =
            readdirSync(
              backupDirectory
            )
              .filter(
                (
                  filename
                ) =>
                  filename.startsWith(
                    "facildigital-sqlite-"
                  ) &&
                  filename.endsWith(
                    ".db"
                  )
              );


          assert.ok(
            backups.length >=
              1,
            "Segunda execucao deve criar backup PRE-MIGRATION"
          );
        } finally {
          paths.cleanup();
        }
      }
    );


    test(
      "package deve possuir dispatcher, runtime gerenciado e tsx como dependencia runtime",
      () => {
        const pkg =
          JSON.parse(
            readProjectFile(
              "package.json"
            )
          );


        assert.equal(
          pkg.scripts
            .start,
          "node scripts/start.mjs"
        );


        assert.equal(
          pkg.scripts[
            "start:hostinger"
          ],
          "node scripts/hostinger-managed-start.mjs"
        );


        assert.equal(
          pkg.scripts[
            "security:audit:hostinger-managed"
          ],
          "node scripts/hostinger-managed-security-audit.mjs"
        );


        assert.equal(
          pkg.dependencies
            .tsx,
          "4.23.12"
        );


        assert.equal(
          pkg.devDependencies
            .tsx,
          undefined
        );


        assert.match(
          pkg.scripts[
            "test:all"
          ],
          /\btest:hostinger-managed-deploy\b/
        );
      }
    );


    test(
      "runtime Managed deve iniciar Next diretamente e nao recursar por npm start",
      () => {
        const source =
          readProjectFile(
            "scripts",
            "hostinger-managed-start.mjs"
          );


        const functionStart =
          source.indexOf(
            "export function runNextServer("
          );


        const functionEnd =
          source.indexOf(
            "export async function runManagedStartup("
          );


        assert.ok(
          functionStart >=
            0
        );


        assert.ok(
          functionEnd >
            functionStart
        );


        const runNextSource =
          source.slice(
            functionStart,
            functionEnd
          );


        assert.match(
          runNextSource,
          /process\.execPath/
        );


        assert.match(
          runNextSource,
          /"node_modules"[\s\S]*"next"[\s\S]*"dist"[\s\S]*"bin"[\s\S]*"next"/
        );


        assert.doesNotMatch(
          runNextSource,
          /npmCommand\s*\(\)/
        );
      }
    );


    test(
      "auditoria Hostinger Managed deve passar",
      () => {
        const result =
          spawnSync(
            process.execPath,
            [
              "scripts/hostinger-managed-security-audit.mjs",
            ],
            {
              cwd:
                ROOT,

              encoding:
                "utf8",
            }
          );


        assert.equal(
          result.status,
          0,
          [
            result.stdout,
            result.stderr,
          ].join(
            "\n"
          )
        );


        assert.match(
          result.stdout,
          /resultado:\s+passed/
        );


        assert.match(
          result.stdout,
          /falharam:\s+0/
        );
      }
    );


    test(
      "configuracao VPS/P0 deve continuar presente",
      () => {
        const pkg =
          JSON.parse(
            readProjectFile(
              "package.json"
            )
          );


        assert.equal(
          pkg.scripts[
            "security:audit"
          ],
          "node scripts/production-security-audit.mjs"
        );


        assert.match(
          readProjectFile(
            "ecosystem.config.cjs"
          ),
          /instances\s*:\s*1/
        );


        assert.match(
          readProjectFile(
            "scripts",
            "deploy-hostinger.sh"
          ),
          /CURRENT_BRANCH/
        );


        assert.match(
          readProjectFile(
            "scripts",
            "nginx-config.conf"
          ),
          /127\.0\.0\.1:3000/
        );
      }
    );
  }
);