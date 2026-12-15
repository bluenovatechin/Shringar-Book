import { z } from "zod";

/**
 * A mobile number as stored on an account: digits only, without +91 or a leading 0
 * ("+91 98765-43210" → "9876543210"), so login works however it is typed.
 */
export const accountPhoneSchema = z
  .string()
  .transform((v) => v.replace(/\D/g, "").replace(/^(?:91|0)(?=\d{10}$)/, ""))
  .pipe(z.string().regex(/^\d{10,13}$/, "Enter a valid mobile number"));
