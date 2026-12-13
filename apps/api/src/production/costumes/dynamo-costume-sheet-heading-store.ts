import { CostumeSheetHeading } from "@app/shared";
import { type DynamoDBDocumentClient, GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { partitionFor, unchangedSince, withoutKeys, written } from "#/storage/dynamo-table.ts";
import {
  type CostumeSheetHeadingStore,
  emptyCostumeSheetHeading,
} from "./costume-sheet-heading-store.ts";

const HEADING = "COSTUMESHEETHEADING";

/** The costume sheet heading in the production data table: one row per production
 *  (ADR 0015), so deleting the production deletes it (ADR 0037). */
export function dynamoCostumeSheetHeadingStore(
  db: DynamoDBDocumentClient,
  tableName: string,
): CostumeSheetHeadingStore {
  const key = (productionId: string) => ({ pk: partitionFor(productionId), sk: HEADING });
  return {
    async get(productionId) {
      const { Item: row } = await db.send(
        new GetCommand({ TableName: tableName, Key: key(productionId), ConsistentRead: true }),
      );
      return row
        ? CostumeSheetHeading.parse(withoutKeys(row))
        : emptyCostumeSheetHeading(productionId);
    },

    async save(productionId, revision, fields) {
      const heading = CostumeSheetHeading.parse({
        productionId,
        ...fields,
        revision: revision + 1,
      });
      const saved = await written(() =>
        db.send(
          new PutCommand({
            TableName: tableName,
            Item: { ...key(productionId), ...heading },
            ...unchangedSince(revision),
          }),
        ),
      );
      return saved ? heading : "stale";
    },
  };
}
