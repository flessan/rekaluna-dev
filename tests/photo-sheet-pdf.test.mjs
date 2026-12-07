import assert from "node:assert/strict";
import test from "node:test";
import { paginate } from "../src/features/quickprint/sheetSequence.ts";

const a = { id: "a" };
const b = { id: "b" };
const c = { id: "c" };
const p2 = { id: "p2", pdfPage: 2 };
const p4 = { id: "p4", pdfPage: 4 };

test("photo-only batches keep the existing grid pagination", () => {
  assert.deepEqual(paginate([a, b, c], 2), [{ photos: [a, b] }, { photos: [c] }]);
  assert.deepEqual(paginate([], 2), []);
});

test("moving a selected PDF page between photos splits the photo batch at that position", () => {
  assert.deepEqual(paginate([a, p2, b, c], 2), [{ photos: [a] }, { pdf: p2 }, { photos: [b, c] }]);
  assert.deepEqual(paginate([a, b, c, p2], 2), [{ photos: [a, b] }, { photos: [c] }, { pdf: p2 }]);
});

test("consecutive PDF pages each get a sheet in the chosen order", () => {
  assert.deepEqual(paginate([p4, p2, a, b], 2), [{ pdf: p4 }, { pdf: p2 }, { photos: [a, b] }]);
});
