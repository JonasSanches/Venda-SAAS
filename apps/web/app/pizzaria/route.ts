export function GET(request: Request) {
  const url = new URL(request.url);
  url.pathname = "/pizzarias";
  return Response.redirect(url, 308);
}
