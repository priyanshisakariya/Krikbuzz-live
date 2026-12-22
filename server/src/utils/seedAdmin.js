const bcrypt = require("bcryptjs");
const env = require("../config/env");
const { connectDatabase, disconnectDatabase } = require("../config/db");
const User = require("../models/user.model");
const { isValidEmail } = require("./validation");

const seedAdmin = async () => {
  const name = env.adminName.trim();
  const email = env.adminEmail.trim().toLowerCase();
  const password = env.adminPassword;

  if (!name || !email || !password) {
    throw new Error(
      "Missing required environment variables: ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD must all be set in server/.env."
    );
  }

  if (!isValidEmail(email)) {
    throw new Error("ADMIN_EMAIL must be a valid email address.");
  }

  if (password.length < 8) {
    throw new Error("ADMIN_PASSWORD must be at least 8 characters long.");
  }

  await connectDatabase();

  const passwordHash = await bcrypt.hash(password, 10);
  const existing = await User.findOne({ email }).select("+password");

  if (existing) {
    existing.name = name;
    existing.password = passwordHash;
    existing.role = "admin";
    await existing.save();
    console.log(`[seed] Updated existing admin account for ${email}`);
  } else {
    await User.create({
      name,
      email,
      password: passwordHash,
      role: "admin",
    });
    console.log(`[seed] Created admin account for ${email}`);
  }
};

if (require.main === module) {
  seedAdmin()
    .catch((err) => {
      console.error("[seed] Admin seed failed:", err.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await disconnectDatabase();
    });
}

module.exports = { seedAdmin };
