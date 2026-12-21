import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Password registration is disabled. Please start at /start or sign in with Email OTP.",
    },
    { status: 410 }
  );
}
