import { afterEach, beforeEach, describe } from "vitest";
import { aTestTable, type TestTable } from "#/storage/dynamo.fixture.ts";
import { behavesAsACostumeSheetHeadingStore } from "./costume-sheet-heading-store.contract.ts";
import { dynamoCostumeSheetHeadingStore } from "./dynamo-costume-sheet-heading-store.ts";

describe("DynamoDB costume sheet heading store", () => {
  let table: TestTable;
  beforeEach(async () => {
    table = await aTestTable();
  });
  afterEach(async () => {
    await table.drop();
  });

  behavesAsACostumeSheetHeadingStore(() =>
    dynamoCostumeSheetHeadingStore(table.db, table.tableName),
  );
});
