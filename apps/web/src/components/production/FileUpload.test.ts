import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as confirmDialog from "@/components/common/ConfirmDialog.fixture.ts";
import { aFile, chooseFiles, dropOnto } from "@/services/file-upload.fixture.ts";
import { type UploadResult, uploadFile, uploadsAtOnce } from "@/services/file-upload.ts";
import FileUpload from "./FileUpload.vue";

// The upload area every file page shares, for one file or a batch, and the list of what a batch
// didn't upload (stores FR9, FR10, FR11, FR13).
// The file pages' own tests cover the one-file upload's checks, questions and failures.

vi.mock("@/services/file-upload.ts", async (original) => ({
  ...(await original<typeof import("@/services/file-upload.ts")>()),
  uploadFile: vi.fn(),
}));

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.mocked(uploadFile).mockReset().mockResolvedValue("uploaded");
});
afterEach(() => {
  document.body.innerHTML = "";
});

const PATH = "/api/stores/wardrobe/uploads";
const MB = 1_000_000;

/** The Wardrobe store's upload area, holding the names given. */
function openUpload(names: string[] = []) {
  return mount(
    confirmDialog.withConfirmDialog(FileUpload, { path: PATH, names, imagesOnly: true }),
    {
      attachTo: document.body,
    },
  );
}

const area = (wrapper: VueWrapper) => wrapper.getComponent(FileUpload);
const changes = (wrapper: VueWrapper) => area(wrapper).emitted("changed")?.length ?? 0;
const problems = (wrapper: VueWrapper) =>
  area(wrapper)
    .emitted("problem")
    ?.map(([said]) => said);
const status = (wrapper: VueWrapper) => wrapper.get("[data-test=upload-status]").text();
const sentNames = () => vi.mocked(uploadFile).mock.calls.map(([, file]) => file.name);
const batch = () => [aFile("cloak.jpg", MB), aFile("crown.jpg", MB), aFile("tunic.jpg", MB)];

/** Holds each upload until the test finishes it (uploaded, unless it says otherwise), counting
 *  the most under way at once. */
function holdUploads() {
  const going: {
    name: string;
    progress: (fraction: number) => void;
    end: (result: UploadResult) => void;
  }[] = [];
  let most = 0;
  vi.mocked(uploadFile).mockImplementation((_path, file, { onProgress }) => {
    return new Promise<UploadResult>((resolve) => {
      const upload = {
        name: file.name,
        progress: onProgress,
        end: (result: UploadResult) => {
          going.splice(going.indexOf(upload), 1);
          resolve(result);
        },
      };
      going.push(upload);
      most = Math.max(most, going.length);
    });
  });
  const find = (name: string) => {
    const found = going.find((upload) => upload.name === name);
    if (!found) throw new Error(`${name} isn't uploading`);
    return found;
  };
  return {
    going,
    most: () => most,
    progress: async (name: string, fraction: number) => {
      find(name).progress(fraction);
      await flushPromises();
    },
    finish: async (name: string, result: UploadResult = "uploaded") => {
      find(name).end(result);
      await flushPromises();
    },
  };
}

describe("Uploading many files at once", () => {
  it("takes many files from the picker, and uploads each one chosen", async () => {
    const wrapper = openUpload();

    await chooseFiles(wrapper, ...batch());

    expect(wrapper.get("[data-test=upload-input]").attributes()).toHaveProperty("multiple");
    expect(sentNames()).toEqual(["cloak.jpg", "crown.jpg", "tunic.jpg"]);
    expect(changes(wrapper)).toBe(3);
  });

  it("uploads each of many files dropped at once", async () => {
    const wrapper = openUpload();

    await dropOnto(wrapper, ...batch());

    expect(sentNames()).toEqual(["cloak.jpg", "crown.jpg", "tunic.jpg"]);
    expect(problems(wrapper)).not.toContain("Drop one file at a time.");
  });

  it("uploads one file chosen alone, as before", async () => {
    const wrapper = openUpload();

    await chooseFiles(wrapper, aFile("cloak.jpg"));

    expect(
      vi
        .mocked(uploadFile)
        .mock.calls.map(([path, file, { replace }]) => [path, file.name, replace]),
    ).toEqual([[PATH, "cloak.jpg", false]]);
    expect(changes(wrapper)).toBe(1);
    expect(status(wrapper)).toBe("cloak.jpg uploaded");
  });

  it("asks nothing before every file of a batch has gone", async () => {
    const uploads = holdUploads();
    const wrapper = openUpload();

    await chooseFiles(wrapper, ...batch());

    expect(confirmDialog.confirmation()).toBeUndefined();
    expect(wrapper.find("input:not([type=file]), textarea, select").exists()).toBe(false);
    for (const name of ["cloak.jpg", "crown.jpg", "tunic.jpg"]) await uploads.finish(name);
    expect(sentNames()).toEqual(["cloak.jpg", "crown.jpg", "tunic.jpg"]);
  });

  it("shows which of the batch is uploading, and how much of the whole batch has gone", async () => {
    const uploads = holdUploads();
    const wrapper = openUpload();
    await chooseFiles(wrapper, ...batch());

    await uploads.finish("cloak.jpg");
    await uploads.progress("crown.jpg", 0.5);

    const progress = wrapper.get("[data-test=upload-progress]");
    expect(progress.text()).toBe("Uploading 2 of 3: 1.5 MB of 3 MB");
    const bar = progress.get("progress").element;
    if (!(bar instanceof HTMLProgressElement)) throw new Error("expected a progress bar");
    expect(bar.value / bar.max).toBe(0.5);
  });

  it("has each file join the page as it finishes, while the rest go on", async () => {
    const uploads = holdUploads();
    const wrapper = openUpload();
    await chooseFiles(wrapper, ...batch());

    await uploads.finish("cloak.jpg");

    expect(changes(wrapper)).toBe(1);
    expect(uploads.going.map((upload) => upload.name)).toEqual(["crown.jpg", "tunic.jpg"]);
  });

  it("uploads only a few of a big batch at once, and finishes them all", async () => {
    const uploads = holdUploads();
    const wrapper = openUpload();
    const photos = Array.from({ length: 50 }, (_, at) => aFile(`photo-${at + 1}.jpg`));

    await chooseFiles(wrapper, ...photos);
    while (uploads.going[0]) await uploads.finish(uploads.going[0].name);

    expect(uploads.most()).toBe(uploadsAtOnce);
    expect(uploads.most()).toBeGreaterThan(1);
    expect(sentNames()).toHaveLength(50);
    expect(changes(wrapper)).toBe(50);
  });

  it("announces only a batch's start and end, nothing for each file between", async () => {
    const uploads = holdUploads();
    const wrapper = openUpload();

    await chooseFiles(wrapper, ...batch());
    expect(status(wrapper)).toBe("Uploading 3 files");
    await uploads.progress("cloak.jpg", 0.5);
    await uploads.finish("cloak.jpg");
    await uploads.finish("crown.jpg");
    expect(status(wrapper)).toBe("Uploading 3 files");

    await uploads.finish("tunic.jpg");
    expect(status(wrapper)).toBe("3 files uploaded");
  });

  it("uploads nothing dropped during a batch, saying to wait", async () => {
    const uploads = holdUploads();
    const wrapper = openUpload();
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("tunic.jpg"));

    await dropOnto(wrapper, aFile("crown.jpg"));

    expect(problems(wrapper)?.at(-1)).toBe("Wait for the upload to finish.");
    await uploads.finish("cloak.jpg");
    await uploads.finish("tunic.jpg");
    expect(sentNames()).toEqual(["cloak.jpg", "tunic.jpg"]);
  });
});

const listed = (wrapper: VueWrapper) =>
  wrapper.findAll("[data-test=not-uploaded] li").map((line) => line.text());
const listShows = (wrapper: VueWrapper) => wrapper.find("[data-test=not-uploaded]").exists();

/** Has each named upload end as given, the rest uploading. */
function uploadsEnd(ends: Record<string, UploadResult>) {
  vi.mocked(uploadFile).mockImplementation(async (_path, file) => ends[file.name] ?? "uploaded");
}

describe("The files a batch didn't upload", () => {
  it("uploads the rest, then lists each file refused before it started, and why", async () => {
    const wrapper = openUpload(["crown.jpg"]);

    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("notes.pdf"), aFile("gown.jpg", 120 * MB));

    expect(sentNames()).toEqual(["cloak.jpg"]);
    expect(listed(wrapper)).toEqual([
      "notes.pdf isn't an image the store keeps, so it wasn't uploaded.",
      "gown.jpg is over 100 MB, so it wasn't uploaded.",
    ]);
  });

  it("keeps back a name already there, uploading nothing over it, and lists it", async () => {
    const wrapper = openUpload(["crown.jpg"]);

    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("crown.jpg"));

    expect(sentNames()).toEqual(["cloak.jpg"]);
    expect(listed(wrapper)).toEqual([
      "There's already a file called crown.jpg, so it wasn't uploaded.",
    ]);
  });

  it("uploads the first of a name the batch has twice, and lists the second", async () => {
    const wrapper = openUpload();

    await chooseFiles(wrapper, aFile("crown.jpg", 2 * MB), aFile("crown.jpg", 3 * MB));

    expect(vi.mocked(uploadFile).mock.calls.map(([, file]) => [file.name, file.size])).toEqual([
      ["crown.jpg", 2 * MB],
    ]);
    expect(listed(wrapper)).toEqual([
      "crown.jpg is in the batch twice, so the second wasn't uploaded.",
    ]);
  });

  it("keeps back only the first of a name already there that the batch has twice, replacing it alone", async () => {
    const wrapper = openUpload(["crown.jpg"]);
    await chooseFiles(wrapper, aFile("crown.jpg", 2 * MB), aFile("crown.jpg", 3 * MB));
    expect(listed(wrapper)).toEqual([
      "There's already a file called crown.jpg, so it wasn't uploaded.",
      "crown.jpg is in the batch twice, so the second wasn't uploaded.",
    ]);

    await wrapper.get("[data-test=replace-kept-back]").trigger("click");
    await confirmDialog.goAhead();

    expect(vi.mocked(uploadFile).mock.calls.map(([, file]) => [file.name, file.size])).toEqual([
      ["crown.jpg", 2 * MB],
    ]);
  });

  it("keeps back a name added elsewhere since the page loaded, and lists it", async () => {
    uploadsEnd({ "crown.jpg": "taken" });
    const wrapper = openUpload();

    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("crown.jpg"));

    expect(sentNames()).toEqual(["cloak.jpg", "crown.jpg"]);
    expect(listed(wrapper)).toEqual([
      "There's already a file called crown.jpg, so it wasn't uploaded.",
    ]);
  });

  it("replaces the kept-back files in one step, once confirmed, and the list goes", async () => {
    const wrapper = openUpload(["crown.jpg"]);
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("crown.jpg"));
    vi.mocked(uploadFile).mockClear();

    await wrapper.get("[data-test=replace-kept-back]").trigger("click");
    expect(confirmDialog.confirmation()).toEqual({
      question: "Replace 1 file? The old copy can't be brought back.",
      buttons: ["Replace file", "Cancel"],
    });
    await confirmDialog.goAhead();

    expect(
      vi.mocked(uploadFile).mock.calls.map(([, file, { replace }]) => [file.name, replace]),
    ).toEqual([["crown.jpg", true]]);
    expect(listShows(wrapper)).toBe(false);
  });

  it("asks once before replacing many kept-back files", async () => {
    const wrapper = openUpload(["crown.jpg", "tunic.jpg"]);
    await chooseFiles(wrapper, ...batch());

    await wrapper.get("[data-test=replace-kept-back]").trigger("click");

    expect(confirmDialog.confirmation()?.question).toBe(
      "Replace 2 files? The old copies can't be brought back.",
    );
  });

  it("replaces nothing when the replace is cancelled, keeping the list", async () => {
    const wrapper = openUpload(["crown.jpg"]);
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("crown.jpg"));
    vi.mocked(uploadFile).mockClear();

    await wrapper.get("[data-test=replace-kept-back]").trigger("click");
    await confirmDialog.cancelConfirmation();

    expect(sentNames()).toEqual([]);
    expect(listed(wrapper)).toHaveLength(1);
  });

  it("tries a failed replacement again as a replacement", async () => {
    const wrapper = openUpload(["crown.jpg"]);
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("crown.jpg"));
    uploadsEnd({ "crown.jpg": "failed" });
    await wrapper.get("[data-test=replace-kept-back]").trigger("click");
    await confirmDialog.goAhead();
    uploadsEnd({});
    vi.mocked(uploadFile).mockClear();

    await wrapper.get("[data-test=try-again-failed]").trigger("click");
    await flushPromises();

    expect(
      vi.mocked(uploadFile).mock.calls.map(([, file, { replace }]) => [file.name, replace]),
    ).toEqual([["crown.jpg", true]]);
    expect(listShows(wrapper)).toBe(false);
  });

  it("offers no replace when nothing was kept back", async () => {
    uploadsEnd({ "cloak.jpg": "failed" });
    const wrapper = openUpload();

    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("tunic.jpg"));

    expect(wrapper.find("[data-test=replace-kept-back]").exists()).toBe(false);
  });

  it("tries the failed files again in one step, and the list goes once they've uploaded", async () => {
    uploadsEnd({ "cloak.jpg": "failed", "tunic.jpg": "failed" });
    const wrapper = openUpload();
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("crown.jpg"), aFile("tunic.jpg"));
    uploadsEnd({});
    vi.mocked(uploadFile).mockClear();

    await wrapper.get("[data-test=try-again-failed]").trigger("click");
    await flushPromises();

    expect(sentNames()).toEqual(["cloak.jpg", "tunic.jpg"]);
    expect(listShows(wrapper)).toBe(false);
  });

  it("keeps listing a file that fails again", async () => {
    uploadsEnd({ "cloak.jpg": "failed", "tunic.jpg": "failed" });
    const wrapper = openUpload();
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("tunic.jpg"));
    uploadsEnd({ "tunic.jpg": "failed" });

    await wrapper.get("[data-test=try-again-failed]").trigger("click");
    await flushPromises();

    expect(listed(wrapper)).toEqual([
      "tunic.jpg wasn't uploaded. Check your connection and try again.",
    ]);
  });

  it("shows no list when every file of a batch uploads", async () => {
    const wrapper = openUpload();

    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("tunic.jpg"));

    expect(listShows(wrapper)).toBe(false);
  });

  it("announces the list once, when the batch ends, and not each file as it fails", async () => {
    const uploads = holdUploads();
    const wrapper = openUpload();
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("notes.pdf"), aFile("tunic.jpg"));

    await uploads.finish("cloak.jpg", "failed");
    expect(status(wrapper)).toBe("Uploading 2 files");
    expect(listShows(wrapper)).toBe(false);
    await uploads.finish("tunic.jpg");

    expect(status(wrapper)).toBe(
      "1 file uploaded. notes.pdf isn't an image the store keeps, so it wasn't uploaded. " +
        "cloak.jpg wasn't uploaded. Check your connection and try again.",
    );
    const live = wrapper.findAll("[role], [aria-live]").map((each) => each.attributes("data-test"));
    expect(live).toEqual(["upload-status"]);
  });

  it.each([
    ["another batch", [aFile("crown.jpg"), aFile("tunic.jpg")]],
    ["a single file", [aFile("crown.jpg")]],
  ])("clears the list as soon as %s starts", async (_, next) => {
    const uploads = holdUploads();
    const wrapper = openUpload();
    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("notes.pdf"));
    await uploads.finish("cloak.jpg");
    expect(listShows(wrapper)).toBe(true);

    await chooseFiles(wrapper, ...next);

    expect(uploads.going).toHaveLength(next.length);
    expect(listShows(wrapper)).toBe(false);
  });

  it("asks before replacing a name already there chosen alone, showing no list", async () => {
    const wrapper = openUpload(["crown.jpg"]);

    await chooseFiles(wrapper, aFile("crown.jpg"));

    expect(confirmDialog.confirmation()?.question).toBe(
      "Replace crown.jpg? The old copy can't be brought back.",
    );
    expect(listShows(wrapper)).toBe(false);
  });

  it("lists every file of a batch where nothing uploads", async () => {
    const wrapper = openUpload(["crown.jpg"]);

    await chooseFiles(wrapper, aFile("notes.pdf"), aFile("crown.jpg"));

    expect(sentNames()).toEqual([]);
    expect(listed(wrapper)).toEqual([
      "notes.pdf isn't an image the store keeps, so it wasn't uploaded.",
      "There's already a file called crown.jpg, so it wasn't uploaded.",
    ]);
  });

  it("lists every file of a batch where each fails, never saying 0 files uploaded", async () => {
    uploadsEnd({ "cloak.jpg": "failed", "tunic.jpg": "failed" });
    const wrapper = openUpload();

    await chooseFiles(wrapper, aFile("cloak.jpg"), aFile("tunic.jpg"));

    expect(status(wrapper)).not.toContain("0 files uploaded");
    expect(listed(wrapper)).toEqual([
      "cloak.jpg wasn't uploaded. Check your connection and try again.",
      "tunic.jpg wasn't uploaded. Check your connection and try again.",
    ]);
  });
});
