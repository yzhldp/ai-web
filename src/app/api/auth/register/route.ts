import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { signToken, AUTH_COOKIE } from "@/lib/auth";
import { rateLimit, getClientIp, isHttpsRequest } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { registerSchema } from "@/lib/validation";

/** 同一 IP 每小时最多注册次数，防止批量注册 */
const REGISTER_LIMIT_PER_HOUR = 5;

/**
 * 注册接口
 * 校验账号（1-20位）与密码（8-20位，非纯数字），校验账号全局唯一
 * 成功后使用 bcryptjs 加密密码，签发 JWT 并写入 HttpOnly Cookie
 */
export async function POST(request: Request) {
  try {
    // 注册频次限制：注册即消耗 AI 额度，必须防刷
    const limited = rateLimit(
      `register:${getClientIp(request)}`,
      REGISTER_LIMIT_PER_HOUR,
      60 * 60 * 1000
    );
    if (!limited.ok) {
      return NextResponse.json(
        { error: "注册过于频繁，请稍后再试" },
        { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
      );
    }

    const body = await readJsonBody(request, 8 * 1024);
    if (!body.ok) {
      return NextResponse.json({ error: body.error }, { status: body.status });
    }
    const parsed = registerSchema.safeParse(body.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "账号和密码不能为空" },
        { status: 400 }
      );
    }
    const { username, password } = parsed.data;

    // 校验账号全局唯一
    const existing = await prisma.user.findUnique({
      where: { username },
    });
    if (existing) {
      return NextResponse.json(
        { error: "该账号已被注册，请更换账号" },
        { status: 409 }
      );
    }

    // 密码加密
    const hashedPassword = await bcrypt.hash(password, 10);

    let user;
    try {
      user = await prisma.user.create({
        data: {
          username,
          password: hashedPassword,
        },
      });
    } catch (error) {
      // 并发注册时唯一约束冲突仍返回 409，而不是 500
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        (error as { code?: string }).code === "P2002"
      ) {
        return NextResponse.json(
          { error: "该账号已被注册，请更换账号" },
          { status: 409 }
        );
      }
      throw error;
    }

    // 签发 JWT
    const token = await signToken({ uid: user.id, username: user.username });

    const response = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        avatar: user.avatar,
      },
    });

    // 写入 HttpOnly Cookie（7 天有效期）
    // 仅在 HTTPS 下标记 Secure，否则内网 http 访问时浏览器会丢弃 Cookie
    response.cookies.set(AUTH_COOKIE, token, {
      httpOnly: true,
      secure: isHttpsRequest(request),
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("注册失败:", error);
    return NextResponse.json({ error: "注册失败，请稍后重试" }, { status: 500 });
  }
}
