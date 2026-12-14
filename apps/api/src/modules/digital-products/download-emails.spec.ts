import "reflect-metadata";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ digitalPurchase: { findMany: vi.fn() }, digitalDownloadEvent: { findMany: vi.fn() } }));
vi.mock("@varejo/database", () => ({ prisma: db }));
import { DigitalCheckoutDto } from "./digital-products.dto";
import { DigitalProductsService } from "./digital-products.service";
import { PlatformController } from "../platform/platform.controller";

describe("library download emails", () => {
  it("requires a valid email and trims whitespace", async () => {
    const missing = plainToInstance(DigitalCheckoutDto, { format: "PDF" });
    const invalid = plainToInstance(DigitalCheckoutDto, { format: "KINDLE", email: "invalid" });
    const valid = plainToInstance(DigitalCheckoutDto, { format: "PDF", email: "  reader@example.com  " });
    expect(await validate(missing)).not.toHaveLength(0);
    expect(await validate(invalid)).not.toHaveLength(0);
    expect(await validate(valid)).toHaveLength(0);
    expect(valid.email).toBe("reader@example.com");
  });

  it("returns the recorded email for every download record, including beyond the first 100", async () => {
    db.digitalPurchase.findMany.mockResolvedValue(Array.from({ length: 101 }, (_, index) => ({ id: String(index), email: `reader${index}@example.com`, productSlug: "unknown", format: "PDF", downloadCount: 1, lastDownloadedAt: new Date("2026-01-01T12:00:00Z"), createdAt: new Date("2026-01-01T12:00:00Z") })));
    db.digitalDownloadEvent.findMany.mockResolvedValue([{ id: "event", purchase: { productSlug: "unknown", format: "PDF", email: "reader0@example.com" }, downloadedAt: new Date(), city: null, browser: null, ipAddress: null }]);
    const result = await new DigitalProductsService({} as any).englishFreeDownloads();
    expect(result.items).toHaveLength(101);
    expect(result.items[100].email).toBe("reader100@example.com");
    expect(result.events[0].email).toBe("reader0@example.com");
    expect(result.summary).toMatchObject({ downloads: 101, readers: 101 });
  });

  it("restricts the report to platform administrators", () => {
    const report = vi.fn();
    const controller = new PlatformController({} as any, {} as any, { englishFreeDownloads: report } as any);
    expect(() => controller.libraryDownloads({ identity: { tenantId: "other", roles: ["ADMIN"] } } as any)).toThrow();
    expect(report).not.toHaveBeenCalled();
    controller.libraryDownloads({ identity: { tenantId: "10000000-0000-4000-8000-000000000001", roles: ["PLATFORM_ADMIN"] } } as any);
    expect(report).toHaveBeenCalledOnce();
  });
});
