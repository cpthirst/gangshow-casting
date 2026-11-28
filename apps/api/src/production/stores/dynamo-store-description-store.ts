import { type StoreId, StoreImageDescription } from "@app/shared";
import { DeleteCommand, type DynamoDBDocumentClient, PutCommand } from "@aws-sdk/lib-dynamodb";
import { queryPartition } from "#/storage/dynamo-table.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";

/** A store's partition: outside every production's `PROD#<year>` (ADR 0043). */
const partitionOf = (store: StoreId) => `STORE#${store}`;
const IMAGE = "IMAGE#";

/** The stores' descriptions in the data table, one row per described image (ADR 0043). */
export function dynamoStoreDescriptionStore(
  db: DynamoDBDocumentClient,
  tableName: string,
): StoreDescriptionStore {
  const key = (store: StoreId, name: string) => ({ pk: partitionOf(store), sk: `${IMAGE}${name}` });
  const remove = async (store: StoreId, name: string) => {
    await db.send(new DeleteCommand({ TableName: tableName, Key: key(store, name) }));
  };
  return {
    async list(store) {
      const rows = await queryPartition(db, tableName, partitionOf(store), IMAGE);
      return new Map(
        rows.map(({ sk, description }) => [
          String(sk).slice(IMAGE.length),
          StoreImageDescription.parse(description),
        ]),
      );
    },
    async describe(store, name, description) {
      if (!description) return remove(store, name);
      const kept = StoreImageDescription.parse(description);
      await db.send(
        new PutCommand({ TableName: tableName, Item: { ...key(store, name), description: kept } }),
      );
    },
    remove,
  };
}
