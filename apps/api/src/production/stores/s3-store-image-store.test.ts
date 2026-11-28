import {
  CopyObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  NotFound,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { mockClient } from "aws-sdk-client-mock";
import { beforeEach, describe, expect, it } from "vitest";
import { s3StoreImageStore } from "./s3-store-image-store.ts";

const BUCKET = "made-up-files";
const s3 = mockClient(S3Client);
// Made-up keys, so a link can be signed without AWS.
const credentials = { accessKeyId: "MADEUPKEY", secretAccessKey: "made-up-secret" };
const store = () => s3StoreImageStore(new S3Client({ region: "eu-west-2", credentials }), BUCKET);

beforeEach(() => s3.reset());

describe("stores images in a bucket", () => {
  it("lists the store's own folder, outside every production's", async () => {
    s3.on(ListObjectsV2Command).resolves({
      Contents: [{ Key: "stores/scenery/throne.jpg", Size: 2_400_000 }],
    });

    expect(await store().list("scenery")).toEqual([{ name: "throne.jpg", size: 2_400_000 }]);
    expect(s3.commandCalls(ListObjectsV2Command)[0]?.args[0].input).toEqual({
      Bucket: BUCKET,
      Prefix: "stores/scenery/",
      Delimiter: "/",
    });
  });

  it("signs a link to the store's image, which saves it when asked to", async () => {
    s3.on(HeadObjectCommand).resolves({});

    const link = new URL((await store().linkTo("props", "crown.png", { download: true })) ?? "");

    expect(link.pathname).toBe("/stores/props/crown.png");
    expect(link.searchParams.get("response-content-type")).toBe("image/png");
    expect(link.searchParams.get("response-content-disposition")).toMatch(/^attachment;/);
  });

  it("signs a form that puts the image in the store's folder, and only there", async () => {
    s3.on(HeadObjectCommand).rejects(new NotFound({ message: "", $metadata: {} }));

    const upload = await store().uploadTo("scenery", "castle-backdrop.png", { replace: false });

    expect(upload).not.toBe("taken");
    expect(upload !== "taken" && upload.fields.key).toBe("stores/scenery/castle-backdrop.png");
  });

  it("deletes the image from the store's folder, and only there", async () => {
    s3.on(HeadObjectCommand).resolves({});

    expect(await store().remove("wardrobe", "tunic.jpg")).toBe("removed");
    expect(s3.commandCalls(DeleteObjectCommand)[0]?.args[0].input).toEqual({
      Bucket: BUCKET,
      Key: "stores/wardrobe/tunic.jpg",
    });
  });

  it("says an image already removed is gone, deleting nothing", async () => {
    s3.on(HeadObjectCommand).rejects(new NotFound({ message: "", $metadata: {} }));

    expect(await store().remove("wardrobe", "tunic.jpg")).toBe("gone");
    expect(s3.commandCalls(DeleteObjectCommand)).toEqual([]);
  });

  it("says whether the store holds an image, looking only in its folder", async () => {
    s3.on(HeadObjectCommand).resolves({});
    s3.on(HeadObjectCommand, { Key: "stores/wardrobe/cloak.jpg" }).rejects(
      new NotFound({ message: "", $metadata: {} }),
    );

    expect(await store().has("wardrobe", "crown.jpg")).toBe(true);
    expect(await store().has("wardrobe", "cloak.jpg")).toBe(false);
    expect(s3.commandCalls(HeadObjectCommand)[0]?.args[0].input).toEqual({
      Bucket: BUCKET,
      Key: "stores/wardrobe/crown.jpg",
    });
  });

  it("renames an image by copying it to its new key in the store's folder, then deleting the old", async () => {
    const missing = new NotFound({ message: "", $metadata: {} });
    s3.on(HeadObjectCommand).resolves({});
    s3.on(HeadObjectCommand, { Key: "stores/props/wooden sword+1.jpg" }).rejects(missing);

    expect(await store().rename("props", "IMG_4021.jpg", "wooden sword+1.jpg")).toBe("renamed");
    expect(s3.commandCalls(CopyObjectCommand)[0]?.args[0].input).toEqual({
      Bucket: BUCKET,
      Key: "stores/props/wooden sword+1.jpg",
      CopySource: `${BUCKET}/stores/props/IMG_4021.jpg`,
      IfNoneMatch: "*",
    });
    expect(s3.commandCalls(DeleteObjectCommand)[0]?.args[0].input).toEqual({
      Bucket: BUCKET,
      Key: "stores/props/IMG_4021.jpg",
    });
  });

  it("encodes the copy's source, so a name can't change which key it copies", async () => {
    s3.on(HeadObjectCommand).resolves({});
    s3.on(HeadObjectCommand, { Key: "stores/props/sword.jpg" }).rejects(
      new NotFound({ message: "", $metadata: {} }),
    );

    await store().rename("props", "a?b#c+d.jpg", "sword.jpg");

    expect(s3.commandCalls(CopyObjectCommand)[0]?.args[0].input.CopySource).toBe(
      `${BUCKET}/stores/props/a%3Fb%23c%2Bd.jpg`,
    );
  });

  it("refuses a name the store has, and says an image already gone is gone, moving nothing", async () => {
    s3.on(HeadObjectCommand).resolves({});
    expect(await store().rename("props", "IMG_4021.jpg", "treasure-chest.jpg")).toBe("taken");

    s3.on(HeadObjectCommand).rejects(new NotFound({ message: "", $metadata: {} }));
    expect(await store().rename("props", "IMG_4021.jpg", "wooden-sword.jpg")).toBe("gone");

    expect(s3.commandCalls(CopyObjectCommand)).toEqual([]);
    expect(s3.commandCalls(DeleteObjectCommand)).toEqual([]);
  });

  it("refuses a name another image took between the look and the copy, deleting nothing", async () => {
    s3.on(HeadObjectCommand).resolves({});
    s3.on(HeadObjectCommand, { Key: "stores/props/wooden-sword.jpg" }).rejects(
      new NotFound({ message: "", $metadata: {} }),
    );
    s3.on(CopyObjectCommand).rejects(
      new S3ServiceException({
        name: "PreconditionFailed",
        $fault: "client",
        $metadata: { httpStatusCode: 412 },
      }),
    );

    expect(await store().rename("props", "IMG_4021.jpg", "wooden-sword.jpg")).toBe("taken");
    expect(s3.commandCalls(DeleteObjectCommand)).toEqual([]);
  });

  it("takes the copy back if the old image can't be deleted, so the rename fails whole", async () => {
    s3.on(HeadObjectCommand).resolves({});
    s3.on(HeadObjectCommand, { Key: "stores/props/wooden-sword.jpg" }).rejects(
      new NotFound({ message: "", $metadata: {} }),
    );
    s3.on(DeleteObjectCommand, { Key: "stores/props/IMG_4021.jpg" }).rejects(new Error("down"));

    await expect(store().rename("props", "IMG_4021.jpg", "wooden-sword.jpg")).rejects.toThrow(
      "down",
    );
    expect(s3.commandCalls(DeleteObjectCommand).map((call) => call.args[0].input.Key)).toEqual([
      "stores/props/IMG_4021.jpg",
      "stores/props/wooden-sword.jpg",
    ]);
  });
});
