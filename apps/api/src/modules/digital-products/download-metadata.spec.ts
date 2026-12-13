import { describe, expect, it } from "vitest";
import type { FastifyRequest } from "fastify";
import { downloadMetadata } from "./download-metadata";
describe("download metadata",()=>{
 it("records the forwarded address, available city and browser",()=>{
  expect(downloadMetadata({headers:{"x-forwarded-for":"203.0.113.9, 10.0.0.2","cf-ipcity":"S%C3%A3o%20Paulo","user-agent":"Mozilla/5.0 Chrome/120 Safari/537"},ip:"10.0.0.3"} as unknown as FastifyRequest)).toEqual({ipAddress:"203.0.113.9",city:"São Paulo",browser:"Chrome"});
 });
 it("leaves missing city and browser unavailable",()=>{
  expect(downloadMetadata({headers:{},ip:"203.0.113.1"} as unknown as FastifyRequest)).toEqual({ipAddress:"203.0.113.1",city:undefined,browser:undefined});
 });
});
