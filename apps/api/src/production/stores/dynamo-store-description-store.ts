import { type StoreId, StoreImageDetails } from "@app/shared";
import {
  DeleteCommand,
  type DynamoDBDocumentClient,
  GetCommand,
  TransactWriteCommand,
  UpdateCommand,
} from "@aws-sdk/lib-dynamodb";
import { queryPartition, withoutKeys, written } from "#/storage/dynamo-table.ts";
import type { StoreDescriptionStore } from "./store-description-store.ts";

/** A store's partition: outside every production's `PROD#<year>` (ADR 0043). */
const partitionOf = (store: StoreId) => `STORE#${store}`;
const IMAGE = "IMAGE#";

/** The stores' image details in the data table, one row per image with any: its description
 *  and its retirement, each an attribute of its own, so changing one never touches the other
 *  (ADR 0043). */
export function dynamoStoreDescriptionStore(
  db: DynamoDBDocumentClient,
  tableName: string,
): StoreDescriptionStore {
  const key = (store: StoreId, name: string) => ({ pk: partitionOf(store), sk: `${IMAGE}${name}` });
  const remove = async (store: StoreId, name: string) => {
    await db.send(new DeleteCommand({ TableName: tableName, Key: key(store, name) }));
  };
  // Sets one detail, or with undefined removes it, then removes the row if that left it with
  // none: unless the other detail was set meanwhile.
  async function change(store: StoreId, name: string, attribute: string, value: unknown) {
    await db.send(
      new UpdateCommand({
        TableName: tableName,
        Key: key(store, name),
        ...(value === undefined
          ? { UpdateExpression: "REMOVE #detail" }
          : {
              UpdateExpression: "SET #detail = :value",
              ExpressionAttributeValues: { ":value": value },
            }),
        ExpressionAttributeNames: { "#detail": attribute },
      }),
    );
    if (value !== undefined) return;
    await written(() =>
      db.send(
        new DeleteCommand({
          TableName: tableName,
          Key: key(store, name),
          ConditionExpression:
            "attribute_not_exists(#description) AND attribute_not_exists(#retired)",
          ExpressionAttributeNames: { "#description": "description", "#retired": "retired" },
        }),
      ),
    );
  }
  return {
    async list(store) {
      const rows = await queryPartition(db, tableName, partitionOf(store), IMAGE);
      return new Map(
        rows.map((row) => [
          String(row.sk).slice(IMAGE.length),
          StoreImageDetails.parse(withoutKeys(row)),
        ]),
      );
    },
    describe: (store, name, description) =>
      change(
        store,
        name,
        "description",
        description ? StoreImageDetails.shape.description.parse(description) : undefined,
      ),
    retire: (store, name, retired) =>
      change(store, name, "retired", retired && StoreImageDetails.shape.retired.parse(retired)),
    async move(store, from, to) {
      const { Item: row } = await db.send(
        new GetCommand({ TableName: tableName, Key: key(store, from), ConsistentRead: true }),
      );
      // Nothing to move: the new name starts with none, as it does in a file.
      if (!row) return remove(store, to);
      // Both or neither, so the details are never lost or under both names.
      await db.send(
        new TransactWriteCommand({
          TransactItems: [
            { Put: { TableName: tableName, Item: { ...row, ...key(store, to) } } },
            { Delete: { TableName: tableName, Key: key(store, from) } },
          ],
        }),
      );
    },
    remove,
  };
}
