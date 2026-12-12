import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "softpear_customer_session";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;

function sessionEncryptionKey(): Buffer {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!stripeKey?.startsWith("sk_test_")) {
    throw new Error("A Stripe test key is required to encrypt buyer sessions.");
  }

  return createHash("sha256")
    .update(`softpear-customer-session:${stripeKey}`)
    .digest();
}

export function getCustomerIdFromRequest(
  request: NextRequest
): string | null {
  const token = request.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;

  const [ivText, ciphertextText, tagText] = token.split(".");
  if (!ivText || !ciphertextText || !tagText) return null;

  try {
    const decipher = createDecipheriv(
      "aes-256-gcm",
      sessionEncryptionKey(),
      Buffer.from(ivText, "base64url")
    );
    decipher.setAuthTag(Buffer.from(tagText, "base64url"));
    const customerId = Buffer.concat([
      decipher.update(Buffer.from(ciphertextText, "base64url")),
      decipher.final(),
    ]).toString();
    return /^cus_[A-Za-z0-9]+$/.test(customerId) ? customerId : null;
  } catch {
    return null;
  }
}

export function setCustomerSessionCookie(
  response: NextResponse,
  customerId: string
): void {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", sessionEncryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(customerId),
    cipher.final(),
  ]);
  const token = [
    iv.toString("base64url"),
    ciphertext.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
  ].join(".");

  response.cookies.set(
    COOKIE_NAME,
    token,
    {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE_SECONDS,
    }
  );
}
