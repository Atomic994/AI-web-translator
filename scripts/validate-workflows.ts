import { readFileSync } from "node:fs";

const files = [".github/workflows/docker.yml", ".github/workflows/backfill-dockerhub.yml"];

for (const file of files) {
  const source = readFileSync(file, "utf8");
  const name = /^name:\s*(.+)$/m.exec(source)?.[1]?.trim();
  const jobs = source.split(/^jobs:\s*$/m)[1];
  if (!name || !jobs || !/^ {2}[\w-]+:/m.test(jobs)) throw new Error(`${file} is missing a workflow name or jobs`);
  if (/\t/.test(source)) throw new Error(`${file} contains a tab indentation character`);
  console.log(`${file}: ${name}`);
}
