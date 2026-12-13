import type { FastifyRequest } from "fastify";

const clean = (value:unknown,limit:number) => {
  if (typeof value !== "string") return undefined;
  let decoded=value; try { decoded=decodeURIComponent(value); } catch {}
  return decoded.trim().slice(0,limit) || undefined;
};
export function downloadMetadata(request:FastifyRequest) {
  const forwarded=request.headers["x-forwarded-for"];
  const first=Array.isArray(forwarded)?forwarded[0]:forwarded?.split(",")[0];
  const ua=clean(request.headers["user-agent"],1000)?.toLowerCase()??"";
  const browser=ua.includes("edg/")?"Edge":ua.includes("opr/")?"Opera":ua.includes("firefox/")||ua.includes("fxios/")?"Firefox":ua.includes("chrome/")||ua.includes("crios/")?"Chrome":ua.includes("safari/")?"Safari":ua?"Outro":undefined;
  return {ipAddress:clean(first,64)??clean(request.headers["x-real-ip"],64)??clean(request.ip,64),city:clean(request.headers["x-vercel-ip-city"]??request.headers["cf-ipcity"],120),browser};
}
