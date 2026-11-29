import { mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LocalDiskStorage, MAX_IMAGE_BYTES, S3Storage, validateImage } from "@/server/providers/storage";

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32)]);
const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(32)]);
const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(8)]);

describe("validateImage", () => {
  it("accepts JPEG/PNG/WebP by magic bytes", () => {
    expect(validateImage(png).ext).toBe("png");
    expect(validateImage(jpg).ext).toBe("jpg");
    expect(validateImage(webp).ext).toBe("webp");
  });
  it("rejects scripts, SVG, HTML, empty and oversized files regardless of name", () => {
    for (const bad of ["<script>alert(1)</script>", "<svg xmlns='http://www.w3.org/2000/svg'/>", "GIF89a....", "%PDF-1.4"]) expect(() => validateImage(Buffer.from(bad))).toThrow();
    expect(() => validateImage(Buffer.alloc(0))).toThrow();
    expect(() => validateImage(Buffer.concat([jpg, Buffer.alloc(MAX_IMAGE_BYTES)]))).toThrow(/too large/);
  });
});

describe("storage adapters", () => {
  it("local adapter writes under a random key and deletes; refuses traversal", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "up-"));
    const s = new LocalDiskStorage(dir);
    const { key, url } = await s.put("business/x", png, "png");
    expect(url).toBe(`/uploads/${key}`);
    expect((await readFile(path.join(dir, key))).equals(png)).toBe(true);
    await s.delete("../../etc/passwd");
    await s.delete(key);
    await expect(readFile(path.join(dir, key))).rejects.toThrow();
  });
  it("s3 adapter sends PutObject with content type and builds public URL (fake client)", async () => {
    const sent: { input: Record<string, unknown> }[] = [];
    const s = new S3Storage({ send: async (c: { input: Record<string, unknown> }) => { sent.push(c); } } as never, "bkt", "https://cdn.example.com/");
    const { key, url } = await s.put("p", jpg, "jpg", "image/jpeg");
    expect(sent[0].input).toMatchObject({ Bucket: "bkt", Key: key, ContentType: "image/jpeg" });
    expect(url).toBe(`https://cdn.example.com/${key}`);
    await s.delete(key);
    expect(sent[1].input).toMatchObject({ Bucket: "bkt", Key: key });
  });
});
