import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { aTestTable, type TestTable } from "#/storage/dynamo.fixture.ts";
import { documentClient } from "#/storage/dynamo-table.ts";
import { dynamoStoreDescriptionStore } from "./dynamo-store-description-store.ts";
import { behavesAsAStoreDescriptionStore } from "./store-description-store.contract.ts";

describe("DynamoDB store descriptions", () => {
  let table: TestTable;
  beforeEach(async () => {
    table = await aTestTable();
  });
  afterEach(async () => {
    await table.drop();
  });

  behavesAsAStoreDescriptionStore(() => dynamoStoreDescriptionStore(table.db, table.tableName));

  it("reads descriptions saved through another connection", async () => {
    await dynamoStoreDescriptionStore(table.db, table.tableName).describe(
      "wardrobe",
      "crown.jpg",
      "Gold",
    );

    // A second client on the same table, as another API process would have.
    const again = dynamoStoreDescriptionStore(
      documentClient(new DynamoDBClient({})),
      table.tableName,
    );
    expect(await again.list("wardrobe")).toEqual(new Map([["crown.jpg", { description: "Gold" }]]));
  });
});
