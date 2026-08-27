import {
  resolve,
} from "node:path";

import {
  fileURLToPath,
} from "node:url";

import {
  runManagedStartup,
  runNextServer,
} from "./hostinger-managed-start.mjs";


/**
 * HOSTINGER_STORAGE_ROOT funciona também como
 * marcador explícito de deployment Managed.
 *
 * VPS e execução local não definem esta variável
 * e continuam iniciando o Next.js diretamente.
 */
export function shouldUseManagedStartup(
  env =
    process.env
) {
  return Boolean(
    env
      .HOSTINGER_STORAGE_ROOT
      ?.trim()
  );
}


export async function runApplicationStart({
  args =
    process.argv.slice(
      2
    ),
} = {}) {
  if (
    shouldUseManagedStartup()
  ) {
    console.log(
      "🚀 HOSTINGER_STORAGE_ROOT detectado; utilizando startup Hostinger Managed"
    );


    await runManagedStartup({
      nextArguments:
        args,
    });


    return;
  }


  /**
   * Fora do Hostinger Managed, npm start mantém
   * o comportamento tradicional:
   *
   *   next start [...args]
   */
  await runNextServer(
    process.env,
    args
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
  runApplicationStart()
    .catch(
      (
        error
      ) => {
        console.error(
          "❌ Falha ao iniciar a aplicação:",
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