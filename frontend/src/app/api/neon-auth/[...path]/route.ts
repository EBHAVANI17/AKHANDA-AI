import { NextRequest, NextResponse } from "next/server";

const AUTH_BASE_URL = process.env.NEON_AUTH_BASE_URL;

async function proxy(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  if (!AUTH_BASE_URL) {
    return NextResponse.json({ error: "NEON_AUTH_BASE_URL is not configured" }, { status: 500 });
  }
  const { path } = await context.params;
  const targetUrl = new URL(`${AUTH_BASE_URL.replace(/\/$/, "")}/${path.join("/")}`);
  targetUrl.search = request.nextUrl.search;

  const headers = new Headers();
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  const cookie = request.headers.get("cookie");
  if (cookie) headers.set("cookie", cookie);
  const authHeader = request.headers.get("authorization");
  if (authHeader) headers.set("authorization", authHeader);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const upstream = await fetch(targetUrl, {
    method: request.method,
    headers,
    body: hasBody ? await request.text() : undefined,
    redirect: "manual",
  });

  const respHeaders = new Headers();
  const upstreamCT = upstream.headers.get("content-type");
  if (upstreamCT) respHeaders.set("content-type", upstreamCT);
  const setCookie = upstream.headers.get("set-cookie");
  if (setCookie) respHeaders.set("set-cookie", setCookie);
  const location = upstream.headers.get("location");
  if (location) respHeaders.set("location", location);

  const body = await upstream.arrayBuffer();
  return new NextResponse(body, { status: upstream.status, headers: respHeaders });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
