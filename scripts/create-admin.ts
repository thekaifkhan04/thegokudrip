import "dotenv/config";
import { PrismaClient, AdminRole } from "@prisma/client";
import readline from "readline";

const prisma = new PrismaClient();

function ask(rl: readline.Interface, prompt: string): Promise<string> {
  return new Promise((resolve) => rl.question(prompt, (ans) => resolve(ans.trim())));
}

async function main() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const name = process.argv[2] || (await ask(rl, "Admin Full Name: "));
    const email = (process.argv[3] || (await ask(rl, "Admin OAuth Email: "))).toLowerCase();
    const roleInput = (process.argv[4] || "SUPER_ADMIN").toUpperCase();

    if (!name || !email || !email.includes("@")) {
      throw new Error("Name and valid OAuth email are required.");
    }

    const role: AdminRole =
      roleInput === "ADMIN"
        ? AdminRole.ADMIN
        : roleInput === "CUSTOMER_SUPPORT"
          ? AdminRole.CUSTOMER_SUPPORT
          : AdminRole.SUPER_ADMIN;

    const admin = await prisma.adminUser.upsert({
      where: { email },
      update: { name, role, isActive: true },
      create: { name, email, role, isActive: true },
    });

    console.log(`OAuth Admin allowlist ready: ${admin.email} (${admin.role})`);
  } finally {
    rl.close();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
