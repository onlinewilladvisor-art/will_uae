import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: "Password sign-in is disabled. Please sign in with Email OTP.",
    },
    { status: 410 }
  );
}
