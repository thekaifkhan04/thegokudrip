import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, AdminRole } from "@prisma/client";
import readline from "readline";

const prisma = new PrismaClient();
const VALID_ROLES = new Set(["SUPER_ADMIN", "ADMIN", "CUSTOMER_SUPPORT"]);

function ask(rl: readline.Interface, prompt: string): Promise<string> {
  return new Promise((resolve) => rl.question(prompt, (ans) => resolve(ans.trim())));
}

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const name = process.argv[2] || (await ask(rl, "Admin Full Name: "));
    const email = (process.argv[3] || (await ask(rl, "Admin Email: "))).toLowerCase();

    const arg4 = process.argv[4]?.trim();
    const arg5 = process.argv[5]?.trim();
    const arg4IsRole = arg4 ? VALID_ROLES.has(arg4.toUpperCase()) : false;

    const password = arg4IsRole
      ? ""
      : arg4 !== undefined
        ? arg4
        : await ask(rl, "Admin Password (min 8 chars, leave blank for OAuth-only): ");

    const roleInput = (
      arg4IsRole ? arg4! : arg5 || (await ask(rl, "Role [SUPER_ADMIN/ADMIN/CUSTOMER_SUPPORT] (default SUPER_ADMIN): ")) || "SUPER_ADMIN"
    ).toUpperCase();

    if (!name || !email || !email.includes("@")) {
      throw new Error("Name and valid email are required.");
    }

    if (password && password.length < 8) {
      throw new Error("Password must be at least 8 characters.");
    }

    const role: AdminRole =
      roleInput === "ADMIN"
        ? AdminRole.ADMIN
        : roleInput === "CUSTOMER_SUPPORT"
          ? AdminRole.CUSTOMER_SUPPORT
          : AdminRole.SUPER_ADMIN;

    const passwordHash = password ? await bcrypt.hash(password, 12) : undefined;

    const admin = await prisma.adminUser.upsert({
      where: { email },
      update: {
        name,
        role,
        isActive: true,
        ...(passwordHash ? { passwordHash } : {}),
      },
      create: {
        name,
        email,
        role,
        isActive: true,
        ...(passwordHash ? { passwordHash } : {}),
      },
    });

    console.log(
      `Admin ready: ${admin.email} (${admin.role}) · password ${passwordHash ? "set" : "unchanged/OAuth-only"}`,
    );
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
