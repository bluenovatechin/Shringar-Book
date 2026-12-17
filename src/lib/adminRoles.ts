import { prisma } from "./prisma";
import { isOwnerEmail } from "./errorLog";

/**
 * The owner is the admin who may add, suspend or reset other admins.
 * Owners are the emails in OWNER_EMAILS. If that isn't set, the first admin
 * account ever created is the owner, so the panel never ends up with nobody in charge.
 */
export async function isOwnerAdmin(userId: string): Promise<boolean> {
  const me = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, role: true } });
  if (!me || me.role !== "ADMIN") return false;
  if ((process.env.OWNER_EMAILS ?? "").trim()) return isOwnerEmail(me.email);
  const first = await prisma.user.findFirst({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true } });
  return first?.id === userId;
}

/** Ids of every owner admin, for protecting them from being suspended. */
export async function ownerAdminIds(): Promise<string[]> {
  const admins = await prisma.user.findMany({ where: { role: "ADMIN" }, orderBy: { createdAt: "asc" }, select: { id: true, email: true } });
  if ((process.env.OWNER_EMAILS ?? "").trim()) return admins.filter((a) => isOwnerEmail(a.email)).map((a) => a.id);
  return admins.slice(0, 1).map((a) => a.id);
}
