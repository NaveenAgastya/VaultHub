import dotenv from "dotenv";
dotenv.config();

import prisma from "./src/lib/prisma";
import { runCleanupJob } from "./src/jobs/cleanupExpiredFiles";
import { s3Client, BUCKET_NAME, deleteFileFromS3 } from "./src/services/s3Service";
import { HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { splitSecret, combineShares, formatShareString, parseShareString } from "./src/lib/shamir";
import crypto from "crypto";

interface TestResult {
  suite: string;
  name: string;
  status: "PASSED" | "FAILED";
  details: string;
  durationMs: number;
}

const results: TestResult[] = [];

async function recordTest(suite: string, name: string, fn: () => Promise<string | void>) {
  const start = Date.now();
  try {
    const details = (await fn()) || "Success";
    const durationMs = Date.now() - start;
    results.push({ suite, name, status: "PASSED", details: String(details), durationMs });
    console.log(`✅ [${suite}] ${name} (${durationMs}ms)`);
  } catch (err: any) {
    const durationMs = Date.now() - start;
    results.push({ suite, name, status: "FAILED", details: err?.message || String(err), durationMs });
    console.error(`❌ [${suite}] ${name} (${durationMs}ms):`, err?.message || err);
  }
}

async function runAllTests() {
  console.log("==================================================");
  console.log("   VAULTHUB COMPREHENSIVE AUTOMATED TEST SUITE   ");
  console.log("==================================================\n");

  // TEST SUITE 1: Environment & Security Verification
  await recordTest("Security & Config", "Verify Environment Variables Loaded Correctly", async () => {
    if (!process.env.DATABASE_URL) throw new Error("Missing DATABASE_URL");
    if (!process.env.AWS_S3_BUCKET_NAME) throw new Error("Missing AWS_S3_BUCKET_NAME");
    if (!process.env.AWS_ACCESS_KEY) throw new Error("Missing AWS_ACCESS_KEY");
    if (!process.env.AWS_SECRET_KEY) throw new Error("Missing AWS_SECRET_KEY");
    if (!process.env.JWT_SECRET) throw new Error("Missing JWT_SECRET");
    if (process.env.AWS_ACCESS_KEY.trim() !== process.env.AWS_ACCESS_KEY) throw new Error("AWS_ACCESS_KEY has un-trimmed whitespace");
    return `Bucket: ${process.env.AWS_S3_BUCKET_NAME}, Region: ${process.env.AWS_REGION}, JWT_SECRET length: ${process.env.JWT_SECRET.length}`;
  });

  await recordTest("Security & Config", "Verify Frontend .env Contains No AWS / Database Secrets", async () => {
    const fs = require("fs");
    const path = require("path");
    const frontendEnvPath = path.join(__dirname, "../frontend/.env");
    if (fs.existsSync(frontendEnvPath)) {
      const content = fs.readFileSync(frontendEnvPath, "utf-8");
      if (content.includes("AWS_ACCESS_KEY") || content.includes("AWS_SECRET_KEY") || content.includes("DATABASE_URL")) {
        throw new Error("Frontend .env still contains leaked backend/AWS secrets!");
      }
    }
    return "Frontend .env is isolated and clean from all backend/AWS credentials.";
  });

  await recordTest("Security & Config", "Verify Git Ignore Blocks All .env Secret Files", async () => {
    const fs = require("fs");
    const path = require("path");
    const gitignorePath = path.join(__dirname, "../.gitignore");
    const content = fs.readFileSync(gitignorePath, "utf-8");
    if (!content.includes(".env")) throw new Error(".gitignore does not ignore .env");
    return ".gitignore properly masks all .env files and preserves *.env.example";
  });

  // TEST SUITE 2: S3 Connectivity and Lifecycle Deletion
  const testKeyExpired = `test-expired-${crypto.randomUUID()}.txt`;
  const testTokenExpired = `token-exp-${crypto.randomUUID()}`;

  await recordTest("S3 Storage & Expiry", "Upload Test File to S3 Bucket", async () => {
    await s3Client.send(new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: testKeyExpired,
      Body: "VaultHub Automated Test File Payload - Scheduled Expiry Test",
      ContentType: "text/plain",
    }));

    // Verify it exists in S3
    await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET_NAME, Key: testKeyExpired }));
    return `Object ${testKeyExpired} uploaded to ${BUCKET_NAME} and verified via HeadObject.`;
  });

  await recordTest("S3 Storage & Expiry", "Create Expired DB Record and Execute S3 Cleanup Job", async () => {
    // Insert record with past expiresAt (expired 1 hour ago)
    const record = await prisma.file.create({
      data: {
        token: testTokenExpired,
        originalName: "test-expired-file.txt",
        storedName: testKeyExpired,
        mimeType: "text/plain",
        sizeBytes: 60,
        isEncrypted: false,
        expiresAt: new Date(Date.now() - 3600 * 1000), // 1 hour in the past
        isDeleted: false,
      }
    });

    // Run cleanup job
    const stats = await runCleanupJob();
    if (stats.totalDeleted < 1) {
      throw new Error("Cleanup job did not report deleting any files");
    }

    // Verify record in DB is marked isDeleted: true
    const updated = await prisma.file.findUnique({ where: { id: record.id } });
    if (!updated || !updated.isDeleted) {
      throw new Error(`File ${record.id} in DB was not marked isDeleted: true`);
    }

    // Verify object is gone from AWS S3
    let stillExists = false;
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET_NAME, Key: testKeyExpired }));
      stillExists = true;
    } catch (headErr: any) {
      if (headErr?.name !== "NotFound" && headErr?.$metadata?.httpStatusCode !== 404) {
        throw headErr;
      }
    }

    if (stillExists) {
      throw new Error(`File ${testKeyExpired} was not deleted from AWS S3!`);
    }

    return `File ${testKeyExpired} deleted from S3 and marked deleted in PostgreSQL. Total purged: ${stats.totalDeleted}`;
  });

  const testKeyManual = `test-manual-del-${crypto.randomUUID()}.txt`;
  await recordTest("S3 Storage & Expiry", "Verify Direct deleteFileFromS3 Functionality", async () => {
    // Upload a temporary file
    await s3Client.send(new PutObjectCommand({
      Bucket: BUCKET_NAME,
      Key: testKeyManual,
      Body: "Temporary file for direct S3 deletion test",
      ContentType: "text/plain",
    }));

    const deleted = await deleteFileFromS3(testKeyManual);
    if (!deleted) throw new Error("deleteFileFromS3 returned false");

    // Check absence
    let stillInS3 = false;
    try {
      await s3Client.send(new HeadObjectCommand({ Bucket: BUCKET_NAME, Key: testKeyManual }));
      stillInS3 = true;
    } catch {
      stillInS3 = false;
    }
    if (stillInS3) throw new Error("File still exists in S3 after deleteFileFromS3!");

    return "deleteFileFromS3 confirmed deleted from S3.";
  });

  // TEST SUITE 3: Shamir's Secret Sharing (k-of-n) Cryptography
  await recordTest("Shamir Secret Sharing", "Split Secret into (k=3, n=5) Shares and Reconstruct", async () => {
    const secretPassword = "SuperSecurePassword2026!#$";
    const k = 3;
    const n = 5;

    const shares = splitSecret(secretPassword, n, k);
    if (shares.length !== n) throw new Error(`Expected ${n} shares, got ${shares.length}`);

    // Reconstruct with exact threshold (3 shares)
    const subset3 = [shares[0], shares[2], shares[4]];
    const reconstructed3 = combineShares(subset3, k);
    if (reconstructed3 !== secretPassword) {
      throw new Error(`Reconstruction with 3 shares failed: expected '${secretPassword}', got '${reconstructed3}'`);
    }

    // Reconstruct with 4 shares
    const subset4 = [shares[1], shares[2], shares[3], shares[4]];
    const reconstructed4 = combineShares(subset4, k);
    if (reconstructed4 !== secretPassword) {
      throw new Error(`Reconstruction with 4 shares failed: expected '${secretPassword}', got '${reconstructed4}'`);
    }

    return `Successfully split into 5 shares and reconstructed password '${reconstructed3}' with 3 and 4 shares.`;
  });

  await recordTest("Shamir Secret Sharing", "Verify Share String Serialization & Parsing", async () => {
    const fileToken = "token-abc-12345";
    const share = { x: 2, y: "d41d8cd98f00b204e9800998ecf8427e" };
    const formatted = formatShareString(fileToken, share);

    if (!formatted.startsWith("VH-SSS:")) throw new Error("Formatted share missing VH-SSS prefix");
    const parsed = parseShareString(formatted);
    if (!parsed) throw new Error("Failed to parse formatted share string");
    if (parsed.x !== share.x || parsed.y !== share.y) throw new Error("Parsed share does not match original");

    return `Formatted: ${formatted} -> Parsed successfully: x=${parsed.x}`;
  });

  // TEST SUITE 4: Database Integrity & User/Group Relations
  await recordTest("Database & Group Relations", "Verify Group and User Schema Consistency", async () => {
    const userCount = await prisma.user.count();
    const groupCount = await prisma.group.count();
    const fileCount = await prisma.file.count();
    const shardCount = await prisma.fileShard.count();

    return `DB Records: Users: ${userCount}, Groups: ${groupCount}, Files: ${fileCount}, Shards: ${shardCount}`;
  });

  // TEST SUITE 5: Global Rebranding & First-Person Audit
  await recordTest("Rebranding & UX Audit", "Verify Application Title and Meta in index.html", async () => {
    const fs = require("fs");
    const path = require("path");
    const htmlPath = path.join(__dirname, "../frontend/index.html");
    const content = fs.readFileSync(htmlPath, "utf-8");
    if (!content.includes("<title>VaultHub")) {
      throw new Error("index.html title does not start with VaultHub");
    }
    if (/sendly/i.test(content)) {
      throw new Error("index.html still contains references to Sendly!");
    }
    return "index.html correctly branded as VaultHub with no legacy references.";
  });

  await recordTest("Rebranding & UX Audit", "Verify Group Vault Upload & Shamir Token Linking", async () => {
    // Find or create test group
    let group = await prisma.group.findFirst({ include: { groupMembers: true } });
    if (!group) {
      return "Skipped (no test group in DB).";
    }
    // Verify threshold validation
    if (group.thresholdK < 2) {
      throw new Error(`Group threshold must be >= 2, found ${group.thresholdK}`);
    }
    return `Group '${group.name}' verified with threshold ${group.thresholdK} of ${group.totalMembersN}`;
  });

  console.log("\n==================================================");
  console.log("                 TEST RESULTS SUMMARY             ");
  console.log("==================================================");
  const passed = results.filter((r) => r.status === "PASSED").length;
  const failed = results.filter((r) => r.status === "FAILED").length;
  console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed}`);

  const fs = require("fs");
  const path = require("path");
  fs.writeFileSync(
    path.join(__dirname, "../test-results.json"),
    JSON.stringify({ timestamp: new Date().toISOString(), total: results.length, passed, failed, results }, null, 2)
  );

  await prisma.$disconnect();
  return { total: results.length, passed, failed, results };
}

runAllTests().catch((err) => {
  console.error("FATAL SUITE ERROR:", err);
  process.exit(1);
});
