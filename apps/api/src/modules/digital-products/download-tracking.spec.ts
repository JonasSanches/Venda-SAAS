import "reflect-metadata";
import { beforeEach, describe, expect, it, vi } from "vitest";
const db=vi.hoisted(()=>({digitalPurchase:{findUnique:vi.fn(),update:vi.fn()},digitalDownloadEvent:{create:vi.fn()}}));
vi.mock("@varejo/database",()=>({prisma:db}));
import { DigitalProductsService } from "./digital-products.service";
beforeEach(()=>vi.resetAllMocks());
describe("download access",()=>{
 it("does not record access when the download token is invalid",async()=>{
  db.digitalPurchase.findUnique.mockResolvedValue({id:"purchase",downloadToken:"correct",status:"APPROVED"});
  const service=new DigitalProductsService({} as never);
  await expect(service.download("purchase","wrong",{ipAddress:"203.0.113.1"})).rejects.toThrow("Download não encontrado");
  expect(db.digitalDownloadEvent.create).not.toHaveBeenCalled();expect(db.digitalPurchase.update).not.toHaveBeenCalled();
 });
});
