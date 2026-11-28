import { ProductionId } from "@app/shared";
import {
  ConditionalCheckFailedException,
  type DynamoDBClient,
  TransactionCanceledException,
} from "@aws-sdk/client-dynamodb";
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  QueryCommand,
  type QueryCommandInput,
} from "@aws-sdk/lib-dynamodb";

// The production data table (ADR 0015): partition key "pk" and sort key "sk", matching
// infra/lib/app-stack.ts. Each production is one partition; each entity is one item.

// For every store: optional fields left out (like a member's notes) are simply not stored.
export const documentClient = (client: DynamoDBClient) =>
  DynamoDBDocumentClient.from(client, { marshallOptions: { removeUndefinedValues: true } });

/** Each production's one row of counters and markers, such as the next cast id. */
export const META = "META";

/** A row without its table keys: the entity as stored. */
export const withoutKeys = ({ pk: _pk, sk: _sk, ...entity }: Record<string, unknown>) => entity;

/** A production's partition. The id is checked, as it is for the file stores' folders. */
export function partitionFor(productionId: string) {
  if (!ProductionId.safeParse(productionId).success) throw new Error("Invalid production id");
  return `PROD#${productionId}`;
}

/** Every row a query matches, page by page, read consistently, so a read straight after a
 *  write sees it. */
export async function queryRows(
  db: DynamoDBDocumentClient,
  query: Omit<QueryCommandInput, "ConsistentRead" | "ExclusiveStartKey">,
) {
  const items: Record<string, unknown>[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new QueryCommand({ ...query, ConsistentRead: true, ExclusiveStartKey: startKey }),
    );
    items.push(...(page.Items ?? []));
    startKey = page.LastEvaluatedKey;
  } while (startKey);
  return items;
}

/** Every row in a partition whose sort key starts with `prefix`. */
export const queryPartition = (
  db: DynamoDBDocumentClient,
  tableName: string,
  pk: string,
  prefix: string,
) =>
  queryRows(db, {
    TableName: tableName,
    KeyConditionExpression: "pk = :pk AND begins_with(sk, :prefix)",
    ExpressionAttributeValues: { ":pk": pk, ":prefix": prefix },
  });

/** Every item in a production whose sort key starts with `prefix`. */
export const queryAll = (
  db: DynamoDBDocumentClient,
  tableName: string,
  productionId: string,
  prefix: string,
) => queryPartition(db, tableName, partitionFor(productionId), prefix);

/** Deletes, for good, every row in a production whose sort key starts with `prefix` and that
 *  `drop` picks. */
export async function deleteRowsWhere(
  db: DynamoDBDocumentClient,
  tableName: string,
  productionId: string,
  prefix: string,
  drop: (row: Record<string, unknown>) => boolean,
) {
  const rows = await queryAll(db, tableName, productionId, prefix);
  for (const row of rows.filter(drop)) {
    await db.send(
      new DeleteCommand({
        TableName: tableName,
        Key: { pk: partitionFor(productionId), sk: row.sk },
      }),
    );
  }
}

/** Deletes, for good, every row in a production whose sort key starts with `prefix` and whose
 *  item isn't in `itemIds`: keepOnlyItems for a store whose rows each name their item. */
export const deleteRowsOfItemsNotIn = (
  db: DynamoDBDocumentClient,
  tableName: string,
  productionId: string,
  prefix: string,
  itemIds: string[],
) =>
  deleteRowsWhere(
    db,
    tableName,
    productionId,
    prefix,
    ({ itemId }) => !itemIds.includes(String(itemId)),
  );

/** Whether a write was refused by its condition, e.g. a stale revision. */
export const conditionFailed = (error: unknown) => error instanceof ConditionalCheckFailedException;

/** The condition for writing a row only if it's still at `revision`. */
export const atRevision = (revision: number) => ({
  ConditionExpression: "revision = :revision",
  ExpressionAttributeValues: { ":revision": revision },
});

/** The condition for writing a row only if it's still at the revision it was read at: none
 *  yet for revision 0. */
export const unchangedSince = (revision: number) =>
  revision === 0 ? { ConditionExpression: "attribute_not_exists(pk)" } : atRevision(revision);

/** Runs a conditional write: true if it was written, false if its condition failed. */
export async function written(write: () => Promise<unknown>) {
  try {
    await write();
    return true;
  } catch (error) {
    if (conditionFailed(error)) return false;
    throw error;
  }
}

/** Runs a transaction: undefined if it was written, or the positions of the writes whose
 *  conditions failed (so the caller can say why, e.g. a stale revision or a taken name). */
export async function transacted(write: () => Promise<unknown>): Promise<number[] | undefined> {
  try {
    await write();
    return undefined;
  } catch (error) {
    if (!(error instanceof TransactionCanceledException)) throw error;
    const failed = (error.CancellationReasons ?? []).flatMap((reason, i) =>
      reason.Code === "ConditionalCheckFailed" ? [i] : [],
    );
    // Cancelled for another reason, such as a clash with another transaction: not a refusal.
    if (failed.length === 0) throw error;
    return failed;
  }
}
