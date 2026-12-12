import { initialAdminCredentials } from "../server/src/admin-bootstrap.ts";
import { sqlite } from "../server/src/db/sqlite.ts";
import { nodeMasterKey } from "../server/src/entry/node-config.ts";

const { db, connection } = sqlite(process.env.DATABASE_PATH ?? "data/translator.sqlite");
try {
  const account = await initialAdminCredentials(db, nodeMasterKey());
  if (account) console.log(`Username: ${account.username}\nTemporary password: ${account.password}`);
  else {
    console.error("No temporary administrator password is available.");
    process.exitCode = 1;
  }
} finally {
  connection.close();
}
