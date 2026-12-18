import { NextResponse } from "next/server";
import { AUTH_COOKIE } from "@/lib/auth";
import { isHttpsRequest } from "@/lib/rate-limit";

/**
 * 退出登录接口
 * 清除 HttpOnly Cookie，清除登录态
 */
export async function POST(request: Request) {
  const response = NextResponse.json({ success: true });
  response.cookies.set(AUTH_COOKIE, "", {
    httpOnly: true,
    secure: isHttpsRequest(request),
    sameSite: "lax",
    maxAge: 0,
    path: "/",
  });
  return response;
}
